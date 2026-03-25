from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Optional, TYPE_CHECKING

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.agente import Agente
    from app.models.sucursal import Sucursal


class AgenteSucursal(Base):
    __tablename__ = "agente_sucursal"
    __table_args__ = (
        UniqueConstraint("agente_id", "sucursal_id", name="uq_agente_sucursal"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    agente_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("agente.id", ondelete="CASCADE"), nullable=False, index=True
    )
    sucursal_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("sucursal.id", ondelete="CASCADE"), nullable=False, index=True
    )
    fecha_asignacion: Mapped[Optional[date]] = mapped_column(Date, default=date.today, nullable=True)
    activo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    agente: Mapped["Agente"] = relationship("Agente", back_populates="asignaciones")
    sucursal: Mapped["Sucursal"] = relationship("Sucursal", back_populates="asignaciones")
