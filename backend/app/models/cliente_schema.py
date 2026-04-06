from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Optional, TYPE_CHECKING

from sqlalchemy import String, Integer, DateTime, Text, ForeignKey, func
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.cliente import Cliente
    from app.models.usuario import Usuario


class ClienteSchema(Base):
    __tablename__ = "cliente_schema"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    cliente_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cliente.id", ondelete="CASCADE"),
        nullable=False, unique=True, index=True
    )

    # Campos del FileSchema
    header_row: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    col_descripcion: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    col_medida: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    col_existencias: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    col_precio: Mapped[Optional[Any]] = mapped_column(JSONB, nullable=True)  # str | list[str]
    sheets_type: Mapped[str] = mapped_column(String(20), nullable=False, default="unica")
    notas: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    confirmado_por: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("usuario.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    cliente: Mapped["Cliente"] = relationship("Cliente", back_populates="schema_llantas")
    confirmador: Mapped[Optional["Usuario"]] = relationship("Usuario")
