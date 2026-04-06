import uuid
from datetime import datetime, time
from typing import Optional
from pydantic import BaseModel, ConfigDict, field_validator


class HorarioAtencionCreate(BaseModel):
    dia_semana: int
    hora_apertura: Optional[time] = None
    hora_cierre: Optional[time] = None
    hora_inicio_descanso: Optional[time] = None
    hora_fin_descanso: Optional[time] = None
    cerrado: bool = False
    es_dia_festivo: bool = False
    notas: Optional[str] = None

    @field_validator("dia_semana")
    @classmethod
    def validar_dia(cls, v: int) -> int:
        if not (1 <= v <= 7):
            raise ValueError("dia_semana debe estar entre 1 (Lunes) y 7 (Domingo)")
        return v


class HorarioAtencionUpdate(HorarioAtencionCreate):
    dia_semana: Optional[int] = None


class HorarioAtencionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    sucursal_id: uuid.UUID
    dia_semana: int
    hora_apertura: Optional[time] = None
    hora_cierre: Optional[time] = None
    hora_inicio_descanso: Optional[time] = None
    hora_fin_descanso: Optional[time] = None
    cerrado: bool
    es_dia_festivo: bool
    notas: Optional[str] = None
    created_at: datetime
    updated_at: datetime
