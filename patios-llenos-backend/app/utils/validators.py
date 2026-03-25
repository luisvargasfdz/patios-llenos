import re

# RFC mexicano
# Personas Morales: 3 letras + 6 dígitos + 3 alfanumérico = 12 chars
# Personas Físicas: 4 letras + 6 dígitos + 3 alfanumérico = 13 chars
_RFC_PATTERN = re.compile(r"^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$", re.IGNORECASE)

# Teléfono México: 10 dígitos, opcionalmente prefijado con +52 o 52
_PHONE_PATTERN = re.compile(r"^(\+?52)?([1-9]\d{9})$")

# Código postal mexicano: exactamente 5 dígitos
_POSTAL_PATTERN = re.compile(r"^\d{5}$")


def validar_rfc(valor: str) -> str:
    """Valida y normaliza un RFC mexicano. Lanza ValueError si es inválido."""
    normalizado = valor.upper().strip().replace(" ", "")
    if not _RFC_PATTERN.match(normalizado):
        raise ValueError(
            "RFC inválido. Formato esperado: AAA000000AA0 (Persona Moral) o "
            "AAAA000000AA0 (Persona Física)"
        )
    return normalizado


def validar_telefono(valor: str) -> str:
    """Valida y normaliza un número de teléfono mexicano. Devuelve solo los 10 dígitos."""
    limpio = re.sub(r"[\s\-()]", "", valor)
    match = _PHONE_PATTERN.match(limpio)
    if not match:
        raise ValueError(
            "Teléfono inválido. Se esperan 10 dígitos (con o sin código de país +52)"
        )
    return match.group(2)  # solo los 10 dígitos locales


def validar_codigo_postal(valor: str) -> str:
    """Valida un código postal mexicano de 5 dígitos."""
    limpio = valor.strip()
    if not _POSTAL_PATTERN.match(limpio):
        raise ValueError("Código postal inválido. Se esperan exactamente 5 dígitos")
    return limpio
