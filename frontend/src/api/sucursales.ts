import api from "./axios"
import type { Sucursal, SucursalCompleta, HorarioAtencion, PaginatedResponse } from "@/types"

export interface HorarioPayload {
  dia_semana: number
  hora_apertura?: string | null
  hora_cierre?: string | null
  hora_inicio_descanso?: string | null
  hora_fin_descanso?: string | null
  cerrado: boolean
  es_dia_festivo?: boolean
}

export interface SucursalCreatePayload {
  nombre_sucursal: string
  es_matriz?: boolean
  notas?: string
  calle?: string
  numero_exterior?: string
  numero_interior?: string
  colonia?: string
  codigo_postal?: string
  ciudad?: string
  estado?: string
  referencias?: string
  latitud?: number
  longitud?: number
  horarios?: HorarioPayload[]
}

export interface SucursalUpdatePayload {
  nombre_sucursal?: string
  es_matriz?: boolean
  activo?: boolean
  notas?: string
  calle?: string
  numero_exterior?: string
  numero_interior?: string
  colonia?: string
  codigo_postal?: string
  ciudad?: string
  estado?: string
  referencias?: string
  latitud?: number
  longitud?: number
}

export const sucursalesApi = {
  listar: (params: { cliente_id: string; page?: number; size?: number }) =>
    api.get<PaginatedResponse<Sucursal>>("/sucursales/", { params }).then((r) => r.data),

  crear: (cliente_id: string, data: SucursalCreatePayload) =>
    api.post<Sucursal>("/sucursales/", data, { params: { cliente_id } }).then((r) => r.data),

  obtener: (id: string) =>
    api.get<SucursalCompleta>(`/sucursales/${id}`).then((r) => r.data),

  actualizar: (id: string, data: SucursalUpdatePayload) =>
    api.put<Sucursal>(`/sucursales/${id}`, data).then((r) => r.data),

  actualizarHorarios: (id: string, horarios: HorarioPayload[]) =>
    api.put<HorarioAtencion[]>(`/sucursales/${id}/horarios`, horarios).then((r) => r.data),

  desactivar: (id: string) =>
    api.delete(`/sucursales/${id}`).then((r) => r.data),
}
