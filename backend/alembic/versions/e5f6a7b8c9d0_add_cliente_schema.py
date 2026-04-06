"""add_cliente_schema

Revision ID: e5f6a7b8c9d0
Revises: c3d4e5f6a7b8
Create Date: 2026-03-31

Cambios:
1. Nueva tabla cliente_schema (1:1 con cliente) — guarda el mapa de columnas del Excel por cliente
2. importacion_log: columna schema_detectado (JSONB, nullable) — guarda el schema propuesto mientras estado == "schema_pendiente"
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = 'e5f6a7b8c9d0'
down_revision = 'c3d4e5f6a7b8'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Tabla cliente_schema
    op.create_table(
        'cliente_schema',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('cliente_id', postgresql.UUID(as_uuid=True),
                  sa.ForeignKey('cliente.id', ondelete='CASCADE'),
                  nullable=False, unique=True),
        sa.Column('header_row', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('col_descripcion', sa.String(100), nullable=True),
        sa.Column('col_medida', sa.String(100), nullable=True),
        sa.Column('col_existencias', sa.String(100), nullable=True),
        sa.Column('col_precio', postgresql.JSONB(), nullable=True),
        sa.Column('col_ancho', sa.String(100), nullable=True),
        sa.Column('col_alto', sa.String(100), nullable=True),
        sa.Column('col_rin', sa.String(100), nullable=True),
        sa.Column('sheets_type', sa.String(20), nullable=False, server_default='unica'),
        sa.Column('notas', sa.Text(), nullable=True),
        sa.Column('confirmado_por', postgresql.UUID(as_uuid=True),
                  sa.ForeignKey('usuario.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True),
                  server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True),
                  server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_cliente_schema_cliente_id', 'cliente_schema', ['cliente_id'])

    # 2. importacion_log: columna para guardar schema propuesto temporalmente
    op.add_column('importacion_log',
        sa.Column('schema_detectado', postgresql.JSONB(), nullable=True)
    )


def downgrade() -> None:
    op.drop_column('importacion_log', 'schema_detectado')
    op.drop_index('ix_cliente_schema_cliente_id', table_name='cliente_schema')
    op.drop_table('cliente_schema')
