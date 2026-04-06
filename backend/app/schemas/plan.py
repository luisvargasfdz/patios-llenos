import uuid
from datetime import date, datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class PlanCreate(BaseModel):
    nombre: str
    descripcion: Optional[str] = None
    precio: float
    activo: bool = True


class PlanUpdate(BaseModel):
    nombre: Optional[str] = None
    descripcion: Optional[str] = None
    precio: Optional[float] = None
    activo: Optional[bool] = None


class PlanRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    nombre: str
    descripcion: Optional[str] = None
    precio: float
    activo: bool
    created_at: datetime
    updated_at: datetime


# ── ClientePlan ───────────────────────────────────────────────────────────────

class ClientePlanCreate(BaseModel):
    plan_id: uuid.UUID
    fecha_inicio: date
    fecha_fin: Optional[date] = None
    estado: str = "activo"
    precio_acordado: Optional[float] = None
    notas: Optional[str] = None


class ClientePlanUpdate(BaseModel):
    fecha_inicio: Optional[date] = None
    fecha_fin: Optional[date] = None
    estado: Optional[str] = None
    precio_acordado: Optional[float] = None
    notas: Optional[str] = None


class ClientePlanRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cliente_id: uuid.UUID
    plan_id: uuid.UUID
    plan: PlanRead
    fecha_inicio: date
    fecha_fin: Optional[date] = None
    estado: str
    precio_acordado: Optional[float] = None
    notas: Optional[str] = None
    created_at: datetime
    updated_at: datetime
