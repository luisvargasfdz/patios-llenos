from datetime import datetime, timezone
from fastapi import HTTPException, status
from jose import JWTError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import (
    verify_password,
    create_access_token,
    create_refresh_token,
    decode_token,
)
from app.models.usuario import Usuario
from app.schemas.auth import TokenResponse, AccessTokenResponse


def login(email: str, password: str, db: Session) -> TokenResponse:
    usuario = db.execute(
        select(Usuario).where(Usuario.email == email, Usuario.activo == True)
    ).scalar_one_or_none()

    if not usuario or not verify_password(password, usuario.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email o contraseña incorrectos",
        )

    access_token = create_access_token(str(usuario.id), usuario.rol)
    refresh_token, jti = create_refresh_token(str(usuario.id))

    # Guardar JTI del refresh token (invalida el anterior automáticamente)
    usuario.refresh_jti = jti
    usuario.ultimo_acceso = datetime.now(timezone.utc)
    db.commit()

    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


def refresh(refresh_token: str, db: Session) -> AccessTokenResponse:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Refresh token inválido o expirado",
    )
    try:
        payload = decode_token(refresh_token)
        if payload.get("type") != "refresh":
            raise credentials_exception
        user_id: str = payload.get("sub")
        jti: str = payload.get("jti")
        if not user_id or not jti:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    usuario = db.get(Usuario, user_id)
    if not usuario or not usuario.activo:
        raise credentials_exception

    # Verificar que el JTI sea el vigente (single active refresh token)
    if usuario.refresh_jti != jti:
        raise credentials_exception

    access_token = create_access_token(str(usuario.id), usuario.rol)
    return AccessTokenResponse(access_token=access_token)


def logout(usuario: Usuario, db: Session) -> None:
    usuario.refresh_jti = None
    db.commit()
