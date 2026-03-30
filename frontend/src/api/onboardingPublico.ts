import publicApi from "./publicAxios"
import type { Cliente, ClienteCompleto, Sucursal, Agente, ConfigFacturacion } from "@/types"

interface ImportacionIniciadaResponse {
  importacion_id: string
  mensaje: string
  total_filas_estimadas: number
}
import type { ClienteCreatePayload } from "./clientes"
import type { SucursalCreatePayload } from "./sucursales"
import type { AgenteCreatePayload } from "./agentes"

export const onboardingPublicoApi = {
  validarToken: (token: string) =>
    publicApi.get<{ valido: boolean }>("/onboarding/validar", { params: { token } }).then((r) => r.data),

  crearCliente: (token: string, data: ClienteCreatePayload) =>
    publicApi.post<Cliente>("/onboarding/cliente", data, { params: { token } }).then((r) => r.data),

  actualizarDatosGenerales: (token: string, clienteId: string, data: ClienteCreatePayload) =>
    publicApi.put<Cliente>(`/onboarding/cliente/${clienteId}/datos-generales`, data, { params: { token } }).then((r) => r.data),

  obtenerCliente: (token: string, clienteId: string) =>
    publicApi.get<ClienteCompleto>(`/onboarding/cliente/${clienteId}`, { params: { token } }).then((r) => r.data),

  // Sucursales
  listarSucursales: (token: string, clienteId: string) =>
    publicApi.get<Sucursal[]>(`/onboarding/cliente/${clienteId}/sucursales`, { params: { token } }).then((r) => r.data),

  crearSucursal: (token: string, clienteId: string, data: SucursalCreatePayload) =>
    publicApi.post<Sucursal>(`/onboarding/cliente/${clienteId}/sucursales`, data, { params: { token } }).then((r) => r.data),

  desactivarSucursal: (token: string, sucursalId: string) =>
    publicApi.delete(`/onboarding/sucursales/${sucursalId}`, { params: { token } }).then((r) => r.data),

  // Agentes
  listarAgentes: (token: string, clienteId: string) =>
    publicApi.get<Agente[]>(`/onboarding/cliente/${clienteId}/agentes`, { params: { token } }).then((r) => r.data),

  crearAgente: (token: string, clienteId: string, data: AgenteCreatePayload) =>
    publicApi.post<Agente>(`/onboarding/cliente/${clienteId}/agentes`, data, { params: { token } }).then((r) => r.data),

  desactivarAgente: (token: string, agenteId: string) =>
    publicApi.delete(`/onboarding/agentes/${agenteId}`, { params: { token } }).then((r) => r.data),

  // Config facturación
  actualizarConfig: (token: string, clienteId: string, data: Partial<ConfigFacturacion>) =>
    publicApi.put<ConfigFacturacion>(`/onboarding/cliente/${clienteId}/config-facturacion`, data, { params: { token } }).then((r) => r.data),

  // Catálogos
  importarLlantas: (token: string, clienteId: string, file: File) => {
    const fd = new FormData()
    fd.append("file", file)
    return publicApi.post<ImportacionIniciadaResponse>(`/onboarding/cliente/${clienteId}/catalogos/llantas`, fd, {
      params: { token },
      headers: { "Content-Type": "multipart/form-data" },
    }).then((r) => r.data)
  },

  importarServicios: (token: string, clienteId: string, file: File) => {
    const fd = new FormData()
    fd.append("file", file)
    return publicApi.post<ImportacionIniciadaResponse>(`/onboarding/cliente/${clienteId}/catalogos/servicios`, fd, {
      params: { token },
      headers: { "Content-Type": "multipart/form-data" },
    }).then((r) => r.data)
  },
}
