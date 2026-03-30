"""
ai_normalizer.py — Capa de normalización con OpenAI.

Dos responsabilidades:
  1. analizar_estructura_archivo()  — entiende el layout del archivo (1 llamada por archivo)
  2. normalizar_batch()             — produce los campos limpios por fila (batches de 100)

Output canónico por fila:
    {"descripcion": str, "medida": str, "existencias": int|None,
     "precios": dict, "score": float, "campos_fallidos": list[str]}
"""

import json
import logging
from dataclasses import dataclass, field
from typing import Any, Optional

from openai import OpenAI

from app.config import settings

logger = logging.getLogger(__name__)

MODEL = "gpt-4o-mini"

# Costo por millón de tokens (gpt-4o-mini, marzo 2026)
_COST_INPUT_PER_M  = 0.150  # USD
_COST_OUTPUT_PER_M = 0.600  # USD


@dataclass
class FileSchema:
    """Mapa estructural del archivo detectado por la IA."""
    header_row: int                    # Fila donde están los encabezados (0-indexed), -1 si no hay
    col_descripcion: Optional[str]     # Nombre de columna para descripción/nombre producto
    col_medida: Optional[str]          # Nombre de columna para medida (puede ser None si viene embebida)
    col_existencias: Optional[str]     # Nombre de columna para existencias/stock
    col_precio: Any                    # str | list[str] | None — una o múltiples columnas de precio
    col_ancho: Optional[str] = None    # Para archivos con medida fragmentada (ANCHO)
    col_alto: Optional[str] = None     # Para archivos con medida fragmentada (ALTO/PERFIL)
    col_rin: Optional[str] = None      # Para archivos con medida fragmentada (RIN/ARO)
    sheets_type: str = "unica"         # "unica" | "sucursales" | "categorias"
    notas: str = ""                    # Observaciones adicionales de la IA


@dataclass
class NormalizationResult:
    """Resultado de normalización de una fila individual."""
    descripcion: Optional[str]
    medida: Optional[str]
    existencias: Optional[int]   # None = sin dato; 0 = stock cero confirmado
    precio: Optional[dict]       # dict con uno o varios precios: {"contado": 1200.0, "6msi": 1300.0}
    score: float
    campos_fallidos: list[str] = field(default_factory=list)


@dataclass
class TokenUsage:
    """Registro de consumo de tokens para guardar en importacion_log."""
    input_tokens: int = 0
    output_tokens: int = 0

    @property
    def total_tokens(self) -> int:
        return self.input_tokens + self.output_tokens

    @property
    def costo_usd(self) -> float:
        return (
            (self.input_tokens  / 1_000_000) * _COST_INPUT_PER_M +
            (self.output_tokens / 1_000_000) * _COST_OUTPUT_PER_M
        )


def _get_client() -> OpenAI:
    if not settings.OPENAI_API_KEY:
        raise RuntimeError("OPENAI_API_KEY no está configurada en .env")
    return OpenAI(api_key=settings.OPENAI_API_KEY, timeout=120.0)


# ── Función 1: Análisis estructural del archivo ───────────────────────────────

def analizar_estructura_archivo(
    hojas_preview: dict[str, list[list[Any]]],
) -> tuple[FileSchema, TokenUsage]:
    """
    Recibe las primeras 60 filas de cada hoja del archivo y retorna
    un FileSchema que describe cómo extraer los campos de cada fila.

    hojas_preview: {"Hoja1": [[fila1_col1, ...], ...], "Hoja2": [...], ...}
    """
    client = _get_client()
    usage = TokenUsage()

    # Serializar el preview de cada hoja (máx 60 filas por hoja, máx 5 hojas)
    preview_text = ""
    for count, (nombre_hoja, filas) in enumerate(hojas_preview.items()):
        if count >= 5:
            break
        preview_text += f"\n### Hoja: {nombre_hoja}\n"
        for i, fila in enumerate(filas[:60]):
            preview_text += f"  Fila {i}: {fila}\n"

    prompt_sistema = """Eres un experto en análisis de archivos Excel de inventarios de llantas del mercado mexicano.

## TU TAREA
Analizar la estructura de un archivo y determinar exactamente cómo extraer 4 campos:
- descripcion: nombre/descripción del producto
- medida: tamaño de la llanta
- existencias: cantidad en inventario
- precio: precio de venta (puede haber múltiples)

## CASOS REALES QUE DEBES RECONOCER

### UBICACIÓN DE CABECERA (varía según archivo):
| Patrón | Fila cabecera | Señales |
|--------|---------------|---------|
| Datos desde fila 1 | 0 | Primera fila tiene datos, no títulos |
| 1 fila de título | 1 | Fila 0 tiene título con fecha o nombre empresa |
| 2 filas basura | 2 | Fila vacía + título |
| 3 filas basura | 3 | Título + leyenda + nota |
| 5 filas basura | 5 | Múltiples filas vacías |
| 6+ filas basura | 6-7 | Sistema contable (CONTPAQI): sistema, moneda, fecha, clasificación |
| SIN CABECERA | -1 | Fila 1 ya tiene patrón de medida de llanta (ej: 165/70R13) |

### DETECCIÓN DE CABECERA:
Buscar filas que contengan 2+ de estas palabras:
"producto", "descripcion", "nombre", "articulo", "existencia", "disponible",
"cantidad", "stock", "precio", "costo", "lista", "medida", "clave", "codigo", "sku"

Si la fila 1 contiene un patrón de medida (ej: 165/70R13, 11R22.5) → NO hay cabecera, datos empiezan directo.

### SINÓNIMOS DE COLUMNAS:
DESCRIPCIÓN: Nombre, Descripcion, Nombre Producto, Artículo, Nombre del Producto
  - IMPORTANTE: "Producto" NO es descripción → es código/SKU (ignorar como descripción)
  - Si coexisten columnas "Producto" y "Nombre": col_descripcion = "Nombre", NO "Producto"
  - Si solo existe "Producto" y contiene nombres largos (no solo números): col_descripcion = "Producto"
MEDIDA: Medida (si existe columna separada)
EXISTENCIAS: Existencia, EXISTENCIA, DISPONIBLE, Cantidad, Stock, EXIST., QRO, Inventario
PRECIO: Precio, PRECIO, Contado, CONTADO, Venta*, Lista*, Precio Público, Precio Contado, Precio_*

### CASOS ESPECIALES DE EXISTENCIAS:
- Si una columna dice "exist." como texto fijo y la siguiente tiene números → existencias está en la columna siguiente
- Si no hay columna de existencias → col_existencias = null

### MÚLTIPLES PRECIOS:
Algunos archivos tienen varios precios. Identificar TODOS:
- CONTADO, 6MSI, 12MSI (financiamiento)
- AZUL, BLANCO, ROSA (listas de precio)
- PÚBLICO, PROMOCIÓN (tipos)
- PRECIO_1, PRECIO_2, etc.
Listarlos en col_precio como array: ["CONTADO", "6MSI", "12MSI"]

### MEDIDA FRAGMENTADA:
Si la medida viene en columnas separadas (ANCHO, ALTO/PERFIL, RIN/ARO), marcar:
col_ancho, col_alto, col_rin

### MÚLTIPLES HOJAS (sheets_type):
- "sucursales": ALMACEN 1, ALMACEN 2... → cada hoja es ubicación independiente
- "categorias": CARRO, CAMIONETA, CAMION → cada hoja es tipo de vehículo
- "unica": solo una hoja relevante

### FILAS A IGNORAR (indicar en notas):
- "Línea: AGATE" → separadores de categoría
- "4 artículos en ACEITE" → subtotales
- "TODA POSICION", "TRACCION" → categorías intercaladas

### PRODUCTOS MIXTOS (indicar en notas):
Si hay productos NO llanta (aceites, balatas, terminales):
- Indicar: "FILTRAR: solo procesar filas con 'LLANTA' o patrón de medida"

Responde ÚNICAMENTE con JSON:
{
  "header_row": <int o -1 si no hay>,
  "col_descripcion": "<nombre columna>" o null,
  "col_medida": "<nombre columna>" o null,
  "col_existencias": "<nombre columna>" o null,
  "col_precio": "<nombre columna>" o ["col1", "col2"] si hay múltiples,
  "col_ancho": "<nombre>" o null,
  "col_alto": "<nombre>" o null,
  "col_rin": "<nombre>" o null,
  "sheets_type": "unica" | "sucursales" | "categorias",
  "notas": "<filas a ignorar, productos mixtos, observaciones>"
}"""

    try:
        response = client.chat.completions.create(
            model=MODEL,
            messages=[
                {"role": "system", "content": prompt_sistema},
                {"role": "user", "content": f"Analiza este archivo:\n{preview_text}"},
            ],
            response_format={"type": "json_object"},
            temperature=0,
        )

        usage.input_tokens  = response.usage.prompt_tokens
        usage.output_tokens = response.usage.completion_tokens

        data = json.loads(response.choices[0].message.content)
        schema = FileSchema(
            header_row      = int(data.get("header_row", 0)),
            col_descripcion = data.get("col_descripcion"),
            col_medida      = data.get("col_medida"),
            col_existencias = data.get("col_existencias"),
            col_precio      = data.get("col_precio"),
            col_ancho       = data.get("col_ancho"),
            col_alto        = data.get("col_alto"),
            col_rin         = data.get("col_rin"),
            sheets_type     = data.get("sheets_type", "unica"),
            notas           = data.get("notas", ""),
        )
        logger.info(f"FileSchema detectado: {schema}")
        return schema, usage

    except Exception as e:
        logger.error(f"Error en analizar_estructura_archivo: {e}")
        return FileSchema(header_row=0, col_descripcion=None, col_medida=None,
                          col_existencias=None, col_precio=None), usage


# ── Función 2: Normalización por batches ─────────────────────────────────────

def normalizar_batch(
    filas: list[dict[str, Any]],
) -> tuple[list[NormalizationResult], TokenUsage]:
    """
    Recibe hasta 100 filas con:
      - dato_raw: dict con los datos crudos de la fila
      - medida_regex: medida sugerida por tire_regex (puede ser None)

    Retorna lista de NormalizationResult en el mismo orden.
    """
    if not filas:
        return [], TokenUsage()

    client = _get_client()
    usage = TokenUsage()

    prompt_sistema = """Eres un experto en normalización de catálogos de llantas del mercado mexicano.

## TU TAREA
Para cada fila, extraer estos campos:

### 1. DESCRIPCION
Texto COMPLETO del producto, copiar ÍNTEGRO sin modificar.
Ejemplos:
- "LLANTA 195/55R15 85V AGATE AG-266" → copiar exactamente así
- "11R24.5 ROADMASTER RM185 16C (TP)" → copiar exactamente así
NO quitar la medida, se copia todo.

### 2. MEDIDA
Extraer y normalizar. FORMATOS VÁLIDOS:

| Entrada | Salida | Tipo |
|---------|--------|------|
| 155/70R14, 155/70 R14, 155/70r14 | 155/70R14 | Auto |
| 205/55 R16, 205/55 r 16 | 205/55R16 | Auto |
| 11R22.5, 11 R22.5, 11r22.5 | 11R22.5 | Camión |
| 110/80-18, 120/90-17 | 110/80-18 | Moto |
| 130 90 16 | 130/90R16 | Moto |
| 22X11-10, 25X8-12 | 22X11-10 | ATV |
| 12.4-24, 18.4-34 | 12.4-24 | Agrícola |
| 10-16.5, 14.00-24 | 10-16.5 | Industrial |
| 195R15C | 195R15C | Comercial |
| 175-R13 | 175R13 | Comercial |

LIMPIEZA:
- "11r22.5 **" → "11R22.5" (quitar **, normalizar R mayúscula)
- "'175/70 R13" → "175/70R13" (quitar apóstrofo, quitar espacio antes de R)
- "155/70R13´" → "155/70R13" (quitar acentos raros)

### 3. EXISTENCIAS
- Número: 4, 12, 100 → usar directo
- Decimal: 4.00 → 4
- Texto: "Mas de 10" → 10, "Sin stock" → 0
- Vacío/null → null (no 0, porque no sabemos si es 0 o no hay dato)

### 4. PRECIOS
Objeto con todos los precios encontrados:
- {"contado": 1234.56} si hay 1 precio
- {"contado": 1000, "6msi": 1100, "12msi": 1200} si hay varios
- {"azul": 766.55, "blanco": 804.88, "rosa": 845.12} para listas de precio

Limpiar: "$1,234.56" → 1234.56, "1234.56 Pesos" → 1234.56
Si "N/A" o "####" → null para ese precio
Claves en minúsculas sin espacios.

### 5. SCORE (0.0 a 1.0)
- 1.0: Todos los campos claros
- 0.9: Campos claros, limpieza menor
- 0.8: Reconocible con ambigüedad menor
- 0.6: Formato no estándar pero reconocible
- 0.4: Campos incompletos
- 0.0: Descartar (subtítulo, subtotal, no es llanta)

### 6. CAMPOS_FALLIDOS
Lista de campos no extraídos: [], ["precio"], ["medida", "existencias"]

## FILAS A DESCARTAR (score = 0.0):
- Subtítulos: "Línea: AGATE", "TODA POSICION", "TRACCION"
- Subtotales: "4 artículos en ACEITE CASTROL"
- No llanta sin medida: "ACEITE CASTROL 5W40", "BALATAS CHEVROLET"
- Filas vacías

## RESPUESTA
JSON array, 1 entrada por fila recibida, mismo orden:
[
  {
    "descripcion": "LLANTA 195/55R15 85V AGATE AG-266",
    "medida": "195/55R15",
    "existencias": 11,
    "precios": {"contado": 1176.16},
    "score": 1.0,
    "campos_fallidos": []
  },
  {
    "descripcion": null,
    "medida": null,
    "existencias": null,
    "precios": null,
    "score": 0.0,
    "campos_fallidos": ["descripcion", "medida", "precio"]
  }
]"""

    filas_texto = json.dumps(filas, ensure_ascii=False, default=str)

    try:
        response = client.chat.completions.create(
            model=MODEL,
            messages=[
                {"role": "system", "content": prompt_sistema},
                {"role": "user", "content": f"Normaliza estas filas:\n{filas_texto}"},
            ],
            response_format={"type": "json_object"},
            temperature=0,
        )

        usage.input_tokens  = response.usage.prompt_tokens
        usage.output_tokens = response.usage.completion_tokens

        content = response.choices[0].message.content
        data = json.loads(content)

        # La respuesta puede venir como {"results": [...]} o directamente como [...]
        items = data if isinstance(data, list) else data.get("results", list(data.values())[0])

        resultados: list[NormalizationResult] = []
        for item in items:
            resultados.append(NormalizationResult(
                descripcion    = item.get("descripcion") or None,
                medida         = item.get("medida") or None,
                existencias    = _safe_int_or_none(item.get("existencias")),
                precio         = item.get("precios") or None,
                score          = float(item.get("score", 0.5)),
                campos_fallidos= item.get("campos_fallidos", []),
            ))

        return resultados, usage

    except Exception as e:
        logger.error(f"Error en normalizar_batch: {e}")
        fallback = [
            NormalizationResult(
                descripcion=None, medida=None, existencias=None, precio=None,
                score=0.0, campos_fallidos=["descripcion", "medida", "precio"],
            )
            for _ in filas
        ]
        return fallback, usage


# ── Función 3: Normalización de medidas únicas ───────────────────────────────

def normalizar_medidas_unicas(
    raw_medidas: list[str],
) -> tuple[dict[str, str | None], TokenUsage]:
    """
    Recibe lista de valores únicos (crudos) de medida y retorna dict {raw: normalizada}.
    Una sola llamada a la IA por archivo — reemplaza los N batches del pipeline anterior.

    Los valores pueden ser:
      - Medidas mal formateadas: "185 65 R 15", "18565r15", "185-65-15"
      - Descripciones con medida embebida: "LLANTA 185/65R15 85V AGATE AG-266"
      - Valores que no son medida: "Línea: AGATE", "ACEITE CASTROL"
    """
    if not raw_medidas:
        return {}, TokenUsage()

    client = _get_client()
    usage = TokenUsage()

    prompt_sistema = """Eres un experto en medidas de llantas del mercado mexicano.

Recibirás un array JSON de valores crudos. Cada valor puede ser:
- Una medida mal escrita o con formato incorrecto
- Una descripción de producto con la medida embebida
- Un valor que no corresponde a ninguna medida

Retorna un objeto JSON donde:
- Cada clave es exactamente el valor crudo recibido
- El valor es la medida normalizada en formato canónico, o null si no hay medida

FORMATOS CANÓNICOS:
- Auto/SUV:    185/65R15, 205/55R16, 175/70R13
- Camión:      11R22.5, 12R22.5, 11R24.5
- Comercial:   185R14C, 195R15C
- ATV:         22X11-10, 27X8.50R14
- Moto:        130/90-16, 110/80-18
- Agrícola:    12.4-24, 18.4-34
- Industrial:  10-16.5, 14.00-24

LIMPIEZA DE FORMATOS MALOS:
- "185 65 R 15"          → "185/65R15"
- "18565r15"             → "185/65R15"
- "185-65-15"            → "185/65R15"
- "185/65/15"            → "185/65R15"
- "P185/65R15H"          → "185/65R15"
- "185/65 r 15 XL"       → "185/65R15"
- "11r22.5 **"           → "11R22.5"
- "'175/70 R13"          → "175/70R13"
- "175/70R13´"           → "175/70R13"

EXTRACCIÓN DE DESCRIPCIONES:
- "LLANTA 185/65R15 85V AGATE AG-266"   → "185/65R15"
- "11R24.5 ROADMASTER RM185 16C (TP)"   → "11R24.5"
- "LLANTA P205/75R15 97S BL"            → "205/75R15"

RETORNAR null SI:
- "Línea: AGATE"
- "ACEITE CASTROL 5W40"
- "4 artículos en ACEITE"
- Fila vacía o subtotal"""

    medidas_json = json.dumps(raw_medidas, ensure_ascii=False)

    try:
        response = client.chat.completions.create(
            model=MODEL,
            messages=[
                {"role": "system", "content": prompt_sistema},
                {"role": "user",   "content": f"Normaliza estos valores:\n{medidas_json}"},
            ],
            response_format={"type": "json_object"},
            temperature=0,
        )

        usage.input_tokens  = response.usage.prompt_tokens
        usage.output_tokens = response.usage.completion_tokens

        data = json.loads(response.choices[0].message.content)
        reconocidas = sum(1 for v in data.values() if v)
        logger.info(f"normalizar_medidas_unicas: {len(raw_medidas)} únicas → {reconocidas} reconocidas")
        return data, usage

    except Exception as e:
        logger.error(f"Error en normalizar_medidas_unicas: {e}")
        return {raw: None for raw in raw_medidas}, usage


# ── Helpers ───────────────────────────────────────────────────────────────────

def _safe_int_or_none(valor: Any) -> Optional[int]:
    """Convierte a int, retorna None si el valor está ausente."""
    if valor is None:
        return None
    try:
        return int(float(str(valor).strip()))
    except (ValueError, TypeError):
        return None


def _safe_float(valor: Any) -> Optional[float]:
    if valor is None:
        return None
    try:
        return float(str(valor).replace(",", "").replace("$", "").replace("MXN", "").strip())
    except (ValueError, TypeError):
        return None
