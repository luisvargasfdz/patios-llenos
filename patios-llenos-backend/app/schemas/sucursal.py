import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict

from app.schemas.direccion import DireccionCreate, DireccionRead
from app.schemas.horario_atencion import HorarioAtencionCreate, HorarioAtencionRead


class SucursalCreate(BaseModel):
    nombre_sucursal: str
    es_matriz: bool = False
    notas: Optional[str] = None
    direccion: Optional[DireccionCreate] = None
    horarios: list[HorarioAtencionCreate] = []


class SucursalUpdate(BaseModel):
    nombre_sucursal: Optional[str] = None
    es_matriz: Optional[bool] = None
    activo: Optional[bool] = None
    notas: Optional[str] = None


class SucursalRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cliente_id: uuid.UUID
    nombre_sucursal: str
    es_matriz: bool
    activo: bool
    notas: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class SucursalReadFull(SucursalRead):
    direccion: Optional[DireccionRead] = None
    horarios: list[HorarioAtencionRead] = []
