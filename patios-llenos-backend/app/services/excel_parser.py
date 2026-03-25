import csv
import uuid
from pathlib import Path
from typing import Any

import openpyxl
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy import func

from app.models.catalogo_llanta import CatalogoLlanta
from app.models.servicio import Servicio
from app.schemas.catalogo_llanta import CatalogImportResult
from app.schemas.servicio import ServicioImportResult

BATCH_SIZE = 500

# Mapeo flexible de columnas para llantas (alias → campo del modelo)
LLANTA_COLUMN_MAP: dict[str, str] = {
    "codigo_interno": "codigo_interno",
    "codigo": "codigo_interno",
    "sku": "codigo_interno",
    "clave": "codigo_interno",
    "codigo_barras": "codigo_barras",
    "barras": "codigo_barras",
    "marca": "marca",
    "brand": "marca",
    "modelo": "modelo",
    "model": "modelo",
    "medida": "medida",
    "size": "medida",
    "dimension": "medida",
    "dimensión": "medida",
    "tipo": "tipo",
    "type": "tipo",
    "precio_compra": "precio_compra",
    "costo": "precio_compra",
    "cost": "precio_compra",
    "precio_venta": "precio_venta",
    "venta": "precio_venta",
    "precio": "precio_venta",
    "price": "precio_venta",
    "existencia": "existencia",
    "stock": "existencia",
    "qty": "existencia",
    "cantidad": "existencia",
    "existencia_minima": "existencia_minima",
    "stock_minimo": "existencia_minima",
    "min_stock": "existencia_minima",
    "ubicacion_almacen": "ubicacion_almacen",
    "ubicacion": "ubicacion_almacen",
    "location": "ubicacion_almacen",
}

# Mapeo flexible para servicios
SERVICIO_COLUMN_MAP: dict[str, str] = {
    "codigo_interno": "codigo_interno",
    "codigo": "codigo_interno",
    "clave": "codigo_interno",
    "nombre": "nombre",
    "name": "nombre",
    "servicio": "nombre",
    "descripcion": "descripcion",
    "description": "descripcion",
    "categoria": "categoria",
    "category": "categoria",
    "precio": "precio",
    "price": "precio",
    "costo": "precio",
    "tiempo_estimado_minutos": "tiempo_estimado_minutos",
    "tiempo": "tiempo_estimado_minutos",
    "minutos": "tiempo_estimado_minutos",
    "duration": "tiempo_estimado_minutos",
}


def _leer_archivo(ruta: Path) -> list[dict[str, Any]]:
    """Lee un Excel o CSV y retorna lista de dicts con los datos."""
    ext = ruta.suffix.lower()
    if ext == ".xlsx":
        wb = openpyxl.load_workbook(ruta, read_only=True, data_only=True)
        ws = wb.active
        rows = list(ws.iter_rows(values_only=True))
        if not rows:
            return []
        headers = [str(h).strip().lower() if h else "" for h in rows[0]]
        return [dict(zip(headers, row)) for row in rows[1:] if any(v is not None for v in row)]
    elif ext == ".csv":
        with open(ruta, newline="", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            return [
                {k.strip().lower(): v for k, v in row.items()}
                for row in reader
            ]
    else:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Formato no soportado. Use .xlsx o .csv",
        )


def _normalizar_fila(
    fila: dict[str, Any],
    column_map: dict[str, str],
) -> dict[str, Any]:
    """Convierte los nombres de columna del archivo al nombre del campo del modelo."""
    resultado: dict[str, Any] = {}
    for col_archivo, valor in fila.items():
        campo = column_map.get(col_archivo.strip().lower())
        if campo and valor is not None and str(valor).strip() != "":
            resultado[campo] = str(valor).strip() if isinstance(valor, str) else valor
    return resultado


def _safe_float(valor: Any) -> float | None:
    try:
        return float(str(valor).replace(",", ".").strip())
    except (ValueError, TypeError):
        return None


def _safe_int(valor: Any) -> int | None:
    try:
        return int(float(str(valor).strip()))
    except (ValueError, TypeError):
        return None


def importar_llantas(
    ruta: Path,
    cliente_id: uuid.UUID,
    db: Session,
) -> CatalogImportResult:
    """
    Parsea un archivo Excel/CSV de llantas y hace upsert en la BD.
    Conflicto por (cliente_id, codigo_interno) si existe, si no inserta nuevo.
    """
    filas_raw = _leer_archivo(ruta)
    resultado = CatalogImportResult()
    batch: list[dict] = []

    for num, fila in enumerate(filas_raw, start=2):  # +2 porque la fila 1 es encabezado
        normalizado = _normalizar_fila(fila, LLANTA_COLUMN_MAP)

        # Campos obligatorios
        marca = normalizado.get("marca")
        medida = normalizado.get("medida")
        precio_venta = _safe_float(normalizado.get("precio_venta"))

        if not marca:
            resultado.errors.append({"fila": num, "campo": "marca", "error": "Campo obligatorio"})
            resultado.skipped += 1
            continue
        if not medida:
            resultado.errors.append({"fila": num, "campo": "medida", "error": "Campo obligatorio"})
            resultado.skipped += 1
            continue
        if precio_venta is None:
            resultado.errors.append({"fila": num, "campo": "precio_venta", "error": "Campo obligatorio o valor inválido"})
            resultado.skipped += 1
            continue

        row = {
            "id": uuid.uuid4(),
            "cliente_id": cliente_id,
            "marca": marca,
            "medida": medida,
            "precio_venta": precio_venta,
            "modelo": normalizado.get("modelo"),
            "codigo_interno": normalizado.get("codigo_interno"),
            "codigo_barras": normalizado.get("codigo_barras"),
            "tipo": normalizado.get("tipo"),
            "precio_compra": _safe_float(normalizado.get("precio_compra")),
            "existencia": _safe_int(normalizado.get("existencia")) or 0,
            "existencia_minima": _safe_int(normalizado.get("existencia_minima")) or 0,
            "ubicacion_almacen": normalizado.get("ubicacion_almacen"),
            "activo": True,
        }
        batch.append(row)

        if len(batch) >= BATCH_SIZE:
            _flush_llantas(batch, db, resultado)
            batch = []

    if batch:
        _flush_llantas(batch, db, resultado)

    # Limpiar archivo temporal
    try:
        ruta.unlink()
    except Exception:
        pass

    return resultado


def _flush_llantas(batch: list[dict], db: Session, resultado: CatalogImportResult) -> None:
    stmt = pg_insert(CatalogoLlanta).values(batch)
    stmt = stmt.on_conflict_do_update(
        index_elements=["cliente_id", "codigo_interno"],
        set_={
            "marca": stmt.excluded.marca,
            "modelo": stmt.excluded.modelo,
            "medida": stmt.excluded.medida,
            "tipo": stmt.excluded.tipo,
            "precio_compra": stmt.excluded.precio_compra,
            "precio_venta": stmt.excluded.precio_venta,
            "existencia": stmt.excluded.existencia,
            "existencia_minima": stmt.excluded.existencia_minima,
            "ubicacion_almacen": stmt.excluded.ubicacion_almacen,
            "updated_at": func.now(),
        },
        where=(CatalogoLlanta.codigo_interno.isnot(None)),
    )
    db.execute(stmt)
    db.commit()
    resultado.imported += len(batch)


def importar_servicios(
    ruta: Path,
    cliente_id: uuid.UUID,
    db: Session,
) -> ServicioImportResult:
    """Parsea un archivo Excel/CSV de servicios y hace upsert en la BD."""
    filas_raw = _leer_archivo(ruta)
    resultado = ServicioImportResult()
    batch: list[dict] = []

    for num, fila in enumerate(filas_raw, start=2):
        normalizado = _normalizar_fila(fila, SERVICIO_COLUMN_MAP)

        nombre = normalizado.get("nombre")
        precio = _safe_float(normalizado.get("precio"))

        if not nombre:
            resultado.errors.append({"fila": num, "campo": "nombre", "error": "Campo obligatorio"})
            resultado.skipped += 1
            continue
        if precio is None:
            resultado.errors.append({"fila": num, "campo": "precio", "error": "Campo obligatorio o valor inválido"})
            resultado.skipped += 1
            continue

        row = {
            "id": uuid.uuid4(),
            "cliente_id": cliente_id,
            "nombre": nombre,
            "precio": precio,
            "codigo_interno": normalizado.get("codigo_interno"),
            "descripcion": normalizado.get("descripcion"),
            "categoria": normalizado.get("categoria"),
            "tiempo_estimado_minutos": _safe_int(normalizado.get("tiempo_estimado_minutos")),
            "activo": True,
        }
        batch.append(row)

        if len(batch) >= BATCH_SIZE:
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
            "nombre": stmt.excluded.nombre,
            "descripcion": stmt.excluded.descripcion,
            "categoria": stmt.excluded.categoria,
            "precio": stmt.excluded.precio,
            "tiempo_estimado_minutos": stmt.excluded.tiempo_estimado_minutos,
            "updated_at": func.now(),
        },
        where=(Servicio.codigo_interno.isnot(None)),
    )
    db.execute(stmt)
    db.commit()
    resultado.imported += len(batch)
