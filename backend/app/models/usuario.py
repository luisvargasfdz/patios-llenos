from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional, TYPE_CHECKING

from sqlalchemy import String, Boolean, DateTime, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.cliente import Cliente


class Usuario(Base):
    __tablename__ = "usuario"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    email: Mapped[str] = mapped_column(String(150), unique=True, nullable=False, index=True)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    nombre: Mapped[str] = mapped_column(String(150), nullable=False)
    rol: Mapped[str] = mapped_column(String(20), nullable=False)  # admin | capturista | facturador
    activo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    refresh_jti: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    ultimo_acceso: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    # Relaciones inversas (clientes creados/actualizados por este usuario)
    clientes_creados: Mapped[list["Cliente"]] = relationship(
        "Cliente",
        foreign_keys="Cliente.created_by",
        back_populates="creado_por",
    )
    clientes_actualizados: Mapped[list["Cliente"]] = relationship(
        "Cliente",
        foreign_keys="Cliente.updated_by",
        back_populates="actualizado_por",
    )
