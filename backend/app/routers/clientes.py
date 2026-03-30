import uuid
from typing import Optional
from fastapi import APIRouter, Depends, File, UploadFile, status, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.core.dependencies import get_db, get_current_user, require_role
from app.models.usuario import Usuario
from app.models.config_facturacion import ConfigFacturacion
from app.schemas.cliente import ClienteCreate, ClienteUpdate, ClienteRead, ClienteReadFull
from app.schemas.config_facturacion import ConfigFacturacionCreate, ConfigFacturacionRead
from app.schemas.common import PaginatedResponse, MessageResponse
from app.services import cliente_service
from app.services import pdf_extractor

router = APIRouter()


class ConstanciaAnalisisResponse(BaseModel):
    rfc: Optional[str] = None
    razon_social: Optional[str] = None
    regimen_fiscal: Optional[str] = None
    codigo_postal_fiscal: Optional[str] = None
    curp: Optional[str] = None
    fecha_inicio_operaciones: Optional[str] = None
    estado_padron: Optional[str] = None
    domicilio_calle: Optional[str] = None
    domicilio_colonia: Optional[str] = None
    domicilio_municipio: Optional[str] = None
    domicilio_estado: Optional[str] = None
    actividades_economicas: list[str] = []
    obligaciones: list[str] = []
    texto_crudo: Optional[str] = None


@router.post("/analizar-constancia", response_model=ConstanciaAnalisisResponse)
async def analizar_constancia(
    archivo: UploadFile = File(...),
    _: Usuario = require_role("admin", "capturista"),
):
    if archivo.content_type != "application/pdf":
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Solo se aceptan archivos PDF",
        )
    contenido = await archivo.read()
    datos = pdf_extractor.extraer_datos_constancia(contenido)
    return ConstanciaAnalisisResponse(**datos)


@router.get("/", response_model=PaginatedResponse[ClienteReadFull])
def listar_clientes(
    page: int = 1,
    size: int = 20,
    busqueda: str | None = None,
    activo: bool | None = None,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return cliente_service.listar_clientes(db, page, size, busqueda, activo)


@router.post("/", response_model=ClienteRead, status_code=status.HTTP_201_CREATED)
def crear_cliente(
    data: ClienteCreate,
    current_user: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    cliente = cliente_service.crear_cliente(data, db, current_user.id)
    return ClienteRead.model_validate(cliente)


@router.get("/{cliente_id}", response_model=ClienteReadFull)
def obtener_cliente(
    cliente_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cliente = cliente_service.obtener_cliente(cliente_id, db)
    return ClienteReadFull.model_validate(cliente)


@router.put("/{cliente_id}", response_model=ClienteRead)
def actualizar_cliente(
    cliente_id: uuid.UUID,
    data: ClienteUpdate,
    current_user: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    cliente = cliente_service.actualizar_cliente(cliente_id, data, db, current_user.id)
    return ClienteRead.model_validate(cliente)


@router.put("/{cliente_id}/datos-generales", response_model=ClienteRead)
def actualizar_datos_generales(
    cliente_id: uuid.UUID,
    data: ClienteCreate,
    current_user: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    cliente = cliente_service.actualizar_datos_generales(
        cliente_id,
        nombre_comercial=data.nombre_comercial,
        notas=data.notas,
        datos_fiscales_data=data.datos_fiscales.model_dump(exclude_none=True),
        db=db,
        usuario_id=current_user.id,
    )
    return ClienteRead.model_validate(cliente)


@router.put("/{cliente_id}/config-facturacion", response_model=ConfigFacturacionRead)
def upsert_config_facturacion(
    cliente_id: uuid.UUID,
    data: ConfigFacturacionCreate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    cliente_service.obtener_cliente(cliente_id, db)
    cf = db.execute(
        select(ConfigFacturacion).where(ConfigFacturacion.cliente_id == cliente_id)
    ).scalar_one_or_none()
    if cf:
        for field, value in data.model_dump().items():
            setattr(cf, field, value)
    else:
        cf = ConfigFacturacion(cliente_id=cliente_id, **data.model_dump())
        db.add(cf)
    db.commit()
    db.refresh(cf)
    return ConfigFacturacionRead.model_validate(cf)


@router.delete("/{cliente_id}", response_model=MessageResponse)
def desactivar_cliente(
    cliente_id: uuid.UUID,
    current_user: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    cliente_service.desactivar_cliente(cliente_id, db, current_user.id)
    return MessageResponse(message="Cliente desactivado correctamente")
