from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.dependencies import get_db, get_current_user
from app.models.usuario import Usuario
from app.schemas.auth import LoginRequest, TokenResponse, AccessTokenResponse, RefreshRequest
from app.schemas.usuario import UsuarioRead
from app.services import auth_service

router = APIRouter()


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    return auth_service.login(data.email, data.password, db)


@router.post("/refresh", response_model=AccessTokenResponse)
def refresh(data: RefreshRequest, db: Session = Depends(get_db)):
    return auth_service.refresh(data.refresh_token, db)


@router.post("/logout")
def logout(
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    auth_service.logout(current_user, db)
    return {"message": "Sesión cerrada exitosamente"}


@router.get("/me", response_model=UsuarioRead)
def me(current_user: Usuario = Depends(get_current_user)):
    return current_user
