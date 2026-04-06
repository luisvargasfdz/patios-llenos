from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Optional, TYPE_CHECKING

from sqlalchemy import String, DateTime, Date, Text, Numeric, ForeignKey, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.cliente import Cliente
    from app.models.plan import Plan


class ClientePlan(Base):
    __tablename__ = "cliente_plan"
    __table_args__ = (
        UniqueConstraint("cliente_id", "plan_id", "estado", name="uq_cliente_plan_estado"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    cliente_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cliente.id", ondelete="CASCADE"), nullable=False, index=True
    )
    plan_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("plan.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    fecha_inicio: Mapped[date] = mapped_column(Date, nullable=False)
    fecha_fin: Mapped[Optional[date]] = mapped_column(Date, nullable=True)  # NULL = vigente indefinidamente
    estado: Mapped[str] = mapped_column(
        String(20), nullable=False, default="activo"
        # activo | pausado | cancelado | vencido
    )
    precio_acordado: Mapped[Optional[float]] = mapped_column(
        Numeric(10, 2), nullable=True  # NULL = usa el precio del plan sin descuento
    )
    notas: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    cliente: Mapped["Cliente"] = relationship("Cliente", back_populates="planes")
    plan: Mapped["Plan"] = relationship("Plan", back_populates="clientes_planes")
