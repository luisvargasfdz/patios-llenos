from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional, TYPE_CHECKING

from sqlalchemy import String, Boolean, DateTime, Text, ForeignKey, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.cliente import Cliente
    from app.models.direccion import Direccion
    from app.models.horario_atencion import HorarioAtencion
    from app.models.agente_sucursal import AgenteSucursal


class Sucursal(Base):
    __tablename__ = "sucursal"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    cliente_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cliente.id", ondelete="CASCADE"), nullable=False, index=True
    )
    nombre_sucursal: Mapped[str] = mapped_column(String(150), nullable=False)
    es_matriz: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    activo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    notas: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    # Relaciones
    cliente: Mapped["Cliente"] = relationship("Cliente", back_populates="sucursales")

    # direccion tiene FK → sucursal (1:1, FK en el lado hijo)
    direccion: Mapped[Optional["Direccion"]] = relationship(
        "Direccion",
        back_populates="sucursal",
        uselist=False,
        cascade="all, delete-orphan",
    )
    horarios: Mapped[list["HorarioAtencion"]] = relationship(
        "HorarioAtencion", back_populates="sucursal", cascade="all, delete-orphan"
    )
    asignaciones: Mapped[list["AgenteSucursal"]] = relationship(
        "AgenteSucursal", back_populates="sucursal", cascade="all, delete-orphan"
    )
