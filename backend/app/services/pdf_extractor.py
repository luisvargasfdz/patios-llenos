import re
import io
import json
from typing import Optional

try:
    import pdfplumber
    _HAS_PDFPLUMBER = True
except ImportError:
    _HAS_PDFPLUMBER = False

from fastapi import HTTPException, status


_REGIMENES = [
    ("626", ["simplificado de confianza", "resico"]),
    ("625", ["plataformas tecnológicas", "plataformas tecnologicas"]),
    ("624", ["coordinados"]),
    ("623", ["grupos de sociedades"]),
    ("622", ["agrícolas", "agricolas", "ganaderas", "silvícolas", "pesqueras"]),
    ("621", ["incorporación fiscal", "incorporacion fiscal"]),
    ("620", ["cooperativas de producción", "cooperativas de produccion"]),
    ("616", ["sin obligaciones"]),
    ("614", ["ingresos por intereses"]),
    ("612", ["actividades empresariales y profesionales", "personas físicas con actividades"]),
    ("611", ["dividendos"]),
    ("610", ["extranjero sin establecimiento"]),
    ("608", ["demás ingresos", "demas ingresos"]),
    ("607", ["enajenación o adquisición", "enajenacion o adquisicion"]),
    ("606", ["arrendamiento"]),
    ("605", ["sueldos y salarios", "ingresos asimilados"]),
    ("603", ["fines no lucrativos"]),
    ("601", ["general de ley personas morales"]),
]

_CAMPOS_DEFAULT: dict = {
    "rfc": None,
    "razon_social": None,
    "regimen_fiscal": None,
    "codigo_postal_fiscal": None,
    "curp": None,
    "fecha_inicio_operaciones": None,
    "estado_padron": None,
    "domicilio_calle": None,
    "domicilio_colonia": None,
    "domicilio_municipio": None,
    "domicilio_estado": None,
    "actividades_economicas": [],
    "obligaciones": [],
}


def extraer_datos_constancia(contenido: bytes) -> dict:
    if not _HAS_PDFPLUMBER:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Librería pdfplumber no disponible. Instale con: pip install pdfplumber",
        )

    try:
        texto = ""
        with pdfplumber.open(io.BytesIO(contenido)) as pdf:
            for page in pdf.pages:
                texto += (page.extract_text() or "") + "\n"
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"No se pudo leer el PDF: {str(e)}",
        )

    # Intentar con GPT-4o-mini si hay API key; usar regex como fallback
    try:
        from app.config import settings
        if settings.OPENAI_API_KEY:
            campos = _extraer_con_gpt(texto)
        else:
            campos = _extraer_con_regex(texto)
    except Exception:
        campos = _extraer_con_regex(texto)

    campos["texto_crudo"] = texto
    return campos


# ---------------------------------------------------------------------------
# Extracción con GPT-4o-mini
# ---------------------------------------------------------------------------

def _extraer_con_gpt(texto: str) -> dict:
    from openai import OpenAI
    from app.config import settings

    client = OpenAI(api_key=settings.OPENAI_API_KEY)

    prompt = (
        "Extrae los siguientes campos del texto de una Constancia de Situación Fiscal del SAT México.\n"
        "Devuelve ÚNICAMENTE un objeto JSON válido con estas keys exactas (null si no se encuentra):\n\n"
        "- rfc: RFC del contribuyente (3-4 letras + 6 dígitos + 3 alfanuméricos)\n"
        "- razon_social: Nombre completo o razón social con espacios correctos entre palabras\n"
        "- regimen_fiscal: Código numérico del régimen fiscal (\"626\", \"612\", \"601\", etc.)\n"
        "- codigo_postal_fiscal: Código postal de 5 dígitos como string\n"
        "- curp: CURP de 18 caracteres (null si es persona moral)\n"
        "- fecha_inicio_operaciones: Fecha de inicio de operaciones en formato DD/MM/YYYY\n"
        "- estado_padron: Estado en el padrón (ACTIVO, INACTIVO, SUSPENDIDO, etc.)\n"
        "- domicilio_calle: Nombre de la vialidad/calle con espacios correctos\n"
        "- domicilio_colonia: Nombre de la colonia exactamente como aparece en el documento\n"
        "- domicilio_municipio: Municipio o alcaldía con espacios correctos\n"
        "- domicilio_estado: Entidad federativa\n"
        "- actividades_economicas: Array de strings con las actividades económicas, "
        "con espacios correctos entre palabras (no concatenadas)\n"
        "- obligaciones: Array de strings con las obligaciones fiscales, "
        "solo la descripción principal sin fechas de vencimiento ni detalles de periodo\n\n"
        "Texto del PDF:\n"
        + texto[:6000]
    )

    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{"role": "user", "content": prompt}],
        response_format={"type": "json_object"},
        temperature=0,
    )

    data = json.loads(response.choices[0].message.content)

    result = dict(_CAMPOS_DEFAULT)
    result.update(data)
    # Garantizar que las listas sean listas
    if not isinstance(result["actividades_economicas"], list):
        result["actividades_economicas"] = []
    if not isinstance(result["obligaciones"], list):
        result["obligaciones"] = []
    # GPT no conoce los códigos SAT — si no lo devuelve, usar regex para ese campo
    if not result.get("regimen_fiscal"):
        result["regimen_fiscal"] = _extraer_regimen(texto)
    return result


# ---------------------------------------------------------------------------
# Extracción con regex (fallback)
# ---------------------------------------------------------------------------

def _extraer_con_regex(texto: str) -> dict:
    return {
        "rfc": _extraer_rfc(texto),
        "razon_social": _extraer_razon_social(texto),
        "regimen_fiscal": _extraer_regimen(texto),
        "codigo_postal_fiscal": _extraer_cp(texto),
        "curp": _extraer_curp(texto),
        "fecha_inicio_operaciones": _extraer_fecha_inicio(texto),
        "estado_padron": _extraer_estado_padron(texto),
        "domicilio_calle": _extraer_calle(texto),
        "domicilio_colonia": _extraer_colonia(texto),
        "domicilio_municipio": _extraer_municipio(texto),
        "domicilio_estado": _extraer_estado(texto),
        "actividades_economicas": _extraer_actividades(texto),
        "obligaciones": _extraer_obligaciones(texto),
    }


def _extraer_rfc(texto: str) -> Optional[str]:
    match = re.search(r"RFC\s*:\s*([A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3})\b", texto)
    if match:
        return match.group(1).upper()
    match = re.search(r"\b([A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3})\b", texto)
    return match.group(1).upper() if match else None


def _extraer_razon_social(texto: str) -> Optional[str]:
    match = re.search(
        r"Registro\s+Federal\s+de\s+Contribuyentes\s*\n([A-ZÁÉÍÓÚÜÑ][A-ZÁÉÍÓÚÜÑ ]+)\n([A-ZÁÉÍÓÚÜÑ]+)\s+Lugar",
        texto,
    )
    if match:
        return f"{match.group(1).strip()} {match.group(2).strip()}"

    match = re.search(r"Denominaci[oó]n\s*/?\s*Raz[oó]n\s+Social\s*:?\s*([^\n]+)", texto, re.IGNORECASE)
    if match:
        val = match.group(1).strip()
        if val:
            return val

    m_nom = re.search(r"Nombre\(s\)\s*:\s*([^\n]+)", texto, re.IGNORECASE)
    m_ap1 = re.search(r"Primer\s*Apellido\s*:\s*([^\n\s]+)", texto, re.IGNORECASE)
    m_ap2 = re.search(r"Segundo\s*Apellido\s*:\s*([^\n\s]+)", texto, re.IGNORECASE)
    partes = []
    if m_ap1: partes.append(m_ap1.group(1).strip())
    if m_ap2: partes.append(m_ap2.group(1).strip())
    if m_nom: partes.append(m_nom.group(1).strip())
    return " ".join(partes) if partes else None


def _extraer_regimen(texto: str) -> Optional[str]:
    texto_lower = texto.lower()
    for codigo, keywords in _REGIMENES:
        for kw in keywords:
            if kw in texto_lower:
                return codigo
    return None


def _extraer_cp(texto: str) -> Optional[str]:
    match = re.search(r"C[oó]digo\s*Postal\s*:\s*(\d{5})", texto, re.IGNORECASE)
    return match.group(1) if match else None


def _extraer_curp(texto: str) -> Optional[str]:
    match = re.search(r"CURP\s*:\s*([A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]{2})\b", texto)
    if match:
        return match.group(1).upper()
    match = re.search(r"\b([A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]{2})\b", texto)
    return match.group(1).upper() if match else None


def _extraer_fecha_inicio(texto: str) -> Optional[str]:
    for patron in [
        r"Fecha\s*inicio\s*de\s*operaciones\s*:\s*([^\n]+)",
        r"Fechainiciodeoperaciones\s*:\s*([^\n]+)",
        r"Fecha\s+de\s+[Ii]nicio\s+de\s+[Oo]peraciones\s*:\s*([^\n]+)",
    ]:
        match = re.search(patron, texto, re.IGNORECASE)
        if match:
            return match.group(1).strip()
    return None


def _extraer_estado_padron(texto: str) -> Optional[str]:
    for patron in [
        r"Estatus\s*en\s*el\s*padr[oóΩ]n\s*:\s*([A-ZÁÉÍÓÚÜÑ]+)",
        r"Estatusenelpadr\w+\s*:\s*([A-ZÁÉÍÓÚÜÑ]+)",
        r"Estado\s*del\s*[Pp]adr[oó]n\s*:\s*([^\n]+)",
    ]:
        match = re.search(patron, texto, re.IGNORECASE)
        if match:
            val = match.group(1).strip()
            if val:
                return val
    return None


def _extraer_calle(texto: str) -> Optional[str]:
    for patron in [
        r"Nombre\s*de\s*[Vv]ialidad\s*:\s*([^\s\n]+)",
        r"NombredeVialidad\s*:\s*([^\s\n]+)",
    ]:
        match = re.search(patron, texto, re.IGNORECASE)
        if match:
            val = match.group(1).strip()
            if val:
                return val
    return None


def _extraer_colonia(texto: str) -> Optional[str]:
    for patron in [
        r"Nombre\s*de\s*la\s*[Cc]olonia\s*:\s*([^\s\n]+)",
        r"NombredelaColonia\s*:\s*([^\s\n]+)",
    ]:
        match = re.search(patron, texto, re.IGNORECASE)
        if match:
            val = match.group(1).strip()
            if val:
                return val
    return None


def _extraer_municipio(texto: str) -> Optional[str]:
    for patron in [
        r"Nombre\s*del\s*Municipio\s*o?\s*Demarcaci[oó]n\s*Territorial\s*:\s*([^\s\n]+)",
        r"NombredelMunicipio\S*:\s*([^\s\n]+)",
        r"Municipio\s*:\s*([^\s\n]+)",
    ]:
        match = re.search(patron, texto, re.IGNORECASE)
        if match:
            val = match.group(1).strip()
            if val:
                return val
    return None


def _extraer_estado(texto: str) -> Optional[str]:
    for patron in [
        r"Nombre\s*de\s*la\s*Entidad\s*Federativa\s*:\s*([^\s\n]+)",
        r"NombredelaEntidadFederativa\s*:\s*([^\s\n]+)",
        r"Entidad\s+Federativa\s*:\s*([^\n]+)",
    ]:
        match = re.search(patron, texto, re.IGNORECASE)
        if match:
            val = match.group(1).strip()
            if val:
                return val
    return None


def _extraer_actividades(texto: str) -> list[str]:
    section_match = re.search(
        r"Actividades?\s+Econ[oó]micas?\s*:\s*\n(.*?)(?=\nReg[ií]menes?:|\nObligaciones:|\Z)",
        texto, re.IGNORECASE | re.DOTALL,
    )
    section = section_match.group(1) if section_match else texto
    rows = re.findall(
        r"^\d+\s+([A-Za-záéíóúüñÁÉÍÓÚÜÑ][^\n]+?)\s+\d+\s+\d{2}/\d{2}/\d{4}",
        section, re.MULTILINE,
    )
    return [r.strip() for r in rows if r.strip()]


def _extraer_obligaciones(texto: str) -> list[str]:
    section_match = re.search(
        r"Obligaciones\s*:\s*\n(.*?)(?=Sus\s+datos\s+personales|Cadena\s*Original|\Z)",
        texto, re.IGNORECASE | re.DOTALL,
    )
    section = section_match.group(1) if section_match else texto
    matches = re.findall(
        r"^((?:Pago|Ajuste|Presentaci[oó]n|Declaraci[oó]n|Entero)\s+[^\n]+)",
        section, re.MULTILINE | re.IGNORECASE,
    )
    result = []
    for m in matches:
        desc = re.split(r"\s+A\s+m[aá]s\s+tardar", m)[0].strip()
        if desc and len(desc) > 5:
            result.append(desc)
    return result
