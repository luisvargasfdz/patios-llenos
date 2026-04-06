import api from "./axios"
import type { Agente, PaginatedResponse } from "@/types"

export interface AgenteCreatePayload {
  nombre: string
  telefono?: string
  email?: string
  puesto?: string
  notas?: string
  sucursal_ids?: string[]
}

export const agentesApi = {
  listar: (params: { cliente_id: string; page?: number; size?: number }) =>
    api.get<PaginatedResponse<Agente>>("/agentes/", { params }).then((r) => r.data),

  crear: (cliente_id: string, data: AgenteCreatePayload) =>
    api.post<Agente>("/agentes/", data, { params: { cliente_id } }).then((r) => r.data),

  actualizar: (id: string, data: Partial<AgenteCreatePayload & { activo: boolean }>) =>
    api.put<Agente>(`/agentes/${id}`, data).then((r) => r.data),

  desactivar: (id: string) =>
    api.delete(`/agentes/${id}`).then((r) => r.data),
}
