import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import select, func

from app.core.dependencies import get_db, get_current_user, require_role
from app.core.security import hash_password, verify_password
from app.models.usuario import Usuario
from app.schemas.usuario import UsuarioCreate, UsuarioUpdate, UsuarioRead, UsuarioPasswordChange, AdminPasswordReset
from app.schemas.common import PaginatedResponse

router = APIRouter()


@router.get("/", response_model=PaginatedResponse[UsuarioRead])
def listar_usuarios(
    page: int = 1,
    size: int = 20,
    _: Usuario = require_role("admin"),
    db: Session = Depends(get_db),
):
    query = select(Usuario).where(Usuario.activo.is_(True))
    total = db.execute(select(func.count()).select_from(query.subquery())).scalar_one()
    offset = (page - 1) * size
    items = db.execute(query.order_by(Usuario.nombre).offset(offset).limit(size)).scalars().all()
    return PaginatedResponse(
        items=[UsuarioRead.model_validate(u) for u in items],
        total=total,
        page=page,
        size=size,
        pages=max(1, -(-total // size)),
    )


@router.post("/", response_model=UsuarioRead, status_code=status.HTTP_201_CREATED)
def crear_usuario(
    data: UsuarioCreate,
    _: Usuario = require_role("admin"),
    db: Session = Depends(get_db),
):
    existente = db.execute(
        select(Usuario).where(Usuario.email == data.email)
    ).scalar_one_or_none()
    if existente:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe un usuario con ese email",
        )
    usuario = Usuario(
        email=data.email,
        hashed_password=hash_password(data.password),
        nombre=data.nombre,
        rol=data.rol,
    )
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    return UsuarioRead.model_validate(usuario)


@router.get("/{usuario_id}", response_model=UsuarioRead)
def obtener_usuario(
    usuario_id: uuid.UUID,
    _: Usuario = require_role("admin"),
    db: Session = Depends(get_db),
):
    usuario = db.get(Usuario, usuario_id)
    if not usuario:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")
    return UsuarioRead.model_validate(usuario)


@router.put("/{usuario_id}", response_model=UsuarioRead)
def actualizar_usuario(
    usuario_id: uuid.UUID,
    data: UsuarioUpdate,
    _: Usuario = require_role("admin"),
    db: Session = Depends(get_db),
):
    usuario = db.get(Usuario, usuario_id)
    if not usuario:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(usuario, field, value)
    db.commit()
    db.refresh(usuario)
    return UsuarioRead.model_validate(usuario)


@router.post("/{usuario_id}/password")
def cambiar_password(
    usuario_id: uuid.UUID,
    data: UsuarioPasswordChange,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """El propio usuario cambia su clave (requiere password_actual)."""
    if str(current_user.id) != str(usuario_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sin permisos")

    if not data.password_actual:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Se requiere la contraseña actual")

    usuario = db.get(Usuario, usuario_id)
    if not usuario:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")
    if not verify_password(data.password_actual, usuario.hashed_password):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Contraseña actual incorrecta")

    usuario.hashed_password = hash_password(data.password_nuevo)
    db.commit()
    return {"message": "Contraseña actualizada correctamente"}


@router.post("/{usuario_id}/reset-password")
def resetear_password(
    usuario_id: uuid.UUID,
    data: AdminPasswordReset,
    _: Usuario = require_role("admin"),
    db: Session = Depends(get_db),
):
    """Solo admins. Resetea la clave de cualquier usuario sin necesitar la clave actual."""
    usuario = db.get(Usuario, usuario_id)
    if not usuario:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")

    usuario.hashed_password = hash_password(data.password_nuevo)
    db.commit()
    return {"message": "Contraseña reseteada correctamente"}


@router.delete("/{usuario_id}")
def desactivar_usuario(
    usuario_id: uuid.UUID,
    _: Usuario = require_role("admin"),
    db: Session = Depends(get_db),
):
    usuario = db.get(Usuario, usuario_id)
    if not usuario:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")
    usuario.activo = False
    db.commit()
    return {"message": "Usuario desactivado"}
