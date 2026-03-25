import uuid
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.core.dependencies import get_db, get_current_user
from app.models.usuario import Usuario
from app.models.documento import Documento
from app.schemas.documento import DocumentoRead
from app.schemas.common import MessageResponse
from app.services import file_service
from app.config import settings

router = APIRouter()


@router.get("/", response_model=list[DocumentoRead])
def listar_documentos(
    cliente_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.execute(
        select(Documento).where(Documento.cliente_id == cliente_id, Documento.activo == True)
    ).scalars().all()
    return [DocumentoRead.model_validate(d) for d in items]


@router.post("/", response_model=DocumentoRead, status_code=status.HTTP_201_CREATED)
async def subir_documento(
    cliente_id: uuid.UUID,
    tipo_documento: str = Form(...),
    file: UploadFile = File(...),
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    url_relativa, mime_type, tamanio = await file_service.guardar_documento(
        file,
        subfolder="cedulas_fiscales" if tipo_documento == "cedula_fiscal" else "documentos",
        prefix=str(cliente_id)[:8],
    )
    doc = Documento(
        cliente_id=cliente_id,
        tipo_documento=tipo_documento,
        nombre_archivo=file.filename or "documento",
        url_archivo=url_relativa,
        mime_type=mime_type,
        tamanio_bytes=tamanio,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return DocumentoRead.model_validate(doc)


@router.get("/{documento_id}/download")
def descargar_documento(
    documento_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.get(Documento, documento_id)
    if not doc or not doc.activo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Documento no encontrado")

    ruta_absoluta = Path(settings.UPLOAD_DIR) / doc.url_archivo
    if not ruta_absoluta.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Archivo no encontrado en el servidor",
        )
    return FileResponse(
        path=str(ruta_absoluta),
        filename=doc.nombre_archivo,
        media_type=doc.mime_type or "application/octet-stream",
    )


@router.delete("/{documento_id}", response_model=MessageResponse)
def eliminar_documento(
    documento_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.get(Documento, documento_id)
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Documento no encontrado")
    doc.activo = False
    db.commit()
    # También eliminar del disco (opcional)
    file_service.eliminar_archivo(doc.url_archivo)
    return MessageResponse(message="Documento eliminado correctamente")
