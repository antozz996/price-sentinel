"""Cerca prezzi (services/price_search.py) e lotti di fattura riconosciuti. Nessun database."""
import asyncio
import os
import unittest
from datetime import date
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://unused:unused@127.0.0.1:1/unused")
os.environ.setdefault("SECRET_KEY", "unit-test-placeholder-unit-test-placeholder")
os.environ.setdefault("ARUBA_WEBHOOK_API_KEY", "unit-test-placeholder-unit-test-placeholder")
os.environ.setdefault("LIQUIDSTOCK_INTEGRATION_SECRET", "unit-test-placeholder-unit-test-placeholder")

from fastapi import HTTPException  # noqa: E402
from sqlalchemy.dialects import postgresql  # noqa: E402

from app.api.v1 import price_search as api  # noqa: E402
from app.services import price_search as ps  # noqa: E402
from app.services.normalization import strip_lot_details  # noqa: E402

USER = SimpleNamespace(tenant_id=1)


def line(descrizione, prezzo, giorno, unita="PZ", fornitore_id=1, prodotto=None, fattura_id=1):
    return SimpleNamespace(descrizione=descrizione, codice=None, quantita=Decimal("2"), unita=unita,
                           prezzo=Decimal(prezzo), fattura_id=fattura_id, numero_documento=f"N{fattura_id}",
                           data_documento=date(2026, 12, giorno), fornitore_id=fornitore_id, fornitore="F", sede="S",
                           prodotto=prodotto)


class LotDetails(unittest.TestCase):
    def test_lot_wordings(self):
        for raw, expected in {
            "SEDANO IT I N/C LOTTO 1-1559": "SEDANO",
            "BANANE CO I N/C (LOTTO 5-3783)": "BANANE",
            "BASILICO BOX IT I N/C ( LOTTO 135-1901)": "BASILICO BOX",
            "PATATE FR I 45+ LOTTO 244": "PATATE",
            "VINO FIANO DI AVELLINO - D.O.C.G. ANNO 2025 L. 06/2026": "VINO FIANO DI AVELLINO - D.O.C.G. ANNO 2025",
            "VINO FALERNO ANNO 2024 L.07/2026": "VINO FALERNO ANNO 2024",
            "130 GPL COMBUSTIONE LT RIF. BOLLA N. 168429 DEL 16/12/2026": "130 GPL COMBUSTIONE LT",
            # Not a lot: litres, sizes and plain names stay as written.
            "OLIO DI SEMI L. 5": "OLIO DI SEMI L. 5",
            "BIRRA L. 0,33": "BIRRA L. 0,33",
            "GIN 70 CL": "GIN 70 CL",
        }.items():
            self.assertEqual(strip_lot_details(raw), expected)


class Grouping(unittest.TestCase):
    def test_lots_of_the_same_article_are_one_result(self):
        [found] = ps.group_price_lines([
            line("LIMONI IT I N/C LOTTO 2-1", "2.50", 20, fattura_id=9),
            line("LIMONI IT I N/C (LOTTO 5-3)", "1.20", 10, prodotto="LIMONI CARTONI"),
        ])
        self.assertEqual((found["articolo"], found["acquisti"]), ("LIMONI", 2))
        self.assertEqual((found["ultimo"]["prezzo"], found["ultimo"]["fattura_id"]), (2.5, 9))
        self.assertEqual((found["prezzo_min"], found["prezzo_max"]), (1.2, 2.5))
        self.assertEqual(found["prodotto"], "LIMONI CARTONI")

    def test_units_and_suppliers_stay_apart(self):
        found = ps.group_price_lines([
            line("GIN", "10", 3), line("GIN", "60", 2, unita="CT"), line("GIN", "11", 1, fornitore_id=2)])
        self.assertEqual(len(found), 3)

    def test_history_is_short_but_counts_are_complete(self):
        [found] = ps.group_price_lines([line("GIN", "10", 28 - i) for i in range(25)])
        self.assertEqual((found["acquisti"], len(found["storico"])), (25, ps.HISTORY_LENGTH))


class SearchQuery(unittest.TestCase):
    def compiled(self, *words):
        return ps.price_lines_select(USER, words).compile(dialect=postgresql.dialect())

    def test_archived_lines_are_not_filtered_out(self):
        self.assertNotIn("stato_matching", str(self.compiled("tostapane")))

    def test_uses_invoiced_price_and_paid_lines_only(self):
        sql = str(self.compiled("gin"))
        self.assertNotIn("prezzo_netto_normalizzato", sql)
        self.assertIn("quantita >", sql)
        self.assertIn("is_omaggio", sql)

    def test_every_word_is_required_and_wildcards_are_literal(self):
        params = list(self.compiled("gin", "50%").params.values())
        self.assertEqual(params.count("%gin%"), 4)
        self.assertEqual(params.count("%50\\%%"), 4)


class Endpoint(unittest.TestCase):
    def call(self, user, q="gin", location_id=None):
        with patch.object(api, "search_prices", new=AsyncMock(return_value={})) as search:
            asyncio.run(api.price_search(q=q, location_id=location_id, current_user=user, db=None))
        return search.await_args.kwargs["location_id"]

    def test_manager_only_sees_own_location(self):
        self.assertEqual(self.call(SimpleNamespace(ruolo="manager", location_id=4), location_id=6), 4)
        self.assertEqual(self.call(SimpleNamespace(ruolo="admin", location_id=None), location_id=6), 6)
        with self.assertRaises(HTTPException) as error:
            self.call(SimpleNamespace(ruolo="manager", location_id=None))
        self.assertEqual(error.exception.status_code, 403)

    def test_too_short(self):
        with self.assertRaises(HTTPException) as error:
            self.call(SimpleNamespace(ruolo="admin", location_id=None), q=" a ")
        self.assertEqual(error.exception.status_code, 422)


if __name__ == "__main__":
    unittest.main()
