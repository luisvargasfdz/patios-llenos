"""
Script de diagnóstico: extrae y muestra todos los datos de una Constancia de Situación Fiscal.

Uso:
    cd backend
    python diagnostico_pdf.py "ruta/al/archivo.pdf"
"""
import sys
import json
import io

try:
    import pdfplumber
except ImportError:
    print("ERROR: pdfplumber no instalado. Ejecuta: pip install pdfplumber")
    sys.exit(1)

from app.services.pdf_extractor import extraer_datos_constancia

if len(sys.argv) < 2:
    print("Uso: python diagnostico_pdf.py <ruta_pdf>")
    sys.exit(1)

ruta = sys.argv[1]

try:
    contenido = open(ruta, "rb").read()
except FileNotFoundError:
    print(f"ERROR: No se encontró el archivo: {ruta}")
    sys.exit(1)

# Texto crudo página por página
texto_por_pagina = {}
texto_completo = ""
with pdfplumber.open(io.BytesIO(contenido)) as pdf:
    for i, page in enumerate(pdf.pages):
        texto_pagina = page.extract_text() or ""
        texto_por_pagina[f"pagina_{i + 1}"] = texto_pagina
        texto_completo += texto_pagina + "\n"

# Campos parseados por el extractor actual
campos = extraer_datos_constancia(contenido)

resultado = {
    "campos_extraidos": campos,
    "texto_por_pagina": texto_por_pagina,
    "texto_completo": texto_completo,
}

print(json.dumps(resultado, ensure_ascii=False, indent=2))
