import uuid
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.core.dependencies import get_db
from app.models.cliente import Cliente
from app.models.sucursal import Sucursal
from app.models.agente import Agente
from app.models.direccion import Direccion
from app.models.horario_atencion import HorarioAtencion
from app.models.config_facturacion import ConfigFacturacion
from app.schemas.cliente import ClienteCreate, ClienteRead, ClienteReadFull
from app.schemas.sucursal import SucursalCreate, SucursalRead
from app.schemas.agente import AgenteCreate, AgenteRead
from app.schemas.config_facturacion import ConfigFacturacionCreate, ConfigFacturacionRead
from app.schemas.importacion import ImportacionIniciadaResponse
from app.schemas.common import MessageResponse
from app.services import cliente_service, invitacion_service
from app.services import excel_parser, file_service

router = APIRouter()


def _get_cliente_onboarding(cliente_id: uuid.UUID, db: Session) -> Cliente:
    """Obtiene un cliente y verifica que fue creado vía onboarding público."""
    cliente = db.get(Cliente, cliente_id)
    if not cliente:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cliente no encontrado")
    if cliente.origen != "onboarding":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acceso no permitido")
    return cliente


@router.get("/validar")
def validar_token(token: uuid.UUID, db: Session = Depends(get_db)):
    invitacion_service.validar_token(token, db)
    return {"valido": True}


@router.post("/cliente", response_model=ClienteRead, status_code=status.HTTP_201_CREATED)
def crear_cliente(
    token: uuid.UUID,
    data: ClienteCreate,
    db: Session = Depends(get_db),
):
    # Validar token (lanza 404/410 si no es válido)
    invitacion = invitacion_service.validar_token(token, db)

    cliente = cliente_service.crear_cliente(data, db, usuario_id=None, origen="onboarding")

    # Marcar token como usado con el cliente recién creado
    invitacion_service.marcar_usada(token, cliente.id, db)

    return ClienteRead.model_validate(cliente)


@router.get("/cliente/{cliente_id}", response_model=ClienteReadFull)
def obtener_cliente(
    cliente_id: uuid.UUID,
    token: uuid.UUID,
    db: Session = Depends(get_db),
):
    invitacion_service.validar_token_para_cliente(token, cliente_id, db)
    cliente = _get_cliente_onboarding(cliente_id, db)
    return ClienteReadFull.model_validate(cliente)


@router.put("/cliente/{cliente_id}/datos-generales", response_model=ClienteRead)
def actualizar_datos_generales(
    cliente_id: uuid.UUID,
    token: uuid.UUID,
    data: ClienteCreate,
    db: Session = Depends(get_db),
):
    invitacion_service.validar_token_para_cliente(token, cliente_id, db)
    _get_cliente_onboarding(cliente_id, db)
    cliente = cliente_service.actualizar_datos_generales(
        cliente_id,
        nombre_comercial=data.nombre_comercial,
        notas=data.notas,
        datos_fiscales_data=data.datos_fiscales.model_dump(exclude_none=True),
        db=db,
        usuario_id=None,
    )
    return ClienteRead.model_validate(cliente)


# ── SUCURSALES ────────────────────────────────────────────────────────────────

@router.get("/cliente/{cliente_id}/sucursales")
def listar_sucursales(
    cliente_id: uuid.UUID,
    token: uuid.UUID,
    db: Session = Depends(get_db),
):
    invitacion_service.validar_token_para_cliente(token, cliente_id, db)
    _get_cliente_onboarding(cliente_id, db)
    items = db.execute(
        select(Sucursal).where(Sucursal.cliente_id == cliente_id, Sucursal.activo == True)
    ).scalars().all()
    return [SucursalRead.model_validate(s) for s in items]


@router.post("/cliente/{cliente_id}/sucursales", response_model=SucursalRead, status_code=status.HTTP_201_CREATED)
def crear_sucursal(
    cliente_id: uuid.UUID,
    token: uuid.UUID,
    data: SucursalCreate,
    db: Session = Depends(get_db),
):
    invitacion_service.validar_token_para_cliente(token, cliente_id, db)
    _get_cliente_onboarding(cliente_id, db)

    sucursal = Sucursal(
        cliente_id=cliente_id,
        nombre_sucursal=data.nombre_sucursal,
        es_matriz=data.es_matriz,
        notas=data.notas,
    )
    db.add(sucursal)
    db.flush()

    if data.direccion:
        db.add(Direccion(sucursal_id=sucursal.id, **data.direccion.model_dump(exclude_none=True)))

    for h in data.horarios:
        db.add(HorarioAtencion(sucursal_id=sucursal.id, **h.model_dump(exclude_none=True)))

    db.commit()
    db.refresh(sucursal)
    return SucursalRead.model_validate(sucursal)


@router.delete("/sucursales/{sucursal_id}", response_model=MessageResponse)
def desactivar_sucursal(
    sucursal_id: uuid.UUID,
    token: uuid.UUID,
    db: Session = Depends(get_db),
):
    invitacion_service.validar_token(token, db)
    sucursal = db.get(Sucursal, sucursal_id)
    if not sucursal:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sucursal no encontrada")
    _get_cliente_onboarding(sucursal.cliente_id, db)
    sucursal.activo = False
    db.commit()
    return MessageResponse(message="Sucursal desactivada")


# ── AGENTES ───────────────────────────────────────────────────────────────────

@router.get("/cliente/{cliente_id}/agentes")
def listar_agentes(
    cliente_id: uuid.UUID,
    token: uuid.UUID,
    db: Session = Depends(get_db),
):
    invitacion_service.validar_token_para_cliente(token, cliente_id, db)
    _get_cliente_onboarding(cliente_id, db)
    items = db.execute(
        select(Agente).where(Agente.cliente_id == cliente_id, Agente.activo == True)
    ).scalars().all()
    return [AgenteRead.model_validate(a) for a in items]


@router.post("/cliente/{cliente_id}/agentes", response_model=AgenteRead, status_code=status.HTTP_201_CREATED)
def crear_agente(
    cliente_id: uuid.UUID,
    token: uuid.UUID,
    data: AgenteCreate,
    db: Session = Depends(get_db),
):
    invitacion_service.validar_token_para_cliente(token, cliente_id, db)
    _get_cliente_onboarding(cliente_id, db)

    agente = Agente(
        cliente_id=cliente_id,
        nombre=data.nombre,
        telefono=data.telefono,
        email=data.email,
        puesto=data.puesto,
        notas=data.notas,
    )
    db.add(agente)
    db.commit()
    db.refresh(agente)
    return AgenteRead.model_validate(agente)


@router.delete("/agentes/{agente_id}", response_model=MessageResponse)
def desactivar_agente(
    agente_id: uuid.UUID,
    token: uuid.UUID,
    db: Session = Depends(get_db),
):
    invitacion_service.validar_token(token, db)
    agente = db.get(Agente, agente_id)
    if not agente:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agente no encontrado")
    _get_cliente_onboarding(agente.cliente_id, db)
    agente.activo = False
    db.commit()
    return MessageResponse(message="Agente desactivado")


# ── CONFIG FACTURACIÓN ────────────────────────────────────────────────────────

@router.put("/cliente/{cliente_id}/config-facturacion", response_model=ConfigFacturacionRead)
def upsert_config_facturacion(
    cliente_id: uuid.UUID,
    token: uuid.UUID,
    data: ConfigFacturacionCreate,
    db: Session = Depends(get_db),
):
    invitacion_service.validar_token_para_cliente(token, cliente_id, db)
    _get_cliente_onboarding(cliente_id, db)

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


# ── CATÁLOGOS ─────────────────────────────────────────────────────────────────

@router.post("/cliente/{cliente_id}/catalogos/llantas", response_model=ImportacionIniciadaResponse)
async def importar_llantas(
    cliente_id: uuid.UUID,
    token: uuid.UUID,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    invitacion_service.validar_token_para_cliente(token, cliente_id, db)
    _get_cliente_onboarding(cliente_id, db)
    ruta, _ = await file_service.guardar_catalogo(file)
    return excel_parser.guardar_en_bronze(ruta, cliente_id, file.filename or "archivo", "llantas", db)


@router.post("/cliente/{cliente_id}/catalogos/servicios", response_model=ImportacionIniciadaResponse)
async def importar_servicios(
    cliente_id: uuid.UUID,
    token: uuid.UUID,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    invitacion_service.validar_token_para_cliente(token, cliente_id, db)
    _get_cliente_onboarding(cliente_id, db)
    ruta, _ = await file_service.guardar_catalogo(file)
    return excel_parser.guardar_en_bronze(ruta, cliente_id, file.filename or "archivo", "servicios", db)
