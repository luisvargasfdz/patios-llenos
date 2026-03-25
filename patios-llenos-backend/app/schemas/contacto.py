import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, field_validator


TIPOS_CONTACTO = {"email", "telefono", "whatsapp", "otro"}


class ContactoCreate(BaseModel):
    tipo: str
    valor: str
    descripcion: Optional[str] = None
    es_principal: bool = False

    @field_validator("tipo")
    @classmethod
    def validar_tipo(cls, v: str) -> str:
        if v not in TIPOS_CONTACTO:
            raise ValueError(f"Tipo inválido. Opciones: {', '.join(TIPOS_CONTACTO)}")
        return v


class ContactoUpdate(BaseModel):
    tipo: Optional[str] = None
    valor: Optional[str] = None
    descripcion: Optional[str] = None
    es_principal: Optional[bool] = None
    activo: Optional[bool] = None


class ContactoRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cliente_id: Optional[uuid.UUID] = None
    agente_id: Optional[uuid.UUID] = None
    tipo: str
    valor: str
    descripcion: Optional[str] = None
    es_principal: bool
    activo: bool
    created_at: datetime
    updated_at: datetime
