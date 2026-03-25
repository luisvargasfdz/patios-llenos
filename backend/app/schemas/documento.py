import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class DocumentoRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cliente_id: uuid.UUID
    tipo_documento: str
    nombre_archivo: str
    url_archivo: str
    mime_type: Optional[str] = None
    tamanio_bytes: Optional[int] = None
    fecha_carga: datetime
    activo: bool
    created_at: datetime
    updated_at: datetime
