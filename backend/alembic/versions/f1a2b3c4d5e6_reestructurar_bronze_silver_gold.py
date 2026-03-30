"""reestructurar_bronze_silver_gold_1_registro_por_archivo

Revision ID: f1a2b3c4d5e6
Revises: a0a96da86ada
Create Date: 2026-03-27 10:00:00.000000

Estado real del BD antes de esta migración:
- catalogo_file_bronze: tiene filas(int) + dato_raw(jsonb) + hoja_nombre
- catalogo_file_silver: tiene columnas viejas (importacion_fila_raw_id, score_confianza, catalogo_llanta_id)
- catalogo_file_gold:   tiene columnas viejas (importacion_fila_procesada_id, medida, descripcion)
- catalogo_llanta:      tiene importacion_fila_procesada_id -> silver.id

Cambios:
1. catalogo_llanta: eliminar importacion_fila_procesada_id
2. catalogo_file_gold: reestructurar para 1 registro por importación
3. catalogo_file_silver: reestructurar para 1 registro por importación
4. catalogo_file_bronze: renombrar filas(int) → total_filas
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = 'f1a2b3c4d5e6'
down_revision: Union[str, None] = 'a0a96da86ada'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ── 0. Limpiar datos de prueba del esquema viejo ──
    # Gold tenía 1 fila por producto (esquema viejo); esos registros son incompatibles
    # con el nuevo UNIQUE por importación. Silver y Bronze también se limpian.
    op.execute("DELETE FROM catalogo_file_gold")
    op.execute("DELETE FROM catalogo_file_bronze")  # silver ya está vacío

    # ── 1. catalogo_llanta: eliminar columna importacion_fila_procesada_id ──
    op.drop_constraint('fk_catalogo_llanta_importacion_fila_procesada', 'catalogo_llanta', type_='foreignkey')
    op.drop_index('ix_catalogo_llanta_importacion_fila_procesada_id', table_name='catalogo_llanta')
    op.drop_column('catalogo_llanta', 'importacion_fila_procesada_id')

    # ── 2. catalogo_file_gold: reestructurar ──
    # Eliminar FK a silver (por importacion_fila_procesada_id)
    op.drop_constraint('importacion_fila_gold_importacion_fila_procesada_id_fkey', 'catalogo_file_gold', type_='foreignkey')
    # Eliminar UNIQUE y sus índices viejos
    op.drop_constraint('uq_gold_cliente_medida_descripcion', 'catalogo_file_gold', type_='unique')
    op.drop_index('ix_importacion_fila_gold_importacion_fila_procesada_id', table_name='catalogo_file_gold')
    # Eliminar columnas que ya no aplican
    op.drop_column('catalogo_file_gold', 'importacion_fila_procesada_id')
    op.drop_column('catalogo_file_gold', 'medida')
    op.drop_column('catalogo_file_gold', 'descripcion')
    # Agregar nuevas columnas
    op.add_column('catalogo_file_gold', sa.Column('silver_id', sa.UUID(), nullable=True))
    op.add_column('catalogo_file_gold', sa.Column('total_registros', sa.Integer(), nullable=False, server_default='0'))
    # FK de silver_id → catalogo_file_silver.id
    op.create_foreign_key(
        'catalogo_file_gold_silver_id_fkey',
        'catalogo_file_gold', 'catalogo_file_silver',
        ['silver_id'], ['id'],
        ondelete='SET NULL',
    )
    # UNIQUE: 1 gold por importación
    op.create_unique_constraint('uq_gold_importacion', 'catalogo_file_gold', ['importacion_id'])
    op.create_index('ix_catalogo_file_gold_importacion_id', 'catalogo_file_gold', ['importacion_id'])
    op.create_index('ix_catalogo_file_gold_cliente_id', 'catalogo_file_gold', ['cliente_id'])

    # ── 3. catalogo_file_silver: reestructurar ──
    # Eliminar FKs viejos
    op.drop_constraint('importacion_fila_procesada_catalogo_llanta_id_fkey', 'catalogo_file_silver', type_='foreignkey')
    op.drop_constraint('importacion_fila_procesada_importacion_fila_raw_id_fkey', 'catalogo_file_silver', type_='foreignkey')
    # Eliminar índices viejos
    op.drop_index('ix_importacion_fila_procesada_importacion_fila_raw_id', table_name='catalogo_file_silver')
    op.drop_index('ix_importacion_fila_procesada_importacion_id', table_name='catalogo_file_silver')
    op.drop_index('ix_importacion_fila_procesada_cliente_id', table_name='catalogo_file_silver')
    # Renombrar columnas
    op.alter_column('catalogo_file_silver', 'importacion_fila_raw_id', new_column_name='bronze_id')
    op.alter_column('catalogo_file_silver', 'score_confianza', new_column_name='score_promedio')
    # Eliminar columna vieja
    op.drop_column('catalogo_file_silver', 'catalogo_llanta_id')
    # Agregar nuevas columnas de contadores
    op.add_column('catalogo_file_silver', sa.Column('total_registros', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('catalogo_file_silver', sa.Column('registros_validos', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('catalogo_file_silver', sa.Column('registros_descartados', sa.Integer(), nullable=False, server_default='0'))
    # Recrear FK bronze_id → catalogo_file_bronze.id
    op.create_foreign_key(
        'catalogo_file_silver_bronze_id_fkey',
        'catalogo_file_silver', 'catalogo_file_bronze',
        ['bronze_id'], ['id'],
        ondelete='CASCADE',
    )
    # UNIQUE: 1 silver por bronze
    op.create_unique_constraint('uq_silver_bronze_id', 'catalogo_file_silver', ['bronze_id'])
    # Recrear índices
    op.create_index('ix_catalogo_file_silver_importacion_id', 'catalogo_file_silver', ['importacion_id'])
    op.create_index('ix_catalogo_file_silver_cliente_id', 'catalogo_file_silver', ['cliente_id'])

    # ── 4. catalogo_file_bronze: renombrar filas(int) → total_filas ──
    op.alter_column('catalogo_file_bronze', 'filas', new_column_name='total_filas')


def downgrade() -> None:
    # Bronze
    op.alter_column('catalogo_file_bronze', 'total_filas', new_column_name='filas')

    # Silver: revertir
    op.drop_index('ix_catalogo_file_silver_cliente_id', table_name='catalogo_file_silver')
    op.drop_index('ix_catalogo_file_silver_importacion_id', table_name='catalogo_file_silver')
    op.drop_constraint('uq_silver_bronze_id', 'catalogo_file_silver', type_='unique')
    op.drop_constraint('catalogo_file_silver_bronze_id_fkey', 'catalogo_file_silver', type_='foreignkey')
    op.drop_column('catalogo_file_silver', 'registros_descartados')
    op.drop_column('catalogo_file_silver', 'registros_validos')
    op.drop_column('catalogo_file_silver', 'total_registros')
    op.add_column('catalogo_file_silver', sa.Column('catalogo_llanta_id', sa.UUID(), nullable=True))
    op.alter_column('catalogo_file_silver', 'score_promedio', new_column_name='score_confianza')
    op.alter_column('catalogo_file_silver', 'bronze_id', new_column_name='importacion_fila_raw_id')
    op.create_index('ix_importacion_fila_procesada_cliente_id', 'catalogo_file_silver', ['cliente_id'])
    op.create_index('ix_importacion_fila_procesada_importacion_id', 'catalogo_file_silver', ['importacion_id'])
    op.create_index('ix_importacion_fila_procesada_importacion_fila_raw_id', 'catalogo_file_silver', ['importacion_fila_raw_id'], unique=True)
    op.create_foreign_key(
        'importacion_fila_procesada_importacion_fila_raw_id_fkey',
        'catalogo_file_silver', 'catalogo_file_bronze',
        ['importacion_fila_raw_id'], ['id'],
        ondelete='CASCADE',
    )
    op.create_foreign_key(
        'importacion_fila_procesada_catalogo_llanta_id_fkey',
        'catalogo_file_silver', 'catalogo_llanta',
        ['catalogo_llanta_id'], ['id'],
        ondelete='SET NULL',
    )

    # Gold: revertir
    op.drop_index('ix_catalogo_file_gold_cliente_id', table_name='catalogo_file_gold')
    op.drop_index('ix_catalogo_file_gold_importacion_id', table_name='catalogo_file_gold')
    op.drop_constraint('uq_gold_importacion', 'catalogo_file_gold', type_='unique')
    op.drop_constraint('catalogo_file_gold_silver_id_fkey', 'catalogo_file_gold', type_='foreignkey')
    op.drop_column('catalogo_file_gold', 'total_registros')
    op.drop_column('catalogo_file_gold', 'silver_id')
    op.add_column('catalogo_file_gold', sa.Column('descripcion', sa.Text(), nullable=True))
    op.add_column('catalogo_file_gold', sa.Column('medida', sa.String(50), nullable=False, server_default=''))
    op.add_column('catalogo_file_gold', sa.Column('importacion_fila_procesada_id', sa.UUID(), nullable=True))
    op.create_index('ix_importacion_fila_gold_importacion_fila_procesada_id', 'catalogo_file_gold', ['importacion_fila_procesada_id'])
    op.create_unique_constraint('uq_gold_cliente_medida_descripcion', 'catalogo_file_gold', ['cliente_id', 'medida', 'descripcion'])
    op.create_foreign_key(
        'importacion_fila_gold_importacion_fila_procesada_id_fkey',
        'catalogo_file_gold', 'catalogo_file_silver',
        ['importacion_fila_procesada_id'], ['id'],
        ondelete='SET NULL',
    )

    # catalogo_llanta: restaurar
    op.add_column('catalogo_llanta', sa.Column('importacion_fila_procesada_id', sa.UUID(), nullable=True))
    op.create_index('ix_catalogo_llanta_importacion_fila_procesada_id', 'catalogo_llanta', ['importacion_fila_procesada_id'])
    op.create_foreign_key(
        'fk_catalogo_llanta_importacion_fila_procesada',
        'catalogo_llanta', 'catalogo_file_silver',
        ['importacion_fila_procesada_id'], ['id'],
        ondelete='SET NULL',
    )
