from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Optional, TYPE_CHECKING

from sqlalchemy import DateTime, Integer, ForeignKey, func, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.catalogo_file_silver import CatalogoFileSilver
    from app.models.importacion_log import ImportacionLog


class CatalogoFileGold(Base):
    """
    Gold layer — 1 registro por importación, solo filas con score >= 0.8.
    Este es el dato que consume el bot de WhatsApp.

    dato_gold estructura:
    {
      "registros": [
        {
          "descripcion": "LLANTA 195/55R15 85V AGATE AG-266",
          "medida": "195/55R15",
          "existencias": 11,
          "precios": {"contado": 1176.16},
          "hoja": "Hoja1"
        },
        ...
      ]
    }
    """
    __tablename__ = "catalogo_file_gold"
    __table_args__ = (
        UniqueConstraint("importacion_id", name="uq_gold_importacion"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    silver_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("catalogo_file_silver.id", ondelete="SET NULL"),
        nullable=True, index=True
    )
    importacion_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("importacion_log.id", ondelete="SET NULL"),
        nullable=False, index=True
    )
    cliente_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cliente.id", ondelete="CASCADE"),
        nullable=False, index=True
    )

    dato_gold: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    total_registros: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=True
    )

    silver: Mapped[Optional["CatalogoFileSilver"]] = relationship(
        "CatalogoFileSilver", back_populates="gold"
    )
    importacion: Mapped["ImportacionLog"] = relationship(
        "ImportacionLog", back_populates="gold"
    )
