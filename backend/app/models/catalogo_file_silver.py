from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Optional, TYPE_CHECKING

from sqlalchemy import DateTime, Float, Integer, String, ForeignKey, func
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.catalogo_file_bronze import CatalogoFileBronze
    from app.models.importacion_log import ImportacionLog
    from app.models.usuario import Usuario
    from app.models.catalogo_file_gold import CatalogoFileGold


class CatalogoFileSilver(Base):
    """
    Silver layer — 1 registro por archivo importado.
    Contiene TODAS las filas normalizadas por IA + estadísticas.

    dato_limpio estructura:
    {
      "registros": [
        {
          "descripcion": "LLANTA 195/55R15 85V AGATE AG-266",
          "medida": "195/55R15",
          "existencias": 11,
          "precios": {"contado": 1176.16},
          "score": 1.0,
          "campos_fallidos": [],
          "hoja": "Hoja1"
        },
        ...
      ],
      "metadata": {
        "schema_detectado": {
          "header_row": 1,
          "col_descripcion": "Producto",
          "col_medida": null,
          "col_existencias": "Existencia",
          "col_precio": ["CONTADO", "6MSI"],
          "sheets_type": "sucursales",
          "notas": "..."
        },
        "hojas_procesadas": ["Hoja1", "Hoja2"]
      }
    }
    """
    __tablename__ = "catalogo_file_silver"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    bronze_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("catalogo_file_bronze.id", ondelete="CASCADE"),
        nullable=False, unique=True
    )
    importacion_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("importacion_log.id", ondelete="CASCADE"),
        nullable=False, index=True
    )
    cliente_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cliente.id", ondelete="CASCADE"),
        nullable=False, index=True
    )

    dato_limpio: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)

    total_registros: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    registros_validos: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    registros_descartados: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    score_promedio: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)

    fuente: Mapped[str] = mapped_column(String(20), nullable=False, default="ia")
    estado: Mapped[str] = mapped_column(String(20), nullable=False, default="pendiente")
    campos_fallidos: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB, nullable=True)

    revisado_por: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("usuario.id", ondelete="SET NULL"), nullable=True
    )
    revisado_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    bronze: Mapped["CatalogoFileBronze"] = relationship(
        "CatalogoFileBronze", back_populates="silver"
    )
    importacion: Mapped["ImportacionLog"] = relationship(
        "ImportacionLog", back_populates="silver"
    )
    revisor: Mapped[Optional["Usuario"]] = relationship("Usuario")
    gold: Mapped[Optional["CatalogoFileGold"]] = relationship(
        "CatalogoFileGold", back_populates="silver", uselist=False
    )
