import api from "./axios"
import type { Cliente, ClienteCompleto, PaginatedResponse } from "@/types"

export interface ConstanciaAnalisis {
  rfc: string | null
  razon_social: string | null
  regimen_fiscal: string | null
  codigo_postal_fiscal: string | null
  curp: string | null
  fecha_inicio_operaciones: string | null
  estado_padron: string | null
  domicilio_calle: string | null
  domicilio_colonia: string | null
  domicilio_municipio: string | null
  domicilio_estado: string | null
  actividades_economicas: string[]
  obligaciones: string[]
  texto_crudo: string | null
}

export interface ClienteCreatePayload {
  nombre_comercial: string
  notas?: string
  datos_fiscales: {
    rfc: string
    razon_social: string
    regimen_fiscal?: string
    codigo_postal_fiscal?: string
    curp?: string
    fecha_inicio_operaciones?: string
    estado_padron?: string
    domicilio_calle?: string
    domicilio_colonia?: string
    domicilio_municipio?: string
    domicilio_estado?: string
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
  listar: (params?: { page?: number; size?: number; busqueda?: string; activo?: boolean; plan_ids?: string[] }) =>
    api.get<PaginatedResponse<ClienteCompleto>>("/clientes", { params }).then((r) => r.data),

  crear: (data: ClienteCreatePayload) =>
    api.post<Cliente>("/clientes", data).then((r) => r.data),

  obtener: (id: string) =>
    api.get<ClienteCompleto>(`/clientes/${id}`).then((r) => r.data),

  actualizar: (id: string, data: Partial<{ nombre_comercial: string; notas: string; activo: boolean }>) =>
    api.put<Cliente>(`/clientes/${id}`, data).then((r) => r.data),

  actualizarDatosGenerales: (id: string, data: ClienteCreatePayload) =>
    api.put<Cliente>(`/clientes/${id}/datos-generales`, data).then((r) => r.data),

  desactivar: (id: string) =>
    api.delete(`/clientes/${id}`).then((r) => r.data),

  analizarConstancia: (archivo: File) => {
    const fd = new FormData()
    fd.append("archivo", archivo)
    return api
      .post<ConstanciaAnalisis>("/clientes/analizar-constancia", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data)
  },
}
