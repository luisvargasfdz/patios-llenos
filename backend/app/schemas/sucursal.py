import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, field_validator

from app.schemas.horario_atencion import HorarioAtencionCreate, HorarioAtencionRead
from app.utils.validators import validar_codigo_postal


class SucursalCreate(BaseModel):
    nombre_sucursal: str
    es_matriz: bool = False
    notas: Optional[str] = None
    # Dirección
    calle: Optional[str] = None
    numero_exterior: Optional[str] = None
    numero_interior: Optional[str] = None
    colonia: Optional[str] = None
    codigo_postal: Optional[str] = None
    ciudad: Optional[str] = None
    estado: Optional[str] = None
    referencias: Optional[str] = None
    latitud: Optional[float] = None
    longitud: Optional[float] = None
    horarios: list[HorarioAtencionCreate] = []

    @field_validator("codigo_postal")
    @classmethod
    def validate_cp(cls, v: Optional[str]) -> Optional[str]:
        if v:
            return validar_codigo_postal(v)
        return v


class SucursalUpdate(BaseModel):
    nombre_sucursal: Optional[str] = None
    es_matriz: Optional[bool] = None
    activo: Optional[bool] = None
    notas: Optional[str] = None
    # Dirección
    calle: Optional[str] = None
    numero_exterior: Optional[str] = None
    numero_interior: Optional[str] = None
    colonia: Optional[str] = None
    codigo_postal: Optional[str] = None
    ciudad: Optional[str] = None
    estado: Optional[str] = None
    referencias: Optional[str] = None
    latitud: Optional[float] = None
    longitud: Optional[float] = None

    @field_validator("codigo_postal")
    @classmethod
    def validate_cp(cls, v: Optional[str]) -> Optional[str]:
        if v:
            return validar_codigo_postal(v)
        return v


class SucursalRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cliente_id: uuid.UUID
    nombre_sucursal: str
    es_matriz: bool
    activo: bool
    notas: Optional[str] = None
    calle: Optional[str] = None
    numero_exterior: Optional[str] = None
    numero_interior: Optional[str] = None
    colonia: Optional[str] = None
    codigo_postal: Optional[str] = None
    ciudad: Optional[str] = None
    estado: Optional[str] = None
    referencias: Optional[str] = None
    latitud: Optional[float] = None
    longitud: Optional[float] = None
    created_at: datetime
    updated_at: datetime


class SucursalReadFull(SucursalRead):
    horarios: list[HorarioAtencionRead] = []
