import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class CostoAdicionalCreate(BaseModel):
    concepto: str
    descripcion: Optional[str] = None
    monto: float
    es_porcentaje: bool = False
    aplica_a: Optional[str] = None


class CostoAdicionalUpdate(BaseModel):
    concepto: Optional[str] = None
    descripcion: Optional[str] = None
    monto: Optional[float] = None
    es_porcentaje: Optional[bool] = None
    aplica_a: Optional[str] = None
    activo: Optional[bool] = None


class CostoAdicionalRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cliente_id: uuid.UUID
    concepto: str
    descripcion: Optional[str] = None
    monto: float
    es_porcentaje: bool
    aplica_a: Optional[str] = None
    activo: bool
    created_at: datetime
    updated_at: datetime
