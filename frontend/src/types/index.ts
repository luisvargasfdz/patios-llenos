// ── Auth ─────────────────────────────────────────────────────────────────────
export interface LoginRequest {
  email: string
  password: string
}

export interface TokenResponse {
  access_token: string
  refresh_token: string
  token_type: string
}

export type Rol = "admin" | "capturista" | "facturador"

export interface Usuario {
  id: string
  email: string
  nombre: string
  rol: Rol
  activo: boolean
  ultimo_acceso: string | null
  created_at: string
  updated_at: string
}

// ── Paginación ────────────────────────────────────────────────────────────────
export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  size: number
  pages: number
}

// ── Cliente ───────────────────────────────────────────────────────────────────
export interface DatosFiscales {
  id: string
  cliente_id: string
  rfc: string
  razon_social: string
  regimen_fiscal: string | null
  codigo_postal_fiscal: string | null
  cedula_fiscal_url: string | null
  curp: string | null
  fecha_inicio_operaciones: string | null
  estado_padron: string | null
  domicilio_calle: string | null
  domicilio_colonia: string | null
  domicilio_municipio: string | null
  domicilio_estado: string | null
  created_at: string
  updated_at: string
}

export interface ConfigFacturacion {
  id: string
  cliente_id: string
  concepto_facturacion: string | null
  email_facturacion: string | null
  metodo_pago_sat: string | null
  forma_pago_sat: string | null
  uso_cfdi: string | null
  facturacion_programada: boolean
  frecuencia_facturacion: string | null
  dia_facturacion: number | null
  dias_credito: number
  created_at: string
  updated_at: string
}

export interface Cliente {
  id: string
  nombre_comercial: string
  activo: boolean
  notas: string | null
  created_at: string
  updated_at: string
  created_by: string | null
  updated_by: string | null
}

export interface ClienteCompleto extends Cliente {
  datos_fiscales: DatosFiscales | null
  config_facturacion: ConfigFacturacion | null
}

// ── Sucursal ──────────────────────────────────────────────────────────────────
export interface Direccion {
  id: string
  sucursal_id: string
  calle: string
  numero_exterior: string | null
  numero_interior: string | null
  colonia: string | null
  codigo_postal: string | null
  ciudad: string | null
  estado: string | null
  referencias: string | null
  latitud: number | null
  longitud: number | null
}

export interface HorarioAtencion {
  id: string
  sucursal_id: string
  dia_semana: number
  hora_apertura: string | null
  hora_cierre: string | null
  cerrado: boolean
  es_dia_festivo: boolean
  notas: string | null
}

export interface Sucursal {
  id: string
  cliente_id: string
  nombre_sucursal: string
  es_matriz: boolean
  activo: boolean
  notas: string | null
  created_at: string
  updated_at: string
}

export interface SucursalCompleta extends Sucursal {
  direccion: Direccion | null
  horarios: HorarioAtencion[]
}

// ── Agente ────────────────────────────────────────────────────────────────────
export interface Agente {
  id: string
  cliente_id: string
  nombre: string
  telefono: string | null
  email: string | null
  puesto: string | null
  activo: boolean
  notas: string | null
}

// ── Catálogos ─────────────────────────────────────────────────────────────────
export interface CatalogoLlanta {
  id: string
  cliente_id: string
  codigo_interno: string | null
  codigo_barras: string | null
  marca: string
  modelo: string | null
  medida: string
  tipo: string | null
  precio_compra: number | null
  precio_venta: number
  existencia: number
  existencia_minima: number
  ubicacion_almacen: string | null
  activo: boolean
}

export interface Servicio {
  id: string
  cliente_id: string
  codigo_interno: string | null
  nombre: string
  descripcion: string | null
  categoria: string | null
  precio: number
  tiempo_estimado_minutos: number | null
  activo: boolean
}

export interface OpcionPago {
  id: string
  cliente_id: string
  tipo_pago: string
  descripcion: string | null
  datos_cuenta: string | null
  dias_credito: number | null
  activo: boolean
}

export interface Promocion {
  id: string
  cliente_id: string
  nombre: string
  descripcion: string | null
  tipo_descuento: string | null
  valor_descuento: number | null
  fecha_inicio: string | null
  fecha_fin: string | null
  condiciones: string | null
  activo: boolean
}

export interface CostoAdicional {
  id: string
  cliente_id: string
  concepto: string
  descripcion: string | null
  monto: number
  es_porcentaje: boolean
  aplica_a: string | null
  activo: boolean
}

export interface Documento {
  id: string
  cliente_id: string
  tipo_documento: string
  nombre_archivo: string
  url_archivo: string
  mime_type: string | null
  tamanio_bytes: number | null
  fecha_carga: string
  activo: boolean
}

// ── Import results ────────────────────────────────────────────────────────────
export interface ImportResult {
  imported: number
  updated: number
  skipped: number
  errors: Array<{ fila: number; campo: string; error: string }>
}
