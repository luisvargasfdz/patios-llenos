"""merge_direccion_into_sucursal

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-03-30 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = 'c3d4e5f6a7b8'
down_revision = 'b2c3d4e5f6a7'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Agregar columnas de dirección a la tabla sucursal
    op.add_column('sucursal', sa.Column('calle', sa.String(200), nullable=True))
    op.add_column('sucursal', sa.Column('numero_exterior', sa.String(20), nullable=True))
    op.add_column('sucursal', sa.Column('numero_interior', sa.String(20), nullable=True))
    op.add_column('sucursal', sa.Column('colonia', sa.String(150), nullable=True))
    op.add_column('sucursal', sa.Column('codigo_postal', sa.String(5), nullable=True))
    op.add_column('sucursal', sa.Column('ciudad', sa.String(100), nullable=True))
    op.add_column('sucursal', sa.Column('estado', sa.String(100), nullable=True))
    op.add_column('sucursal', sa.Column('referencias', sa.String(500), nullable=True))
    op.add_column('sucursal', sa.Column('latitud', sa.Numeric(10, 8), nullable=True))
    op.add_column('sucursal', sa.Column('longitud', sa.Numeric(11, 8), nullable=True))

    # 2. Migrar datos existentes de direccion → sucursal (solo si la tabla existe)
    op.execute("""
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_name = 'direccion'
            ) THEN
                UPDATE sucursal s
                SET
                    calle            = d.calle,
                    numero_exterior  = d.numero_exterior,
                    numero_interior  = d.numero_interior,
                    colonia          = d.colonia,
                    codigo_postal    = d.codigo_postal,
                    ciudad           = d.ciudad,
                    estado           = d.estado,
                    referencias      = d.referencias,
                    latitud          = d.latitud,
                    longitud         = d.longitud
                FROM direccion d
                WHERE d.sucursal_id = s.id;

                DROP TABLE direccion;
            END IF;
        END
        $$;
    """)


def downgrade() -> None:
    # Recrear tabla direccion
    op.create_table(
        'direccion',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('sucursal_id', postgresql.UUID(as_uuid=True),
                  sa.ForeignKey('sucursal.id', ondelete='CASCADE'),
                  nullable=False, unique=True),
        sa.Column('calle', sa.String(200), nullable=False),
        sa.Column('numero_exterior', sa.String(20), nullable=True),
        sa.Column('numero_interior', sa.String(20), nullable=True),
        sa.Column('colonia', sa.String(150), nullable=True),
        sa.Column('codigo_postal', sa.String(5), nullable=True),
        sa.Column('ciudad', sa.String(100), nullable=True),
        sa.Column('estado', sa.String(100), nullable=True),
        sa.Column('referencias', sa.String(500), nullable=True),
        sa.Column('latitud', sa.Numeric(10, 8), nullable=True),
        sa.Column('longitud', sa.Numeric(11, 8), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    # Restaurar datos desde sucursal → direccion
    op.execute("""
        INSERT INTO direccion (id, sucursal_id, calle, numero_exterior, numero_interior,
                               colonia, codigo_postal, ciudad, estado, referencias, latitud, longitud)
        SELECT gen_random_uuid(), id, calle, numero_exterior, numero_interior,
               colonia, codigo_postal, ciudad, estado, referencias, latitud, longitud
        FROM sucursal
        WHERE calle IS NOT NULL
    """)

    # Eliminar columnas de sucursal
    op.drop_column('sucursal', 'longitud')
    op.drop_column('sucursal', 'latitud')
    op.drop_column('sucursal', 'referencias')
    op.drop_column('sucursal', 'estado')
    op.drop_column('sucursal', 'ciudad')
    op.drop_column('sucursal', 'codigo_postal')
    op.drop_column('sucursal', 'colonia')
    op.drop_column('sucursal', 'numero_interior')
    op.drop_column('sucursal', 'numero_exterior')
    op.drop_column('sucursal', 'calle')
