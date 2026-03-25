import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class ServicioCreate(BaseModel):
    codigo_interno: Optional[str] = None
    nombre: str
    descripcion: Optional[str] = None
    categoria: Optional[str] = None
    precio: float
    tiempo_estimado_minutos: Optional[int] = None


class ServicioUpdate(BaseModel):
    codigo_interno: Optional[str] = None
    nombre: Optional[str] = None
    descripcion: Optional[str] = None
    categoria: Optional[str] = None
    precio: Optional[float] = None
    tiempo_estimado_minutos: Optional[int] = None
    activo: Optional[bool] = None


class ServicioRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cliente_id: uuid.UUID
    codigo_interno: Optional[str] = None
    nombre: str
    descripcion: Optional[str] = None
    categoria: Optional[str] = None
    precio: float
    tiempo_estimado_minutos: Optional[int] = None
    activo: bool
    created_at: datetime
    updated_at: datetime


class ServicioImportResult(BaseModel):
    imported: int = 0
    updated: int = 0
    skipped: int = 0
    errors: list[dict] = []
