import api from "./axios"
import type { Sucursal, SucursalCompleta, PaginatedResponse } from "@/types"

export interface SucursalCreatePayload {
  nombre_sucursal: string
  es_matriz?: boolean
  notas?: string
  direccion?: {
    calle: string
    numero_exterior?: string
    numero_interior?: string
    colonia?: string
    codigo_postal?: string
    ciudad?: string
    estado?: string
  }
}

export const sucursalesApi = {
  listar: (params: { cliente_id: string; page?: number; size?: number }) =>
    api.get<PaginatedResponse<Sucursal>>("/sucursales", { params }).then((r) => r.data),

  crear: (cliente_id: string, data: SucursalCreatePayload) =>
    api.post<Sucursal>("/sucursales", data, { params: { cliente_id } }).then((r) => r.data),

  obtener: (id: string) =>
    api.get<SucursalCompleta>(`/sucursales/${id}`).then((r) => r.data),

  actualizar: (id: string, data: Partial<{ nombre_sucursal: string; es_matriz: boolean; notas: string }>) =>
    api.put<Sucursal>(`/sucursales/${id}`, data).then((r) => r.data),

  desactivar: (id: string) =>
    api.delete(`/sucursales/${id}`).then((r) => r.data),
}
