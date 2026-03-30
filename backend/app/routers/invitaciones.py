import uuid
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.dependencies import get_db, require_role
from app.models.usuario import Usuario
from app.schemas.invitacion_onboarding import InvitacionRead
from app.services import invitacion_service

router = APIRouter()


@router.post("/", response_model=InvitacionRead, status_code=201)
def crear_invitacion(
    current_user: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    invitacion = invitacion_service.crear_invitacion(current_user.id, db)
    return InvitacionRead.model_validate(invitacion)


@router.get("/", response_model=list[InvitacionRead])
def listar_invitaciones(
    current_user: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    items = invitacion_service.listar_invitaciones(current_user.id, db)
    return [InvitacionRead.model_validate(i) for i in items]
