from decimal import Decimal
from datetime import date
from typing import Optional, List
from difflib import SequenceMatcher
import math
import json

from sqlalchemy import select, or_, and_, case
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import noload, selectinload

from app.models.products import Product, SupplierProductAlias, ProductEquivalenceGroupItem
from app.models.fornitori import Fornitore
from app.models.listino import ListinoMaster
from app.services.normalization import normalize_text, unit_family
from app.services.matching import normalize_price_for_comparison
from app.services.purchase_recommendation import (
    load_effective_purchase_context,
    rank_supplier_offers,
)
from app.services.tie_preferences import load_tie_preferences


def convert_requested_quantity(requested_qty, requested_unit, comp_unit, unit_count, volume_ml, weight_g) -> Decimal:
    """Quantità richiesta espressa nell'unità di confronto della voce.

    Senza unità di confronto la quantità resta un numero di confezioni: l'offerta
    resta visibile, ma non partecipa a confronti automatici.
    """
    qty = Decimal(str(requested_qty))
    requested, comp = unit_family(requested_unit), unit_family(comp_unit)
    if not comp_unit or not requested or not comp:
        return qty
    if requested == "CT" and comp == "Pz":
        return qty * Decimal(str(unit_count))
    if requested == "Pz" and comp == "CT" and unit_count > 0:
        return qty / Decimal(str(unit_count))
    if requested == "Pz" and comp == "Lt" and volume_ml > 0:
        return qty * (Decimal(str(volume_ml)) / Decimal("1000"))
    if requested == "Pz" and comp == "Kg" and weight_g > 0:
        return qty * (Decimal(str(weight_g)) / Decimal("1000"))
    return qty


async def resolve_order_item(
    db: AsyncSession,
    query: str,
    requested_qty: Decimal = Decimal("1"),
    requested_unit: Optional[str] = None,
    allow_equivalent: bool = False,
    location_id: Optional[int] = None,
) -> dict:
    """
    Risolve una riga d'ordine cercandola nel catalogo interno canonico,
    trovando tutti gli alias approvati e ordinandoli per prezzo normalizzato crescente.
    Gestisce la semantica delle quantità calcolando confezioni necessarie ed unità effettive.
    """
    query_norm = normalize_text(query)
    if not query_norm:
        return {
            "query": query,
            "requested_qty": float(requested_qty),
            "requested_unit": requested_unit,
            "matched_product": None,
            "decision": "not_found",
            "best_offer": None,
            "alternatives": [],
            "warnings": ["La stringa di ricerca è vuota."]
        }

    # 1. Identità reale esatta (SKU/nome fattura-canonico) sempre prioritaria.
    stmt = select(Product).where(
        and_(
            Product.is_active == True,
            or_(
                Product.sku_interno == query.strip(),
                Product.sku_interno == query_norm,
                Product.normalized_name == query_norm,
                Product.canonical_name.ilike(query.strip())
            )
        )
    ).order_by(
        case(
            (Product.sku_interno == query.strip(), 0),
            (Product.normalized_name == query_norm, 1),
            else_=2,
        ),
        Product.id,
    )
    res = await db.execute(stmt)
    matched_products = res.scalars().all()

    matched_product = None
    if matched_products:
        matched_product = matched_products[0]
    if not matched_product:
        # 2. Il nome rapido è una scorciatoia facoltativa, mai sostituisce un match reale.
        matched_product = await db.scalar(
            select(Product)
            .where(
                Product.is_active.is_(True),
                Product.normalized_order_name == query_norm,
            )
            .order_by(Product.id)
            .limit(1)
        )
    if not matched_product:
        # Corrispondenza fuzzy su tutti i prodotti attivi
        stmt_all = select(Product).where(Product.is_active == True)
        res_all = await db.execute(stmt_all)
        all_products = res_all.scalars().all()
        best_score = 0.0
        for p in all_products:
            score_canon = SequenceMatcher(None, query_norm, normalize_text(p.canonical_name)).ratio()
            score_sku = SequenceMatcher(None, query_norm, normalize_text(p.sku_interno or "")).ratio()
            score_order = SequenceMatcher(None, query_norm, normalize_text(p.order_name or "")).ratio()
            # A parità di confidenza prevalgono sempre identità reale e SKU.
            score = max(score_canon, score_sku, score_order)
            if score > 0.70 and score > best_score:
                best_score = score
                matched_product = p

    if not matched_product:
        return {
            "query": query,
            "requested_qty": float(requested_qty),
            "requested_unit": requested_unit,
            "matched_product": None,
            "decision": "not_found",
            "best_offer": None,
            "alternatives": [],
            "warnings": [f"Nessun prodotto canonico trovato per '{query}'."]
        }

    comp_unit = matched_product.comparison_unit
    unit_count = matched_product.unit_count or 1
    volume_ml = matched_product.volume_ml or 0
    weight_g = matched_product.weight_g or 0

    if not requested_unit:
        requested_unit = comp_unit or "package"

    # Conversione quantità a unità di confronto target
    target_total_units = Decimal(str(requested_qty))
    
    # Le unità si confrontano per famiglia (Pz, CT, Kg, Lt), non come testo:
    # "Pz", "piece" e "BT" sono la stessa cosa, come "CT", "box" e "conf".
    target_total_units = convert_requested_quantity(
        requested_qty, requested_unit, comp_unit, unit_count, volume_ml, weight_g
    )
    comp_family = unit_family(comp_unit)

    # 2. Risoluzione degli ID di prodotto da includere
    product_ids = [matched_product.id]
    if allow_equivalent:
        subq = select(ProductEquivalenceGroupItem.group_id).where(
            ProductEquivalenceGroupItem.product_id == matched_product.id
        )
        equiv_stmt = select(ProductEquivalenceGroupItem.product_id).where(
            ProductEquivalenceGroupItem.group_id.in_(subq)
        )
        equiv_res = await db.execute(equiv_stmt)
        equiv_ids = equiv_res.scalars().all()
        for eid in equiv_ids:
            if eid not in product_ids:
                product_ids.append(eid)

    # 3. Carica gli alias approvati per questi prodotti
    alias_stmt = (
        select(SupplierProductAlias)
        .options(
            selectinload(SupplierProductAlias.supplier).options(
                noload(Fornitore.alias),
                noload(Fornitore.fatture),
                noload(Fornitore.listini),
            ),
            selectinload(SupplierProductAlias.product).options(noload("*"))
        )
        .where(
            and_(
                SupplierProductAlias.product_id.in_(product_ids),
                SupplierProductAlias.status == "approved"
            )
        )
    )
    aliases = (await db.execute(alias_stmt)).scalars().all()

    specific_alias_ids = set()
    if aliases:
        specific_alias_ids = set((await db.scalars(
            select(ListinoMaster.supplier_product_alias_id).where(
                ListinoMaster.supplier_product_alias_id.in_([alias.id for alias in aliases]),
                ListinoMaster.data_inizio_validita <= date.today(),
                or_(ListinoMaster.data_scadenza.is_(None), ListinoMaster.data_scadenza >= date.today()),
            )
        )).all())

    variant_aliases = [alias for alias in aliases if alias.source == "normalized_sheet_offer"]
    active_variant_ids = set()
    if variant_aliases:
        active_variant_ids = set((await db.scalars(
            select(ListinoMaster.supplier_product_alias_id).where(
                ListinoMaster.supplier_product_alias_id.in_([alias.id for alias in variant_aliases]),
                ListinoMaster.data_inizio_validita <= date.today(),
                or_(ListinoMaster.data_scadenza.is_(None), ListinoMaster.data_scadenza >= date.today()),
            )
        )).all())
    variant_pairs = {(alias.product_id, alias.supplier_id) for alias in variant_aliases if alias.id in active_variant_ids}

    offers = []
    incomplete_unit_offers = []
    warnings = []
    today = date.today()

    # 4. Calcola e normalizza il prezzo per ciascun alias
    for alias in aliases:
        prod = alias.product
        supplier = alias.supplier
        if ((alias.product_id, alias.supplier_id) in variant_pairs
                and alias.source != "normalized_sheet_offer" and alias.id not in specific_alias_ids):
            continue

        # Sheet offers have their own contract price. A generic price from an
        # older import must never be borrowed by a different brand or format.
        variant_offer = alias.source == "normalized_sheet_offer" or (alias.supplier_code or "").startswith("OFF-")

        # Cerca prezzo contrattuale attivo (specifico per alias o generico per SKU)
        listino_stmt = select(ListinoMaster).options(noload("*")).where(
            and_(
                ListinoMaster.fornitore_id == alias.supplier_id,
                ListinoMaster.sku_interno == prod.sku_interno,
                (ListinoMaster.supplier_product_alias_id == alias.id) if variant_offer else or_(
                    ListinoMaster.supplier_product_alias_id == alias.id,
                    ListinoMaster.supplier_product_alias_id.is_(None)
                ),
                ListinoMaster.data_inizio_validita <= today,
                or_(
                    ListinoMaster.data_scadenza.is_(None),
                    ListinoMaster.data_scadenza >= today
                )
            )
        ).order_by(
            case(
                (ListinoMaster.supplier_product_alias_id == alias.id, 1),
                else_=0
            ).desc(),
            ListinoMaster.data_inizio_validita.desc(),
            ListinoMaster.id.desc()
        ).limit(1)

        listino_res = await db.execute(listino_stmt)
        listino = listino_res.scalar_one_or_none()

        price_val = None
        source_type = "contratto"

        if listino:
            price_val = Decimal(str(listino.prezzo_pattuito))
        elif not variant_offer:
            # Fallback spot: ultimo prezzo davvero pagato. Storni (prezzo negativo),
            # omaggi e note di credito non sono un prezzo d'acquisto.
            from app.models.fatture import RigaFattura, Fattura
            from app.services.purchase_lines import counts_for_average_sql
            spot_stmt = (
                select(RigaFattura.prezzo_netto_normalizzato)
                .join(Fattura)
                .where(
                    and_(
                        Fattura.fornitore_id == alias.supplier_id,
                        RigaFattura.sku_interno == prod.sku_interno,
                        RigaFattura.prezzo_netto_normalizzato > 0,
                        counts_for_average_sql(RigaFattura, Fattura.tipo_documento),
                    )
                )
                .order_by(Fattura.data_documento.desc(), RigaFattura.id.desc())
                .limit(1)
            )
            spot_res = await db.execute(spot_stmt)
            spot_price = spot_res.scalar()
            if spot_price is not None:
                price_val = Decimal(str(spot_price))
                source_type = "spot"

        if price_val is None:
            warnings.append(
                f"Nessuna tariffa a listino o prezzo storico per {supplier.nome_azienda} su SKU {prod.sku_interno}."
            )
            continue

        # Esegui normalizzazione prezzo
        offer_unit = listino.unita_misura if listino else prod.comparison_unit
        norm_res = normalize_price_for_comparison(
            price_or_line=price_val,
            quantity_or_product=Decimal("1"),
            invoice_uom=offer_unit,
            product=prod,
            alias=alias
        )

        unit_missing = not (offer_unit or "").strip()
        if not norm_res.reliable and not unit_missing:
            warnings.append(
                f"Impossibile normalizzare il prezzo per {supplier.nome_azienda}: {norm_res.explanation}"
            )
            continue

        # Risolvi pack_qty specifico
        pack_qty = None
        if alias.pack_qty is not None:
            pack_qty = alias.pack_qty
        if pack_qty is None and prod.unit_count is not None:
            pack_qty = prod.unit_count
        if pack_qty is None or pack_qty <= 0:
            pack_qty = 1

        alias_vol = alias.volume_ml if alias.volume_ml is not None else prod.volume_ml
        alias_w = alias.weight_g if alias.weight_g is not None else prod.weight_g

        # Calcolo di packs_needed e actual_units_supplied
        if unit_missing:
            packs_needed = int(math.ceil(float(target_total_units)))
            actual_units_supplied = None
        elif comp_family == "Pz":
            packs_needed = int(math.ceil(float(target_total_units) / pack_qty))
            actual_units_supplied = packs_needed * pack_qty
        elif comp_family == "Lt" and alias_vol and alias_vol > 0:
            liters_per_pack = (pack_qty * alias_vol) / 1000.0
            packs_needed = int(math.ceil(float(target_total_units) / liters_per_pack))
            actual_units_supplied = float(packs_needed * liters_per_pack)
        elif comp_family == "Kg" and alias_w and alias_w > 0:
            kg_per_pack = (pack_qty * alias_w) / 1000.0
            packs_needed = int(math.ceil(float(target_total_units) / kg_per_pack))
            actual_units_supplied = float(packs_needed * kg_per_pack)
        else:
            packs_needed = int(math.ceil(float(target_total_units)))
            actual_units_supplied = float(packs_needed)

        # Totale stimato dell'offerta: prezzo_confezione * packs_needed
        estimated_total = price_val * Decimal(str(packs_needed))

        offer = {
            "supplier_id": alias.supplier_id,
            "supplier_name": supplier.nome_azienda,
            "supplier_product_name": alias.raw_description,
            "supplier_brand": alias.brand,
            "supplier_code": alias.supplier_code,
            "pack_qty": pack_qty,
            "packs_needed": packs_needed,
            "actual_units_supplied": actual_units_supplied,
            "price_per_pack": f"{price_val:.4f}",
            "unit_price_normalized": (
                f"{norm_res.normalized_unit_price:.4f}" if norm_res.reliable else f"{price_val:.4f}"
            ),
            "comparison_unit": norm_res.comparison_unit if norm_res.reliable else None,
            "comparison_reliable": norm_res.reliable,
            "quantity_basis": "packages" if unit_missing else "comparison_unit",
            "requires_manual_quantity_confirmation": unit_missing,
            "estimated_total": f"{estimated_total:.4f}",
            "source_type": source_type,
            "is_equivalent": prod.id != matched_product.id
        }
        if unit_missing:
            incomplete_unit_offers.append(offer)
        else:
            offers.append(offer)

    assessments, policy = await load_effective_purchase_context(
        db, matched_product.id, location_id
    )
    preferences = await load_tie_preferences(db)
    recommendation = rank_supplier_offers(
        offers, assessments, policy, preferences.for_product(matched_product)
    )
    # Offerte con unità mancante sono incluse come opzioni manuali e non
    # influenzano il ranking o la scelta automatica basata sul prezzo unitario.
    for offer in incomplete_unit_offers:
        assessment = assessments.get(offer["supplier_id"]) or {
            "status": "approved", "quality_score": 3, "reason": None, "scope": "default"
        }
        offer["assessment"] = assessment
        offer["eligible"] = assessment.get("status") not in ("blocked", "discouraged")
        offer["exclusion_reasons"] = [] if offer["eligible"] else ["supplier_not_eligible"]
        offer["is_absolute_cheapest"] = False
        offer["is_recommended"] = False
        offer["is_selected"] = False
    recommendation["offers"].extend(incomplete_unit_offers)
    recommended_offer = recommendation["recommended_offer"]
    selected_offer = recommendation["selected_offer"]
    best_offer = selected_offer or recommended_offer
    alternatives = [
        offer
        for offer in recommendation["offers"]
        if best_offer is None
        or (
            offer["supplier_id"],
            offer.get("supplier_code"),
        )
        != (
            best_offer["supplier_id"],
            best_offer.get("supplier_code"),
        )
    ]
    if best_offer and not recommendation["requires_manual_selection"]:
        decision = "resolved"
    elif best_offer:
        decision = "needs_manual_selection"
        warnings.append("La policy richiede la selezione manuale del fornitore.")
    else:
        decision = "needs_review"
        warnings.extend(recommendation["warnings"])
    if incomplete_unit_offers:
        warnings.append(
            "Sono presenti offerte suggerite con unità mancante: quantità e prezzo sono per confezione, "
            "non confrontabili automaticamente. Conferma confezione e quantità prima dell'ordine."
        )

    return {
        "query": query,
        "requested_qty": float(requested_qty),
        "requested_unit": requested_unit,
        "matched_product": {
            "id": matched_product.id,
            "sku_interno": matched_product.sku_interno,
            "canonical_name": matched_product.canonical_name,
            "order_name": matched_product.order_name,
            "comparison_unit": comp_unit
        },
        "decision": decision,
        "best_offer": best_offer,
        "alternatives": alternatives,
        "absolute_cheapest": recommendation["absolute_cheapest"],
        "recommended_offer": recommended_offer,
        "selected_offer": selected_offer,
        "purchase_policy": recommendation["policy"],
        "recommendation_reason": recommendation["recommendation_reason"],
        "requires_manual_selection": recommendation["requires_manual_selection"],
        "warnings": warnings
    }
