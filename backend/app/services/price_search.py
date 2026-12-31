"""Cerca prezzi: il prezzo pagato per qualsiasi articolo comparso in fattura.

Legge tutte le righe di fattura, anche quelle archiviate (no_match) o ancora in
parcheggio, perché un articolo senza voce a catalogo ha comunque un prezzo.
Regole dei prezzi in services.purchase_lines: netto sconto per unità di fattura,
senza omaggi, storni e note di credito.
"""

from __future__ import annotations

from datetime import date
from typing import Any, Iterable, Optional

from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.fatture import Fattura, RigaFattura
from app.models.fornitori import Fornitore
from app.models.location import Location
from app.models.products import Product
from app.services.normalization import normalize_text, strip_lot_details
from app.services.purchase_lines import (
    counts_for_average_sql,
    net_unit_price_sql,
    normalized_unit_sql,
    tenant_sql,
)

MIN_QUERY_LENGTH = 2
MAX_LINES = 5000  # righe lette, dalle più recenti
MAX_ARTICLES = 200
HISTORY_LENGTH = 10


def search_words(query: str) -> list[str]:
    return (query or "").split()


def _like(word: str) -> str:
    escaped = word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def price_lines_select(user, words: Iterable[str], *, location_id: Optional[int] = None):
    """Righe d'acquisto pagate in cui compaiono tutte le parole, dalla più recente."""
    stmt = (
        select(
            RigaFattura.descrizione_fornitore_raw.label("descrizione"),
            RigaFattura.codice_fornitore_raw.label("codice"),
            RigaFattura.quantita.label("quantita"),
            normalized_unit_sql(RigaFattura.unita_misura_fattura).label("unita"),
            net_unit_price_sql(RigaFattura).label("prezzo"),
            Fattura.id.label("fattura_id"),
            Fattura.numero_documento.label("numero_documento"),
            Fattura.data_documento.label("data_documento"),
            Fattura.fornitore_id.label("fornitore_id"),
            Fornitore.nome_azienda.label("fornitore"),
            Location.nome_struttura.label("sede"),
            Product.canonical_name.label("prodotto"),
        )
        .select_from(RigaFattura)
        .join(Fattura, Fattura.id == RigaFattura.fattura_id)
        .join(Fornitore, Fornitore.id == Fattura.fornitore_id)
        .outerjoin(Location, Location.id == Fattura.location_id)
        .outerjoin(Product, and_(Product.sku_interno == RigaFattura.sku_interno, RigaFattura.sku_interno != ""))
        .where(tenant_sql(user), counts_for_average_sql(RigaFattura, Fattura.tipo_documento), RigaFattura.quantita > 0)
        .order_by(Fattura.data_documento.desc(), RigaFattura.id.desc())
        .limit(MAX_LINES + 1)
    )
    for word in words:
        pattern = _like(word)
        stmt = stmt.where(or_(*(
            func.coalesce(field, "").ilike(pattern, escape="\\")
            for field in (RigaFattura.descrizione_fornitore_raw, RigaFattura.codice_fornitore_raw,
                          Product.canonical_name, Product.order_name)
        )))
    if location_id is not None:
        stmt = stmt.where(Fattura.location_id == location_id)
    return stmt


def group_price_lines(lines: Iterable[Any]) -> list[dict]:
    """Un articolo per fornitore, descrizione senza lotto e unità di fattura.

    Le righe arrivano dalla più recente: la prima di ogni gruppo è l'ultimo prezzo.
    Unità diverse restano separate, perché un prezzo a cartone e uno a pezzo non
    si confrontano.
    """
    groups: dict[tuple, dict] = {}
    for line in lines:
        article = strip_lot_details(line.descrizione or "") or line.codice or ""
        key = (line.fornitore_id, normalize_text(article), line.unita)
        price = round(float(line.prezzo), 4)
        purchase = {
            "data": line.data_documento.isoformat(),
            "prezzo": price,
            "quantita": float(line.quantita),
            "sede": line.sede,
            "fattura_id": line.fattura_id,
            "numero_documento": line.numero_documento,
        }
        group = groups.get(key)
        if group is None:
            groups[key] = {
                "articolo": article,
                "fornitore": line.fornitore,
                "unita": line.unita,
                "prodotto": line.prodotto,
                "ultimo": purchase,
                "prezzo_min": price,
                "prezzo_max": price,
                "acquisti": 1,
                "storico": [purchase],
            }
            continue
        group["prezzo_min"] = min(group["prezzo_min"], price)
        group["prezzo_max"] = max(group["prezzo_max"], price)
        group["acquisti"] += 1
        group["prodotto"] = group["prodotto"] or line.prodotto
        if len(group["storico"]) < HISTORY_LENGTH:
            group["storico"].append(purchase)
    return list(groups.values())


async def search_prices(db: AsyncSession, user, query: str, *, location_id: Optional[int] = None) -> dict:
    lines = (await db.execute(price_lines_select(user, search_words(query), location_id=location_id))).all()
    articles = group_price_lines(lines[:MAX_LINES])
    return {
        "articoli": articles[:MAX_ARTICLES],
        "totale": len(articles),
        "parziale": len(lines) > MAX_LINES or len(articles) > MAX_ARTICLES,
    }
