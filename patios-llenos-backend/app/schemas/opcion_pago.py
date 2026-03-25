import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class OpcionPagoCreate(BaseModel):
    tipo_pago: str
    descripcion: Optional[str] = None
    datos_cuenta: Optional[str] = None
    dias_credito: Optional[int] = None


class OpcionPagoUpdate(BaseModel):
    tipo_pago: Optional[str] = None
    descripcion: Optional[str] = None
    datos_cuenta: Optional[str] = None
    dias_credito: Optional[int] = None
    activo: Optional[bool] = None


class OpcionPagoRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cliente_id: uuid.UUID
    tipo_pago: str
    descripcion: Optional[str] = None
    datos_cuenta: Optional[str] = None
    dias_credito: Optional[int] = None
    activo: bool
    created_at: datetime
    updated_at: datetime
