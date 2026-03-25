import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class CatalogoLlantaCreate(BaseModel):
    codigo_interno: Optional[str] = None
    codigo_barras: Optional[str] = None
    marca: str
    modelo: Optional[str] = None
    medida: str
    tipo: Optional[str] = None
    precio_compra: Optional[float] = None
    precio_venta: float
    existencia: int = 0
    existencia_minima: int = 0
    ubicacion_almacen: Optional[str] = None


class CatalogoLlantaUpdate(BaseModel):
    codigo_interno: Optional[str] = None
    codigo_barras: Optional[str] = None
    marca: Optional[str] = None
    modelo: Optional[str] = None
    medida: Optional[str] = None
    tipo: Optional[str] = None
    precio_compra: Optional[float] = None
    precio_venta: Optional[float] = None
    existencia: Optional[int] = None
    existencia_minima: Optional[int] = None
    ubicacion_almacen: Optional[str] = None
    activo: Optional[bool] = None


class CatalogoLlantaRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cliente_id: uuid.UUID
    codigo_interno: Optional[str] = None
    codigo_barras: Optional[str] = None
    marca: str
    modelo: Optional[str] = None
    medida: str
    tipo: Optional[str] = None
    precio_compra: Optional[float] = None
    precio_venta: float
    existencia: int
    existencia_minima: int
    ubicacion_almacen: Optional[str] = None
    activo: bool
    created_at: datetime
    updated_at: datetime


class CatalogImportResult(BaseModel):
    imported: int = 0
    updated: int = 0
    skipped: int = 0
    errors: list[dict] = []
