import api from "./axios"
import type { CatalogoLlanta, Servicio, PaginatedResponse, ConfigFacturacion } from "@/types"

// ── v3: Schema por cliente ────────────────────────────────────────────────────

export interface FileSchemaPayload {
  header_row: number
  col_descripcion: string | null
  col_medida: string | null
  col_existencias: string | null
  col_precio: string | string[] | null
  sheets_type: "unica" | "sucursales" | "categorias"
  notas: string | null
}

export interface ClienteSchemaRead extends FileSchemaPayload {
  id: string
  cliente_id: string
  confirmado_por: string | null
  created_at: string
  updated_at: string
}

export interface ImportarLlantasV3Response {
  importacion_id: string
  schema_detectado: FileSchemaPayload
  schema_es_nuevo: boolean
  columnas_disponibles: string[]
  filas_preview: unknown[][]
  mensaje: string
}

export interface ConfirmarSchemaRequest {
  schema_confirmado: FileSchemaPayload
  guardar_como_default: boolean
}

// ─────────────────────────────────────────────────────────────────────────────

export interface ImportacionIniciadaResponse {
  importacion_id: string
  mensaje: string
  total_filas_estimadas: number
}

export interface BronzeDataResponse {
  importacion_id: string
  nombre_archivo: string
  total_filas: number
  columnas: string[]
  filas: unknown[]
}

// ── ImportacionLog status ─────────────────────────────────────────────────────

export interface ImportacionStatus {
  id: string
  cliente_id: string
  tipo: string
  nombre_archivo: string
  estado: "procesando" | "completado" | "error"
  total_filas: number
  procesadas: number
  pendientes: number
  descartadas: number
  tokens_input: number
  tokens_output: number
  costo_usd?: number | null
  modelo_ia_usado?: string | null
  error_detalle?: string | null
  created_at: string
}

// ── Silver — 1 registro por importación ──────────────────────────────────────

export interface SilverRegistro {
  descripcion?: string | null
  medida?: string | null
  existencias?: number | null
  precios?: Record<string, number> | null
  score: number
  campos_fallidos?: string[] | null
  hoja?: string | null
}

export interface CatalogoFileSilverRecord {
  id: string
  bronze_id: string
  importacion_id: string
  cliente_id: string
  nombre_archivo?: string | null
  total_registros: number
  registros_validos: number
  registros_descartados: number
  score_promedio: number
  fuente: string
  estado: "pendiente" | "aprobado" | "corregido" | "descartado"
  campos_fallidos?: unknown | null
  revisado_por?: string | null
  revisado_at?: string | null
  created_at: string
}

export interface CatalogoFileSilverDetalle extends CatalogoFileSilverRecord {
  dato_limpio: {
    registros: SilverRegistro[]
    metadata: {
      schema_detectado: Record<string, unknown>
      hojas_procesadas: string[]
    }
  }
}

// ── Gold — 1 registro por importación ────────────────────────────────────────

export interface GoldRegistro {
  descripcion?: string | null
  medida?: string | null
  existencias?: number | null
  precios?: Record<string, number> | null
  hoja?: string | null
}

export interface CatalogoFileGoldRecord {
  id: string
  silver_id?: string | null
  importacion_id: string
  cliente_id: string
  dato_gold: { registros: GoldRegistro[] }
  total_registros: number
  created_at: string
  updated_at?: string | null
}

export const catalogosApi = {
  // ── Llantas ────────────────────────────────────────────────────────────────

  listarLlantas: (params: { cliente_id: string; page?: number; size?: number; marca?: string }) =>
    api.get<PaginatedResponse<CatalogoLlanta>>("/catalogos/llantas", { params }).then((r) => r.data),

  importarLlantas: (cliente_id: string, file: File) => {
    const fd = new FormData()
    fd.append("file", file)
    return api.post<ImportacionIniciadaResponse>("/catalogos/llantas/import", fd, {
      params: { cliente_id },
      headers: { "Content-Type": "multipart/form-data" },
    }).then((r) => r.data)
  },

  importarLlantasV2: (cliente_id: string, file: File) => {
    const fd = new FormData()
    fd.append("file", file)
    return api.post<ImportacionIniciadaResponse>("/catalogos/llantas/import/v2", fd, {
      params: { cliente_id },
      headers: { "Content-Type": "multipart/form-data" },
    }).then((r) => r.data)
  },

  // ── Servicios ──────────────────────────────────────────────────────────────

  listarServicios: (params: { cliente_id: string; page?: number; size?: number }) =>
    api.get<PaginatedResponse<Servicio>>("/catalogos/servicios", { params }).then((r) => r.data),

  importarServicios: (cliente_id: string, file: File) => {
    const fd = new FormData()
    fd.append("file", file)
    return api.post<ImportacionIniciadaResponse>("/catalogos/servicios/import", fd, {
      params: { cliente_id },
      headers: { "Content-Type": "multipart/form-data" },
    }).then((r) => r.data)
  },

  // ── Bronze ─────────────────────────────────────────────────────────────────

  obtenerBronze: (cliente_id: string, tipo: "llantas" | "servicios") =>
    api.get<BronzeDataResponse | null>("/catalogos/importaciones/bronze", {
      params: { cliente_id, tipo },
    }).then((r) => r.data),

  // ── Importacion status ─────────────────────────────────────────────────────

  obtenerImportacionStatus: (importacion_id: string) =>
    api.get<ImportacionStatus>(`/catalogos/importaciones/${importacion_id}/status`).then((r) => r.data),

  // ── Silver ─────────────────────────────────────────────────────────────────

  listarSilver: (params: { cliente_id: string; estado?: string; page?: number; size?: number }) =>
    api.get<PaginatedResponse<CatalogoFileSilverRecord>>("/catalogos/importaciones/silver", {
      params,
    }).then((r) => r.data),

  obtenerSilverDetalle: (importacion_id: string) =>
    api.get<CatalogoFileSilverDetalle>(`/catalogos/importaciones/${importacion_id}/silver`).then(
      (r) => r.data
    ),

  aprobarImportacion: (importacion_id: string) =>
    api.post<CatalogoFileSilverRecord>(
      `/catalogos/importaciones/${importacion_id}/aprobar`,
      {}
    ).then((r) => r.data),

  descartarImportacion: (importacion_id: string) =>
    api.post<CatalogoFileSilverRecord>(
      `/catalogos/importaciones/${importacion_id}/descartar`
    ).then((r) => r.data),

  reprocesarImportacion: (importacion_id: string) =>
    api.post<ImportacionIniciadaResponse>(
      `/catalogos/importaciones/${importacion_id}/reprocesar`
    ).then((r) => r.data),

  // ── Gold ───────────────────────────────────────────────────────────────────

  listarGold: (params: { cliente_id: string; page?: number; size?: number }) =>
    api.get<PaginatedResponse<CatalogoFileGoldRecord>>("/catalogos/importaciones/gold", {
      params,
    }).then((r) => r.data),

  exportarGoldCsv: (importacion_id: string) =>
    api.get(`/catalogos/importaciones/${importacion_id}/gold/exportar-csv`, {
      responseType: "blob",
    }).then((r) => r.data as Blob),

  // ── Facturación ────────────────────────────────────────────────────────────

  actualizarConfigFacturacion: (cliente_id: string, data: Partial<ConfigFacturacion>) =>
    api.put<ConfigFacturacion>(`/clientes/${cliente_id}/config-facturacion`, data).then(
      (r) => r.data
    ),

  // ── v3: Schema por cliente ─────────────────────────────────────────────────

  importarLlantasV3: (cliente_id: string, file: File) => {
    const fd = new FormData()
    fd.append("file", file)
    return api.post<ImportarLlantasV3Response>("/catalogos/llantas/import/v3", fd, {
      params: { cliente_id },
      headers: { "Content-Type": "multipart/form-data" },
    }).then((r) => r.data)
  },

  confirmarSchema: (importacion_id: string, body: ConfirmarSchemaRequest) =>
    api.post<ImportacionIniciadaResponse>(
      `/catalogos/importaciones/${importacion_id}/confirmar-schema`,
      body,
    ).then((r) => r.data),

  obtenerSchemaCliente: (cliente_id: string) =>
    api.get<ClienteSchemaRead | null>("/catalogos/catalogos/schema", {
      params: { cliente_id },
    }).then((r) => r.data),

  obtenerSchemaPendiente: (cliente_id: string) =>
    api.get<ImportarLlantasV3Response | null>("/catalogos/importaciones/schema-pendiente", {
      params: { cliente_id },
    }).then((r) => r.data),

  descartarImportacionPendiente: (importacion_id: string) =>
    api.delete(`/catalogos/importaciones/${importacion_id}`).then((r) => r.data),
}
