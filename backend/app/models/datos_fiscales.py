from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional, TYPE_CHECKING

from sqlalchemy import String, DateTime, ForeignKey, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.cliente import Cliente


class DatosFiscales(Base):
    __tablename__ = "datos_fiscales"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    cliente_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("cliente.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    rfc: Mapped[str] = mapped_column(String(13), nullable=False, index=True)
    razon_social: Mapped[str] = mapped_column(String(300), nullable=False)
    regimen_fiscal: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    codigo_postal_fiscal: Mapped[Optional[str]] = mapped_column(String(5), nullable=True)
    cedula_fiscal_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    curp: Mapped[Optional[str]] = mapped_column(String(18), nullable=True)
    fecha_inicio_operaciones: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    estado_padron: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    domicilio_calle: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    domicilio_colonia: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    domicilio_municipio: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    domicilio_estado: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    cliente: Mapped["Cliente"] = relationship("Cliente", back_populates="datos_fiscales")
