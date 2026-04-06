import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pathlib import Path

from app.config import settings

logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s: %(name)s — %(message)s",
)
from app.routers import auth, usuarios, clientes, sucursales, agentes, catalogos, documentos, invitaciones, onboarding, planes

app = FastAPI(
    title="Patios Llenos API",
    description="Sistema de gestión para empresas del sector llantero",
    version="1.0.0",
    docs_url="/docs" if settings.DEBUG else None,
    redoc_url="/redoc" if settings.DEBUG else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH"],
    allow_headers=["Authorization", "Content-Type"],
)

# Routers
app.include_router(auth.router,       prefix="/api/v1/auth",       tags=["Auth"])
app.include_router(usuarios.router,   prefix="/api/v1/usuarios",   tags=["Usuarios"])
app.include_router(clientes.router,   prefix="/api/v1/clientes",   tags=["Clientes"])
app.include_router(sucursales.router, prefix="/api/v1/sucursales", tags=["Sucursales"])
app.include_router(agentes.router,    prefix="/api/v1/agentes",    tags=["Agentes"])
app.include_router(catalogos.router,  prefix="/api/v1/catalogos",  tags=["Catálogos"])
app.include_router(documentos.router,    prefix="/api/v1/documentos",   tags=["Documentos"])
app.include_router(invitaciones.router, prefix="/api/v1/invitaciones", tags=["Invitaciones"])
app.include_router(onboarding.router,   prefix="/api/v1/onboarding",   tags=["Onboarding Público"])
app.include_router(planes.router,       prefix="/api/v1/planes",        tags=["Planes"])


@app.get("/", tags=["Health"])
def health_check():
    return {"status": "ok", "app": "Patios Llenos API", "version": "1.0.0"}


# Asegurar que el directorio de uploads existe al iniciar
@app.on_event("startup")
def crear_directorios():
    upload_root = Path(settings.UPLOAD_DIR)
    for subdir in ["cedulas_fiscales", "catalogos", "temp", "documentos"]:
        (upload_root / subdir).mkdir(parents=True, exist_ok=True)
