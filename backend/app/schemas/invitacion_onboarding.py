import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class InvitacionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    token: uuid.UUID
    creado_por: uuid.UUID
    creado_at: datetime
    expira_at: datetime
    status: str
    cliente_id: Optional[uuid.UUID] = None
