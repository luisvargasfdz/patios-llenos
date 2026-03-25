import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, field_validator
from app.utils.validators import validar_codigo_postal


class DireccionCreate(BaseModel):
    calle: str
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


class DireccionUpdate(DireccionCreate):
    calle: Optional[str] = None


class DireccionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    sucursal_id: uuid.UUID
    calle: str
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
