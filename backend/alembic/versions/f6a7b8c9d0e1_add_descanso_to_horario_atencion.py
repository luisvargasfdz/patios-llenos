"""add_descanso_to_horario_atencion

Revision ID: f6a7b8c9d0e1
Revises: e5f6a7b8c9d0
Create Date: 2026-04-01

Cambios:
1. horario_atencion: agrega hora_inicio_descanso y hora_fin_descanso (Time, nullable)
   para soportar horarios quebrados (p.ej. 9:00-13:00 / 15:00-18:00)
"""
from alembic import op
import sqlalchemy as sa

revision = 'f6a7b8c9d0e1'
down_revision = 'e5f6a7b8c9d0'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        'horario_atencion',
        sa.Column('hora_inicio_descanso', sa.Time(), nullable=True),
    )
    op.add_column(
        'horario_atencion',
        sa.Column('hora_fin_descanso', sa.Time(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column('horario_atencion', 'hora_fin_descanso')
    op.drop_column('horario_atencion', 'hora_inicio_descanso')
