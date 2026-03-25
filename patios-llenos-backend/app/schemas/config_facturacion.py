import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, ConfigDict, field_validator


class ConfigFacturacionCreate(BaseModel):
    concepto_facturacion: Optional[str] = None
    email_facturacion: Optional[EmailStr] = None
    metodo_pago_sat: Optional[str] = None
    forma_pago_sat: Optional[str] = None
    uso_cfdi: Optional[str] = None
    facturacion_programada: bool = False
    frecuencia_facturacion: Optional[str] = None
    dia_facturacion: Optional[int] = None
    dias_credito: int = 0

    @field_validator("frecuencia_facturacion")
    @classmethod
    def validar_frecuencia(cls, v: Optional[str]) -> Optional[str]:
        if v and v not in {"semanal", "quincenal", "mensual"}:
            raise ValueError("Frecuencia inválida. Opciones: semanal, quincenal, mensual")
        return v

    @field_validator("dia_facturacion")
    @classmethod
    def validar_dia(cls, v: Optional[int]) -> Optional[int]:
        if v is not None and not (1 <= v <= 31):
            raise ValueError("El día de facturación debe estar entre 1 y 31")
        return v


class ConfigFacturacionUpdate(ConfigFacturacionCreate):
    pass


class ConfigFacturacionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cliente_id: uuid.UUID
    concepto_facturacion: Optional[str] = None
    email_facturacion: Optional[str] = None
    metodo_pago_sat: Optional[str] = None
    forma_pago_sat: Optional[str] = None
    uso_cfdi: Optional[str] = None
    facturacion_programada: bool
    frecuencia_facturacion: Optional[str] = None
    dia_facturacion: Optional[int] = None
    dias_credito: int
    created_at: datetime
    updated_at: datetime
