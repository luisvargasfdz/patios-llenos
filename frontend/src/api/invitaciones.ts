import api from "./axios"

export interface Invitacion {
  id: string
  token: string
  creado_por: string
  creado_at: string
  expira_at: string
  status: "pendiente" | "usado" | "expirado"
  cliente_id: string | null
}

export const invitacionesApi = {
  crear: () =>
    api.post<Invitacion>("/invitaciones/").then((r) => r.data),

  listar: () =>
    api.get<Invitacion[]>("/invitaciones/").then((r) => r.data),
}
