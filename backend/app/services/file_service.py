import uuid
import shutil
from pathlib import Path
from fastapi import HTTPException, UploadFile, status

from app.config import settings

ALLOWED_DOCUMENT_MIME = {
    "application/pdf",
    "image/jpeg",
    "image/png",
}

ALLOWED_CATALOG_MIME = {
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",  # .xlsx
    "text/csv",
    "application/csv",
    "text/plain",
}

MAX_SIZE_BYTES = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024

# Magic bytes para validación real del contenido del archivo
# (no se puede falsificar solo cambiando la extensión)
_XLSX_MAGIC = b"PK\x03\x04"       # XLSX = archivo ZIP internamente
_XLS_MAGIC  = b"\xd0\xcf\x11\xe0"  # XLS formato antiguo


def _validar_magic_bytes_catalogo(content: bytes, filename: str) -> str:
    """
    Valida que el contenido del archivo coincida con su tipo real.
    Retorna el tipo detectado: 'xlsx' | 'csv'.
    Lanza HTTP 415 si el contenido no corresponde a ningún formato permitido.
    """
    if content[:4] == _XLSX_MAGIC:
        return "xlsx"

    if content[:4] == _XLS_MAGIC:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Formato .xls (Excel antiguo) no soportado. Guarda el archivo como .xlsx o .csv",
        )

    # CSV no tiene magic bytes — verificar que sea texto UTF-8 válido con delimitadores
    try:
        primera_linea = content[:2048].decode("utf-8-sig")
        tiene_delimitador = any(c in primera_linea for c in (",", ";", "\t"))
        if tiene_delimitador:
            return "csv"
    except (UnicodeDecodeError, ValueError):
        pass

    # Si la extensión es .csv pero el contenido no es texto válido, rechazar
    extension = Path(filename).suffix.lower()
    if extension == ".csv":
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="El archivo .csv no parece ser texto válido. Verifica el encoding (debe ser UTF-8).",
        )

    raise HTTPException(
        status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
        detail="El archivo no es un Excel (.xlsx) ni CSV válido. Verifica que no esté corrupto.",
    )


def _safe_filename(original: str, prefix: str) -> str:
    suffix = Path(original).suffix.lower()
    return f"{prefix}_{uuid.uuid4().hex}{suffix}"


async def guardar_documento(
    file: UploadFile,
    subfolder: str,
    prefix: str,
) -> tuple[str, str, int]:
    """
    Guarda un archivo de documento (PDF, imagen).
    Retorna (url_relativa, mime_type, tamanio_bytes).
    """
    if file.content_type not in ALLOWED_DOCUMENT_MIME:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Tipo de archivo no permitido: {file.content_type}. "
                   f"Permitidos: PDF, JPEG, PNG",
        )

    upload_root = Path(settings.UPLOAD_DIR)
    dest_dir = upload_root / subfolder
    dest_dir.mkdir(parents=True, exist_ok=True)

    filename = _safe_filename(file.filename or "archivo", prefix)
    dest_path = dest_dir / filename

    content = await file.read()
    if len(content) > MAX_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"El archivo supera el límite de {settings.MAX_UPLOAD_SIZE_MB} MB",
        )

    with open(dest_path, "wb") as f:
        f.write(content)

    url_relativa = f"{subfolder}/{filename}"
    return url_relativa, file.content_type, len(content)


async def guardar_catalogo(file: UploadFile) -> tuple[Path, str]:
    """
    Guarda un archivo de catálogo (Excel/CSV) en la carpeta temp.
    Valida el contenido real por magic bytes (no solo la extensión).
    Retorna (ruta_absoluta, tipo_detectado) donde tipo es 'xlsx' | 'csv'.
    """
    content = await file.read()

    if len(content) > MAX_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"El archivo supera el límite de {settings.MAX_UPLOAD_SIZE_MB} MB",
        )

    # Validación real por contenido, no por extensión ni MIME type
    tipo_detectado = _validar_magic_bytes_catalogo(content, file.filename or "catalogo")

    upload_root = Path(settings.UPLOAD_DIR)
    temp_dir = upload_root / "temp"
    temp_dir.mkdir(parents=True, exist_ok=True)

    filename = _safe_filename(file.filename or "catalogo", "cat")
    dest_path = temp_dir / filename

    with open(dest_path, "wb") as f:
        f.write(content)

    return dest_path, tipo_detectado


def eliminar_archivo(url_relativa: str) -> None:
    """Elimina un archivo del disco dado su path relativo."""
    ruta = Path(settings.UPLOAD_DIR) / url_relativa
    if ruta.exists():
        ruta.unlink()
