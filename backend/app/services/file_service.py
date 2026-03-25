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


async def guardar_catalogo(file: UploadFile) -> Path:
    """
    Guarda un archivo de catálogo (Excel/CSV) en la carpeta temp.
    Retorna la ruta absoluta del archivo temporal.
    """
    if file.content_type not in ALLOWED_CATALOG_MIME:
        # Algunos navegadores envían text/plain para CSV
        extension = Path(file.filename or "").suffix.lower()
        if extension not in {".xlsx", ".csv"}:
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail="Formato no soportado. Use .xlsx o .csv",
            )

    upload_root = Path(settings.UPLOAD_DIR)
    temp_dir = upload_root / "temp"
    temp_dir.mkdir(parents=True, exist_ok=True)

    filename = _safe_filename(file.filename or "catalogo", "cat")
    dest_path = temp_dir / filename

    content = await file.read()
    if len(content) > MAX_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"El archivo supera el límite de {settings.MAX_UPLOAD_SIZE_MB} MB",
        )

    with open(dest_path, "wb") as f:
        f.write(content)

    return dest_path


def eliminar_archivo(url_relativa: str) -> None:
    """Elimina un archivo del disco dado su path relativo."""
    ruta = Path(settings.UPLOAD_DIR) / url_relativa
    if ruta.exists():
        ruta.unlink()
