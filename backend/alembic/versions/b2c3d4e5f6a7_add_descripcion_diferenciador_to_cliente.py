"""add_descripcion_diferenciador_to_cliente

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
Create Date: 2026-03-30 00:00:00.000000

Cambios:
1. Agregar columna descripcion (Text, nullable) a cliente
2. Agregar columna diferenciador_unico (Text, nullable) a cliente
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'b2c3d4e5f6a7'
down_revision: Union[str, None] = 'a1b2c3d4e5f6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('cliente', sa.Column('descripcion', sa.Text(), nullable=True))
    op.add_column('cliente', sa.Column('diferenciador_unico', sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column('cliente', 'diferenciador_unico')
    op.drop_column('cliente', 'descripcion')
