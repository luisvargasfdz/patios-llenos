from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional, TYPE_CHECKING

from sqlalchemy import String, Boolean, DateTime, CheckConstraint, ForeignKey, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.cliente import Cliente
    from app.models.agente import Agente


class Contacto(Base):
    __tablename__ = "contacto"
    __table_args__ = (
        CheckConstraint(
            "(cliente_id IS NOT NULL AND agente_id IS NULL) OR "
            "(cliente_id IS NULL AND agente_id IS NOT NULL)",
            name="ck_contacto_owner",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    cliente_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cliente.id", ondelete="CASCADE"), nullable=True, index=True
    )
    agente_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("agente.id", ondelete="CASCADE"), nullable=True, index=True
    )
    tipo: Mapped[str] = mapped_column(String(50), nullable=False)   # email | telefono | whatsapp | otro
    valor: Mapped[str] = mapped_column(String(200), nullable=False)
    descripcion: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    es_principal: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    activo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    cliente: Mapped[Optional["Cliente"]] = relationship(
        "Cliente",
        primaryjoin="and_(Contacto.cliente_id == Cliente.id)",
        back_populates="contactos",
    )
    agente: Mapped[Optional["Agente"]] = relationship(
        "Agente",
        primaryjoin="and_(Contacto.agente_id == Agente.id)",
        back_populates="contactos",
    )
