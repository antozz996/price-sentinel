"""Fornitore preferito a parità di prezzo.

Vale solo quando due fornitori hanno lo stesso prezzo nell'unità di confronto: un prezzo
più basso vince sempre. Dal più al meno specifico: prodotto, sottocategoria, categoria.
"""
from dataclasses import dataclass, field

from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.purchase_policy import PurchaseTiePreference


def _key(value: str | None) -> str:
    return (value or "").strip().casefold()


@dataclass
class TiePreferences:
    by_product: dict[int, int] = field(default_factory=dict)
    by_category: dict[tuple[str, str], int] = field(default_factory=dict)  # (categoria, sottocategoria o "")

    def for_product(self, product) -> tuple[int, ...]:
        """Fornitori preferiti per la voce, in ordine di precedenza e senza doppioni."""
        category, subcategory = _key(product.category), _key(product.subcategory)
        found = (
            self.by_product.get(product.id),
            self.by_category.get((category, subcategory)),
            self.by_category.get((category, "")),
        )
        return tuple(dict.fromkeys(supplier_id for supplier_id in found if supplier_id is not None))


async def load_tie_preferences(db: AsyncSession) -> TiePreferences:
    rows = (await db.execute(select(
        PurchaseTiePreference.product_id, PurchaseTiePreference.category,
        PurchaseTiePreference.subcategory, PurchaseTiePreference.supplier_id,
    ))).all()
    preferences = TiePreferences()
    for product_id, category, subcategory, supplier_id in rows:
        if product_id is not None:
            preferences.by_product[product_id] = supplier_id
        else:
            preferences.by_category[(_key(category), _key(subcategory))] = supplier_id
    return preferences


def _same(column, value: str):
    return func.lower(func.btrim(column)) == value.strip().lower()


def scope_filter(product_id: int | None, category: str | None, subcategory: str | None) -> list:
    """Condizioni che individuano l'unica preferenza di quel prodotto o di quella categoria."""
    if product_id is not None:
        return [PurchaseTiePreference.product_id == product_id]
    return [
        PurchaseTiePreference.product_id.is_(None),
        _same(PurchaseTiePreference.category, category or ""),
        _same(PurchaseTiePreference.subcategory, subcategory) if subcategory
        else PurchaseTiePreference.subcategory.is_(None),
    ]


async def rename_tie_category(db: AsyncSession, old: str, new: str) -> None:
    # Un residuo con il nome nuovo violerebbe l'unicità: vale la categoria rinominata.
    await db.execute(delete(PurchaseTiePreference).where(_same(PurchaseTiePreference.category, new)))
    await db.execute(update(PurchaseTiePreference).where(
        _same(PurchaseTiePreference.category, old)).values(category=new))


async def rename_tie_subcategory(db: AsyncSession, category: str, old: str, new: str) -> None:
    await delete_tie_subcategory(db, category, new)
    await db.execute(update(PurchaseTiePreference).where(
        *scope_filter(None, category, old)).values(subcategory=new))


async def delete_tie_subcategory(db: AsyncSession, category: str, subcategory: str) -> None:
    await db.execute(delete(PurchaseTiePreference).where(*scope_filter(None, category, subcategory)))
