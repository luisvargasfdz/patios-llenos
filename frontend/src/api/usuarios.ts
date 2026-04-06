import api from "./axios"
import type { Usuario, PaginatedResponse } from "@/types"

export const usuariosApi = {
  listar: (params?: { page?: number; size?: number }) =>
    api.get<PaginatedResponse<Usuario>>("/usuarios/", { params }).then((r) => r.data),

  crear: (data: { email: string; password: string; nombre: string; rol: string }) =>
    api.post<Usuario>("/usuarios/", data).then((r) => r.data),

  actualizar: (id: string, data: { nombre?: string; rol?: string; activo?: boolean }) =>
    api.put<Usuario>(`/usuarios/${id}`, data).then((r) => r.data),

  cambiarPassword: (id: string, data: { password_actual: string; password_nuevo: string }) =>
    api.post(`/usuarios/${id}/password`, data).then((r) => r.data),

  resetearPassword: (id: string, data: { password_nuevo: string }) =>
    api.post(`/usuarios/${id}/reset-password`, data).then((r) => r.data),

  desactivar: (id: string) =>
    api.delete(`/usuarios/${id}`).then((r) => r.data),
}
