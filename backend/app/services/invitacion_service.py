import uuid
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.models.invitacion_onboarding import InvitacionOnboarding


def crear_invitacion(usuario_id: uuid.UUID, db: Session) -> InvitacionOnboarding:
    ahora = datetime.now(timezone.utc)
    invitacion = InvitacionOnboarding(
        token=uuid.uuid4(),
        creado_por=usuario_id,
        creado_at=ahora,
        expira_at=ahora + timedelta(hours=72),
        status="pendiente",
    )
    db.add(invitacion)
    db.commit()
    db.refresh(invitacion)
    return invitacion


def validar_token(token: uuid.UUID, db: Session) -> InvitacionOnboarding:
    invitacion = db.execute(
        select(InvitacionOnboarding).where(InvitacionOnboarding.token == token)
    ).scalar_one_or_none()

    if not invitacion:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Link de registro no encontrado",
        )

    ahora = datetime.now(timezone.utc)

    # Marcar como expirado si corresponde
    if invitacion.status == "pendiente" and invitacion.expira_at < ahora:
        invitacion.status = "expirado"
        db.commit()

    if invitacion.status != "pendiente":
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Este link ya fue usado o ha expirado",
        )

    return invitacion


def marcar_usada(token: uuid.UUID, cliente_id: uuid.UUID, db: Session) -> None:
    invitacion = db.execute(
        select(InvitacionOnboarding).where(InvitacionOnboarding.token == token)
    ).scalar_one_or_none()
    if invitacion:
        invitacion.status = "usado"
        invitacion.cliente_id = cliente_id
        db.commit()


def validar_token_para_cliente(
    token: uuid.UUID, cliente_id: uuid.UUID, db: Session
) -> InvitacionOnboarding:
    """Para Steps 2-5: valida que el token pertenezca al cliente creado en Step 1."""
    invitacion = db.execute(
        select(InvitacionOnboarding).where(InvitacionOnboarding.token == token)
    ).scalar_one_or_none()

    if not invitacion:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Link de registro no encontrado",
        )
    if invitacion.cliente_id != cliente_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Este link no corresponde al cliente indicado",
        )
    if invitacion.status not in ("pendiente", "usado"):
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Este link ha expirado",
        )
    return invitacion


def listar_invitaciones(usuario_id: uuid.UUID, db: Session) -> list[InvitacionOnboarding]:
    return db.execute(
        select(InvitacionOnboarding)
        .where(InvitacionOnboarding.creado_por == usuario_id)
        .order_by(InvitacionOnboarding.creado_at.desc())
    ).scalars().all()
