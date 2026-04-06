"""add_plan_and_cliente_plan

Revision ID: a1b2c3d4e5f6
Revises: f1a2b3c4d5e6
Create Date: 2026-03-30 00:00:00.000000

Cambios:
1. Crear tabla plan (catálogo de planes disponibles)
2. Crear tabla cliente_plan (asignación de plan a cliente con historial)
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, None] = 'f1a2b3c4d5e6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ── 1. Crear tabla plan ──
    op.create_table(
        'plan',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('nombre', sa.String(100), nullable=False),
        sa.Column('descripcion', sa.Text(), nullable=True),
        sa.Column('precio', sa.Numeric(10, 2), nullable=False),
        sa.Column('activo', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_plan_nombre', 'plan', ['nombre'])

    # ── 2. Crear tabla cliente_plan ──
    op.create_table(
        'cliente_plan',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('cliente_id', sa.UUID(), nullable=False),
        sa.Column('plan_id', sa.UUID(), nullable=False),
        sa.Column('fecha_inicio', sa.Date(), nullable=False),
        sa.Column('fecha_fin', sa.Date(), nullable=True),
        sa.Column('estado', sa.String(20), nullable=False, server_default='activo'),
        sa.Column('precio_acordado', sa.Numeric(10, 2), nullable=True),
        sa.Column('notas', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(['cliente_id'], ['cliente.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['plan_id'], ['plan.id'], ondelete='RESTRICT'),
        sa.UniqueConstraint('cliente_id', 'plan_id', 'estado', name='uq_cliente_plan_estado'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_cliente_plan_cliente_id', 'cliente_plan', ['cliente_id'])
    op.create_index('ix_cliente_plan_plan_id', 'cliente_plan', ['plan_id'])
    op.create_index('ix_cliente_plan_estado', 'cliente_plan', ['estado'])


def downgrade() -> None:
    op.drop_index('ix_cliente_plan_estado', table_name='cliente_plan')
    op.drop_index('ix_cliente_plan_plan_id', table_name='cliente_plan')
    op.drop_index('ix_cliente_plan_cliente_id', table_name='cliente_plan')
    op.drop_table('cliente_plan')

    op.drop_index('ix_plan_nombre', table_name='plan')
    op.drop_table('plan')
