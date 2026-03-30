from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Optional, TYPE_CHECKING

from sqlalchemy import DateTime, Integer, String, ForeignKey, func
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.importacion_log import ImportacionLog
    from app.models.catalogo_file_silver import CatalogoFileSilver


class CatalogoFileBronze(Base):
    """
    Bronze layer — 1 registro por archivo importado.
    Guarda TODAS las filas del archivo en un solo JSONB.
    Intocable: nunca se modifica después de creado.

    dato_raw estructura:
      {"hojas": {"Hoja1": [{col1: val, ...}, ...], "Hoja2": [...]}}
    O si es CSV/hoja única:
      {"filas": [{col1: val, ...}, ...]}
    """
    __tablename__ = "catalogo_file_bronze"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    importacion_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("importacion_log.id", ondelete="CASCADE"),
        nullable=False, index=True
    )
    cliente_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cliente.id", ondelete="CASCADE"),
        nullable=False, index=True
    )
    hoja_nombre: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    total_filas: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    dato_raw: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    importacion: Mapped["ImportacionLog"] = relationship(
        "ImportacionLog", back_populates="bronze"
    )
    silver: Mapped[Optional["CatalogoFileSilver"]] = relationship(
        "CatalogoFileSilver", back_populates="bronze", uselist=False
    )
