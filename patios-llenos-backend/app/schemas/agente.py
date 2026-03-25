import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, ConfigDict, field_validator
from app.utils.validators import validar_telefono


class AgenteCreate(BaseModel):
    nombre: str
    telefono: Optional[str] = None
    email: Optional[EmailStr] = None
    puesto: Optional[str] = None
    notas: Optional[str] = None
    sucursal_ids: list[uuid.UUID] = []

    @field_validator("telefono")
    @classmethod
    def validate_tel(cls, v: Optional[str]) -> Optional[str]:
        if v:
            return validar_telefono(v)
        return v


class AgenteUpdate(BaseModel):
    nombre: Optional[str] = None
    telefono: Optional[str] = None
    email: Optional[EmailStr] = None
    puesto: Optional[str] = None
    activo: Optional[bool] = None
    notas: Optional[str] = None

    @field_validator("telefono")
    @classmethod
    def validate_tel(cls, v: Optional[str]) -> Optional[str]:
        if v:
            return validar_telefono(v)
        return v


class AgenteRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cliente_id: uuid.UUID
    nombre: str
    telefono: Optional[str] = None
    email: Optional[str] = None
    puesto: Optional[str] = None
    activo: bool
    notas: Optional[str] = None
    created_at: datetime
    updated_at: datetime
