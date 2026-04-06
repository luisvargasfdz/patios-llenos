import os
from logging.config import fileConfig
from sqlalchemy import create_engine, pool
from alembic import context

# Cargar variables de entorno desde .env
from dotenv import load_dotenv
load_dotenv(encoding="utf-8")

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Importar Base desde app.database
from app.database import Base  # noqa: E402

# Importar TODOS los modelos para que Alembic los registre en Base.metadata
import app.models.usuario           # noqa: F401
import app.models.cliente           # noqa: F401
import app.models.datos_fiscales    # noqa: F401
import app.models.config_facturacion  # noqa: F401
import app.models.sucursal          # noqa: F401
import app.models.horario_atencion  # noqa: F401
import app.models.agente            # noqa: F401
import app.models.agente_sucursal   # noqa: F401
import app.models.contacto          # noqa: F401
import app.models.opcion_pago       # noqa: F401
import app.models.promocion         # noqa: F401
import app.models.costo_adicional   # noqa: F401
import app.models.documento         # noqa: F401
import app.models.catalogo_llanta              # noqa: F401
import app.models.servicio                    # noqa: F401
import app.models.invitacion_onboarding       # noqa: F401
import app.models.importacion_log             # noqa: F401
import app.models.catalogo_file_bronze        # noqa: F401
import app.models.catalogo_file_silver        # noqa: F401
import app.models.catalogo_file_gold          # noqa: F401
import app.models.importacion_fila_procesada  # noqa: F401
import app.models.plan                        # noqa: F401
import app.models.cliente_plan               # noqa: F401

target_metadata = Base.metadata

# URL directo desde os.environ para evitar problemas con % en configparser
DATABASE_URL = os.environ["DATABASE_URL"]


def run_migrations_offline() -> None:
    context.configure(
        url=DATABASE_URL,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = create_engine(DATABASE_URL, poolclass=pool.NullPool)
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
