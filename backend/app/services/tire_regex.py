"""
tire_regex.py — Capa 1 de normalización de medidas de llantas.

Soporta los 6 formatos encontrados en los 13 archivos de muestra:
  1. ISO pasajeros:    185/65R15, 175/70r13, 155/70 R13, P185/60R14
  2. Comercial ligero: 185R14, 185R14C, 195R15C
  3. Camión pesado:    11R22.5, 11R24.5, 11L-16
  4. ATV/off-road:     22X11-10, 27X8.50R14, AT25X8-12
  5. Moto:             130/90-16, 130 90 16
  6. Fragmentado:      ANCHO=215, ALTO=70, RIN=15  (columnas separadas)

Función principal:
    normalizar_medida(raw: str) -> tuple[str | None, float]
    Retorna (medida_canónica, score_confianza).
    - score 1.0 = match exacto de patrón bien definido
    - score 0.8 = match con limpieza menor
    - None = no reconocido, debe ir a la IA
"""

import re
from typing import Optional

# ── Patrones en orden de especificidad (más específico primero) ──────────────

# 1. ISO pasajeros/SUV: 185/65R15, P185/60R14, 155/70 R13, 175/70r13
#    Captura: (ancho)/(perfil)R(aro)  con P opcional y espacios tolerados
_ISO = re.compile(
    r'[Pp]?'          # prefijo P opcional (pasajero)
    r'(\d{3})'        # ancho: 3 dígitos (155, 185, 205...)
    r'[/\s]'          # separador: / o espacio
    r'(\d{2})'        # perfil: 2 dígitos (65, 70...)
    r'\s*[Rr]\s*'     # R con espacios opcionales
    r'(\d{2})'        # aro: 2 dígitos (13, 14, 15...)
    r'[Cc]?'          # sufijo C opcional (comercial)
)

# 2. Comercial sin perfil: 185R14, 195R15C, 205R14C
#    Sin barra de perfil — llanta comercial de van/camioneta
_COMMERCIAL = re.compile(
    r'(\d{3})'        # ancho: 3 dígitos
    r'\s*[Rr]\s*'     # R con espacios opcionales
    r'(\d{2})'        # aro: 2 dígitos
    r'([Cc]?)'        # sufijo C opcional
)

# 3. Camión pesado: 11R22.5, 11R24.5, 12R22.5
#    Ancho de 2 dígitos, aro con decimal
_TRUCK = re.compile(
    r'(\d{2})'        # ancho: 2 dígitos (11, 12...)
    r'\s*[Rr]\s*'     # R
    r'(\d{2}\.\d)'    # aro con decimal: 22.5, 24.5
)

# 4. Camión antiguo (bias ply): 11L-16, 12L-16
_TRUCK_L = re.compile(
    r'(\d{2})'        # ancho: 2 dígitos
    r'\s*[Ll]\s*'     # L (bias ply)
    r'[-]?(\d{2})'    # aro: 2 dígitos
)

# 5. ATV/off-road pulgadas: 22X11-10, 27X8.50R14, AT25X8-12
#    Formato: largo X ancho - aro  (prefijo AT completamente opcional)
_ATV = re.compile(
    r'(?:[Aa][Tt])?'            # prefijo AT completamente opcional
    r'(\d{2})'                  # largo: 2 dígitos
    r'[xX]'                     # separador X (obligatorio — distingue de ISO)
    r'(\d{1,2}(?:\.\d{1,2})?)'  # ancho: con decimal opcional
    r'([-/]?[Rr]?)'             # separador capturado — puede ser -, /, R o nada
    r'(\d{2})'                  # aro: 2 dígitos
)

# 6. Moto: 130/90-16, 130/90R16, 130 90 16
_MOTO = re.compile(
    r'(\d{3})'        # ancho: 3 dígitos (100-199)
    r'[/\s]'          # separador
    r'(\d{2})'        # perfil: 2 dígitos
    r'[-/\s][Rr]?'    # separador con R opcional
    r'(\d{2})'        # aro: 2 dígitos
)


def normalizar_medida(raw: str) -> tuple[Optional[str], float]:
    """
    Intenta normalizar una medida de llanta a formato canónico.

    Returns:
        (medida_normalizada, score) donde:
        - medida_normalizada es None si no se reconoce el formato
        - score: 1.0 = certeza alta, 0.8 = certeza moderada

    Ejemplos:
        "175/70R13CHNGSHN"  -> ("175/70R13", 1.0)
        "185 65 R15"        -> ("185/65R15", 0.8)
        "11R22.5-16PR"      -> ("11R22.5",   1.0)
        "22X11-10TL"        -> ("22X11-10",  1.0)
        "texto sin medida"  -> (None, 0.0)
    """
    if not raw or not isinstance(raw, str):
        return None, 0.0

    texto = raw.strip()

    # Camión pesado primero (más específico — tiene decimal en aro)
    m = _TRUCK.search(texto)
    if m:
        return f"{m.group(1)}R{m.group(2)}", 1.0

    # Camión bias ply
    m = _TRUCK_L.search(texto)
    if m:
        return f"{m.group(1)}L-{m.group(2)}", 1.0

    # ATV/off-road
    m = _ATV.search(texto)
    if m:
        sep = m.group(3).upper()
        rim_sep = "R" if "R" in sep else "-"
        return f"{m.group(1)}X{m.group(2)}{rim_sep}{m.group(4)}", 1.0

    # ISO pasajeros (antes que comercial, porque 185/65R15 matchea ambos)
    m = _ISO.search(texto)
    if m:
        score = 1.0 if '/' in texto else 0.8  # con / es más seguro que con espacio
        return f"{m.group(1)}/{m.group(2)}R{m.group(3)}", score

    # Moto
    m = _MOTO.search(texto)
    if m:
        # Solo si el ancho está en rango típico de moto (90-200)
        ancho = int(m.group(1))
        if 90 <= ancho <= 200:
            return f"{m.group(1)}/{m.group(2)}-{m.group(3)}", 0.8

    # Comercial sin perfil
    m = _COMMERCIAL.search(texto)
    if m:
        sufijo = m.group(3).upper() if m.group(3) else ""
        return f"{m.group(1)}R{m.group(2)}{sufijo}", 0.8

    return None, 0.0


def construir_medida_desde_columnas(
    ancho: Optional[str | int],
    perfil: Optional[str | int],
    rin: Optional[str | int],
) -> tuple[Optional[str], float]:
    """
    Construye la medida canónica cuando viene fragmentada en columnas separadas.
    Usado para archivos como INV 25 MAR.xlsx que tiene ANCHO, ALTO, RIN por separado.

    Ejemplos:
        (215, 70, 15)  -> ("215/70R15", 1.0)
        (185, "R", 14) -> ("185R14", 0.8)   # ALTO='R' = comercial sin perfil
    """
    try:
        a = str(ancho).strip() if ancho is not None else ""
        p = str(perfil).strip() if perfil is not None else ""
        r = str(rin).strip() if rin is not None else ""

        if not a or not r:
            return None, 0.0

        # Caso comercial: perfil es 'R' o vacío
        if p.upper() in ("R", "", "0"):
            return f"{a}R{r}", 0.8

        # Caso normal ISO
        if a.isdigit() and p.isdigit() and r.isdigit():
            return f"{a}/{p}R{r}", 1.0

        return None, 0.0
    except Exception:
        return None, 0.0
