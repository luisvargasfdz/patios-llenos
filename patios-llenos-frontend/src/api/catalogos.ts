import api from "./axios"
import type { CatalogoLlanta, Servicio, PaginatedResponse, ImportResult, ConfigFacturacion } from "@/types"

export const catalogosApi = {
  listarLlantas: (params: { cliente_id: string; page?: number; size?: number; marca?: string }) =>
    api.get<PaginatedResponse<CatalogoLlanta>>("/catalogos/llantas", { params }).then((r) => r.data),

  importarLlantas: (cliente_id: string, file: File) => {
    const fd = new FormData()
    fd.append("file", file)
    return api.post<ImportResult>("/catalogos/llantas/import", fd, {
      params: { cliente_id },
      headers: { "Content-Type": "multipart/form-data" },
    }).then((r) => r.data)
  },

  listarServicios: (params: { cliente_id: string; page?: number; size?: number }) =>
    api.get<PaginatedResponse<Servicio>>("/catalogos/servicios", { params }).then((r) => r.data),

  importarServicios: (cliente_id: string, file: File) => {
    const fd = new FormData()
    fd.append("file", file)
    return api.post<ImportResult>("/catalogos/servicios/import", fd, {
      params: { cliente_id },
      headers: { "Content-Type": "multipart/form-data" },
    }).then((r) => r.data)
  },

  actualizarConfigFacturacion: (cliente_id: string, data: Partial<ConfigFacturacion>) =>
    api.put<ConfigFacturacion>(`/clientes/${cliente_id}/config-facturacion`, data).then((r) => r.data),
}
