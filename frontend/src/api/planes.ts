import api from "./axios"
import type { PaginatedResponse } from "@/types"

export interface Plan {
  id: string
  nombre: string
  descripcion: string | null
  precio: number
  activo: boolean
  created_at: string
  updated_at: string
}

export interface PlanCreatePayload {
  nombre: string
  descripcion?: string
  precio: number
  activo?: boolean
}

export interface PlanUpdatePayload {
  nombre?: string
  descripcion?: string
  precio?: number
  activo?: boolean
}

export interface ClientePlan {
  id: string
  cliente_id: string
  plan_id: string
  plan: Plan
  fecha_inicio: string       // "YYYY-MM-DD"
  fecha_fin: string | null
  estado: "activo" | "pausado" | "cancelado" | "vencido"
  precio_acordado: number | null
  notas: string | null
  created_at: string
  updated_at: string
}

export interface ClientePlanCreatePayload {
  plan_id: string
  fecha_inicio: string
  fecha_fin?: string | null
  estado?: string
  precio_acordado?: number | null
  notas?: string | null
}

export interface ClientePlanUpdatePayload {
  fecha_inicio?: string
  fecha_fin?: string | null
  estado?: string
  precio_acordado?: number | null
  notas?: string | null
}

export const planesApi = {
  listar: (params?: { page?: number; size?: number; busqueda?: string; activo?: boolean }) =>
    api.get<PaginatedResponse<Plan>>("/planes", { params }).then((r) => r.data),

  crear: (data: PlanCreatePayload) =>
    api.post<Plan>("/planes", data).then((r) => r.data),

  obtener: (id: string) =>
    api.get<Plan>(`/planes/${id}`).then((r) => r.data),

  actualizar: (id: string, data: PlanUpdatePayload) =>
    api.put<Plan>(`/planes/${id}`, data).then((r) => r.data),

  desactivar: (id: string) =>
    api.delete(`/planes/${id}`).then((r) => r.data),

  // ── ClientePlan ────────────────────────────────────────────────────────────
  listarPlanesCliente: (cliente_id: string) =>
    api.get<ClientePlan[]>(`/clientes/${cliente_id}/planes`).then((r) => r.data),

  asignarPlan: (cliente_id: string, data: ClientePlanCreatePayload) =>
    api.post<ClientePlan>(`/clientes/${cliente_id}/planes`, data).then((r) => r.data),

  actualizarPlanCliente: (cliente_id: string, cliente_plan_id: string, data: ClientePlanUpdatePayload) =>
    api.put<ClientePlan>(`/clientes/${cliente_id}/planes/${cliente_plan_id}`, data).then((r) => r.data),

  eliminarPlanCliente: (cliente_id: string, cliente_plan_id: string) =>
    api.delete(`/clientes/${cliente_id}/planes/${cliente_plan_id}`).then((r) => r.data),
}
