from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional, TYPE_CHECKING

from sqlalchemy import String, Boolean, DateTime, Text, ForeignKey, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.usuario import Usuario
    from app.models.datos_fiscales import DatosFiscales
    from app.models.config_facturacion import ConfigFacturacion
    from app.models.sucursal import Sucursal
    from app.models.agente import Agente
    from app.models.contacto import Contacto
    from app.models.opcion_pago import OpcionPago
    from app.models.promocion import Promocion
    from app.models.costo_adicional import CostoAdicional
    from app.models.documento import Documento
    from app.models.catalogo_llanta import CatalogoLlanta
    from app.models.servicio import Servicio
    from app.models.cliente_plan import ClientePlan
    from app.models.cliente_schema import ClienteSchema


class Cliente(Base):
    __tablename__ = "cliente"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    nombre_comercial: Mapped[str] = mapped_column(String(200), nullable=False, index=True)
    activo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    notas: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    descripcion: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    diferenciador_unico: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    origen: Mapped[Optional[str]] = mapped_column(String(50), nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )
    created_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("usuario.id", ondelete="SET NULL"), nullable=True
    )
    updated_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("usuario.id", ondelete="SET NULL"), nullable=True
    )

    # Relaciones con usuario
    creado_por: Mapped[Optional["Usuario"]] = relationship(
        "Usuario", foreign_keys=[created_by], back_populates="clientes_creados"
    )
    actualizado_por: Mapped[Optional["Usuario"]] = relationship(
        "Usuario", foreign_keys=[updated_by], back_populates="clientes_actualizados"
    )

    # Relaciones 1:1
    datos_fiscales: Mapped[Optional["DatosFiscales"]] = relationship(
        "DatosFiscales", back_populates="cliente", uselist=False, cascade="all, delete-orphan"
    )
    config_facturacion: Mapped[Optional["ConfigFacturacion"]] = relationship(
        "ConfigFacturacion", back_populates="cliente", uselist=False, cascade="all, delete-orphan"
    )

    # Relaciones 1:N
    sucursales: Mapped[list["Sucursal"]] = relationship(
        "Sucursal", back_populates="cliente", cascade="all, delete-orphan"
    )
    agentes: Mapped[list["Agente"]] = relationship(
        "Agente", back_populates="cliente", cascade="all, delete-orphan"
    )
    contactos: Mapped[list["Contacto"]] = relationship(
        "Contacto",
        primaryjoin="and_(Contacto.cliente_id == Cliente.id)",
        back_populates="cliente",
        cascade="all, delete-orphan",
    )
    opciones_pago: Mapped[list["OpcionPago"]] = relationship(
        "OpcionPago", back_populates="cliente", cascade="all, delete-orphan"
    )
    promociones: Mapped[list["Promocion"]] = relationship(
        "Promocion", back_populates="cliente", cascade="all, delete-orphan"
    )
    costos_adicionales: Mapped[list["CostoAdicional"]] = relationship(
        "CostoAdicional", back_populates="cliente", cascade="all, delete-orphan"
    )
    documentos: Mapped[list["Documento"]] = relationship(
        "Documento", back_populates="cliente", cascade="all, delete-orphan"
    )
    catalogo_llantas: Mapped[list["CatalogoLlanta"]] = relationship(
        "CatalogoLlanta", back_populates="cliente", cascade="all, delete-orphan"
    )
    servicios: Mapped[list["Servicio"]] = relationship(
        "Servicio", back_populates="cliente", cascade="all, delete-orphan"
    )
    planes: Mapped[list["ClientePlan"]] = relationship(
        "ClientePlan", back_populates="cliente", cascade="all, delete-orphan"
    )
    schema_llantas: Mapped[Optional["ClienteSchema"]] = relationship(
        "ClienteSchema", back_populates="cliente", uselist=False, cascade="all, delete-orphan"
    )
