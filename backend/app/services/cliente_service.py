import uuid
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.models.cliente import Cliente
from app.models.datos_fiscales import DatosFiscales
from app.models.config_facturacion import ConfigFacturacion
from app.schemas.cliente import ClienteCreate, ClienteUpdate
from app.schemas.common import PaginatedResponse
from app.schemas.cliente import ClienteRead, ClienteReadFull


def crear_cliente(
    data: ClienteCreate,
    db: Session,
    usuario_id: uuid.UUID | None = None,
    origen: str | None = None,
) -> Cliente:
    """Crea cliente + datos_fiscales + config_facturacion en una sola transacción."""

    # Verificar RFC único
    rfc = data.datos_fiscales.rfc
    existente = db.execute(
        select(DatosFiscales).where(DatosFiscales.rfc == rfc)
    ).scalar_one_or_none()
    if existente:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ya existe un cliente con el RFC '{rfc}'",
        )

    cliente = Cliente(
        nombre_comercial=data.nombre_comercial,
        notas=data.notas,
        origen=origen,
        created_by=usuario_id,
        updated_by=usuario_id,
    )
    db.add(cliente)
    db.flush()  # para obtener cliente.id antes del commit

    # Datos fiscales
    df = DatosFiscales(
        cliente_id=cliente.id,
        **data.datos_fiscales.model_dump(exclude_none=True),
    )
    db.add(df)

    # Config facturación (opcional)
    if data.config_facturacion:
        cf = ConfigFacturacion(
            cliente_id=cliente.id,
            **data.config_facturacion.model_dump(exclude_none=True),
        )
        db.add(cf)

    db.commit()
    db.refresh(cliente)
    return cliente


def listar_clientes(
    db: Session,
    page: int = 1,
    size: int = 20,
    busqueda: str | None = None,
    activo: bool | None = None,
) -> PaginatedResponse[ClienteReadFull]:
    query = select(Cliente)

    if activo is not None:
        query = query.where(Cliente.activo == activo)
    else:
        query = query.where(Cliente.activo == True)

    if busqueda:
        query = query.where(Cliente.nombre_comercial.ilike(f"%{busqueda}%"))

    total = db.execute(select(Cliente).where(query.whereclause)).scalars().all()
    total_count = len(total)

    offset = (page - 1) * size
    items = db.execute(
        query.order_by(Cliente.nombre_comercial).offset(offset).limit(size)
    ).scalars().all()

    return PaginatedResponse(
        items=[ClienteReadFull.model_validate(c) for c in items],
        total=total_count,
        page=page,
        size=size,
        pages=max(1, -(-total_count // size)),
    )


def obtener_cliente(cliente_id: uuid.UUID, db: Session) -> Cliente:
    cliente = db.get(Cliente, cliente_id)
    if not cliente:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cliente no encontrado",
        )
    return cliente


def actualizar_cliente(
    cliente_id: uuid.UUID,
    data: ClienteUpdate,
    db: Session,
    usuario_id: uuid.UUID,
) -> Cliente:
    cliente = obtener_cliente(cliente_id, db)
    update_data = data.model_dump(exclude_none=True)
    for field, value in update_data.items():
        setattr(cliente, field, value)
    cliente.updated_by = usuario_id
    db.commit()
    db.refresh(cliente)
    return cliente


def actualizar_datos_generales(
    cliente_id: uuid.UUID,
    nombre_comercial: str,
    notas: str | None,
    datos_fiscales_data: dict,
    db: Session,
    usuario_id: uuid.UUID | None = None,
) -> Cliente:
    """Actualiza datos generales + datos fiscales. Usado cuando el wizard regresa al paso 1."""
    cliente = obtener_cliente(cliente_id, db)

    # Actualizar campos del cliente
    cliente.nombre_comercial = nombre_comercial
    cliente.notas = notas
    if usuario_id:
        cliente.updated_by = usuario_id

    # Actualizar datos fiscales
    df = db.execute(
        select(DatosFiscales).where(DatosFiscales.cliente_id == cliente_id)
    ).scalar_one_or_none()

    if df:
        nuevo_rfc = datos_fiscales_data.get("rfc", df.rfc)
        # Verificar RFC único solo si cambió
        if nuevo_rfc != df.rfc:
            existente = db.execute(
                select(DatosFiscales).where(DatosFiscales.rfc == nuevo_rfc)
            ).scalar_one_or_none()
            if existente:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Ya existe un cliente con el RFC '{nuevo_rfc}'",
                )
        for field, value in datos_fiscales_data.items():
            setattr(df, field, value)

    db.commit()
    db.refresh(cliente)
    return cliente


def desactivar_cliente(cliente_id: uuid.UUID, db: Session, usuario_id: uuid.UUID) -> None:
    cliente = obtener_cliente(cliente_id, db)
    cliente.activo = False
    cliente.updated_by = usuario_id
    db.commit()
