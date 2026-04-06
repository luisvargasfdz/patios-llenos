from __future__ import annotations

import uuid
from datetime import datetime, time
from typing import Optional, TYPE_CHECKING

from sqlalchemy import Boolean, SmallInteger, Time, DateTime, String, ForeignKey, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.sucursal import Sucursal


class HorarioAtencion(Base):
    __tablename__ = "horario_atencion"
    __table_args__ = (
        UniqueConstraint("sucursal_id", "dia_semana", "es_dia_festivo", name="uq_horario_sucursal_dia"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    sucursal_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("sucursal.id", ondelete="CASCADE"), nullable=False, index=True
    )
    dia_semana: Mapped[int] = mapped_column(SmallInteger, nullable=False)  # 1=Lunes … 7=Domingo
    hora_apertura: Mapped[Optional[time]] = mapped_column(Time, nullable=True)
    hora_cierre: Mapped[Optional[time]] = mapped_column(Time, nullable=True)
    hora_inicio_descanso: Mapped[Optional[time]] = mapped_column(Time, nullable=True)
    hora_fin_descanso: Mapped[Optional[time]] = mapped_column(Time, nullable=True)
    cerrado: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    es_dia_festivo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notas: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    sucursal: Mapped["Sucursal"] = relationship("Sucursal", back_populates="horarios")
