import uuid
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.core.dependencies import get_db, get_current_user, require_role
from app.models.usuario import Usuario
from app.models.catalogo_llanta import CatalogoLlanta
from app.models.servicio import Servicio
from app.models.opcion_pago import OpcionPago
from app.models.promocion import Promocion
from app.models.costo_adicional import CostoAdicional
from app.schemas.catalogo_llanta import CatalogoLlantaCreate, CatalogoLlantaUpdate, CatalogoLlantaRead, CatalogImportResult
from app.schemas.servicio import ServicioCreate, ServicioUpdate, ServicioRead, ServicioImportResult
from app.schemas.opcion_pago import OpcionPagoCreate, OpcionPagoUpdate, OpcionPagoRead
from app.schemas.promocion import PromocionCreate, PromocionUpdate, PromocionRead
from app.schemas.costo_adicional import CostoAdicionalCreate, CostoAdicionalUpdate, CostoAdicionalRead
from app.schemas.common import PaginatedResponse, MessageResponse
from app.services import excel_parser, file_service

router = APIRouter()


# ── LLANTAS ──────────────────────────────────────────────────────────────────

@router.get("/llantas", response_model=PaginatedResponse[CatalogoLlantaRead])
def listar_llantas(
    cliente_id: uuid.UUID,
    marca: str | None = None,
    medida: str | None = None,
    page: int = 1,
    size: int = 50,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(CatalogoLlanta).where(
        CatalogoLlanta.cliente_id == cliente_id,
        CatalogoLlanta.activo == True,
    )
    if marca:
        query = query.where(CatalogoLlanta.marca.ilike(f"%{marca}%"))
    if medida:
        query = query.where(CatalogoLlanta.medida.ilike(f"%{medida}%"))
    total = len(db.execute(query).scalars().all())
    offset = (page - 1) * size
    items = db.execute(query.order_by(CatalogoLlanta.marca, CatalogoLlanta.medida).offset(offset).limit(size)).scalars().all()
    return PaginatedResponse(
        items=[CatalogoLlantaRead.model_validate(i) for i in items],
        total=total, page=page, size=size, pages=max(1, -(-total // size)),
    )


@router.post("/llantas", response_model=CatalogoLlantaRead, status_code=status.HTTP_201_CREATED)
def crear_llanta(
    cliente_id: uuid.UUID,
    data: CatalogoLlantaCreate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    llanta = CatalogoLlanta(cliente_id=cliente_id, **data.model_dump(exclude_none=True))
    db.add(llanta)
    db.commit()
    db.refresh(llanta)
    return CatalogoLlantaRead.model_validate(llanta)


@router.post("/llantas/import", response_model=CatalogImportResult)
async def importar_llantas(
    cliente_id: uuid.UUID,
    file: UploadFile = File(...),
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    ruta = await file_service.guardar_catalogo(file)
    return excel_parser.importar_llantas(ruta, cliente_id, db)


@router.put("/llantas/{llanta_id}", response_model=CatalogoLlantaRead)
def actualizar_llanta(
    llanta_id: uuid.UUID,
    data: CatalogoLlantaUpdate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    llanta = db.get(CatalogoLlanta, llanta_id)
    if not llanta:
        raise HTTPException(status_code=404, detail="Llanta no encontrada")
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(llanta, field, value)
    db.commit()
    db.refresh(llanta)
    return CatalogoLlantaRead.model_validate(llanta)


# ── SERVICIOS ─────────────────────────────────────────────────────────────────

@router.get("/servicios", response_model=PaginatedResponse[ServicioRead])
def listar_servicios(
    cliente_id: uuid.UUID,
    categoria: str | None = None,
    page: int = 1,
    size: int = 50,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(Servicio).where(Servicio.cliente_id == cliente_id, Servicio.activo == True)
    if categoria:
        query = query.where(Servicio.categoria.ilike(f"%{categoria}%"))
    total = len(db.execute(query).scalars().all())
    offset = (page - 1) * size
    items = db.execute(query.order_by(Servicio.nombre).offset(offset).limit(size)).scalars().all()
    return PaginatedResponse(
        items=[ServicioRead.model_validate(i) for i in items],
        total=total, page=page, size=size, pages=max(1, -(-total // size)),
    )


@router.post("/servicios", response_model=ServicioRead, status_code=status.HTTP_201_CREATED)
def crear_servicio(
    cliente_id: uuid.UUID,
    data: ServicioCreate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    servicio = Servicio(cliente_id=cliente_id, **data.model_dump(exclude_none=True))
    db.add(servicio)
    db.commit()
    db.refresh(servicio)
    return ServicioRead.model_validate(servicio)


@router.post("/servicios/import", response_model=ServicioImportResult)
async def importar_servicios(
    cliente_id: uuid.UUID,
    file: UploadFile = File(...),
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    ruta = await file_service.guardar_catalogo(file)
    return excel_parser.importar_servicios(ruta, cliente_id, db)


# ── OPCIONES DE PAGO ──────────────────────────────────────────────────────────

@router.get("/opciones-pago", response_model=list[OpcionPagoRead])
def listar_opciones_pago(
    cliente_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.execute(
        select(OpcionPago).where(OpcionPago.cliente_id == cliente_id, OpcionPago.activo == True)
    ).scalars().all()
    return [OpcionPagoRead.model_validate(i) for i in items]


@router.post("/opciones-pago", response_model=OpcionPagoRead, status_code=status.HTTP_201_CREATED)
def crear_opcion_pago(
    cliente_id: uuid.UUID,
    data: OpcionPagoCreate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    op = OpcionPago(cliente_id=cliente_id, **data.model_dump(exclude_none=True))
    db.add(op)
    db.commit()
    db.refresh(op)
    return OpcionPagoRead.model_validate(op)


@router.put("/opciones-pago/{op_id}", response_model=OpcionPagoRead)
def actualizar_opcion_pago(
    op_id: uuid.UUID,
    data: OpcionPagoUpdate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    op = db.get(OpcionPago, op_id)
    if not op:
        raise HTTPException(status_code=404, detail="Opción de pago no encontrada")
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(op, field, value)
    db.commit()
    db.refresh(op)
    return OpcionPagoRead.model_validate(op)


# ── PROMOCIONES ────────────────────────────────────────────────────────────────

@router.get("/promociones", response_model=list[PromocionRead])
def listar_promociones(
    cliente_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.execute(
        select(Promocion).where(Promocion.cliente_id == cliente_id, Promocion.activo == True)
    ).scalars().all()
    return [PromocionRead.model_validate(i) for i in items]


@router.post("/promociones", response_model=PromocionRead, status_code=status.HTTP_201_CREATED)
def crear_promocion(
    cliente_id: uuid.UUID,
    data: PromocionCreate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    promo = Promocion(cliente_id=cliente_id, **data.model_dump(exclude_none=True))
    db.add(promo)
    db.commit()
    db.refresh(promo)
    return PromocionRead.model_validate(promo)


@router.put("/promociones/{promo_id}", response_model=PromocionRead)
def actualizar_promocion(
    promo_id: uuid.UUID,
    data: PromocionUpdate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    promo = db.get(Promocion, promo_id)
    if not promo:
        raise HTTPException(status_code=404, detail="Promoción no encontrada")
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(promo, field, value)
    db.commit()
    db.refresh(promo)
    return PromocionRead.model_validate(promo)


# ── COSTOS ADICIONALES ────────────────────────────────────────────────────────

@router.get("/costos-adicionales", response_model=list[CostoAdicionalRead])
def listar_costos_adicionales(
    cliente_id: uuid.UUID,
    _: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.execute(
        select(CostoAdicional).where(CostoAdicional.cliente_id == cliente_id, CostoAdicional.activo == True)
    ).scalars().all()
    return [CostoAdicionalRead.model_validate(i) for i in items]


@router.post("/costos-adicionales", response_model=CostoAdicionalRead, status_code=status.HTTP_201_CREATED)
def crear_costo_adicional(
    cliente_id: uuid.UUID,
    data: CostoAdicionalCreate,
    _: Usuario = require_role("admin", "capturista"),
    db: Session = Depends(get_db),
):
    costo = CostoAdicional(cliente_id=cliente_id, **data.model_dump(exclude_none=True))
    db.add(costo)
    db.commit()
    db.refresh(costo)
    return CostoAdicionalRead.model_validate(costo)
