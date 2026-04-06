import uuid
from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel


# ── ImportacionLog ────────────────────────────────────────────────────────────

class ImportacionLogRead(BaseModel):
    id: uuid.UUID
    cliente_id: uuid.UUID
    tipo: str
    nombre_archivo: str
    estado: str
    total_filas: int
    procesadas: int
    pendientes: int
    descartadas: int
    tokens_input: int
    tokens_output: int
    costo_usd: Optional[float]
    modelo_ia_usado: Optional[str]
    error_detalle: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}


# ── CatalogoFileBronze ────────────────────────────────────────────────────────

class CatalogoFileBronzeRead(BaseModel):
    id: uuid.UUID
    importacion_id: uuid.UUID
    cliente_id: uuid.UUID
    hoja_nombre: Optional[str]
    total_filas: int
    dato_raw: dict[str, Any]
    created_at: datetime

    model_config = {"from_attributes": True}


# ── CatalogoFileSilver ────────────────────────────────────────────────────────

class CatalogoFileSilverRead(BaseModel):
    id: uuid.UUID
    bronze_id: uuid.UUID
    importacion_id: uuid.UUID
    cliente_id: uuid.UUID
    nombre_archivo: Optional[str] = None  # populated from ImportacionLog
    total_registros: int
    registros_validos: int
    registros_descartados: int
    score_promedio: float
    fuente: str
    estado: str
    campos_fallidos: Optional[Any]
    revisado_por: Optional[uuid.UUID]
    revisado_at: Optional[datetime]
    created_at: datetime

    model_config = {"from_attributes": True}


class CatalogoFileSilverDetalle(CatalogoFileSilverRead):
    """Silver con dato_limpio completo (para pantalla de revisión)."""
    dato_limpio: dict[str, Any]


# ── Requests de revisión humana ───────────────────────────────────────────────

class AprobarImportacionRequest(BaseModel):
    """Aprueba la importación Silver tal cual."""
    pass


class CorregirImportacionRequest(BaseModel):
    """Reemplaza los registros Gold con una lista corregida manualmente."""
    registros: list[dict[str, Any]]


# ── CatalogoFileGold ──────────────────────────────────────────────────────────

class CatalogoFileGoldRead(BaseModel):
    id: uuid.UUID
    silver_id: Optional[uuid.UUID]
    importacion_id: uuid.UUID
    cliente_id: uuid.UUID
    dato_gold: dict[str, Any]
    total_registros: int
    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


# ── Respuestas de importación ─────────────────────────────────────────────────

class ImportacionIniciadaResponse(BaseModel):
    importacion_id: uuid.UUID
    mensaje: str = "Archivo recibido. Procesando en segundo plano."
    total_filas_estimadas: int = 0


class BronzeDataResponse(BaseModel):
    importacion_id: uuid.UUID
    nombre_archivo: str
    total_filas: int
    columnas: list[str]
    filas: list[Any]


# ── Aliases de compatibilidad (usados en el router) ──────────────────────────

# Los endpoints de revisión fila-por-fila fueron rediseñados a nivel de importación.
# Estos aliases evitan renombrar referencias dispersas.
DatoLimpio = dict  # type: ignore[assignment]

class AprobarFilaRequest(BaseModel):
    pass

class CorregirFilaRequest(BaseModel):
    descripcion: Optional[str] = None
    medida: Optional[str] = None
    existencias: Optional[int] = None
    precio: Optional[float] = None

# Alias para router legacy
ImportacionFilaProcesadaRead = CatalogoFileSilverRead
ImportacionFilaGoldRead = CatalogoFileGoldRead


# ── v3: Schema por cliente ────────────────────────────────────────────────────

class FileSchemaPayload(BaseModel):
    """Representación editable del FileSchema para request/response HTTP."""
    header_row: int = 0
    col_descripcion: Optional[str] = None
    col_medida: Optional[str] = None
    col_existencias: Optional[str] = None
    col_precio: Optional[Any] = None        # str | list[str] | None
    sheets_type: str = "unica"
    notas: Optional[str] = None

    model_config = {"from_attributes": True}


class ClienteSchemaRead(FileSchemaPayload):
    """Schema guardado del cliente — incluye metadatos de auditoría."""
    id: uuid.UUID
    cliente_id: uuid.UUID
    confirmado_por: Optional[uuid.UUID] = None
    created_at: datetime
    updated_at: datetime


class ImportarLlantasV3Response(BaseModel):
    """Respuesta del endpoint v3 (Paso 1)."""
    importacion_id: uuid.UUID
    schema_detectado: FileSchemaPayload
    schema_es_nuevo: bool
    columnas_disponibles: list[str]
    filas_preview: list[list[Any]] = []   # primeras 12 filas de la primera hoja
    mensaje: str = "Schema detectado. Revisa y confirma antes de procesar."


class ConfirmarSchemaRequest(BaseModel):
    """Body del Paso 3 — schema confirmado/editado por el humano."""
    schema_confirmado: FileSchemaPayload
    guardar_como_default: bool = True
