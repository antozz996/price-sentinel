"""Prezzo spot di un ordine senza listino: solo l'ultimo prezzo davvero pagato.

Storni in fattura (prezzo negativo), omaggi e note di credito non sono un prezzo.
Solo su un database PostgreSQL usa e getta; dati sintetici.
"""
from __future__ import annotations

import asyncio
import os
from decimal import Decimal

import psycopg2

import app.main  # noqa: F401  (registers every model)
from app.database import async_session_factory
from app.services.order_resolver import resolve_order_item

DSN = os.environ["TEST_DATABASE_DSN"]


def check(name: str, condition: bool) -> None:
    if not condition:
        raise AssertionError(name)
    print(f"PASS: {name}", flush=True)


def seed() -> None:
    with psycopg2.connect(DSN) as conn:
        with conn.cursor() as cur:
            cur.execute("""
                insert into location(id,nome_struttura,piva_riferimento,tipologia,tenant_id)
                values (1,'Synthetic buyer','00000000001','balneare',1);
                insert into fornitori(id,partita_iva,nome_azienda,attivo_whitelist)
                values (1,'10000000001','Supplier A',true), (2,'10000000002','Supplier B',true);
                insert into xml_raw(id,payload,hash_idempotenza,source,stato_ingestion,data_ricezione)
                select i, '<synthetic/>', repeat(chr(96+i),64), 'upload_manuale','parsato',now() from generate_series(1,5) i;
                insert into fatture(id,xml_raw_id,fornitore_id,location_id,tenant_id,numero_documento,
                    data_documento,data_ricezione_sdi,tipo_documento,totale_imponibile)
                values
                    (1,1,1,1,1,'A1','2026-10-01','2026-10-01','TD01',30),
                    (2,2,1,1,1,'A2','2026-10-20','2026-10-20','TD01',0),
                    (3,3,1,1,1,'A3','2026-10-25','2026-10-25','TD01',0),
                    (4,4,1,1,1,'A4','2026-10-30','2026-10-30','TD04',5),
                    (5,5,2,1,1,'B1','2026-10-30','2026-10-30','TD01',0);
            """)


async def seed_products() -> None:
    from app.models.products import Product, SupplierProductAlias

    async with async_session_factory() as db:
        coppa = Product(sku_interno="CI-COPPA", canonical_name="COPPA SINTETICA", normalized_name="coppa sintetica",
                        comparison_unit="CT", unit_count=1, is_active=True)
        db.add(coppa)
        await db.flush()
        for supplier_id in (1, 2):
            db.add(SupplierProductAlias(supplier_id=supplier_id, product_id=coppa.id, supplier_code="C1",
                                        raw_description="COPPA SINTETICA", normalized_description="coppa sintetica",
                                        source="manual", status="approved"))
        await db.commit()
    with psycopg2.connect(DSN) as conn:
        with conn.cursor() as cur:
            cur.execute("""
                insert into righe_fattura(id,fattura_id,numero_linea,codice_fornitore_raw,descrizione_fornitore_raw,
                    sku_interno,prezzo_unitario_fatturato,sconto_percentuale,prezzo_netto_normalizzato,quantita,
                    unita_misura_fattura,is_omaggio,stato_matching)
                values
                    (1,1,1,'C1','COPPA SINTETICA','CI-COPPA',30,0,30,1,'CT',false,'matched'),
                    (2,2,1,'C1','COPPA SINTETICA','CI-COPPA',-328,0,-328,1,'CT',false,'matched'),
                    (3,2,2,'C1','COPPA SINTETICA','CI-COPPA',32.8,0,32.8,10,'CT',false,'matched'),
                    (4,3,1,'C1','COPPA SINTETICA','CI-COPPA',0,0,0,1,'CT',true,'matched'),
                    (5,4,1,'C1','COPPA SINTETICA','CI-COPPA',5,0,5,1,'CT',false,'matched'),
                    (6,5,1,'C1','COPPA SINTETICA','CI-COPPA',-40,0,-40,1,'CT',false,'matched');
            """)


async def run() -> None:
    seed()
    await seed_products()
    async with async_session_factory() as db:
        result = await resolve_order_item(db, "CI-COPPA", Decimal("1"), "CT")
    offers = {o["supplier_id"]: o for o in [result["best_offer"], *result["alternatives"]] if o}
    print({k: (v["price_per_pack"], v["source_type"]) for k, v in offers.items()}, flush=True)
    check("latest paid price wins over reversal, gift and credit note",
          1 in offers and Decimal(offers[1]["price_per_pack"]) == Decimal("32.8") and offers[1]["source_type"] == "spot")
    check("supplier with only a reversal has no price", 2 not in offers)
    check("missing price is reported", any("Supplier B" in w for w in result["warnings"]))


if __name__ == "__main__":
    asyncio.run(run())
    print("PASS: order spot price E2E", flush=True)
