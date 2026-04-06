import uuid
from datetime import datetime, timezone
from typing import Any
import csv
import io
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, UploadFile, File, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session, selectinload
from sqlalchemy import select, delete

from app.core.dependencies import get_db, get_current_user, require_role
from app.models.usuario import Usuario
from app.models.catalogo_llanta import CatalogoLlanta
from app.models.servicio import Servicio
from app.models.opcion_pago import OpcionPago
from app.models.promocion import Promocion
from app.models.costo_adicional import CostoAdicional
from app.models.importacion_log import ImportacionLog
from app.models.catalogo_file_bronze import CatalogoFileBronze
from app.models.catalogo_file_silver import CatalogoFileSilver
from app.models.catalogo_file_gold import CatalogoFileGold
from app.models.cliente_schema import ClienteSchema
from app.schemas.catalogo_llanta import CatalogoLlantaCreate, CatalogoLlantaUpdate, CatalogoLlantaRead, CatalogImportResult
from app.schemas.servicio import ServicioCreate, ServicioUpdate, ServicioRead, ServicioImportResult
from app.schemas.opcion_pago import OpcionPagoCreate, OpcionPagoUpdate, OpcionPagoRead
from app.schemas.promocion import PromocionCreate, PromocionUpdate, PromocionRead
from app.schemas.costo_adicional import CostoAdicionalCreate, CostoAdicionalUpdate, CostoAdicionalRead
from app.schemas.common import PaginatedResponse, MessageResponse
from app.schemas.importacion import (
    ImportacionLogRead,
    CatalogoFileSilverRead,
    CatalogoFileSilverDetalle,
    CatalogoFileGoldRead,
    ImportacionIniciadaResponse,
    BronzeDataResponse,
    AprobarImportacionRequest,
    CorregirImportacionRequest,
    FileSchemaPayload,
    ClienteSchemaRead,
    ImportarLlantasV3Response,
    ConfirmarSchemaRequest,
)
from app.services.ai_normalizer import FileSchema as FileSchemaDataclass
from app.services import excel_parser, file_service
from app.database import SessionLocal

router = APIRouter()


# ── Helpers de conversión FileSchema ↔ Pydantic ──────────────────────────────

def _fileschema_to_payload(schema: FileSchemaDataclass) -> FileSchemaPayload:
    return FileSchemaPayload(
        header_row=schema.header_row,
        col_descripcion=schema.col_descripcion,
        col_medida=schema.col_medida,
        col_existencias=schema.col_existencias,
        col_precio=schema.col_precio,
        sheets_type=schema.sheets_type,
        notas=schema.notas,
    )


def _payload_to_fileschema(payload: FileSchemaPayload) -> FileSchemaDataclass:
    return FileSchemaDataclass(
        header_row=payload.header_row,
        col_descripcion=payload.col_descripcion,
        col_medida=payload.col_medida,
        col_existencias=payload.col_existencias,
        col_precio=payload.col_precio,
        sheets_type=payload.sheets_type,
        notas=payload.notas or "",
    )


def _cliente_schema_to_fileschema(cs: ClienteSchema) -> FileSchemaDataclass:
    return FileSchemaDataclass(
        header_row=cs.header_row,
        col_descripcion=cs.col_descripcion,
        col_medida=cs.col_medida,
        col_existencias=cs.col_existencias,
        col_precio=cs.col_precio,
        sheets_type=cs.sheets_type,
        notas=cs.notas or "",
    )



# ── LLANTAS ───────────────────────────────────────────────────────────────────

@router.get("/llantas", response_model=PaginatedResponse[CatalogoLlantaRead])
def listar_llantas(
    cliente_id: uuid.UUID,
    marca: str | None = None,
    medida: str | None = None,
    page: int = 1,
    size: int = 50,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(CatalogoLlanta).where(
        CatalogoLlanta.cliente_id == cliente_id,
        CatalogoLlanta.activo.is_(True),
    )
    if marca:
        query = query.where(CatalogoLlanta.marca.ilike(f"%{marca}%"))
    if medida:
        query = query.where(CatalogoLlanta.medida.ilike(f"%{medida}%"))
    total = len(db.execute(query).scalars().all())
    offset = (page - 1) * size
    items = db.execute(query.order_by(CatalogoLlanta.marca, CatalogoLlanta.medida).offset(offset).limit(size)).scalars().all()
    return PaginatedResponse(
        items=[CatalogoLlantaRead.model_validate(i) for i in items],
        total=total, page=page, size=size, pages=max(1, -(-total // size)),
    )


@router.post("/llantas", response_model=CatalogoLlantaRead, status_code=status.HTTP_201_CREATED)
def crear_llanta(
    cliente_id: uuid.UUID,
    data: CatalogoLlantaCreate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    llanta = CatalogoLlanta(cliente_id=cliente_id, **data.model_dump(exclude_none=True))
    db.add(llanta)
    db.commit()
    db.refresh(llanta)
    return CatalogoLlantaRead.model_validate(llanta)


@router.post("/llantas/import", response_model=ImportacionIniciadaResponse)
async def importar_llantas(
    cliente_id: uuid.UUID,
    file: UploadFile = File(...),
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    ruta, _ = await file_service.guardar_catalogo(file)
    return excel_parser.guardar_en_bronze(ruta, cliente_id, file.filename or "catalogo", "llantas", db)


@router.post("/llantas/import/v2", response_model=ImportacionIniciadaResponse, status_code=status.HTTP_202_ACCEPTED)
async def importar_llantas_v2(
    cliente_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    usuario: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    """
    Importación inteligente con pipeline Bronze → Silver → Gold.
    Responde inmediatamente con el ID. El procesamiento ocurre en background.
    """
    ruta, _ = await file_service.guardar_catalogo(file)

    log = ImportacionLog(
        cliente_id     = cliente_id,
        tipo           = "llantas",
        nombre_archivo = file.filename or "catalogo",
        estado         = "procesando",
        creado_por     = usuario.id,
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    background_tasks.add_task(
        _procesar_en_background,
        ruta=ruta,
        cliente_id=cliente_id,
        importacion_id=log.id,
    )

    return ImportacionIniciadaResponse(
        importacion_id=log.id,
        mensaje="Archivo recibido. Procesando en segundo plano.",
    )


def _procesar_en_background(ruta, cliente_id, importacion_id):
    """Corre el pipeline Bronze→Silver→Gold en un hilo de BackgroundTasks."""
    db = SessionLocal()
    try:
        excel_parser.procesar_archivo_llantas(ruta, cliente_id, importacion_id, db)
    finally:
        db.close()


def _confirmar_schema_en_background(importacion_id, schema_confirmado):
    """Ejecuta Silver+Gold con schema ya confirmado por el humano."""
    db = SessionLocal()
    try:
        excel_parser.procesar_desde_schema_confirmado(importacion_id, schema_confirmado, db)
    finally:
        db.close()


@router.post("/llantas/import/v3", response_model=ImportarLlantasV3Response, status_code=status.HTTP_202_ACCEPTED)
async def importar_llantas_v3(
    cliente_id: uuid.UUID,
    file: UploadFile = File(...),
    usuario: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    """
    Importación v3: Paso 1.
    Guarda Bronze y detecta schema (desde cliente_schema guardado o GPT).
    Responde SINCRÓNICAMENTE con el schema para que el humano lo revise.
    NO dispara procesamiento Silver/Gold todavía.
    """
    ruta, _ = await file_service.guardar_catalogo(file)

    # Limpiar schema_pendiente anteriores del cliente para evitar registros huérfanos
    stale_ids = db.execute(
        select(ImportacionLog.id).where(
            ImportacionLog.cliente_id == cliente_id,
            ImportacionLog.tipo == "llantas",
            ImportacionLog.estado == "schema_pendiente",
        )
    ).scalars().all()
    if stale_ids:
        db.execute(delete(CatalogoFileBronze).where(CatalogoFileBronze.importacion_id.in_(stale_ids)))
        db.execute(delete(ImportacionLog).where(ImportacionLog.id.in_(stale_ids)))
        db.flush()

    log = ImportacionLog(
        cliente_id=cliente_id,
        tipo="llantas",
        nombre_archivo=file.filename or "catalogo",
        estado="schema_pendiente",
        creado_por=usuario.id,
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    cliente_schema_db = db.execute(
        select(ClienteSchema).where(ClienteSchema.cliente_id == cliente_id)
    ).scalar_one_or_none()

    schema_guardado = (
        _cliente_schema_to_fileschema(cliente_schema_db)
        if cliente_schema_db else None
    )

    schema, columnas, es_nuevo, filas_preview = excel_parser.leer_bronze_y_detectar_schema(
        ruta=ruta,
        cliente_id=cliente_id,
        importacion_id=log.id,
        schema_guardado=schema_guardado,
        db=db,
    )

    return ImportarLlantasV3Response(
        importacion_id=log.id,
        schema_detectado=_fileschema_to_payload(schema),
        schema_es_nuevo=es_nuevo,
        columnas_disponibles=columnas,
        filas_preview=filas_preview,
        mensaje=(
            "Schema detectado por IA. Revisa y confirma."
            if es_nuevo
            else "Schema guardado del cliente. Confirma o edita si cambió el formato."
        ),
    )


@router.post("/importaciones/{importacion_id}/confirmar-schema", response_model=ImportacionIniciadaResponse, status_code=status.HTTP_202_ACCEPTED)
def confirmar_schema(
    importacion_id: uuid.UUID,
    request: ConfirmarSchemaRequest,
    background_tasks: BackgroundTasks,
    usuario: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    """
    Importación v3: Paso 3.
    Recibe schema confirmado/editado por el humano.
    Opcionalmente lo guarda en cliente_schema y lanza Silver+Gold en background.
    """
    log = db.get(ImportacionLog, importacion_id)
    if not log:
        raise HTTPException(status_code=404, detail="Importación no encontrada")
    if log.estado != "schema_pendiente":
        raise HTTPException(
            status_code=409,
            detail=f"La importación no está en estado 'schema_pendiente' (estado actual: {log.estado})",
        )

    schema_dataclass = _payload_to_fileschema(request.schema_confirmado)

    if request.guardar_como_default:
        cs = db.execute(
            select(ClienteSchema).where(ClienteSchema.cliente_id == log.cliente_id)
        ).scalar_one_or_none()

        s = request.schema_confirmado
        if cs:
            cs.header_row      = s.header_row
            cs.col_descripcion = s.col_descripcion
            cs.col_medida      = s.col_medida
            cs.col_existencias = s.col_existencias
            cs.col_precio      = s.col_precio
            cs.sheets_type     = s.sheets_type
            cs.notas           = s.notas
            cs.confirmado_por  = usuario.id
        else:
            cs = ClienteSchema(
                cliente_id     = log.cliente_id,
                header_row     = s.header_row,
                col_descripcion= s.col_descripcion,
                col_medida     = s.col_medida,
                col_existencias= s.col_existencias,
                col_precio     = s.col_precio,
                sheets_type    = s.sheets_type,
                notas          = s.notas,
                confirmado_por = usuario.id,
            )
            db.add(cs)
        db.commit()

    background_tasks.add_task(
        _confirmar_schema_en_background,
        importacion_id=importacion_id,
        schema_confirmado=schema_dataclass,
    )

    return ImportacionIniciadaResponse(
        importacion_id=importacion_id,
        mensaje="Schema confirmado. Procesando Silver y Gold en segundo plano.",
    )


@router.get("/catalogos/schema", response_model=ClienteSchemaRead | None)
def obtener_schema_cliente(
    cliente_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retorna el schema guardado de un cliente, o null si no tiene."""
    cs = db.execute(
        select(ClienteSchema).where(ClienteSchema.cliente_id == cliente_id)
    ).scalar_one_or_none()
    return ClienteSchemaRead.model_validate(cs) if cs else None


@router.get("/importaciones/schema-pendiente", response_model=ImportarLlantasV3Response | None)
def obtener_schema_pendiente(
    cliente_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Retorna el ImportarLlantasV3Response reconstruido para el import en estado
    'schema_pendiente' de un cliente, o null si no hay ninguno.
    Permite reabrir el modal de confirmación sin necesidad de re-subir el archivo.
    """
    log = db.execute(
        select(ImportacionLog)
        .where(
            ImportacionLog.cliente_id == cliente_id,
            ImportacionLog.estado == "schema_pendiente",
        )
        .order_by(ImportacionLog.created_at.desc())
    ).scalar_one_or_none()

    if not log:
        return None

    bronze = db.execute(
        select(CatalogoFileBronze)
        .where(CatalogoFileBronze.importacion_id == log.id)
    ).scalar_one_or_none()

    if not bronze or not bronze.dato_raw or "hojas" not in bronze.dato_raw:
        return None

    primera_hoja: list[list[Any]] = next(iter(bronze.dato_raw["hojas"].values()), [])
    columnas_disponibles = excel_parser._extraer_columnas_disponibles(primera_hoja)
    filas_preview = [list(fila) for fila in primera_hoja[:12]]

    sd = log.schema_detectado or {}
    schema_payload = FileSchemaPayload(
        header_row=sd.get("header_row", 0),
        col_descripcion=sd.get("col_descripcion"),
        col_medida=sd.get("col_medida"),
        col_existencias=sd.get("col_existencias"),
        col_precio=sd.get("col_precio"),
        sheets_type=sd.get("sheets_type", "unica"),
        notas=sd.get("notas"),
    )

    tiene_schema_guardado = db.execute(
        select(ClienteSchema).where(ClienteSchema.cliente_id == cliente_id)
    ).scalar_one_or_none() is not None

    return ImportarLlantasV3Response(
        importacion_id=log.id,
        schema_detectado=schema_payload,
        schema_es_nuevo=not tiene_schema_guardado,
        columnas_disponibles=columnas_disponibles,
        filas_preview=filas_preview,
        mensaje="Importación pendiente de confirmación.",
    )


@router.delete("/importaciones/{importacion_id}", status_code=status.HTTP_204_NO_CONTENT)
def descartar_importacion_pendiente(
    importacion_id: uuid.UUID,
    usuario: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    """
    Descarta una importación en estado 'schema_pendiente'.
    Borra Bronze e ImportacionLog — como si nunca se hubiera subido el archivo.
    No toca cliente_schema.
    """
    log = db.get(ImportacionLog, importacion_id)
    if not log:
        raise HTTPException(status_code=404, detail="Importación no encontrada")
    if log.estado != "schema_pendiente":
        raise HTTPException(
            status_code=409,
            detail=f"Solo se pueden descartar importaciones en estado 'schema_pendiente' (estado actual: {log.estado})",
        )

    db.execute(
        CatalogoFileBronze.__table__.delete().where(
            CatalogoFileBronze.importacion_id == importacion_id
        )
    )
    db.delete(log)
    db.commit()


def _reprocesar_en_background(importacion_id):
    """Re-ejecuta Silver+Gold desde Bronze en un hilo de BackgroundTasks."""
    db = SessionLocal()
    try:
        excel_parser.reprocesar_desde_bronze(importacion_id, db)
    finally:
        db.close()


@router.post("/importaciones/{importacion_id}/reprocesar", response_model=ImportacionIniciadaResponse, status_code=status.HTTP_202_ACCEPTED)
def reprocesar_importacion(
    importacion_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    usuario: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    """
    Re-ejecuta el análisis IA (Silver + Gold) usando los datos ya guardados en Bronze.
    El archivo original no se necesita. Útil para corregir análisis fallidos o mejorados.
    """
    log = db.execute(
        select(ImportacionLog).where(ImportacionLog.id == importacion_id)
    ).scalar_one_or_none()
    if not log:
        raise HTTPException(status_code=404, detail="Importación no encontrada")
    if log.estado == "procesando":
        raise HTTPException(status_code=409, detail="La importación ya está siendo procesada")

    bronze = db.execute(
        select(CatalogoFileBronze).where(CatalogoFileBronze.importacion_id == importacion_id)
    ).scalar_one_or_none()
    if not bronze or not bronze.dato_raw or "hojas" not in bronze.dato_raw:
        raise HTTPException(status_code=400, detail="No hay datos Bronze v2 para reprocesar (suba el archivo nuevamente)")

    background_tasks.add_task(_reprocesar_en_background, importacion_id=importacion_id)

    return ImportacionIniciadaResponse(
        importacion_id=importacion_id,
        mensaje="Reprocesando en segundo plano. El Silver y Gold anteriores serán reemplazados.",
    )


# ── IMPORTACIONES — status ────────────────────────────────────────────────────

_HEADER_KEYWORDS = {
    "producto", "nombre", "medida", "existencia", "existencias", "precio",
    "marca", "modelo", "descripcion", "clave", "codigo", "sku", "stock",
    "qty", "cantidad", "venta", "costo", "tipo", "servicio",
}


def _detectar_fila_encabezado(filas: list[Any]) -> int:
    """Detecta la fila de encabezados buscando keywords conocidas en las primeras 15 filas."""
    limit = min(15, len(filas))
    for i in range(limit):
        fila = filas[i]
        if not isinstance(fila, list):
            continue
        celdas = {str(c).strip().lower() for c in fila if c is not None and str(c).strip()}
        if celdas & _HEADER_KEYWORDS:
            return i
    # Fallback: fila con más celdas de texto no-numéricas
    best_idx, best_score = 0, 0
    for i in range(limit):
        fila = filas[i]
        if not isinstance(fila, list):
            continue
        score = sum(1 for c in fila if c is not None and isinstance(c, str) and c.strip())
        if score > best_score:
            best_score, best_idx = score, i
    return best_idx


@router.get("/importaciones/bronze", response_model=BronzeDataResponse | None)
def obtener_bronze(
    cliente_id: uuid.UUID,
    tipo: str,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Devuelve el último Bronze guardado para un cliente."""
    log = db.execute(
        select(ImportacionLog)
        .where(ImportacionLog.cliente_id == cliente_id, ImportacionLog.tipo == tipo)
        .order_by(ImportacionLog.created_at.desc())
        .limit(1)
    ).scalar_one_or_none()
    if not log:
        return None
    bronze = db.execute(
        select(CatalogoFileBronze).where(CatalogoFileBronze.importacion_id == log.id)
    ).scalar_one_or_none()
    if not bronze or not bronze.dato_raw:
        return None

    raw = bronze.dato_raw
    # dato_raw puede ser {"hojas": {...}} (v2) o {"filas": [...]} (v1)
    if "hojas" in raw:
        primera_hoja = next(iter(raw["hojas"].values()), [])
        if primera_hoja and isinstance(primera_hoja[0], list):
            # Detectar la fila real de encabezados (no siempre es la fila 0)
            header_idx = _detectar_fila_encabezado(primera_hoja)
            columnas = [
                str(c).strip() if c is not None and str(c).strip() else f"col_{i}"
                for i, c in enumerate(primera_hoja[header_idx])
            ]
            # Convertir filas a dicts usando esos encabezados
            filas_lista = [
                {columnas[i]: val for i, val in enumerate(fila) if i < len(columnas)}
                for fila in primera_hoja[header_idx + 1:]
                if any(v is not None and str(v).strip() for v in fila)
            ]
        else:
            filas_lista = []
            columnas = []
    elif "filas" in raw:
        filas_lista = raw["filas"]
        columnas = list(filas_lista[0].keys()) if filas_lista and isinstance(filas_lista[0], dict) else []
    else:
        filas_lista = []
        columnas = []

    return BronzeDataResponse(
        importacion_id=log.id,
        nombre_archivo=log.nombre_archivo,
        total_filas=bronze.total_filas,
        columnas=columnas,
        filas=filas_lista,
    )


@router.get("/importaciones/{importacion_id}/status", response_model=ImportacionLogRead)
def estado_importacion(
    importacion_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    log = db.get(ImportacionLog, importacion_id)
    if not log:
        raise HTTPException(status_code=404, detail="Importación no encontrada")
    return ImportacionLogRead.model_validate(log)


# ── IMPORTACIONES — Silver (revisión) ────────────────────────────────────────

def _silver_read(silver: CatalogoFileSilver) -> CatalogoFileSilverRead:
    """Build CatalogoFileSilverRead including nombre_archivo from the related ImportacionLog."""
    read = CatalogoFileSilverRead.model_validate(silver)
    if silver.importacion:
        read.nombre_archivo = silver.importacion.nombre_archivo
    return read


@router.get("/importaciones/pendientes", response_model=PaginatedResponse[CatalogoFileSilverRead])
def listar_pendientes(
    cliente_id: uuid.UUID,
    page: int = 1,
    size: int = 50,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Importaciones Silver con estado 'pendiente' (score < 0.8)."""
    query = (
        select(CatalogoFileSilver)
        .where(
            CatalogoFileSilver.cliente_id == cliente_id,
            CatalogoFileSilver.estado == "pendiente",
        )
        .options(selectinload(CatalogoFileSilver.importacion))
        .order_by(CatalogoFileSilver.created_at.desc())
    )
    total = len(db.execute(query).scalars().all())
    offset = (page - 1) * size
    items = db.execute(query.offset(offset).limit(size)).scalars().all()
    return PaginatedResponse(
        items=[_silver_read(i) for i in items],
        total=total, page=page, size=size, pages=max(1, -(-total // size)),
    )


@router.get("/importaciones/silver", response_model=PaginatedResponse[CatalogoFileSilverRead])
def listar_silver(
    cliente_id: uuid.UUID,
    estado: str | None = None,
    page: int = 1,
    size: int = 50,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lista registros Silver (1 por importación) con filtro opcional por estado."""
    query = (
        select(CatalogoFileSilver)
        .where(CatalogoFileSilver.cliente_id == cliente_id)
        .options(selectinload(CatalogoFileSilver.importacion))
    )
    if estado:
        query = query.where(CatalogoFileSilver.estado == estado)
    query = query.order_by(CatalogoFileSilver.created_at.desc())
    total = len(db.execute(query).scalars().all())
    offset = (page - 1) * size
    items = db.execute(query.offset(offset).limit(size)).scalars().all()
    return PaginatedResponse(
        items=[_silver_read(i) for i in items],
        total=total, page=page, size=size, pages=max(1, -(-total // size)),
    )


@router.get("/importaciones/{importacion_id}/silver", response_model=CatalogoFileSilverDetalle)
def obtener_silver(
    importacion_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Devuelve el registro Silver completo (con todos los registros normalizados) para revisión."""
    silver = db.execute(
        select(CatalogoFileSilver)
        .where(CatalogoFileSilver.importacion_id == importacion_id)
        .options(selectinload(CatalogoFileSilver.importacion))
    ).scalar_one_or_none()
    if not silver:
        raise HTTPException(status_code=404, detail="Silver no encontrado para esta importación")
    detalle = CatalogoFileSilverDetalle.model_validate(silver)
    if silver.importacion:
        detalle.nombre_archivo = silver.importacion.nombre_archivo
    return detalle


@router.post("/importaciones/{importacion_id}/aprobar", response_model=CatalogoFileSilverRead)
def aprobar_importacion(
    importacion_id: uuid.UUID,
    _request: AprobarImportacionRequest,
    usuario: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    """
    Aprueba la importación Silver.
    Si hay registros en Silver con medida extraída, los promueve al Gold
    (reemplaza el Gold automático que quedó vacío por score insuficiente).
    """
    silver = db.execute(
        select(CatalogoFileSilver).where(CatalogoFileSilver.importacion_id == importacion_id)
    ).scalar_one_or_none()
    if not silver:
        raise HTTPException(status_code=404, detail="Silver no encontrado")
    if silver.estado not in ("pendiente",):
        raise HTTPException(status_code=400, detail=f"La importación ya está en estado '{silver.estado}'")

    # Promover a Gold todos los registros que tienen medida (el humano los revisó y aprobó)
    gold = db.execute(
        select(CatalogoFileGold).where(CatalogoFileGold.importacion_id == importacion_id)
    ).scalar_one_or_none()

    if gold and silver.dato_limpio:
        registros_silver = silver.dato_limpio.get("registros", [])
        registros_aprobados = [
            {
                "descripcion": r.get("descripcion"),
                "medida":      r.get("medida"),
                "existencias": r.get("existencias"),
                "precios":     r.get("precios", {}),
                "hoja":        r.get("hoja"),
            }
            for r in registros_silver
            if r.get("medida")
        ]
        if registros_aprobados:
            gold.dato_gold       = {"registros": registros_aprobados}
            gold.total_registros = len(registros_aprobados)

    silver.estado       = "aprobado"
    silver.revisado_por = usuario.id
    silver.revisado_at  = datetime.now(timezone.utc)
    db.commit()
    db.refresh(silver)
    return CatalogoFileSilverRead.model_validate(silver)


@router.post("/importaciones/{importacion_id}/corregir", response_model=CatalogoFileGoldRead)
def corregir_importacion(
    importacion_id: uuid.UUID,
    request: CorregirImportacionRequest,
    usuario: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    """
    Reemplaza el Gold de una importación con registros corregidos manualmente.
    También marca el Silver como 'corregido'.
    """
    silver = db.execute(
        select(CatalogoFileSilver).where(CatalogoFileSilver.importacion_id == importacion_id)
    ).scalar_one_or_none()
    if not silver:
        raise HTTPException(status_code=404, detail="Silver no encontrado")

    gold = db.execute(
        select(CatalogoFileGold).where(CatalogoFileGold.importacion_id == importacion_id)
    ).scalar_one_or_none()
    if not gold:
        raise HTTPException(status_code=404, detail="Gold no encontrado")

    gold.dato_gold     = {"registros": request.registros}
    gold.total_registros = len(request.registros)

    silver.estado      = "corregido"
    silver.fuente      = "humano"
    silver.revisado_por = usuario.id
    silver.revisado_at  = datetime.now(timezone.utc)

    db.commit()
    db.refresh(gold)
    return CatalogoFileGoldRead.model_validate(gold)


@router.post("/importaciones/{importacion_id}/descartar", response_model=CatalogoFileSilverRead)
def descartar_importacion(
    importacion_id: uuid.UUID,
    usuario: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    """Descarta la importación — elimina el Gold y marca Silver como 'descartado'."""
    silver = db.execute(
        select(CatalogoFileSilver).where(CatalogoFileSilver.importacion_id == importacion_id)
    ).scalar_one_or_none()
    if not silver:
        raise HTTPException(status_code=404, detail="Silver no encontrado")

    # Eliminar Gold si existe
    gold = db.execute(
        select(CatalogoFileGold).where(CatalogoFileGold.importacion_id == importacion_id)
    ).scalar_one_or_none()
    if gold:
        db.delete(gold)

    silver.estado      = "descartado"
    silver.revisado_por = usuario.id
    silver.revisado_at  = datetime.now(timezone.utc)
    db.commit()
    db.refresh(silver)
    return CatalogoFileSilverRead.model_validate(silver)


# ── IMPORTACIONES — Gold ──────────────────────────────────────────────────────

@router.get("/importaciones/gold", response_model=PaginatedResponse[CatalogoFileGoldRead])
def listar_gold(
    cliente_id: uuid.UUID,
    page: int = 1,
    size: int = 50,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Devuelve registros Gold (1 por importación) de un cliente."""
    query = (
        select(CatalogoFileGold)
        .where(CatalogoFileGold.cliente_id == cliente_id)
        .order_by(CatalogoFileGold.created_at.desc())
    )
    total = len(db.execute(query).scalars().all())
    offset = (page - 1) * size
    items = db.execute(query.offset(offset).limit(size)).scalars().all()
    return PaginatedResponse(
        items=[CatalogoFileGoldRead.model_validate(i) for i in items],
        total=total, page=page, size=size, pages=max(1, -(-total // size)),
    )


@router.get("/importaciones/{importacion_id}/gold", response_model=CatalogoFileGoldRead)
def obtener_gold(
    importacion_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Devuelve el Gold de una importación específica."""
    gold = db.execute(
        select(CatalogoFileGold).where(CatalogoFileGold.importacion_id == importacion_id)
    ).scalar_one_or_none()
    if not gold:
        raise HTTPException(status_code=404, detail="Gold no encontrado para esta importación")
    return CatalogoFileGoldRead.model_validate(gold)


@router.get("/importaciones/{importacion_id}/gold/exportar-csv")
def exportar_gold_csv(
    importacion_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Exporta el inventario Gold de una importación como archivo CSV."""
    gold = db.execute(
        select(CatalogoFileGold).where(CatalogoFileGold.importacion_id == importacion_id)
    ).scalar_one_or_none()
    if not gold:
        raise HTTPException(status_code=404, detail="Gold no encontrado")

    registros: list[dict] = gold.dato_gold.get("registros", [])

    # Recopilar todas las claves de precios para hacer columnas dinámicas
    precio_keys: list[str] = []
    for r in registros:
        for k in (r.get("precios") or {}).keys():
            if k not in precio_keys:
                precio_keys.append(k)

    columnas = ["medida", "descripcion", "existencias"] + [f"precio_{k}" for k in precio_keys]

    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=columnas, extrasaction="ignore")
    writer.writeheader()
    for r in registros:
        row = {
            "medida":      r.get("medida") or "",
            "descripcion": r.get("descripcion") or "",
            "existencias": r.get("existencias") if r.get("existencias") is not None else "",
        }
        for k in precio_keys:
            row[f"precio_{k}"] = (r.get("precios") or {}).get(k, "")
        writer.writerow(row)

    output.seek(0)
    filename = f"inventario_{importacion_id}.csv"
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


# ── LLANTAS — edición ─────────────────────────────────────────────────────────

@router.put("/llantas/{llanta_id}", response_model=CatalogoLlantaRead)
def actualizar_llanta(
    llanta_id: uuid.UUID,
    data: CatalogoLlantaUpdate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    llanta = db.get(CatalogoLlanta, llanta_id)
    if not llanta:
        raise HTTPException(status_code=404, detail="Llanta no encontrada")
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(llanta, field, value)
    db.commit()
    db.refresh(llanta)
    return CatalogoLlantaRead.model_validate(llanta)


# ── SERVICIOS ─────────────────────────────────────────────────────────────────

@router.get("/servicios", response_model=PaginatedResponse[ServicioRead])
def listar_servicios(
    cliente_id: uuid.UUID,
    categoria: str | None = None,
    page: int = 1,
    size: int = 50,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(Servicio).where(Servicio.cliente_id == cliente_id, Servicio.activo.is_(True))
    if categoria:
        query = query.where(Servicio.categoria.ilike(f"%{categoria}%"))
    total = len(db.execute(query).scalars().all())
    offset = (page - 1) * size
    items = db.execute(query.order_by(Servicio.nombre).offset(offset).limit(size)).scalars().all()
    return PaginatedResponse(
        items=[ServicioRead.model_validate(i) for i in items],
        total=total, page=page, size=size, pages=max(1, -(-total // size)),
    )


@router.post("/servicios", response_model=ServicioRead, status_code=status.HTTP_201_CREATED)
def crear_servicio(
    cliente_id: uuid.UUID,
    data: ServicioCreate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    servicio = Servicio(cliente_id=cliente_id, **data.model_dump(exclude_none=True))
    db.add(servicio)
    db.commit()
    db.refresh(servicio)
    return ServicioRead.model_validate(servicio)


@router.post("/servicios/import", response_model=ImportacionIniciadaResponse)
async def importar_servicios(
    cliente_id: uuid.UUID,
    file: UploadFile = File(...),
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    ruta, _ = await file_service.guardar_catalogo(file)
    return excel_parser.guardar_en_bronze(ruta, cliente_id, file.filename or "archivo", "servicios", db)


# ── OPCIONES DE PAGO ──────────────────────────────────────────────────────────

@router.get("/opciones-pago", response_model=list[OpcionPagoRead])
def listar_opciones_pago(
    cliente_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.execute(
        select(OpcionPago).where(OpcionPago.cliente_id == cliente_id, OpcionPago.activo.is_(True))
    ).scalars().all()
    return [OpcionPagoRead.model_validate(i) for i in items]


@router.post("/opciones-pago", response_model=OpcionPagoRead, status_code=status.HTTP_201_CREATED)
def crear_opcion_pago(
    cliente_id: uuid.UUID,
    data: OpcionPagoCreate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    op = OpcionPago(cliente_id=cliente_id, **data.model_dump(exclude_none=True))
    db.add(op)
    db.commit()
    db.refresh(op)
    return OpcionPagoRead.model_validate(op)


@router.put("/opciones-pago/{op_id}", response_model=OpcionPagoRead)
def actualizar_opcion_pago(
    op_id: uuid.UUID,
    data: OpcionPagoUpdate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    op = db.get(OpcionPago, op_id)
    if not op:
        raise HTTPException(status_code=404, detail="Opción de pago no encontrada")
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(op, field, value)
    db.commit()
    db.refresh(op)
    return OpcionPagoRead.model_validate(op)


# ── PROMOCIONES ────────────────────────────────────────────────────────────────

@router.get("/promociones", response_model=list[PromocionRead])
def listar_promociones(
    cliente_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.execute(
        select(Promocion).where(Promocion.cliente_id == cliente_id, Promocion.activo.is_(True))
    ).scalars().all()
    return [PromocionRead.model_validate(i) for i in items]


@router.post("/promociones", response_model=PromocionRead, status_code=status.HTTP_201_CREATED)
def crear_promocion(
    cliente_id: uuid.UUID,
    data: PromocionCreate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    promo = Promocion(cliente_id=cliente_id, **data.model_dump(exclude_none=True))
    db.add(promo)
    db.commit()
    db.refresh(promo)
    return PromocionRead.model_validate(promo)


@router.put("/promociones/{promo_id}", response_model=PromocionRead)
def actualizar_promocion(
    promo_id: uuid.UUID,
    data: PromocionUpdate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    promo = db.get(Promocion, promo_id)
    if not promo:
        raise HTTPException(status_code=404, detail="Promoción no encontrada")
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(promo, field, value)
    db.commit()
    db.refresh(promo)
    return PromocionRead.model_validate(promo)


# ── COSTOS ADICIONALES ────────────────────────────────────────────────────────

@router.get("/costos-adicionales", response_model=list[CostoAdicionalRead])
def listar_costos_adicionales(
    cliente_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.execute(
        select(CostoAdicional).where(CostoAdicional.cliente_id == cliente_id, CostoAdicional.activo.is_(True))
    ).scalars().all()
    return [CostoAdicionalRead.model_validate(i) for i in items]


@router.post("/costos-adicionales", response_model=CostoAdicionalRead, status_code=status.HTTP_201_CREATED)
def crear_costo_adicional(
    cliente_id: uuid.UUID,
    data: CostoAdicionalCreate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    costo = CostoAdicional(cliente_id=cliente_id, **data.model_dump(exclude_none=True))
    db.add(costo)
    db.commit()
    db.refresh(costo)
    return CostoAdicionalRead.model_validate(costo)
