import sqlite3
import unittest
from types import SimpleNamespace

from app.api.v1.sku_manager import get_all_skus


class SqliteDb:
    """Esegue la query vera dell'elenco SKU su un database in memoria."""

    def __init__(self, conn):
        self.conn = conn

    async def execute(self, statement):
        cursor = self.conn.execute(str(statement))
        names = [c[0] for c in cursor.description]
        rows = [SimpleNamespace(**dict(zip(names, row))) for row in cursor.fetchall()]
        return SimpleNamespace(all=lambda: rows)


class SkuListNamesTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.conn = sqlite3.connect(":memory:")
        self.addCleanup(self.conn.close)
        self.conn.executescript("""
            CREATE TABLE products (sku_interno TEXT, canonical_name TEXT);
            CREATE TABLE righe_fattura (id INTEGER, sku_interno TEXT, descrizione_fornitore_raw TEXT);
            CREATE TABLE listino_master (sku_interno TEXT, descrizione TEXT, data_scadenza TEXT);
            CREATE TABLE skus_esclusi (sku_interno TEXT);
            INSERT INTO products VALUES ('S1', 'ARMAND DE BRIGNAC 75 CL'), ('S3', 'ESCLUSO');
            INSERT INTO righe_fattura VALUES (1, 'S1', 'AS BRUT GOLD'), (2, 'S1', 'AS BRUT GOLD');
            INSERT INTO listino_master VALUES ('S1', 'AS BRUT GOLD', NULL), ('S2', 'SOLO LISTINO', NULL);
            INSERT INTO skus_esclusi VALUES ('S3');
        """)

    async def test_catalogue_name_wins_over_supplier_description(self):
        rows = {r["sku_interno"]: r for r in await get_all_skus(_user=None, db=SqliteDb(self.conn))}
        self.assertEqual(rows["S1"]["nome_prodotto"], "ARMAND DE BRIGNAC 75 CL")
        self.assertEqual(rows["S1"]["total_acquisti"], 2)

    async def test_price_list_name_is_used_without_a_product_and_exclusions_hold(self):
        rows = {r["sku_interno"]: r for r in await get_all_skus(_user=None, db=SqliteDb(self.conn))}
        self.assertEqual(rows["S2"]["nome_prodotto"], "SOLO LISTINO")
        self.assertNotIn("S3", rows)


if __name__ == "__main__":
    unittest.main()