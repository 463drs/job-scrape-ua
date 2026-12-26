"""structured queries

Search queries become objects: "python" -> {"keywords": "python"}.

Revision ID: 0002
Revises: 0001
"""

from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def convert_profiles(item: str) -> None:
    op.execute(f"""
        UPDATE search_profile SET queries = (
            SELECT jsonb_object_agg(site.key, (
                SELECT jsonb_agg({item}) FROM jsonb_array_elements(site.value) AS query
            ))
            FROM jsonb_each(queries) AS site
        )
    """)


def upgrade() -> None:
    op.execute("""
        ALTER TABLE search_run ALTER COLUMN query TYPE jsonb
        USING jsonb_build_object('keywords', query)
    """)
    convert_profiles("jsonb_build_object('keywords', query)")


def downgrade() -> None:
    """Categories have no text form; they become plain keywords."""
    op.execute("""
        ALTER TABLE search_run ALTER COLUMN query TYPE text
        USING concat_ws(' ', query->>'category', query->>'keywords')
    """)
    convert_profiles("concat_ws(' ', query->>'category', query->>'keywords')")
