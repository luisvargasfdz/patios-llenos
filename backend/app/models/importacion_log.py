from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional, TYPE_CHECKING

from sqlalchemy import String, Integer, DateTime, Numeric, ForeignKey, func, Text
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.cliente import Cliente
    from app.models.usuario import Usuario
    from app.models.catalogo_file_bronze import CatalogoFileBronze
    from app.models.catalogo_file_silver import CatalogoFileSilver
    from app.models.catalogo_file_gold import CatalogoFileGold


class ImportacionLog(Base):
    __tablename__ = "importacion_log"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    cliente_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cliente.id", ondelete="CASCADE"),
        nullable=False, index=True
    )
    tipo: Mapped[str] = mapped_column(
        String(20), nullable=False  # "llantas" | "servicios"
    )
    nombre_archivo: Mapped[str] = mapped_column(String(255), nullable=False)
    estado: Mapped[str] = mapped_column(
        String(20), nullable=False, default="procesando"
        # "procesando" | "completado" | "error"
    )
    total_filas: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    procesadas: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    pendientes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    descartadas: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    tokens_input: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    tokens_output: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    costo_usd: Mapped[Optional[float]] = mapped_column(Numeric(10, 6), nullable=True)
    modelo_ia_usado: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    error_detalle: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    schema_detectado: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    # estado: "procesando" | "completado" | "error" | "schema_pendiente"
    creado_por: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("usuario.id", ondelete="SET NULL"),
        nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    cliente: Mapped["Cliente"] = relationship("Cliente")
    creador: Mapped[Optional["Usuario"]] = relationship("Usuario")
    bronze: Mapped[Optional["CatalogoFileBronze"]] = relationship(
        "CatalogoFileBronze", back_populates="importacion", uselist=False
    )
    silver: Mapped[Optional["CatalogoFileSilver"]] = relationship(
        "CatalogoFileSilver", back_populates="importacion", uselist=False
    )
    gold: Mapped[Optional["CatalogoFileGold"]] = relationship(
        "CatalogoFileGold", back_populates="importacion", uselist=False
    )
