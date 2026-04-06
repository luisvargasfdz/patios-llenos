"""
excel_parser.py — Pipeline Bronze / Silver / Gold para importación de catálogos.

Flujo v2 (1 registro por archivo en cada capa):
  1. Leer todas las hojas del archivo → hojas (list-of-lists por hoja)
  2. Guardar 1 registro Bronze con TODAS las filas en JSONB
  3. IA analiza estructura del archivo → FileSchema  (60 filas preview)
  4. Convertir hojas a dicts usando header_row del schema
  5. Regex sugiere medida por fila
  6. IA normaliza en batches de 30 → 4 campos + score
  7. Guardar 1 registro Silver con TODOS los resultados + estadísticas
  8. Guardar 1 registro Gold con solo los registros válidos (score >= 0.8)
  9. Actualizar contadores en importacion_log

Las funciones importar_llantas / importar_servicios originales se mantienen
como fallback para el endpoint v1.
"""

import csv
import io
import re
import uuid
import logging
import zipfile
from pathlib import Path
from typing import Any, Optional

import openpyxl
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy import func, delete, insert, select

from app.models.importacion_log import ImportacionLog
from app.models.catalogo_file_bronze import CatalogoFileBronze
from app.models.catalogo_file_silver import CatalogoFileSilver
from app.models.catalogo_file_gold import CatalogoFileGold
from app.models.catalogo_llanta import CatalogoLlanta
from app.models.servicio import Servicio
from app.schemas.catalogo_llanta import CatalogImportResult
from app.schemas.servicio import ServicioImportResult
from app.schemas.importacion import ImportacionIniciadaResponse
from app.services.tire_regex import normalizar_medida
from app.services import ai_normalizer
from app.services.ai_normalizer import FileSchema, TokenUsage

logger = logging.getLogger(__name__)

SCORE_AUTO_APROBAR = 0.8   # score mínimo para pasar al Gold


# ── Patch openpyxl tolerante ──────────────────────────────────────────────────

def _patch_openpyxl_tolerante() -> None:
    """Parchea openpyxl para ignorar atributos XML no reconocidos."""
    from openpyxl.descriptors.serialisable import Serialisable  # noqa: PLC0415

    if getattr(Serialisable, "_tolerante_applied", False):
        return

    _orig = Serialisable.from_tree.__func__

    @classmethod  # type: ignore[misc]
    def from_tree(cls, node):  # type: ignore[override]
        try:
            return _orig(cls, node)
        except TypeError as exc:
            if "unexpected keyword argument" not in str(exc):
                raise
            m = re.search(r"unexpected keyword argument '(\w+)'", str(exc))
            if not m or m.group(1) not in node.attrib:
                raise
            del node.attrib[m.group(1)]
            return from_tree.__func__(cls, node)

    Serialisable.from_tree = from_tree
    Serialisable._tolerante_applied = True  # type: ignore[attr-defined]


_patch_openpyxl_tolerante()


# ── Pipeline v2 ───────────────────────────────────────────────────────────────

def procesar_archivo_llantas(
    ruta: Path,
    cliente_id: uuid.UUID,
    importacion_id: uuid.UUID,
    db: Session,
) -> None:
    """
    Pipeline Bronze → Silver → Gold — versión optimizada.

    Llamadas a la IA: exactamente 2 por archivo (antes: N batches).
      1. analizar_estructura_archivo()  — detecta layout (cabeceras, columnas, etc.)
      2. normalizar_medidas_unicas()    — normaliza solo los valores únicos de medida
         (puede omitirse si regex resuelve todo)

    El resto (precios, existencias, descripciones) se extrae de forma determinística
    usando el schema que devolvió la IA en el paso 1.
    """
    log: ImportacionLog = db.get(ImportacionLog, importacion_id)
    if not log:
        logger.error(f"ImportacionLog {importacion_id} no encontrado")
        return

    try:
        # ── BRONZE ──────────────────────────────────────────────────────────
        hojas = _leer_todas_las_hojas(ruta)
        if not hojas:
            _marcar_error(log, db, "El archivo está vacío o no tiene datos reconocibles")
            return

        total_filas_raw = sum(len(f) for f in hojas.values())
        hojas_serializadas = {
            nombre: [_serializar_fila(fila) for fila in filas]
            for nombre, filas in hojas.items()
        }
        bronze = CatalogoFileBronze(
            importacion_id=importacion_id,
            cliente_id=cliente_id,
            total_filas=total_filas_raw,
            dato_raw={"hojas": hojas_serializadas},
        )
        db.add(bronze)
        db.flush()
        log.total_filas = total_filas_raw
        db.commit()

        # ── PIPELINE SILVER + GOLD ───────────────────────────────────────────
        _pipeline_silver_gold(hojas, bronze, log, db)

    except Exception as e:
        logger.exception(f"Error en procesar_archivo_llantas: {e}")
        _marcar_error(log, db, str(e))
    except BaseException as e:
        logger.error(f"Pipeline interrumpido ({type(e).__name__}): {importacion_id}")
        try:
            _marcar_error(log, db, f"Procesamiento interrumpido ({type(e).__name__})")
        except Exception:
            pass
        raise
    finally:
        try:
            ruta.unlink()
        except Exception:
            pass


# ── Helpers del pipeline v2 ───────────────────────────────────────────────────

def _leer_todas_las_hojas(ruta: Path) -> dict[str, list[list[Any]]]:
    """Lee todas las hojas de un Excel o CSV. Retorna dict {nombre_hoja: [filas_como_listas]}."""
    ext = ruta.suffix.lower()

    if ext in (".xlsx", ".xls"):
        try:
            wb = openpyxl.load_workbook(ruta, read_only=True, data_only=True)
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"No se pudo leer el archivo Excel: {e}",
            )
        hojas = {}
        for nombre in wb.sheetnames:
            ws = wb[nombre]
            filas = [
                list(row)
                for row in ws.iter_rows(values_only=True)
                if any(v is not None for v in row)
            ]
            if filas:
                hojas[nombre] = filas
        return hojas

    elif ext == ".csv":
        try:
            with open(ruta, newline="", encoding="utf-8-sig") as f:
                reader = csv.reader(f)
                filas = [row for row in reader if any(v.strip() for v in row)]
            return {"CSV": filas}
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"No se pudo leer el archivo CSV: {e}",
            )

    raise HTTPException(
        status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
        detail="Formato no soportado. Use .xlsx o .csv",
    )


def _serializar_fila(fila: list[Any]) -> list[Any]:
    """Convierte valores de celda a tipos JSON-seguros."""
    resultado = []
    for v in fila:
        if v is None:
            resultado.append(None)
        elif hasattr(v, "isoformat"):  # datetime / date
            resultado.append(v.isoformat())
        else:
            resultado.append(v)
    return resultado


def _convertir_hojas_a_dicts(
    hojas: dict[str, list[list[Any]]],
    schema: FileSchema,
) -> dict[str, list[dict[str, Any]]]:
    """
    Convierte hojas (list-of-lists) a list-of-dicts usando schema.header_row.
    Si sheets_type == "unica", solo procesa la primera hoja.
    """
    if schema.sheets_type == "unica":
        primera = next(iter(hojas.items()), None)
        hojas = {primera[0]: primera[1]} if primera else {}

    resultado = {}
    for nombre_hoja, filas in hojas.items():
        header_row = schema.header_row

        if header_row == -1:
            # Sin cabecera: los datos empiezan desde la fila 0
            encabezados = [f"col_{i}" for i in range(len(filas[0]) if filas else 0)]
            filas_datos = filas
        elif header_row >= len(filas):
            resultado[nombre_hoja] = []
            continue
        else:
            encabezados = [
                str(h).strip() if h is not None else f"col_{i}"
                for i, h in enumerate(filas[header_row])
            ]
            filas_datos = filas[header_row + 1:]

        dicts = []
        for fila in filas_datos:
            d = {
                encabezados[i]: val
                for i, val in enumerate(fila)
                if i < len(encabezados)
            }
            # Ignorar filas completamente vacías
            if any(v is not None and str(v).strip() != "" for v in d.values()):
                dicts.append(d)
        resultado[nombre_hoja] = dicts

    return resultado


def _extraer_campo_medida(raw: dict, schema: FileSchema) -> str | None:
    """Extrae el valor crudo de medida según el FileSchema detectado."""
    if schema.col_medida and schema.col_medida in raw:
        v = raw[schema.col_medida]
        return str(v) if v is not None else None
    # Si no hay columna de medida separada, la IA la extrae de la descripción
    if schema.col_descripcion and schema.col_descripcion in raw:
        v = raw[schema.col_descripcion]
        return str(v) if v is not None else None
    return None


def _acumular_tokens(log: ImportacionLog, usage: TokenUsage) -> None:
    log.tokens_input  += usage.input_tokens
    log.tokens_output += usage.output_tokens
    costo_actual = float(log.costo_usd or 0)
    log.costo_usd = round(costo_actual + usage.costo_usd, 6)
    log.modelo_ia_usado = ai_normalizer.MODEL


def _marcar_error(log: ImportacionLog, db: Session, detalle: str) -> None:
    log.estado = "error"
    log.error_detalle = detalle
    db.commit()


# ── Helpers determinísticos del pipeline v2 ──────────────────────────────────

def _buscar_medida_en_fila(fila: dict) -> str | None:
    """
    Fallback: recorre todos los valores de la fila aplicando tire_regex.
    Útil cuando col_medida no matcheó por mismatch de nombre de columna.
    """
    for v in fila.values():
        if v is None:
            continue
        medida_norm, score = normalizar_medida(str(v))
        if medida_norm and score >= 0.8:
            return medida_norm
    return None


def _extraer_descripcion(fila: dict, schema: FileSchema) -> str | None:
    # Fuente primaria: columna dedicada de descripción
    if schema.col_descripcion:
        v = fila.get(schema.col_descripcion)
        if v is not None:
            s = str(v).strip()
            if s:
                return s

    # Fallback: cuando la medida viene embebida en el nombre del producto
    # (col_medida apunta a una columna con texto descriptivo, no solo la medida)
    if schema.col_medida:
        v = fila.get(schema.col_medida)
        if v is not None:
            s = str(v).strip()
            if s and len(s) > 8:  # descartar valores que sean solo medida pura
                return s

    return None


def _parsear_existencias(fila: dict, schema: FileSchema) -> int | None:
    if not schema.col_existencias:
        return None
    v = fila.get(schema.col_existencias)
    if v is None:
        return None
    try:
        return int(float(str(v).strip().replace(",", "")))
    except (ValueError, TypeError):
        return None


def _parsear_precio_valor(valor: Any) -> float | None:
    if valor is None:
        return None
    s = str(valor).strip()
    if s in ("", "N/A", "####", "-", "0", "0.0", "0.00"):
        return None
    s = re.sub(r"[$,\s]", "", s).replace("MXN", "").replace("Pesos", "").strip()
    try:
        v = float(s)
        return v if v > 0 else None
    except (ValueError, TypeError):
        return None


def _parsear_precios(fila: dict, schema: FileSchema) -> dict | None:
    if not schema.col_precio:
        return None
    if isinstance(schema.col_precio, list):
        precios = {}
        for col in schema.col_precio:
            v = _parsear_precio_valor(fila.get(col))
            if v is not None:
                clave = col.lower().replace(" ", "_").replace("/", "_")
                precios[clave] = v
        return precios if precios else None
    else:
        v = _parsear_precio_valor(fila.get(schema.col_precio))
        return {"contado": v} if v is not None else None


def _calcular_score(
    descripcion: str | None,
    medida: str | None,
    precios: dict | None,
) -> tuple[float, list[str]]:
    """
    Pesos: medida=0.5, precio=0.3, descripcion=0.2
    Score >= 0.8 → Gold (requiere al menos medida + precio)
    """
    if not descripcion and not medida and not precios:
        return 0.0, ["descripcion", "medida", "precio"]

    score = 0.0
    campos_fallidos = []

    if medida:
        score += 0.5
    else:
        campos_fallidos.append("medida")

    if precios:
        score += 0.3
    else:
        campos_fallidos.append("precio")

    if descripcion:
        score += 0.2
    else:
        campos_fallidos.append("descripcion")

    return round(score, 1), campos_fallidos


# ── Re-procesamiento desde Bronze ─────────────────────────────────────────────

def reprocesar_desde_bronze(
    importacion_id: uuid.UUID,
    db: Session,
) -> None:
    """
    Re-ejecuta Silver + Gold usando los datos ya almacenados en Bronze.
    El archivo original no se necesita — ya fue guardado en Bronze como JSONB.
    Útil cuando el análisis inicial falló, fue incorrecto, o el pipeline mejoró.
    """
    log: ImportacionLog = db.get(ImportacionLog, importacion_id)
    if not log:
        logger.error(f"ImportacionLog {importacion_id} no encontrado para reprocesar")
        return

    try:
        bronze = db.execute(
            select(CatalogoFileBronze).where(CatalogoFileBronze.importacion_id == importacion_id)
        ).scalar_one_or_none()

        if not bronze or not bronze.dato_raw or "hojas" not in bronze.dato_raw:
            _marcar_error(log, db, "Bronze no encontrado o sin datos v2 (requiere formato hojas)")
            return

        # Reconstruir hojas desde JSONB (ya son tipos JSON-compatibles)
        hojas: dict[str, list[list[Any]]] = {
            nombre: filas
            for nombre, filas in bronze.dato_raw["hojas"].items()
        }

        # Borrar Silver y Gold anteriores para esta importación
        silver_old = db.execute(
            select(CatalogoFileSilver).where(CatalogoFileSilver.importacion_id == importacion_id)
        ).scalar_one_or_none()
        if silver_old:
            gold_old = db.execute(
                select(CatalogoFileGold).where(CatalogoFileGold.importacion_id == importacion_id)
            ).scalar_one_or_none()
            if gold_old:
                db.delete(gold_old)
            db.delete(silver_old)
            db.flush()

        # Reiniciar contadores del log
        log.estado        = "procesando"
        log.tokens_input  = 0
        log.tokens_output = 0
        log.costo_usd     = 0.0
        log.error_detalle = None
        db.commit()

        _pipeline_silver_gold(hojas, bronze, log, db)

    except Exception as e:
        logger.exception(f"Error en reprocesar_desde_bronze: {e}")
        _marcar_error(log, db, str(e))


def _extraer_columnas_disponibles(filas: list[list[Any]]) -> list[str]:
    """
    Detecta la fila de cabecera en las primeras 10 filas y retorna
    los nombres de columnas para mostrar al humano en el modal.
    Fallback: retorna ["col_0", "col_1", ...] si no hay cabecera clara.
    """
    for fila in filas[:10]:
        textos = [str(v).strip() for v in fila if v is not None and str(v).strip()]
        if len(textos) >= 2:
            return [
                str(v).strip() if v is not None and str(v).strip() else f"col_{j}"
                for j, v in enumerate(fila)
            ]
    if filas:
        return [f"col_{j}" for j in range(len(filas[0]))]
    return []


def leer_bronze_y_detectar_schema(
    ruta: Path,
    cliente_id: uuid.UUID,
    importacion_id: uuid.UUID,
    schema_guardado: Optional[FileSchema],
    db: Session,
) -> tuple[FileSchema, list[str], bool, list[list[Any]]]:
    """
    Paso 1 del flujo v3:
      - Lee el archivo → guarda Bronze
      - Si schema_guardado existe → lo usa directamente (sin GPT)
      - Si no → llama a GPT para detectarlo
      - Guarda schema_detectado en importacion_log.schema_detectado
      - Cambia estado a "schema_pendiente"

    Retorna: (schema, columnas_disponibles, es_nuevo, filas_preview)
      filas_preview: primeras 12 filas de la primera hoja para mostrar en el modal
    """
    log: ImportacionLog = db.get(ImportacionLog, importacion_id)
    if not log:
        raise ValueError(f"ImportacionLog {importacion_id} no encontrado")

    try:
        hojas = _leer_todas_las_hojas(ruta)
        if not hojas:
            _marcar_error(log, db, "El archivo está vacío o no tiene datos reconocibles")
            raise ValueError("Archivo vacío")

        total_filas_raw = sum(len(f) for f in hojas.values())
        hojas_serializadas = {
            nombre: [_serializar_fila(fila) for fila in filas]
            for nombre, filas in hojas.items()
        }

        bronze = CatalogoFileBronze(
            importacion_id=importacion_id,
            cliente_id=cliente_id,
            total_filas=total_filas_raw,
            dato_raw={"hojas": hojas_serializadas},
        )
        db.add(bronze)
        db.flush()
        log.total_filas = total_filas_raw

        # Columnas disponibles y preview de la primera hoja para el modal
        primera_hoja = next(iter(hojas.values()), [])
        columnas_disponibles = _extraer_columnas_disponibles(primera_hoja)
        filas_preview = [_serializar_fila(f) for f in primera_hoja[:12]]

        # Decidir si usar schema guardado o llamar a GPT
        if schema_guardado is not None:
            schema = schema_guardado
            es_nuevo = False
        else:
            hojas_preview = {n: f[:60] for n, f in hojas.items()}
            schema, usage = ai_normalizer.analizar_estructura_archivo(hojas_preview)
            _acumular_tokens(log, usage)
            es_nuevo = True

        # Serializar y guardar schema en importacion_log
        log.schema_detectado = {
            "header_row":      schema.header_row,
            "col_descripcion": schema.col_descripcion,
            "col_medida":      schema.col_medida,
            "col_existencias": schema.col_existencias,
            "col_precio":      schema.col_precio,
            "sheets_type":     schema.sheets_type,
            "notas":           schema.notas,
        }
        log.estado = "schema_pendiente"
        db.commit()

        return schema, columnas_disponibles, es_nuevo, filas_preview

    except Exception as e:
        logger.exception(f"Error en leer_bronze_y_detectar_schema: {e}")
        _marcar_error(log, db, str(e))
        raise
    finally:
        try:
            ruta.unlink()
        except Exception:
            pass


def _limpiar_datos_anteriores(
    cliente_id: uuid.UUID,
    importacion_id_actual: uuid.UUID,
    tipo: str,
    db: Session,
) -> None:
    """
    Borra Bronze, Silver, Gold e ImportacionLog anteriores del cliente para el tipo dado,
    conservando únicamente el log actual (el que se está confirmando).
    Se llama justo antes de procesar Silver+Gold para que el cliente
    siempre tenga solo 1 inventario activo.
    """
    logs_anteriores = db.execute(
        select(ImportacionLog.id).where(
            ImportacionLog.cliente_id == cliente_id,
            ImportacionLog.tipo == tipo,
            ImportacionLog.id != importacion_id_actual,
        )
    ).scalars().all()

    if not logs_anteriores:
        return

    ids = list(logs_anteriores)
    db.execute(delete(CatalogoFileGold).where(CatalogoFileGold.importacion_id.in_(ids)))
    db.execute(delete(CatalogoFileSilver).where(CatalogoFileSilver.importacion_id.in_(ids)))
    db.execute(delete(CatalogoFileBronze).where(CatalogoFileBronze.importacion_id.in_(ids)))
    db.execute(delete(ImportacionLog).where(ImportacionLog.id.in_(ids)))
    db.commit()
    logger.info(f"Cliente {cliente_id}: limpiados {len(ids)} registros anteriores de tipo '{tipo}'")


def procesar_desde_schema_confirmado(
    importacion_id: uuid.UUID,
    schema_confirmado: FileSchema,
    db: Session,
) -> None:
    """
    Paso 3 del flujo v3 — ejecuta Silver+Gold con el schema aprobado por el humano.
    Limpia datos anteriores del cliente antes de procesar (1 inventario activo por cliente).
    El Bronze ya existe; se reconstruyen hojas desde él.
    """
    log: ImportacionLog = db.get(ImportacionLog, importacion_id)
    if not log:
        logger.error(f"ImportacionLog {importacion_id} no encontrado")
        return

    try:
        bronze = db.execute(
            select(CatalogoFileBronze)
            .where(CatalogoFileBronze.importacion_id == importacion_id)
        ).scalar_one_or_none()

        if not bronze or not bronze.dato_raw or "hojas" not in bronze.dato_raw:
            _marcar_error(log, db, "Bronze no encontrado o sin datos")
            return

        hojas: dict[str, list[list[Any]]] = {
            nombre: filas
            for nombre, filas in bronze.dato_raw["hojas"].items()
        }

        log.estado = "procesando"
        log.schema_detectado = None
        db.commit()

        # Limpiar inventario anterior — el cliente siempre tiene 1 activo
        _limpiar_datos_anteriores(log.cliente_id, importacion_id, log.tipo, db)

        _pipeline_silver_gold(hojas, bronze, log, db, schema_override=schema_confirmado)

    except Exception as e:
        logger.exception(f"Error en procesar_desde_schema_confirmado: {e}")
        _marcar_error(log, db, str(e))


def _pipeline_silver_gold(
    hojas: dict[str, list[list[Any]]],
    bronze: CatalogoFileBronze,
    log: ImportacionLog,
    db: Session,
    schema_override: Optional[FileSchema] = None,
) -> None:
    """
    Núcleo del pipeline: análisis IA → normalización → Silver → Gold.
    Si schema_override se provee, se omite la llamada a GPT para análisis estructural.
    No captura excepciones — el caller es responsable.
    """
    # ── ANÁLISIS ESTRUCTURAL — IA llamada 1/2 (omitida si schema_override) ──
    if schema_override is not None:
        schema = schema_override
    else:
        hojas_preview = {nombre: filas[:60] for nombre, filas in hojas.items()}
        schema, usage_schema = ai_normalizer.analizar_estructura_archivo(hojas_preview)
        _acumular_tokens(log, usage_schema)
    db.commit()

    # ── PREPARAR FILAS COMO DICTS ────────────────────────────────────────
    hojas_dicts = _convertir_hojas_a_dicts(hojas, schema)
    todas_las_filas: list[dict[str, Any]] = []
    for nombre_hoja, filas in hojas_dicts.items():
        for fila in filas:
            todas_las_filas.append({"dato_raw": fila, "hoja": nombre_hoja})

    if not todas_las_filas:
        _marcar_error(log, db, "No se encontraron filas de datos después del encabezado")
        return

    # ── NORMALIZAR MEDIDAS ÚNICAS — IA llamada 2/2 (solo si regex no alcanza)
    raw_medidas_por_fila: list[str] = []
    for item in todas_las_filas:
        fila = item["dato_raw"]
        raw = _extraer_campo_medida(fila, schema)
        raw_medidas_por_fila.append(raw or "")

    regex_cache: dict[str, str | None] = {}
    necesitan_ia: list[str] = []
    for raw in set(raw_medidas_por_fila):
        if not raw:
            continue
        medida_norm, score_rx = normalizar_medida(raw)
        if medida_norm and score_rx >= 0.8:
            regex_cache[raw] = medida_norm
        else:
            necesitan_ia.append(raw)

    medida_cache: dict[str, str | None] = dict(regex_cache)

    if necesitan_ia:
        logger.info(
            f"Importacion {log.id}: "
            f"{len(regex_cache)} medidas por regex, {len(necesitan_ia)} únicas van a IA"
        )
        mapa_ia, usage_medidas = ai_normalizer.normalizar_medidas_unicas(necesitan_ia)
        _acumular_tokens(log, usage_medidas)
        medida_cache.update(mapa_ia)
        db.commit()
    else:
        logger.info(
            f"Importacion {log.id}: "
            f"todas las medidas resueltas por regex ({len(regex_cache)} únicas)"
        )

    # ── PROCESAR FILAS DETERMINÍSTICAMENTE ──────────────────────────────
    registros_normalizados: list[dict[str, Any]] = []
    for i, item in enumerate(todas_las_filas):
        fila    = item["dato_raw"]
        raw_med = raw_medidas_por_fila[i]

        descripcion = _extraer_descripcion(fila, schema)
        medida      = medida_cache.get(raw_med) if raw_med else None
        if not medida:
            medida = _buscar_medida_en_fila(fila)
        existencias = _parsear_existencias(fila, schema)
        precios     = _parsear_precios(fila, schema)
        score, campos_fallidos = _calcular_score(descripcion, medida, precios)

        registros_normalizados.append({
            "descripcion":     descripcion,
            "medida":          medida,
            "existencias":     existencias,
            "precios":         precios or {},
            "score":           score,
            "campos_fallidos": campos_fallidos,
            "hoja":            item["hoja"],
        })

    # ── SILVER ──────────────────────────────────────────────────────────
    # Umbral dinámico: sin columna de precio el máx alcanzable es 0.7
    score_threshold   = 0.7 if not schema.col_precio else SCORE_AUTO_APROBAR
    registros_validos = [r for r in registros_normalizados if r["score"] >= score_threshold]
    registros_desc    = [r for r in registros_normalizados if r["score"] < score_threshold]
    score_prom        = (
        sum(r["score"] for r in registros_normalizados) / len(registros_normalizados)
        if registros_normalizados else 0.0
    )

    silver = CatalogoFileSilver(
        bronze_id=bronze.id,
        importacion_id=log.id,
        cliente_id=log.cliente_id,
        dato_limpio={
            "registros": registros_normalizados,
            "metadata": {
                "schema_detectado": {
                    "header_row":      schema.header_row,
                    "col_descripcion": schema.col_descripcion,
                    "col_medida":      schema.col_medida,
                    "col_existencias": schema.col_existencias,
                    "col_precio":      schema.col_precio,
                    "sheets_type":     schema.sheets_type,
                    "notas":           schema.notas,
                },
                "hojas_procesadas":  list(hojas.keys()),
                "medidas_via_regex": len(regex_cache),
                "medidas_via_ia":    len(necesitan_ia),
                "score_threshold":   score_threshold,
            },
        },
        total_registros=len(registros_normalizados),
        registros_validos=len(registros_validos),
        registros_descartados=len(registros_desc),
        score_promedio=round(score_prom, 4),
        fuente="ia",
        estado="aprobado" if score_prom >= score_threshold else "pendiente",
    )
    db.add(silver)
    db.flush()

    # ── GOLD ─────────────────────────────────────────────────────────────
    gold = CatalogoFileGold(
        silver_id=silver.id,
        importacion_id=log.id,
        cliente_id=log.cliente_id,
        dato_gold={
            "registros": [
                {
                    "descripcion": r["descripcion"],
                    "medida":      r["medida"],
                    "existencias": r["existencias"],
                    "precios":     r["precios"],
                    "hoja":        r.get("hoja"),
                }
                for r in registros_validos
            ]
        },
        total_registros=len(registros_validos),
    )
    db.add(gold)

    # ── ACTUALIZAR LOG ───────────────────────────────────────────────────
    log.procesadas  = len(registros_validos)
    log.pendientes  = len([r for r in registros_normalizados if 0 < r["score"] < score_threshold])
    log.descartadas = len([r for r in registros_normalizados if r["score"] == 0])
    log.estado      = "completado"
    db.commit()

    logger.info(
        f"Importacion {log.id} completada: "
        f"{len(registros_validos)} válidos, {len(registros_desc)} descartados, "
        f"score_prom={score_prom:.2f}, regex={len(regex_cache)} ia={len(necesitan_ia)}"
    )


# ── Bronze endpoint (v1 compatible) ──────────────────────────────────────────

def guardar_en_bronze(
    ruta: Path,
    cliente_id: uuid.UUID,
    nombre_archivo: str,
    tipo: str,
    db: Session,
) -> ImportacionIniciadaResponse:
    """
    Lee el archivo y guarda todas las filas en catalogo_file_bronze.
    No procesa con IA — solo guarda para consulta manual.
    """
    filas_raw = _leer_archivo(ruta)
    total = len(filas_raw)

    log = ImportacionLog(
        cliente_id=cliente_id,
        tipo=tipo,
        nombre_archivo=nombre_archivo,
        estado="procesando",
        total_filas=total,
    )
    db.add(log)
    db.flush()

    db.add(CatalogoFileBronze(
        importacion_id=log.id,
        cliente_id=cliente_id,
        total_filas=total,
        dato_raw={"filas": filas_raw},
    ))

    log.estado = "completado"
    log.procesadas = total
    db.commit()

    try:
        ruta.unlink()
    except Exception:
        pass

    return ImportacionIniciadaResponse(
        importacion_id=log.id,
        mensaje=f"Archivo recibido. {total} filas guardadas correctamente.",
        total_filas_estimadas=total,
    )


# ── Pipeline original (v1) — fallback ────────────────────────────────────────

BATCH_SIZE_V1 = 500

LLANTA_COLUMN_MAP: dict[str, str] = {
    "codigo_interno": "codigo_interno", "codigo": "codigo_interno",
    "sku": "codigo_interno", "clave": "codigo_interno",
    "codigo_barras": "codigo_barras", "barras": "codigo_barras",
    "marca": "marca", "brand": "marca",
    "modelo": "modelo", "model": "modelo",
    "medida": "medida", "size": "medida", "dimension": "medida", "dimensión": "medida",
    "ancho": "ancho", "alto": "alto", "rin": "rin", "llanta": "medida",
    "tipo": "tipo", "type": "tipo", "tipo de producto": "tipo",
    "precio_compra": "precio_compra", "costo": "precio_compra", "cost": "precio_compra",
    "precio_venta": "precio_venta", "venta": "precio_venta",
    "precio": "precio_venta", "price": "precio_venta",
    "existencia": "existencia", "stock": "existencia",
    "qty": "existencia", "cantidad": "existencia",
    "existencia_minima": "existencia_minima", "stock_minimo": "existencia_minima",
    "ubicacion_almacen": "ubicacion_almacen", "ubicacion": "ubicacion_almacen",
}

SERVICIO_COLUMN_MAP: dict[str, str] = {
    "codigo_interno": "codigo_interno", "codigo": "codigo_interno", "clave": "codigo_interno",
    "nombre": "nombre", "name": "nombre", "servicio": "nombre",
    "descripcion": "descripcion", "description": "descripcion",
    "categoria": "categoria", "category": "categoria",
    "precio": "precio", "price": "precio", "costo": "precio",
    "tiempo_estimado_minutos": "tiempo_estimado_minutos",
    "tiempo": "tiempo_estimado_minutos", "minutos": "tiempo_estimado_minutos",
}

_ALL_KNOWN_COLUMNS: set[str] = set(LLANTA_COLUMN_MAP.keys()) | set(SERVICIO_COLUMN_MAP.keys())


def _encontrar_fila_encabezados(rows: list[tuple]) -> int:
    for i, row in enumerate(rows[:10]):
        cols = {str(c).strip().lower() for c in row if c is not None and str(c).strip()}
        if cols & _ALL_KNOWN_COLUMNS:
            return i
    return 0


def _cargar_workbook(ruta: Path):
    try:
        return openpyxl.load_workbook(ruta, read_only=True, data_only=True)
    except TypeError:
        buf = io.BytesIO()
        with zipfile.ZipFile(ruta, "r") as zin, zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zout:
            for item in zin.infolist():
                data = zin.read(item.filename)
                if item.filename == "xl/workbook.xml":
                    text = data.decode("utf-8")
                    text = re.sub(r'\bWindowWidth\b', 'windowWidth', text)
                    text = re.sub(r'\bWindowHeight\b', 'windowHeight', text)
                    text = re.sub(r'\bWindowX\b', 'xWindow', text)
                    text = re.sub(r'\bWindowY\b', 'yWindow', text)
                    data = text.encode("utf-8")
                zout.writestr(item, data)
        buf.seek(0)
        return openpyxl.load_workbook(buf, read_only=True, data_only=True)


def _leer_archivo(ruta: Path) -> list[dict[str, Any]]:
    ext = ruta.suffix.lower()
    if ext == ".xlsx":
        wb = _cargar_workbook(ruta)
        ws = wb.active
        rows = list(ws.iter_rows(values_only=True))
        if not rows:
            return []
        header_idx = _encontrar_fila_encabezados(rows)
        headers = [str(h).strip().lower() if h else "" for h in rows[header_idx]]
        return [dict(zip(headers, row)) for row in rows[header_idx + 1:] if any(v is not None for v in row)]
    elif ext == ".csv":
        with open(ruta, newline="", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            return [{k.strip().lower(): v for k, v in row.items()} for row in reader]
    else:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Formato no soportado. Use .xlsx o .csv",
        )


def _normalizar_fila(fila: dict[str, Any], column_map: dict[str, str]) -> dict[str, Any]:
    resultado: dict[str, Any] = {}
    for col_archivo, valor in fila.items():
        campo = column_map.get(col_archivo.strip().lower())
        if campo and valor is not None and str(valor).strip() != "":
            resultado[campo] = str(valor).strip() if isinstance(valor, str) else valor
    return resultado


def _safe_float_v1(valor: Any) -> float | None:
    try:
        return float(str(valor).replace(",", ".").strip())
    except (ValueError, TypeError):
        return None


def _safe_int_v1(valor: Any) -> int | None:
    try:
        return int(float(str(valor).strip()))
    except (ValueError, TypeError):
        return None


def importar_llantas(ruta: Path, cliente_id: uuid.UUID, db: Session) -> CatalogImportResult:
    filas_raw = _leer_archivo(ruta)
    if filas_raw:
        logger.warning("Columnas detectadas en xlsx: %s", list(filas_raw[0].keys()))
    resultado = CatalogImportResult()
    batch: list[dict] = []
    _llantas_borradas = False

    for num, fila in enumerate(filas_raw, start=2):
        normalizado = _normalizar_fila(fila, LLANTA_COLUMN_MAP)
        marca = normalizado.get("marca")

        medida = normalizado.get("medida")
        if not medida:
            ancho = _safe_int_v1(normalizado.get("ancho"))
            alto  = _safe_int_v1(normalizado.get("alto"))
            rin   = _safe_int_v1(normalizado.get("rin"))
            if ancho and alto and rin:
                medida = f"{ancho}/{alto}R{rin}"

        precio_venta = _safe_float_v1(normalizado.get("precio_venta")) or 0.0

        if not marca:
            resultado.errors.append({"fila": num, "campo": "marca", "error": "Campo obligatorio"})
            resultado.skipped += 1
            continue
        if not medida:
            resultado.errors.append({"fila": num, "campo": "medida", "error": "Campo obligatorio"})
            resultado.skipped += 1
            continue

        row = {
            "id": uuid.uuid4(), "cliente_id": cliente_id,
            "marca": marca, "medida": medida, "precio_venta": precio_venta,
            "modelo":          normalizado.get("modelo"),
            "codigo_interno":  normalizado.get("codigo_interno"),
            "codigo_barras":   normalizado.get("codigo_barras"),
            "tipo":            normalizado.get("tipo"),
            "precio_compra":   _safe_float_v1(normalizado.get("precio_compra")),
            "existencia":      _safe_int_v1(normalizado.get("existencia")) or 0,
            "existencia_minima": _safe_int_v1(normalizado.get("existencia_minima")) or 0,
            "ubicacion_almacen": normalizado.get("ubicacion_almacen"),
            "activo": True,
        }
        batch.append(row)

        if len(batch) >= BATCH_SIZE_V1:
            if not _llantas_borradas:
                db.execute(delete(CatalogoLlanta).where(CatalogoLlanta.cliente_id == cliente_id))
                _llantas_borradas = True
            _flush_llantas(batch, db, resultado)
            batch = []

    if batch:
        if not _llantas_borradas:
            db.execute(delete(CatalogoLlanta).where(CatalogoLlanta.cliente_id == cliente_id))
        _flush_llantas(batch, db, resultado)

    try:
        ruta.unlink()
    except Exception:
        pass

    return resultado


def _flush_llantas(batch: list[dict], db: Session, resultado: CatalogImportResult) -> None:
    db.execute(insert(CatalogoLlanta).values(batch))
    db.commit()
    resultado.imported += len(batch)


def importar_servicios(ruta: Path, cliente_id: uuid.UUID, db: Session) -> ServicioImportResult:
    filas_raw = _leer_archivo(ruta)
    resultado = ServicioImportResult()
    batch: list[dict] = []

    for num, fila in enumerate(filas_raw, start=2):
        normalizado = _normalizar_fila(fila, SERVICIO_COLUMN_MAP)
        nombre = normalizado.get("nombre")
        precio = _safe_float_v1(normalizado.get("precio"))

        if not nombre:
            resultado.errors.append({"fila": num, "campo": "nombre", "error": "Campo obligatorio"})
            resultado.skipped += 1
            continue
        if precio is None:
            resultado.errors.append({"fila": num, "campo": "precio", "error": "Campo obligatorio o valor inválido"})
            resultado.skipped += 1
            continue

        row = {
            "id": uuid.uuid4(), "cliente_id": cliente_id,
            "nombre": nombre, "precio": precio,
            "codigo_interno":          normalizado.get("codigo_interno"),
            "descripcion":             normalizado.get("descripcion"),
            "categoria":               normalizado.get("categoria"),
            "tiempo_estimado_minutos": _safe_int_v1(normalizado.get("tiempo_estimado_minutos")),
            "activo": True,
        }
        batch.append(row)

        if len(batch) >= BATCH_SIZE_V1:
            _flush_servicios(batch, db, resultado)
            batch = []

    if batch:
        _flush_servicios(batch, db, resultado)

    try:
        ruta.unlink()
    except Exception:
        pass

    return resultado


def _flush_servicios(batch: list[dict], db: Session, resultado: ServicioImportResult) -> None:
    stmt = pg_insert(Servicio).values(batch)
    stmt = stmt.on_conflict_do_update(
        index_elements=["cliente_id", "codigo_interno"],
        set_={
            "nombre":      stmt.excluded.nombre,
            "descripcion": stmt.excluded.descripcion,
            "categoria":   stmt.excluded.categoria,
            "precio":      stmt.excluded.precio,
            "tiempo_estimado_minutos": stmt.excluded.tiempo_estimado_minutos,
            "updated_at":  func.now(),
        },
        where=(Servicio.codigo_interno.isnot(None)),
    )
    db.execute(stmt)
    db.commit()
    resultado.imported += len(batch)
