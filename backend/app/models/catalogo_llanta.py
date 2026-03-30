from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional, TYPE_CHECKING

from sqlalchemy import String, Boolean, Integer, DateTime, Numeric, ForeignKey, func, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.cliente import Cliente


class CatalogoLlanta(Base):
    __tablename__ = "catalogo_llanta"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    cliente_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cliente.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # Campo Gold: descripción limpia (marca + modelo del producto)
    descripcion: Mapped[Optional[str]] = mapped_column(Text, nullable=True, index=True)
    codigo_interno: Mapped[Optional[str]] = mapped_column(String(50), nullable=True, index=True)
    codigo_barras: Mapped[Optional[str]] = mapped_column(String(50), nullable=True, index=True)
    marca: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    modelo: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    medida: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    tipo: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)  # auto | camioneta | camion | moto
    precio_compra: Mapped[Optional[float]] = mapped_column(Numeric(10, 2), nullable=True)
    precio_venta: Mapped[float] = mapped_column(Numeric(10, 2), nullable=False)
    existencia: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    existencia_minima: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    ubicacion_almacen: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    activo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    cliente: Mapped["Cliente"] = relationship("Cliente", back_populates="catalogo_llantas")
