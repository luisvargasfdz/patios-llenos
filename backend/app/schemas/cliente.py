import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict

from app.schemas.datos_fiscales import DatosFiscalesCreate, DatosFiscalesRead
from app.schemas.config_facturacion import ConfigFacturacionCreate, ConfigFacturacionRead


class ClienteCreate(BaseModel):
    nombre_comercial: str
    notas: Optional[str] = None
    datos_fiscales: DatosFiscalesCreate
    config_facturacion: Optional[ConfigFacturacionCreate] = None


class ClienteUpdate(BaseModel):
    nombre_comercial: Optional[str] = None
    notas: Optional[str] = None
    activo: Optional[bool] = None


class ClienteRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    nombre_comercial: str
    activo: bool
    notas: Optional[str] = None
    origen: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None


class ClienteReadFull(ClienteRead):
    datos_fiscales: Optional[DatosFiscalesRead] = None
    config_facturacion: Optional[ConfigFacturacionRead] = None
