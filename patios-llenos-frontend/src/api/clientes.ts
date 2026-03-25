import api from "./axios"
import type { Cliente, ClienteCompleto, PaginatedResponse } from "@/types"

export interface ClienteCreatePayload {
  nombre_comercial: string
  notas?: string
  datos_fiscales: {
    rfc: string
    razon_social: string
    regimen_fiscal?: string
    codigo_postal_fiscal?: string
  }
  config_facturacion?: {
    concepto_facturacion?: string
    email_facturacion?: string
    metodo_pago_sat?: string
    forma_pago_sat?: string
    uso_cfdi?: string
    facturacion_programada?: boolean
    frecuencia_facturacion?: string
    dia_facturacion?: number
    dias_credito?: number
  }
}

export const clientesApi = {
  listar: (params?: { page?: number; size?: number; busqueda?: string; activo?: boolean }) =>
    api.get<PaginatedResponse<Cliente>>("/clientes", { params }).then((r) => r.data),

  crear: (data: ClienteCreatePayload) =>
    api.post<Cliente>("/clientes", data).then((r) => r.data),

  obtener: (id: string) =>
    api.get<ClienteCompleto>(`/clientes/${id}`).then((r) => r.data),

  actualizar: (id: string, data: Partial<{ nombre_comercial: string; notas: string; activo: boolean }>) =>
    api.put<Cliente>(`/clientes/${id}`, data).then((r) => r.data),

  desactivar: (id: string) =>
    api.delete(`/clientes/${id}`).then((r) => r.data),
}
