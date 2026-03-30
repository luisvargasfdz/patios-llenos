"""add_importacion_bronze_silver_gold

Revision ID: 4ac3a5b9e171
Revises: 217b3941ff98
Create Date: 2026-03-26 12:11:24.229459

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = '4ac3a5b9e171'
down_revision: Union[str, None] = '217b3941ff98'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. importacion_log (sin dependencias con las nuevas tablas)
    op.create_table(
        'importacion_log',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('cliente_id', sa.UUID(), nullable=False),
        sa.Column('tipo', sa.String(length=20), nullable=False),
        sa.Column('nombre_archivo', sa.String(length=255), nullable=False),
        sa.Column('estado', sa.String(length=20), nullable=False),
        sa.Column('total_filas', sa.Integer(), nullable=False),
        sa.Column('procesadas', sa.Integer(), nullable=False),
        sa.Column('pendientes', sa.Integer(), nullable=False),
        sa.Column('descartadas', sa.Integer(), nullable=False),
        sa.Column('tokens_input', sa.Integer(), nullable=False),
        sa.Column('tokens_output', sa.Integer(), nullable=False),
        sa.Column('costo_usd', sa.Numeric(precision=10, scale=6), nullable=True),
        sa.Column('modelo_ia_usado', sa.String(length=50), nullable=True),
        sa.Column('error_detalle', sa.Text(), nullable=True),
        sa.Column('creado_por', sa.UUID(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['cliente_id'], ['cliente.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['creado_por'], ['usuario.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_importacion_log_cliente_id', 'importacion_log', ['cliente_id'])

    # 2. catalogo_file_bronze — Bronze (depende de importacion_log)
    op.create_table(
        'catalogo_file_bronze',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('importacion_id', sa.UUID(), nullable=False),
        sa.Column('cliente_id', sa.UUID(), nullable=False),
        sa.Column('filas', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['cliente_id'], ['cliente.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['importacion_id'], ['importacion_log.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_catalogo_file_bronze_importacion_id', 'catalogo_file_bronze', ['importacion_id'])
    op.create_index('ix_catalogo_file_bronze_cliente_id', 'catalogo_file_bronze', ['cliente_id'])

    # 3. importacion_fila_procesada — Silver
    # FK a catalogo_llanta existe (tabla ya existía), FK circular se resuelve
    # agregando el FK de catalogo_llanta → importacion_fila_procesada al final
    op.create_table(
        'importacion_fila_procesada',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('catalogo_file_bronze_id', sa.UUID(), nullable=False),
        sa.Column('importacion_id', sa.UUID(), nullable=False),
        sa.Column('cliente_id', sa.UUID(), nullable=False),
        sa.Column('dato_limpio', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column('score_confianza', sa.Float(), nullable=False),
        sa.Column('fuente', sa.String(length=20), nullable=False),
        sa.Column('campos_fallidos', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('estado', sa.String(length=20), nullable=False),
        sa.Column('catalogo_llanta_id', sa.UUID(), nullable=True),
        sa.Column('revisado_por', sa.UUID(), nullable=True),
        sa.Column('revisado_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['catalogo_llanta_id'], ['catalogo_llanta.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['cliente_id'], ['cliente.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['catalogo_file_bronze_id'], ['catalogo_file_bronze.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['importacion_id'], ['importacion_log.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['revisado_por'], ['usuario.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_importacion_fila_procesada_catalogo_file_bronze_id', 'importacion_fila_procesada', ['catalogo_file_bronze_id'], unique=True)
    op.create_index('ix_importacion_fila_procesada_importacion_id', 'importacion_fila_procesada', ['importacion_id'])
    op.create_index('ix_importacion_fila_procesada_cliente_id', 'importacion_fila_procesada', ['cliente_id'])

    # 4. Agregar columnas a catalogo_llanta (Gold)
    op.add_column('catalogo_llanta', sa.Column('importacion_fila_procesada_id', sa.UUID(), nullable=True))
    op.add_column('catalogo_llanta', sa.Column('descripcion', sa.Text(), nullable=True))
    op.create_index('ix_catalogo_llanta_descripcion', 'catalogo_llanta', ['descripcion'])
    op.create_index('ix_catalogo_llanta_importacion_fila_procesada_id', 'catalogo_llanta', ['importacion_fila_procesada_id'])

    # 5. FK circular: catalogo_llanta → importacion_fila_procesada (ahora que ambas existen)
    op.create_foreign_key(
        'fk_catalogo_llanta_importacion_fila_procesada',
        'catalogo_llanta', 'importacion_fila_procesada',
        ['importacion_fila_procesada_id'], ['id'],
        ondelete='SET NULL',
    )


def downgrade() -> None:
    op.drop_constraint('fk_catalogo_llanta_importacion_fila_procesada', 'catalogo_llanta', type_='foreignkey')
    op.drop_index('ix_catalogo_llanta_importacion_fila_procesada_id', table_name='catalogo_llanta')
    op.drop_index('ix_catalogo_llanta_descripcion', table_name='catalogo_llanta')
    op.drop_column('catalogo_llanta', 'descripcion')
    op.drop_column('catalogo_llanta', 'importacion_fila_procesada_id')

    op.drop_index('ix_importacion_fila_procesada_cliente_id', table_name='importacion_fila_procesada')
    op.drop_index('ix_importacion_fila_procesada_importacion_id', table_name='importacion_fila_procesada')
    op.drop_index('ix_importacion_fila_procesada_catalogo_file_bronze_id', table_name='importacion_fila_procesada')
    op.drop_table('importacion_fila_procesada')

    op.drop_index('ix_catalogo_file_bronze_cliente_id', table_name='catalogo_file_bronze')
    op.drop_index('ix_catalogo_file_bronze_importacion_id', table_name='catalogo_file_bronze')
    op.drop_table('catalogo_file_bronze')

    op.drop_index('ix_importacion_log_cliente_id', table_name='importacion_log')
    op.drop_table('importacion_log')
