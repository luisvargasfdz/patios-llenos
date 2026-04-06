import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import select, func

from app.core.dependencies import get_db, get_current_user, require_role
from app.models.plan import Plan
from app.models.usuario import Usuario
from app.schemas.plan import PlanCreate, PlanUpdate, PlanRead
from app.schemas.common import PaginatedResponse

router = APIRouter()


@router.get("", response_model=PaginatedResponse[PlanRead])
def listar_planes(
    page: int = 1,
    size: int = 20,
    busqueda: Optional[str] = None,
    activo: Optional[bool] = None,
    db: Session = Depends(get_db),
    _: Usuario = Depends(get_current_user),
):
    query = select(Plan)
    if busqueda:
        query = query.where(Plan.nombre.ilike(f"%{busqueda}%"))
    if activo is not None:
        query = query.where(Plan.activo == activo)

    total = db.execute(select(func.count()).select_from(query.subquery())).scalar_one()
    items = db.execute(
        query.order_by(Plan.nombre).offset((page - 1) * size).limit(size)
    ).scalars().all()

    return PaginatedResponse(
        items=[PlanRead.model_validate(p) for p in items],
        total=total,
        page=page,
        size=size,
        pages=max(1, -(-total // size)),
    )


@router.post("", response_model=PlanRead, status_code=status.HTTP_201_CREATED)
def crear_plan(
    data: PlanCreate,
    db: Session = Depends(get_db),
    _: Usuario = require_role("admin"),
):
    plan = Plan(**data.model_dump())
    db.add(plan)
    db.commit()
    db.refresh(plan)
    return PlanRead.model_validate(plan)


@router.get("/{plan_id}", response_model=PlanRead)
def obtener_plan(
    plan_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: Usuario = Depends(get_current_user),
):
    plan = db.get(Plan, plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Plan no encontrado")
    return PlanRead.model_validate(plan)


@router.put("/{plan_id}", response_model=PlanRead)
def actualizar_plan(
    plan_id: uuid.UUID,
    data: PlanUpdate,
    db: Session = Depends(get_db),
    _: Usuario = require_role("admin"),
):
    plan = db.get(Plan, plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Plan no encontrado")
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(plan, field, value)
    db.commit()
    db.refresh(plan)
    return PlanRead.model_validate(plan)


@router.delete("/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
def desactivar_plan(
    plan_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: Usuario = require_role("admin"),
):
    plan = db.get(Plan, plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Plan no encontrado")
    plan.activo = False
    db.commit()
