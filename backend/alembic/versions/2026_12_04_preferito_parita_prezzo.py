"""Fornitore preferito a parità di prezzo, per prodotto o per categoria."""

from alembic import op
import sqlalchemy as sa

revision = "preferito_parita_prezzo"
down_revision = "listino_aperto_assenti"
branch_labels = None
depends_on = None


def upgrade() -> None:
    if "purchase_tie_preferences" in set(sa.inspect(op.get_bind()).get_table_names()):
        return
    op.create_table(
        "purchase_tie_preferences",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("product_id", sa.Integer, sa.ForeignKey("products.id", ondelete="CASCADE"), nullable=True),
        sa.Column("category", sa.String(100), nullable=True),
        sa.Column("subcategory", sa.String(100), nullable=True),
        sa.Column("supplier_id", sa.Integer, sa.ForeignKey("fornitori.id", ondelete="CASCADE"), nullable=False),
        sa.Column("updated_by", sa.Integer, sa.ForeignKey("utenti.id", ondelete="SET NULL"), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "(product_id is not null and category is null and subcategory is null) or "
            "(product_id is null and category is not null)",
            name="ck_purchase_tie_preferences_scope",
        ),
    )
    op.create_index("uq_purchase_tie_preference_product", "purchase_tie_preferences", ["product_id"],
                    unique=True, postgresql_where=sa.text("product_id is not null"))
    op.create_index("uq_purchase_tie_preference_category", "purchase_tie_preferences",
                    [sa.text("lower(btrim(category))"), sa.text("coalesce(lower(btrim(subcategory)), '')")],
                    unique=True, postgresql_where=sa.text("product_id is null"))


def downgrade() -> None:
    op.drop_table("purchase_tie_preferences")
