from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional, TYPE_CHECKING

from sqlalchemy import String, Boolean, SmallInteger, Integer, DateTime, ForeignKey, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.cliente import Cliente


class ConfigFacturacion(Base):
    __tablename__ = "config_facturacion"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    cliente_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("cliente.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    concepto_facturacion: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    email_facturacion: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    metodo_pago_sat: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)
    forma_pago_sat: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)
    uso_cfdi: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)
    facturacion_programada: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    frecuencia_facturacion: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)  # semanal | quincenal | mensual
    dia_facturacion: Mapped[Optional[int]] = mapped_column(SmallInteger, nullable=True)
    dias_credito: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    cliente: Mapped["Cliente"] = relationship("Cliente", back_populates="config_facturacion")
