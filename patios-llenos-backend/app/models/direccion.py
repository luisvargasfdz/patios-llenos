from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional, TYPE_CHECKING

from sqlalchemy import String, DateTime, Numeric, ForeignKey, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.sucursal import Sucursal


class Direccion(Base):
    __tablename__ = "direccion"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    sucursal_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("sucursal.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    calle: Mapped[str] = mapped_column(String(200), nullable=False)
    numero_exterior: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    numero_interior: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    colonia: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    codigo_postal: Mapped[Optional[str]] = mapped_column(String(5), nullable=True)
    ciudad: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    estado: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    referencias: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    latitud: Mapped[Optional[float]] = mapped_column(Numeric(10, 8), nullable=True)
    longitud: Mapped[Optional[float]] = mapped_column(Numeric(11, 8), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    sucursal: Mapped["Sucursal"] = relationship("Sucursal", back_populates="direccion")
