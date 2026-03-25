import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.core.dependencies import get_db, get_current_user, require_role
from app.models.usuario import Usuario
from app.models.sucursal import Sucursal
from app.models.direccion import Direccion
from app.models.horario_atencion import HorarioAtencion
from app.schemas.sucursal import SucursalCreate, SucursalUpdate, SucursalRead, SucursalReadFull
from app.schemas.common import PaginatedResponse, MessageResponse

router = APIRouter()


def _get_sucursal(sucursal_id: uuid.UUID, db: Session) -> Sucursal:
    s = db.get(Sucursal, sucursal_id)
    if not s:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sucursal no encontrada")
    return s


@router.get("/", response_model=PaginatedResponse[SucursalRead])
def listar_sucursales(
    cliente_id: uuid.UUID | None = None,
    page: int = 1,
    size: int = 20,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(Sucursal).where(Sucursal.activo == True)
    if cliente_id:
        query = query.where(Sucursal.cliente_id == cliente_id)
    total_items = db.execute(query).scalars().all()
    total = len(total_items)
    offset = (page - 1) * size
    items = db.execute(query.order_by(Sucursal.nombre_sucursal).offset(offset).limit(size)).scalars().all()
    return PaginatedResponse(
        items=[SucursalRead.model_validate(s) for s in items],
        total=total, page=page, size=size, pages=max(1, -(-total // size)),
    )


@router.post("/", response_model=SucursalRead, status_code=status.HTTP_201_CREATED)
def crear_sucursal(
    cliente_id: uuid.UUID,
    data: SucursalCreate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    sucursal = Sucursal(
        cliente_id=cliente_id,
        nombre_sucursal=data.nombre_sucursal,
        es_matriz=data.es_matriz,
        notas=data.notas,
    )
    db.add(sucursal)
    db.flush()

    if data.direccion:
        direccion = Direccion(sucursal_id=sucursal.id, **data.direccion.model_dump(exclude_none=True))
        db.add(direccion)

    for h in data.horarios:
        horario = HorarioAtencion(sucursal_id=sucursal.id, **h.model_dump(exclude_none=True))
        db.add(horario)

    db.commit()
    db.refresh(sucursal)
    return SucursalRead.model_validate(sucursal)


@router.get("/{sucursal_id}", response_model=SucursalReadFull)
def obtener_sucursal(
    sucursal_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return SucursalReadFull.model_validate(_get_sucursal(sucursal_id, db))


@router.put("/{sucursal_id}", response_model=SucursalRead)
def actualizar_sucursal(
    sucursal_id: uuid.UUID,
    data: SucursalUpdate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    sucursal = _get_sucursal(sucursal_id, db)
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(sucursal, field, value)
    db.commit()
    db.refresh(sucursal)
    return SucursalRead.model_validate(sucursal)


@router.delete("/{sucursal_id}", response_model=MessageResponse)
def desactivar_sucursal(
    sucursal_id: uuid.UUID,
    _: Usuario = require_role("admin"),
    db: Session = Depends(get_db),
):
    sucursal = _get_sucursal(sucursal_id, db)
    sucursal.activo = False
    db.commit()
    return MessageResponse(message="Sucursal desactivada correctamente")
