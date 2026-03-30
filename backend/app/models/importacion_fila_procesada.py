from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional, Any, TYPE_CHECKING

from sqlalchemy import String, Float, DateTime, ForeignKey, func
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.catalogo_file_bronze import CatalogoFileBronze
    from app.models.importacion_log import ImportacionLog
    from app.models.catalogo_llanta import CatalogoLlanta
    from app.models.usuario import Usuario


class ImportacionFilaProcesada(Base):
    """
    Silver layer — resultado normalizado de una fila raw.
    dato_limpio contiene los 4 campos canónicos: descripcion, medida, existencias, precio.
    """
    __tablename__ = "importacion_fila_procesada"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    importacion_fila_raw_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("catalogo_file_bronze.id", ondelete="CASCADE"),
        nullable=False, unique=True, index=True
    )
    importacion_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("importacion_log.id", ondelete="CASCADE"),
        nullable=False, index=True
    )
    cliente_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cliente.id", ondelete="CASCADE"),
        nullable=False, index=True
    )

    # Silver: los 4 campos limpios
    # {"descripcion": "Michelin Energy Saver 185/65R15",
    #  "medida": "185/65R15", "existencias": 10, "precio": 1200.0}
    dato_limpio: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)

    score_confianza: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    fuente: Mapped[str] = mapped_column(
        String(20), nullable=False, default="ia"
        # "regex" | "ia" | "humano"
    )
    campos_fallidos: Mapped[Optional[list[str]]] = mapped_column(
        JSONB, nullable=True  # ej: ["medida", "precio"]
    )

    estado: Mapped[str] = mapped_column(
        String(20), nullable=False, default="pendiente"
        # "pendiente" | "aprobado" | "corregido" | "descartado"
    )

    # FK al registro Gold que se creó (si el score fue suficiente)
    catalogo_llanta_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("catalogo_llanta.id", ondelete="SET NULL"),
        nullable=True
    )

    revisado_por: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("usuario.id", ondelete="SET NULL"),
        nullable=True
    )
    revisado_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    fila_raw: Mapped["CatalogoFileBronze"] = relationship(
        "CatalogoFileBronze", back_populates="fila_procesada"
    )
    catalogo_llanta: Mapped[Optional["CatalogoLlanta"]] = relationship(
        "CatalogoLlanta",
        foreign_keys="ImportacionFilaProcesada.catalogo_llanta_id",
    )
    revisor: Mapped[Optional["Usuario"]] = relationship("Usuario")
