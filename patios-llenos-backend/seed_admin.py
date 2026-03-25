"""
Script para crear el usuario admin inicial.
Ejecutar UNA VEZ después de aplicar las migraciones:

    python seed_admin.py
"""
from dotenv import load_dotenv
load_dotenv()

from app.database import SessionLocal
from app.models.usuario import Usuario
from app.core.security import hash_password

EMAIL = "admin@patiosllenos.com"
PASSWORD = "Admin123!"
NOMBRE = "Administrador"

db = SessionLocal()
try:
    existente = db.query(Usuario).filter(Usuario.email == EMAIL).first()
    if existente:
        print(f"Ya existe el usuario: {EMAIL}")
    else:
        admin = Usuario(
            email=EMAIL,
            hashed_password=hash_password(PASSWORD),
            nombre=NOMBRE,
            rol="admin",
        )
        db.add(admin)
        db.commit()
        print(f"Usuario admin creado: {EMAIL} / {PASSWORD}")
        print("IMPORTANTE: Cambia la contraseña después del primer login.")
finally:
    db.close()
