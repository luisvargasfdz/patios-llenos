import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict

from app.schemas.datos_fiscales import DatosFiscalesCreate, DatosFiscalesRead, DatosFiscalesUpdateInput
from app.schemas.config_facturacion import ConfigFacturacionCreate, ConfigFacturacionRead
from app.schemas.plan import PlanRead


class ClienteCreate(BaseModel):
    nombre_comercial: str
    notas: Optional[str] = None
    descripcion: Optional[str] = None
    diferenciador_unico: Optional[str] = None
    datos_fiscales: DatosFiscalesCreate
    config_facturacion: Optional[ConfigFacturacionCreate] = None


class ClienteDatosGeneralesUpdate(BaseModel):
    """Schema para PUT /datos-generales. Usa validación leniente de RFC
    (no re-valida formato, solo comprueba unicidad en el servicio)."""

    nombre_comercial: str
    notas: Optional[str] = None
    descripcion: Optional[str] = None
    diferenciador_unico: Optional[str] = None
    datos_fiscales: DatosFiscalesUpdateInput
    config_facturacion: Optional[ConfigFacturacionCreate] = None


class ClienteUpdate(BaseModel):
    nombre_comercial: Optional[str] = None
    notas: Optional[str] = None
    descripcion: Optional[str] = None
    diferenciador_unico: Optional[str] = None
    activo: Optional[bool] = None


class ClienteRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    nombre_comercial: str
    activo: bool
    notas: Optional[str] = None
    descripcion: Optional[str] = None
    diferenciador_unico: Optional[str] = None
    origen: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None


class ClienteReadFull(ClienteRead):
    datos_fiscales: Optional[DatosFiscalesRead] = None
    config_facturacion: Optional[ConfigFacturacionRead] = None
    plan_activo: Optional[PlanRead] = None

    @classmethod
    def model_validate(cls, obj, **kwargs):
        instance = super().model_validate(obj, **kwargs)
        if hasattr(obj, "planes"):
            plan_vigente = next(
                (cp.plan for cp in obj.planes if cp.estado == "activo"),
                None,
            )
            instance.plan_activo = PlanRead.model_validate(plan_vigente) if plan_vigente else None
        return instance
