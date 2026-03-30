from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Optional, TYPE_CHECKING

from sqlalchemy import String, Text, DateTime, ForeignKey, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.cliente import Cliente
    from app.models.importacion_log import ImportacionLog
    from app.models.importacion_fila_procesada import ImportacionFilaProcesada


class ImportacionFilaGold(Base):
    """
    Gold layer — dato final limpio listo para consumo del bot.
    Un registro por producto único por cliente (upsert por cliente_id + medida + descripcion).
    Cuando se reimporta el mismo archivo, se actualiza precio/existencias sin duplicar.
    """
    __tablename__ = "importacion_fila_gold"
    __table_args__ = (
        UniqueConstraint(
            "cliente_id", "medida", "descripcion",
            name="uq_gold_cliente_medida_descripcion",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    cliente_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cliente.id", ondelete="CASCADE"),
        nullable=False, index=True
    )
    importacion_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("importacion_log.id", ondelete="SET NULL"),
        nullable=False, index=True
    )
    importacion_fila_procesada_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("importacion_fila_procesada.id", ondelete="SET NULL"),
        nullable=True, index=True
    )

    # Campos desnormalizados para el unique constraint (ON CONFLICT los necesita en columnas reales)
    medida: Mapped[str] = mapped_column(String(50), nullable=False)
    descripcion: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # El JSON canónico: {descripcion, medida, existencias, precio}
    dato_gold: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), server_default=func.now(),
        onupdate=func.now(), nullable=True
    )
