import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, field_validator
from app.utils.validators import validar_rfc, validar_codigo_postal


class DatosFiscalesCreate(BaseModel):
    rfc: str
    razon_social: str
    regimen_fiscal: Optional[str] = None
    codigo_postal_fiscal: Optional[str] = None
    cedula_fiscal_url: Optional[str] = None
    curp: Optional[str] = None
    fecha_inicio_operaciones: Optional[str] = None
    estado_padron: Optional[str] = None
    domicilio_calle: Optional[str] = None
    domicilio_colonia: Optional[str] = None
    domicilio_municipio: Optional[str] = None
    domicilio_estado: Optional[str] = None

    @field_validator("rfc")
    @classmethod
    def validate_rfc(cls, v: str) -> str:
        return validar_rfc(v)

    @field_validator("codigo_postal_fiscal")
    @classmethod
    def validate_cp(cls, v: Optional[str]) -> Optional[str]:
        if v:
            return validar_codigo_postal(v)
        return v


class DatosFiscalesUpdateInput(BaseModel):
    """Schema leniente para el endpoint de edición. No re-valida formato de RFC
    (el RFC ya fue validado en la creación; la unicidad se comprueba en el servicio)."""

    rfc: str
    razon_social: str
    regimen_fiscal: Optional[str] = None
    codigo_postal_fiscal: Optional[str] = None
    cedula_fiscal_url: Optional[str] = None
    curp: Optional[str] = None
    fecha_inicio_operaciones: Optional[str] = None
    estado_padron: Optional[str] = None
    domicilio_calle: Optional[str] = None
    domicilio_colonia: Optional[str] = None
    domicilio_municipio: Optional[str] = None
    domicilio_estado: Optional[str] = None


class DatosFiscalesUpdate(BaseModel):
    rfc: Optional[str] = None
    razon_social: Optional[str] = None
    regimen_fiscal: Optional[str] = None
    codigo_postal_fiscal: Optional[str] = None
    cedula_fiscal_url: Optional[str] = None
    curp: Optional[str] = None
    fecha_inicio_operaciones: Optional[str] = None
    estado_padron: Optional[str] = None
    domicilio_calle: Optional[str] = None
    domicilio_colonia: Optional[str] = None
    domicilio_municipio: Optional[str] = None
    domicilio_estado: Optional[str] = None

    @field_validator("rfc")
    @classmethod
    def validate_rfc(cls, v: Optional[str]) -> Optional[str]:
        if v:
            return validar_rfc(v)
        return v


class DatosFiscalesRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cliente_id: uuid.UUID
    rfc: str
    razon_social: str
    regimen_fiscal: Optional[str] = None
    codigo_postal_fiscal: Optional[str] = None
    cedula_fiscal_url: Optional[str] = None
    curp: Optional[str] = None
    fecha_inicio_operaciones: Optional[str] = None
    estado_padron: Optional[str] = None
    domicilio_calle: Optional[str] = None
    domicilio_colonia: Optional[str] = None
    domicilio_municipio: Optional[str] = None
    domicilio_estado: Optional[str] = None
    created_at: datetime
    updated_at: datetime
