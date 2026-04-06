import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import select, func

from app.core.dependencies import get_db, get_current_user, require_role
from app.models.usuario import Usuario
from app.models.agente import Agente
from app.models.agente_sucursal import AgenteSucursal
from app.schemas.agente import AgenteCreate, AgenteUpdate, AgenteRead
from app.schemas.common import PaginatedResponse, MessageResponse

router = APIRouter()


def _get_agente(agente_id: uuid.UUID, db: Session) -> Agente:
    a = db.get(Agente, agente_id)
    if not a:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agente no encontrado")
    return a


@router.get("/", response_model=PaginatedResponse[AgenteRead])
def listar_agentes(
    cliente_id: uuid.UUID | None = None,
    page: int = 1,
    size: int = 20,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(Agente).where(Agente.activo.is_(True))
    if cliente_id:
        query = query.where(Agente.cliente_id == cliente_id)
    total = db.execute(select(func.count()).select_from(query.subquery())).scalar_one()
    offset = (page - 1) * size
    items = db.execute(query.order_by(Agente.nombre).offset(offset).limit(size)).scalars().all()
    return PaginatedResponse(
        items=[AgenteRead.model_validate(a) for a in items],
        total=total, page=page, size=size, pages=max(1, -(-total // size)),
    )


@router.post("/", response_model=AgenteRead, status_code=status.HTTP_201_CREATED)
def crear_agente(
    cliente_id: uuid.UUID,
    data: AgenteCreate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    agente = Agente(
        cliente_id=cliente_id,
        nombre=data.nombre,
        telefono=data.telefono,
        email=data.email,
        puesto=data.puesto,
        notas=data.notas,
    )
    db.add(agente)
    db.flush()

    for sucursal_id in data.sucursal_ids:
        asignacion = AgenteSucursal(agente_id=agente.id, sucursal_id=sucursal_id)
        db.add(asignacion)

    db.commit()
    db.refresh(agente)
    return AgenteRead.model_validate(agente)


@router.get("/{agente_id}", response_model=AgenteRead)
def obtener_agente(
    agente_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return AgenteRead.model_validate(_get_agente(agente_id, db))


@router.put("/{agente_id}", response_model=AgenteRead)
def actualizar_agente(
    agente_id: uuid.UUID,
    data: AgenteUpdate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    agente = _get_agente(agente_id, db)
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(agente, field, value)
    db.commit()
    db.refresh(agente)
    return AgenteRead.model_validate(agente)


@router.delete("/{agente_id}", response_model=MessageResponse)
def desactivar_agente(
    agente_id: uuid.UUID,
    _: Usuario = require_role("admin"),
    db: Session = Depends(get_db),
):
    agente = _get_agente(agente_id, db)
    agente.activo = False
    db.commit()
    return MessageResponse(message="Agente desactivado correctamente")


@router.post("/{agente_id}/sucursales/{sucursal_id}", status_code=status.HTTP_201_CREATED)
def asignar_sucursal(
    agente_id: uuid.UUID,
    sucursal_id: uuid.UUID,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    _get_agente(agente_id, db)
    existente = db.execute(
        select(AgenteSucursal).where(
            AgenteSucursal.agente_id == agente_id,
            AgenteSucursal.sucursal_id == sucursal_id,
        )
    ).scalar_one_or_none()
    if existente:
        existente.activo = True
    else:
        db.add(AgenteSucursal(agente_id=agente_id, sucursal_id=sucursal_id))
    db.commit()
    return {"message": "Asignación realizada"}


@router.delete("/{agente_id}/sucursales/{sucursal_id}", response_model=MessageResponse)
def remover_sucursal(
    agente_id: uuid.UUID,
    sucursal_id: uuid.UUID,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    asignacion = db.execute(
        select(AgenteSucursal).where(
            AgenteSucursal.agente_id == agente_id,
            AgenteSucursal.sucursal_id == sucursal_id,
        )
    ).scalar_one_or_none()
    if not asignacion:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asignación no encontrada")
    asignacion.activo = False
    db.commit()
    return MessageResponse(message="Asignación removida")
