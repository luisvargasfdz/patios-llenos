import uuid
from datetime import date, datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, field_validator


class PromocionCreate(BaseModel):
    nombre: str
    descripcion: Optional[str] = None
    tipo_descuento: Optional[str] = None
    valor_descuento: Optional[float] = None
    fecha_inicio: Optional[date] = None
    fecha_fin: Optional[date] = None
    condiciones: Optional[str] = None

    @field_validator("tipo_descuento")
    @classmethod
    def validar_tipo(cls, v: Optional[str]) -> Optional[str]:
        if v and v not in {"porcentaje", "monto_fijo"}:
            raise ValueError("tipo_descuento debe ser 'porcentaje' o 'monto_fijo'")
        return v


class PromocionUpdate(BaseModel):
    nombre: Optional[str] = None
    descripcion: Optional[str] = None
    tipo_descuento: Optional[str] = None
    valor_descuento: Optional[float] = None
    fecha_inicio: Optional[date] = None
    fecha_fin: Optional[date] = None
    condiciones: Optional[str] = None
    activo: Optional[bool] = None


class PromocionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cliente_id: uuid.UUID
    nombre: str
    descripcion: Optional[str] = None
    tipo_descuento: Optional[str] = None
    valor_descuento: Optional[float] = None
    fecha_inicio: Optional[date] = None
    fecha_fin: Optional[date] = None
    condiciones: Optional[str] = None
    activo: bool
    created_at: datetime
    updated_at: datetime
