import React, { useState, useEffect, useRef } from "react"
import { useParams, Link, useNavigate, useSearchParams } from "react-router-dom"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import {
  ArrowLeft, Building2, Users, Package, Edit, Loader2, CheckCircle,
  MapPin, Phone, Mail, AlertTriangle, Upload, ThumbsUp, Trash2, Search, Wrench, Disc3, ChevronDown, ChevronUp, RefreshCw,
  FileText, AlertCircle, CheckCircle2, Plus, CreditCard, X, Clock, Download
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { getRegimenLabel } from "@/lib/regimenes"
import { clientesApi } from "@/api/clientes"
import { sucursalesApi, type SucursalUpdatePayload, type HorarioPayload } from "@/api/sucursales"
import type { Sucursal, SucursalCompleta, PaginatedResponse } from "@/types"
import { agentesApi } from "@/api/agentes"
import { catalogosApi, type CatalogoFileSilverRecord, type CatalogoFileSilverDetalle, type GoldRegistro, type ImportarLlantasV3Response } from "@/api/catalogos"
import SchemaConfirmModal from "@/components/SchemaConfirmModal"
import { planesApi, type ClientePlan } from "@/api/planes"
import { useAuth } from "@/contexts/AuthContext"

const ESTADOS_MX = [
  "Aguascalientes", "Baja California", "Baja California Sur", "Campeche",
  "Chiapas", "Chihuahua", "Ciudad de México", "Coahuila", "Colima", "Durango",
  "Estado de México", "Guanajuato", "Guerrero", "Hidalgo", "Jalisco",
  "Michoacán", "Morelos", "Nayarit", "Nuevo León", "Oaxaca", "Puebla",
  "Querétaro", "Quintana Roo", "San Luis Potosí", "Sinaloa", "Sonora",
  "Tabasco", "Tamaulipas", "Tlaxcala", "Veracruz", "Yucatán", "Zacatecas",
]

type Tab = "datos" | "sucursales" | "agentes" | "catalogos" | "servicios" | "planes"
type CatalogoSubTab = "bronze" | "silver" | "gold"

const DIAS = ["", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]
const DIAS_FULL = ["", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]

interface HorarioDia {
  dia_semana: number
  abierto: boolean
  hora_apertura: string
  hora_cierre: string
  tiene_descanso: boolean
  hora_inicio_descanso: string
  hora_fin_descanso: string
}

function parseApiErrors(e: unknown): Record<string, string> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const detail = (e as any)?.response?.data?.detail
  if (Array.isArray(detail)) {
    const errs: Record<string, string> = {}
    for (const d of detail as { loc: string[]; msg: string }[]) {
      const field = d.loc[d.loc.length - 1]
      errs[field] = d.msg.replace(/^Value error,\s*/, "")
    }
    return errs
  }
  if (typeof detail === "string") return { _global: detail }
  return { _global: (e as Error).message }
}

function SucursalHorariosRow({ sucursalId, colSpan }: { sucursalId: string; colSpan: number }) {
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({
    queryKey: ["sucursal-detalle", sucursalId],
    queryFn: () => sucursalesApi.obtener(sucursalId),
  })

  const [editando, setEditando] = useState(false)
  const [horariosEdit, setHorariosEdit] = useState<HorarioDia[]>([])

  function iniciarEdicion() {
    const existing = (data?.horarios ?? []).filter((h) => !h.es_dia_festivo)
    setHorariosEdit(
      [1, 2, 3, 4, 5, 6, 7].map((d) => {
        const h = existing.find((e) => e.dia_semana === d)
        return h
          ? { dia_semana: d, abierto: !h.cerrado, hora_apertura: h.hora_apertura?.slice(0, 5) ?? "09:00", hora_cierre: h.hora_cierre?.slice(0, 5) ?? "18:00", tiene_descanso: !!(h.hora_inicio_descanso && h.hora_fin_descanso), hora_inicio_descanso: h.hora_inicio_descanso?.slice(0, 5) ?? "13:00", hora_fin_descanso: h.hora_fin_descanso?.slice(0, 5) ?? "15:00" }
          : { dia_semana: d, abierto: d <= 5, hora_apertura: "09:00", hora_cierre: "18:00", tiene_descanso: false, hora_inicio_descanso: "13:00", hora_fin_descanso: "15:00" }
      })
    )
    setEditando(true)
  }

  const guardar = useMutation({
    mutationFn: () =>
      sucursalesApi.actualizarHorarios(sucursalId, horariosEdit.map((h) => ({
        dia_semana: h.dia_semana,
        hora_apertura: h.abierto ? h.hora_apertura || null : null,
        hora_cierre: h.abierto ? h.hora_cierre || null : null,
        hora_inicio_descanso: h.abierto && h.tiene_descanso ? h.hora_inicio_descanso || null : null,
        hora_fin_descanso: h.abierto && h.tiene_descanso ? h.hora_fin_descanso || null : null,
        cerrado: !h.abierto,
        es_dia_festivo: false,
      }))),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sucursal-detalle", sucursalId] })
      setEditando(false)
    },
  })

  const horarios = (data?.horarios ?? []).filter((h) => !h.es_dia_festivo).sort((a, b) => a.dia_semana - b.dia_semana)

  return (
    <tr className="bg-muted/30 border-b border-border last:border-0">
      <td colSpan={colSpan} className="px-6 py-3">
        {isLoading ? (
          <Loader2 size={14} className="animate-spin text-muted-foreground" />
        ) : editando ? (
          <div className="space-y-2 py-1">
            {horariosEdit.map((h, i) => (
              <div key={h.dia_semana} className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const next = [...horariosEdit]
                    next[i] = { ...next[i], abierto: !next[i].abierto }
                    setHorariosEdit(next)
                  }}
                  className={cn(
                    "relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none",
                    h.abierto ? "bg-primary-400" : "bg-muted-foreground/30"
                  )}
                >
                  <span className={cn("pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow ring-0 transition-transform duration-200", h.abierto ? "translate-x-4" : "translate-x-0")} />
                </button>
                <span className="w-16 text-xs font-medium text-foreground shrink-0">{DIAS_FULL[h.dia_semana]}</span>
                {h.abierto ? (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        value={h.hora_apertura}
                        onChange={(e) => { const n = [...horariosEdit]; n[i] = { ...n[i], hora_apertura: e.target.value }; setHorariosEdit(n) }}
                        className="w-28 rounded border border-input bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-primary-400"
                      />
                      <span className="text-muted-foreground text-xs">—</span>
                      <input
                        type="time"
                        value={h.hora_cierre}
                        onChange={(e) => { const n = [...horariosEdit]; n[i] = { ...n[i], hora_cierre: e.target.value }; setHorariosEdit(n) }}
                        className="w-28 rounded border border-input bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-primary-400"
                      />
                      <button
                        type="button"
                        onClick={() => { const n = [...horariosEdit]; n[i] = { ...n[i], tiene_descanso: !n[i].tiene_descanso }; setHorariosEdit(n) }}
                        className={cn("text-xs px-2 py-1 rounded border transition-colors", h.tiene_descanso ? "border-primary-400 text-primary-600 bg-primary-50" : "border-input text-muted-foreground hover:border-primary-300")}
                      >
                        {h.tiene_descanso ? "Comida ✓" : "+ Comida"}
                      </button>
                    </div>
                    {h.tiene_descanso && (
                      <div className="flex items-center gap-2 pl-1">
                        <span className="text-xs text-muted-foreground w-12 shrink-0">Comida:</span>
                        <input
                          type="time"
                          value={h.hora_inicio_descanso}
                          onChange={(e) => { const n = [...horariosEdit]; n[i] = { ...n[i], hora_inicio_descanso: e.target.value }; setHorariosEdit(n) }}
                          className="w-28 rounded border border-input bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-primary-400"
                        />
                        <span className="text-muted-foreground text-xs">—</span>
                        <input
                          type="time"
                          value={h.hora_fin_descanso}
                          onChange={(e) => { const n = [...horariosEdit]; n[i] = { ...n[i], hora_fin_descanso: e.target.value }; setHorariosEdit(n) }}
                          className="w-28 rounded border border-input bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-primary-400"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground">Cerrado</span>
                )}
              </div>
            ))}
            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setEditando(false)}
                className="rounded px-3 py-1 text-xs text-muted-foreground hover:bg-muted transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={() => guardar.mutate()}
                disabled={guardar.isPending}
                className="flex items-center gap-1 rounded bg-primary-400 px-3 py-1 text-xs font-medium text-black hover:bg-primary-500 disabled:opacity-70 transition-colors"
              >
                {guardar.isPending && <Loader2 size={11} className="animate-spin" />}
                Guardar
              </button>
            </div>
          </div>
        ) : horarios.length === 0 ? (
          <button
            onClick={iniciarEdicion}
            className="flex items-center gap-1.5 text-xs text-secondary-600 hover:text-secondary-700 font-medium transition-colors"
          >
            <Plus size={13} /> Agregar horario
          </button>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-x-4 gap-y-1.5">
            {horarios.map((h) => (
              <div key={h.id} className="flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-foreground w-7 shrink-0">{DIAS[h.dia_semana]}</span>
                {h.cerrado ? (
                  <span className="text-muted-foreground">Cerrado</span>
                ) : (
                  <span className="text-muted-foreground">
                    {h.hora_apertura?.slice(0, 5)} – {h.hora_cierre?.slice(0, 5)}
                    {h.hora_inicio_descanso && h.hora_fin_descanso && (
                      <> / {h.hora_inicio_descanso.slice(0, 5)} – {h.hora_fin_descanso.slice(0, 5)}</>
                    )}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </td>
    </tr>
  )
}

export default function ClienteDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const qc = useQueryClient()
  const { user } = useAuth()
  const [tab, setTab] = useState<Tab>("datos")
  const [catalogoSubTab, setCatalogoSubTab] = useState<CatalogoSubTab>("bronze")
  const [editando, setEditando] = useState(false)
  const [nombre, setNombre] = useState("")
  const [notas, setNotas] = useState("")
  const [descripcion, setDescripcion] = useState("")
  const [diferenciadorUnico, setDiferenciadorUnico] = useState("")
  const [rfc, setRfc] = useState("")
  const [razonSocial, setRazonSocial] = useState("")
  const [regimenFiscal, setRegimenFiscal] = useState("")
  const [cpFiscal, setCpFiscal] = useState("")
  const [curp, setCurp] = useState("")

  // Formulario nueva sucursal
  const [showSucursalForm, setShowSucursalForm] = useState(false)
  const [expandedSucursalId, setExpandedSucursalId] = useState<string | null>(null)

  // Modal detalle sucursal
  const [selectedSucursal, setSelectedSucursal] = useState<Sucursal | null>(null)
  const [editandoSucursal, setEditandoSucursal] = useState(false)
  const [confirmEliminarSucursal, setConfirmEliminarSucursal] = useState(false)
  const [editSucNombre, setEditSucNombre] = useState("")
  const [editSucEsMatriz, setEditSucEsMatriz] = useState(false)
  const [editSucCalle, setEditSucCalle] = useState("")
  const [editSucNumExt, setEditSucNumExt] = useState("")
  const [editSucColonia, setEditSucColonia] = useState("")
  const [editSucCP, setEditSucCP] = useState("")
  const [editSucCiudad, setEditSucCiudad] = useState("")
  const [editSucEstado, setEditSucEstado] = useState("")
  const [editSucNotas, setEditSucNotas] = useState("")
  const [editSucHorarios, setEditSucHorarios] = useState<HorarioDia[]>(
    [1, 2, 3, 4, 5, 6, 7].map((d) => ({ dia_semana: d, abierto: d <= 5, hora_apertura: "09:00", hora_cierre: "18:00", tiene_descanso: false, hora_inicio_descanso: "13:00", hora_fin_descanso: "15:00" }))
  )

  // Constancia de Situación Fiscal
  const constanciaRef = useRef<HTMLInputElement>(null)
  const [analizando, setAnalizando] = useState(false)
  const [archivoNombre, setArchivoNombre] = useState<string | null>(null)
  const [extraccionMsg, setExtraccionMsg] = useState<{ tipo: "ok" | "parcial"; texto: string } | null>(null)

  const canEdit = user?.rol === "admin" || user?.rol === "capturista"

  const { data: cliente, isLoading } = useQuery({
    queryKey: ["cliente", id],
    queryFn: () => clientesApi.obtener(id!),
    enabled: !!id,
  })

  async function handleConstanciaChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setArchivoNombre(file.name)
    setAnalizando(true)
    setExtraccionMsg(null)
    try {
      const datos = await clientesApi.analizarConstancia(file)
      let extraidos = 0
      if (datos.rfc) { setRfc(datos.rfc); extraidos++ }
      if (datos.razon_social) { setRazonSocial(datos.razon_social); extraidos++ }
      if (datos.regimen_fiscal) { setRegimenFiscal(datos.regimen_fiscal); extraidos++ }
      if (datos.codigo_postal_fiscal) { setCpFiscal(datos.codigo_postal_fiscal); extraidos++ }
      if (datos.curp) setCurp(datos.curp)
      setExtraccionMsg({
        tipo: extraidos >= 3 ? "ok" : "parcial",
        texto: extraidos >= 3
          ? `${extraidos} campos extraídos — revisa y corrige si es necesario`
          : `Solo se extrajeron ${extraidos} campos — completa los restantes manualmente`,
      })
    } catch {
      setExtraccionMsg({ tipo: "parcial", texto: "No se pudieron extraer datos — llena los campos manualmente" })
    } finally {
      setAnalizando(false)
    }
  }

  const iniciarEdicion = (c: typeof cliente) => {
    if (!c) return
    setNombre(c.nombre_comercial)
    setNotas(c.notas ?? "")
    setDescripcion(c.descripcion ?? "")
    setDiferenciadorUnico(c.diferenciador_unico ?? "")
    setRfc(c.datos_fiscales?.rfc ?? "")
    setRazonSocial(c.datos_fiscales?.razon_social ?? "")
    setRegimenFiscal(c.datos_fiscales?.regimen_fiscal ?? "")
    setCpFiscal(c.datos_fiscales?.codigo_postal_fiscal ?? "")
    setCurp(c.datos_fiscales?.curp ?? "")
    setArchivoNombre(null)
    setExtraccionMsg(null)
    setEditando(true)
  }

  const cancelarEdicion = () => {
    setEditando(false)
    setArchivoNombre(null)
    setExtraccionMsg(null)
    setFieldErrors({})
    setGuardadoError(null)
  }

  useEffect(() => {
    if (cliente && searchParams.get("edit") === "true" && canEdit) {
      iniciarEdicion(cliente)
    }
  }, [cliente])

  const { data: sucursalesData } = useQuery({
    queryKey: ["sucursales", id],
    queryFn: () => sucursalesApi.listar({ cliente_id: id!, size: 50 }),
    enabled: tab === "sucursales" && !!id,
  })

  const { data: sucursalDetalle, isLoading: sucursalDetalleLoading } = useQuery({
    queryKey: ["sucursal-detalle", selectedSucursal?.id],
    queryFn: () => sucursalesApi.obtener(selectedSucursal!.id),
    enabled: !!selectedSucursal?.id,
  })

  const { data: agentesData } = useQuery({
    queryKey: ["agentes", id],
    queryFn: () => agentesApi.listar({ cliente_id: id!, size: 50 }),
    enabled: tab === "agentes" && !!id,
  })

  const { data: llantasData } = useQuery({
    queryKey: ["catalogos", "llantas", id],
    queryFn: () => catalogosApi.listarLlantas({ cliente_id: id!, size: 20 }),
    enabled: tab === "catalogos" && !!id,
  })

  const { data: serviciosData } = useQuery({
    queryKey: ["catalogos", "servicios", id],
    queryFn: () => catalogosApi.listarServicios({ cliente_id: id!, size: 20 }),
    enabled: tab === "servicios" && !!id,
  })

  const { data: bronzeLlantas } = useQuery({
    queryKey: ["catalogos", "bronze", "llantas", id],
    queryFn: () => catalogosApi.obtenerBronze(id!, "llantas"),
    enabled: tab === "catalogos" && !!id,
  })

  const { data: bronzeServicios } = useQuery({
    queryKey: ["catalogos", "bronze", "servicios", id],
    queryFn: () => catalogosApi.obtenerBronze(id!, "servicios"),
    enabled: tab === "servicios" && !!id,
  })

  const [silverEstado, setSilverEstado] = useState<string>("")
  const [silverExpandido, setSilverExpandido] = useState<Set<string>>(new Set())
  const [silverDetalles, setSilverDetalles] = useState<Record<string, CatalogoFileSilverDetalle>>({})
  const [goldBusqueda, setGoldBusqueda] = useState("")

  const toggleSilver = (importacion_id: string) => {
    setSilverExpandido(prev => {
      const next = new Set(prev)
      if (next.has(importacion_id)) {
        next.delete(importacion_id)
      } else {
        next.add(importacion_id)
        if (!silverDetalles[importacion_id]) {
          catalogosApi.obtenerSilverDetalle(importacion_id).then(detalle => {
            setSilverDetalles(p => ({ ...p, [importacion_id]: detalle }))
          })
        }
      }
      return next
    })
  }
  const [v2ImportId, setV2ImportId] = useState<string | null>(null)
  const [v3Schema, setV3Schema] = useState<ImportarLlantasV3Response | null>(null)
  const [schemaModalOpen, setSchemaModalOpen] = useState(false)

  // Detectar imports pendientes de confirmación al cargar el tab de catálogos
  const { data: schemaPendiente } = useQuery({
    queryKey: ["catalogos", "schema-pendiente", id],
    queryFn: () => catalogosApi.obtenerSchemaPendiente(id!),
    enabled: tab === "catalogos" && !!id && !schemaModalOpen,
    refetchOnWindowFocus: false,
  })

  useEffect(() => {
    if (schemaPendiente && !schemaModalOpen && !v3Schema) {
      setV3Schema(schemaPendiente)
      setSchemaModalOpen(true)
    }
  }, [schemaPendiente, schemaModalOpen, v3Schema])

  const { data: silverData, isLoading: silverLoading } = useQuery({
    queryKey: ["catalogos", "silver", id, silverEstado],
    queryFn: () => catalogosApi.listarSilver({ cliente_id: id!, estado: silverEstado || undefined, size: 100 }),
    enabled: tab === "catalogos" && catalogoSubTab === "silver" && !!id,
  })

  const { data: goldData, isLoading: goldLoading } = useQuery({
    queryKey: ["catalogos", "gold", id],
    queryFn: () => catalogosApi.listarGold({ cliente_id: id!, size: 20 }),
    enabled: tab === "catalogos" && catalogoSubTab === "gold" && !!id,
  })

  const { data: v2Status } = useQuery({
    queryKey: ["importacion-status", v2ImportId],
    queryFn: () => catalogosApi.obtenerImportacionStatus(v2ImportId!),
    enabled: !!v2ImportId,
    refetchInterval: (query) =>
      query.state.data?.estado === "procesando" ? 3000 : false,
  })

  // When v2 import completes, refresh Silver/Gold tabs
  useEffect(() => {
    if (v2Status?.estado === "completado") {
      qc.invalidateQueries({ queryKey: ["catalogos", "silver", id] })
      qc.invalidateQueries({ queryKey: ["catalogos", "gold", id] })
    }
  }, [v2Status?.estado])

  // Inicializar horarios cuando se abre el modo edición de sucursal
  useEffect(() => {
    if (!editandoSucursal) return
    const existing = (sucursalDetalle?.horarios ?? []).filter((h) => !h.es_dia_festivo)
    setEditSucHorarios(
      [1, 2, 3, 4, 5, 6, 7].map((d) => {
        const h = existing.find((e) => e.dia_semana === d)
        return h
          ? { dia_semana: d, abierto: !h.cerrado, hora_apertura: h.hora_apertura?.slice(0, 5) ?? "09:00", hora_cierre: h.hora_cierre?.slice(0, 5) ?? "18:00", tiene_descanso: !!(h.hora_inicio_descanso && h.hora_fin_descanso), hora_inicio_descanso: h.hora_inicio_descanso?.slice(0, 5) ?? "13:00", hora_fin_descanso: h.hora_fin_descanso?.slice(0, 5) ?? "15:00" }
          : { dia_semana: d, abierto: d <= 5, hora_apertura: "09:00", hora_cierre: "18:00", tiene_descanso: false, hora_inicio_descanso: "13:00", hora_fin_descanso: "15:00" }
      })
    )
  }, [editandoSucursal, sucursalDetalle])

  const aprobarImportacion = useMutation({
    mutationFn: (importacion_id: string) => catalogosApi.aprobarImportacion(importacion_id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["catalogos", "silver", id] }),
  })

  const descartarImportacion = useMutation({
    mutationFn: (importacion_id: string) => catalogosApi.descartarImportacion(importacion_id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["catalogos", "silver", id] })
      qc.invalidateQueries({ queryKey: ["catalogos", "gold", id] })
    },

  })

  const reprocesarImportacion = useMutation({
    mutationFn: (importacion_id: string) => catalogosApi.reprocesarImportacion(importacion_id),
    onSuccess: (_data, importacion_id) => {
      setV2ImportId(importacion_id)
      qc.invalidateQueries({ queryKey: ["catalogos", "silver", id] })
    },
  })

  // Flatten Gold registros for table display (client-side)
  const goldRegistros: (GoldRegistro & { importacion_id: string; fecha: string })[] =
    (goldData?.items ?? []).flatMap((g) =>
      (g.dato_gold?.registros ?? []).map((r) => ({
        ...r,
        importacion_id: g.importacion_id,
        fecha: g.created_at,
      }))
    )

  const goldFiltradas = goldBusqueda
    ? goldRegistros.filter(
        (r) =>
          r.descripcion?.toLowerCase().includes(goldBusqueda.toLowerCase()) ||
          r.medida?.toLowerCase().includes(goldBusqueda.toLowerCase())
      )
    : goldRegistros

  const [llantasImported, setLlantasImported] = useState(false)
  const [serviciosImported, setServiciosImported] = useState(false)

  const importarLlantas = useMutation({
    mutationFn: (file: File) => catalogosApi.importarLlantas(id!, file),
    onSuccess: () => {
      setLlantasImported(true)
      qc.invalidateQueries({ queryKey: ["catalogos", "llantas", id] })
      qc.invalidateQueries({ queryKey: ["catalogos", "bronze", "llantas", id] })
    },
  })

  const importarLlantasV3 = useMutation({
    mutationFn: (file: File) => catalogosApi.importarLlantasV3(id!, file),
    onSuccess: (data) => {
      setV3Schema(data)
      setSchemaModalOpen(true)
      qc.invalidateQueries({ queryKey: ["catalogos", "bronze", "llantas", id] })
    },
    onError: () => toast.error("Error al subir el archivo"),
  })

  const handleSchemaConfirmado = (importacionId: string) => {
    setSchemaModalOpen(false)
    setV3Schema(null)
    setV2ImportId(importacionId)
  }

  const importarServicios = useMutation({
    mutationFn: (file: File) => catalogosApi.importarServicios(id!, file),
    onSuccess: () => {
      setServiciosImported(true)
      qc.invalidateQueries({ queryKey: ["catalogos", "servicios", id] })
      qc.invalidateQueries({ queryKey: ["catalogos", "bronze", "servicios", id] })
    },
  })

  // ── Planes state ─────────────────────────────────────────────────────────
  const { data: planesCliente, refetch: refetchPlanes } = useQuery({
    queryKey: ["cliente-planes", id],
    queryFn: () => planesApi.listarPlanesCliente(id!),
    enabled: tab === "planes" && !!id,
  })

  const { data: catalogoPlanes } = useQuery({
    queryKey: ["planes-catalogo"],
    queryFn: () => planesApi.listar({ activo: true, size: 100 }),
    enabled: tab === "planes",
  })

  const [showPlanModal, setShowPlanModal] = useState(false)
  const [editingPlan, setEditingPlan] = useState<ClientePlan | null>(null)
  const [confirmEliminarPlan, setConfirmEliminarPlan] = useState<ClientePlan | null>(null)
  const [planGuardadoOk, setPlanGuardadoOk] = useState(false)
  const [planGuardadoMsg, setPlanGuardadoMsg] = useState("")
  const [planForm, setPlanForm] = useState({
    plan_id: "",
    fecha_inicio: new Date().toISOString().slice(0, 10),
    fecha_fin: "",
    estado: "activo",
    precio_acordado: "",
    notas: "",
  })

  function abrirNuevoPlan() {
    setEditingPlan(null)
    setPlanForm({ plan_id: "", fecha_inicio: new Date().toISOString().slice(0, 10), fecha_fin: "", estado: "activo", precio_acordado: "", notas: "" })
    setShowPlanModal(true)
  }

  function abrirEditarPlan(cp: ClientePlan) {
    setEditingPlan(cp)
    setPlanForm({
      plan_id: cp.plan_id,
      fecha_inicio: cp.fecha_inicio,
      fecha_fin: cp.fecha_fin ?? "",
      estado: cp.estado,
      precio_acordado: cp.precio_acordado != null ? String(cp.precio_acordado) : "",
      notas: cp.notas ?? "",
    })
    setShowPlanModal(true)
  }

  const asignarPlan = useMutation({
    mutationFn: () => planesApi.asignarPlan(id!, {
      plan_id: planForm.plan_id,
      fecha_inicio: planForm.fecha_inicio,
      fecha_fin: planForm.fecha_fin || null,
      estado: planForm.estado,
      precio_acordado: planForm.precio_acordado ? parseFloat(planForm.precio_acordado) : null,
      notas: planForm.notas || null,
    }),
    onSuccess: () => {
      setShowPlanModal(false)
      refetchPlanes()
      qc.invalidateQueries({ queryKey: ["cliente", id] })
      qc.invalidateQueries({ queryKey: ["clientes", "list"] })
      setPlanGuardadoMsg("Plan asignado correctamente")
      setPlanGuardadoOk(true)
      setTimeout(() => setPlanGuardadoOk(false), 3000)
    },
  })

  const actualizarPlanCliente = useMutation({
    mutationFn: () => planesApi.actualizarPlanCliente(id!, editingPlan!.id, {
      fecha_inicio: planForm.fecha_inicio,
      fecha_fin: planForm.fecha_fin || null,
      estado: planForm.estado,
      precio_acordado: planForm.precio_acordado ? parseFloat(planForm.precio_acordado) : null,
      notas: planForm.notas || null,
    }),
    onSuccess: () => {
      setShowPlanModal(false)
      refetchPlanes()
      qc.invalidateQueries({ queryKey: ["cliente", id] })
      qc.invalidateQueries({ queryKey: ["clientes", "list"] })
      setPlanGuardadoMsg("Plan actualizado correctamente")
      setPlanGuardadoOk(true)
      setTimeout(() => setPlanGuardadoOk(false), 3000)
    },
  })

  const eliminarPlanCliente = useMutation({
    mutationFn: (cliente_plan_id: string) => planesApi.eliminarPlanCliente(id!, cliente_plan_id),
    onSuccess: () => {
      refetchPlanes()
      qc.invalidateQueries({ queryKey: ["cliente", id] })
      qc.invalidateQueries({ queryKey: ["clientes", "list"] })
    },
  })

  // Sucursales form state
  const [sucursalNombre, setSucursalNombre] = useState("")
  const [sucursalEsMatriz, setSucursalEsMatriz] = useState(false)
  const [sucursalCalle, setSucursalCalle] = useState("")
  const [sucursalNumExt, setSucursalNumExt] = useState("")
  const [sucursalColonia, setSucursalColonia] = useState("")
  const [sucursalCP, setSucursalCP] = useState("")
  const [sucursalCiudad, setSucursalCiudad] = useState("")
  const [sucursalEstado, setSucursalEstado] = useState("")
  const [sucursalError, setSucursalError] = useState<string | null>(null)
  const [sucursalGuardadoOk, setSucursalGuardadoOk] = useState(false)
  const [sucursalGuardadoMsg, setSucursalGuardadoMsg] = useState("")
  const [sucursalHorarios, setSucursalHorarios] = useState<HorarioDia[]>(
    [1, 2, 3, 4, 5, 6, 7].map((d) => ({ dia_semana: d, abierto: d <= 5, hora_apertura: "09:00", hora_cierre: "18:00", tiene_descanso: false, hora_inicio_descanso: "13:00", hora_fin_descanso: "15:00" }))
  )

  const crearSucursal = useMutation({
    mutationFn: () =>
      sucursalesApi.crear(id!, {
        nombre_sucursal: sucursalNombre,
        es_matriz: sucursalEsMatriz,
        calle: sucursalCalle || undefined,
        numero_exterior: sucursalNumExt || undefined,
        colonia: sucursalColonia || undefined,
        codigo_postal: sucursalCP || undefined,
        ciudad: sucursalCiudad || undefined,
        estado: sucursalEstado || undefined,
        horarios: sucursalHorarios.map((h) => ({
          dia_semana: h.dia_semana,
          hora_apertura: h.abierto ? h.hora_apertura || null : null,
          hora_cierre: h.abierto ? h.hora_cierre || null : null,
          hora_inicio_descanso: h.abierto && h.tiene_descanso ? h.hora_inicio_descanso || null : null,
          hora_fin_descanso: h.abierto && h.tiene_descanso ? h.hora_fin_descanso || null : null,
          cerrado: !h.abierto,
          es_dia_festivo: false,
        })),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sucursales", id] })
      setSucursalNombre(""); setSucursalEsMatriz(false); setSucursalCalle("")
      setSucursalNumExt(""); setSucursalColonia(""); setSucursalCP("")
      setSucursalCiudad(""); setSucursalEstado(""); setSucursalError(null)
      setSucursalHorarios([1, 2, 3, 4, 5, 6, 7].map((d) => ({ dia_semana: d, abierto: d <= 5, hora_apertura: "09:00", hora_cierre: "18:00", tiene_descanso: false, hora_inicio_descanso: "13:00", hora_fin_descanso: "15:00" })))
      setShowSucursalForm(false)
      setSucursalGuardadoMsg("Sucursal agregada correctamente")
      setSucursalGuardadoOk(true)
      setTimeout(() => setSucursalGuardadoOk(false), 3000)
    },
    onError: (e: Error) => setSucursalError(e.message),
  })

  const eliminarSucursal = useMutation({
    mutationFn: (sucursalId: string) => sucursalesApi.desactivar(sucursalId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sucursales", id] })
      setSelectedSucursal(null)
      setConfirmEliminarSucursal(false)
    },
  })

  const actualizarSucursal = useMutation({
    mutationFn: async (data: SucursalUpdatePayload) => {
      const updated = await sucursalesApi.actualizar(selectedSucursal!.id, data)
      const horarioPayload: HorarioPayload[] = editSucHorarios.map((h) => ({
        dia_semana: h.dia_semana,
        hora_apertura: h.abierto ? h.hora_apertura || null : null,
        hora_cierre: h.abierto ? h.hora_cierre || null : null,
        hora_inicio_descanso: h.abierto && h.tiene_descanso ? h.hora_inicio_descanso || null : null,
        hora_fin_descanso: h.abierto && h.tiene_descanso ? h.hora_fin_descanso || null : null,
        cerrado: !h.abierto,
        es_dia_festivo: false,
      }))
      await sucursalesApi.actualizarHorarios(selectedSucursal!.id, horarioPayload)
      return updated
    },
    onSuccess: (updated) => {
      // Actualizar cache de la lista inmediatamente (sin esperar refetch)
      qc.setQueryData(["sucursales", id], (old: PaginatedResponse<Sucursal> | undefined) => {
        if (!old) return old
        return { ...old, items: old.items.map((s) => s.id === updated.id ? updated : s) }
      })
      // Actualizar cache del detalle inmediatamente
      qc.setQueryData(["sucursal-detalle", updated.id], (old: SucursalCompleta | undefined) =>
        old ? { ...old, ...updated } : old
      )
      // Invalidar para refrescar desde servidor en background
      qc.invalidateQueries({ queryKey: ["sucursales", id] })
      qc.invalidateQueries({ queryKey: ["sucursal-detalle", updated.id] })
      setSelectedSucursal(updated)
      setEditandoSucursal(false)
      setSucursalGuardadoMsg("Sucursal actualizada correctamente")
      setSucursalGuardadoOk(true)
      setTimeout(() => setSucursalGuardadoOk(false), 3000)
    },
  })

  function abrirEditarSucursalModal(s: Sucursal) {
    setEditSucNombre(s.nombre_sucursal)
    setEditSucEsMatriz(s.es_matriz)
    setEditSucCalle(s.calle ?? "")
    setEditSucNumExt(s.numero_exterior ?? "")
    setEditSucColonia(s.colonia ?? "")
    setEditSucCP(s.codigo_postal ?? "")
    setEditSucCiudad(s.ciudad ?? "")
    setEditSucEstado(s.estado ?? "")
    setEditSucNotas(s.notas ?? "")
    setEditandoSucursal(true)
  }

  // Agentes form state
  const [showAgenteForm, setShowAgenteForm] = useState(false)
  const [agenteNombre, setAgenteNombre] = useState("")
  const [agenteTelefono, setAgenteTelefono] = useState("")
  const [agenteEmail, setAgenteEmail] = useState("")
  const [agentePuesto, setAgentePuesto] = useState("")
  const [agenteErrors, setAgenteErrors] = useState<Record<string, string>>({})

  const clearAgenteField = (field: string) =>
    setAgenteErrors((prev) => { const n = { ...prev }; delete n[field]; return n })

  const crearAgente = useMutation({
    mutationFn: () =>
      agentesApi.crear(id!, {
        nombre: agenteNombre,
        telefono: agenteTelefono || undefined,
        email: agenteEmail || undefined,
        puesto: agentePuesto || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["agentes", id] })
      setAgenteNombre("")
      setAgenteTelefono("")
      setAgenteEmail("")
      setAgentePuesto("")
      setAgenteErrors({})
      setShowAgenteForm(false)
      toast.success("Agente guardado correctamente")
    },
    onError: (e: unknown) => {
      const errs = parseApiErrors(e)
      setAgenteErrors(errs)
      const msg = errs._global ?? Object.values(errs).join(" | ")
      toast.error(msg || "Error al guardar agente")
    },
  })

  const eliminarAgente = useMutation({
    mutationFn: (agenteId: string) => agentesApi.desactivar(agenteId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["agentes", id] }),
  })

  const [guardadoOk, setGuardadoOk] = useState(false)
  const [guardadoError, setGuardadoError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  function detectFieldFromMsg(msg: string): string | null {
    const lower = msg.toLowerCase()
    if (lower.includes("rfc")) return "rfc"
    if (lower.includes("razón social") || lower.includes("razon social") || lower.includes("razon_social")) return "razon_social"
    if (lower.includes("nombre comercial") || lower.includes("nombre_comercial")) return "nombre_comercial"
    if (lower.includes("código postal") || lower.includes("codigo_postal") || lower.includes("cp fiscal") || lower.includes("cp_fiscal")) return "codigo_postal_fiscal"
    if (lower.includes("curp")) return "curp"
    if (lower.includes("régimen") || lower.includes("regimen")) return "regimen_fiscal"
    return null
  }

  const clearFieldError = (field: string) =>
    setFieldErrors(prev => { const n = { ...prev }; delete n[field]; return n })

  const actualizar = useMutation({
    mutationFn: () =>
      clientesApi.actualizarDatosGenerales(id!, {
        nombre_comercial: nombre,
        notas: notas || undefined,
        descripcion: descripcion.trim() || undefined,
        diferenciador_unico: diferenciadorUnico.trim() || undefined,
        datos_fiscales: {
          rfc: rfc.trim().toUpperCase(),
          razon_social: razonSocial.trim(),
          regimen_fiscal: regimenFiscal.trim() || undefined,
          codigo_postal_fiscal: cpFiscal.trim() || undefined,
          curp: curp.trim() || undefined,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cliente", id] })
      qc.invalidateQueries({ queryKey: ["clientes", "list"] })
      setEditando(false)
      setGuardadoOk(true)
      setGuardadoError(null)
      setFieldErrors({})
      setTimeout(() => setGuardadoOk(false), 3000)
    },
    onError: (e: unknown) => {
      const errs = parseApiErrors(e)
      const mapped: Record<string, string> = {}
      for (const [key, val] of Object.entries(errs)) {
        if (key === "_global") {
          const field = detectFieldFromMsg(val)
          if (field) {
            mapped[field] = val
          } else {
            mapped._global = val
          }
        } else {
          mapped[key] = val
        }
      }
      setFieldErrors(mapped)
      const allMsgs = Object.values(mapped).join(" | ")
      setGuardadoError(allMsgs || "Error al guardar. Revisa los datos e intenta de nuevo.")
    },
  })

  const desactivar = useMutation({
    mutationFn: () => clientesApi.desactivar(id!),
    onSuccess: () => navigate("/clientes"),
  })

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="animate-spin text-muted-foreground" size={28} />
      </div>
    )
  }

  if (!cliente) {
    return (
      <div className="text-center py-16">
        <p className="text-muted-foreground">Cliente no encontrado.</p>
        <Link to="/clientes" className="mt-2 inline-block text-sm text-secondary-600 hover:underline">
          Volver al listado
        </Link>
      </div>
    )
  }

  const tabs: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: "datos", label: "Datos", icon: Building2 },
    { id: "sucursales", label: "Sucursales", icon: MapPin },
    { id: "agentes", label: "Agentes", icon: Users },
    { id: "catalogos", label: "Catálogos", icon: Disc3 },
    { id: "servicios", label: "Servicios", icon: Wrench },
    { id: "planes", label: "Planes", icon: CreditCard },
  ]

  return (
    <>
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <Link
            to="/clientes"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-muted transition-colors"
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-foreground">{cliente.nombre_comercial}</h1>
            <div className="flex items-center gap-2 mt-0.5">
              <span
                className={cn(
                  "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
                  cliente.activo
                    ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {cliente.activo ? "Activo" : "Inactivo"}
              </span>
              <span className="text-xs text-muted-foreground">
                Registrado {new Date(cliente.created_at).toLocaleDateString("es-MX")}
              </span>
            </div>
          </div>
        </div>
        {canEdit && (
          <div className="flex gap-2">
            {!editando && (
              <button
                onClick={() => iniciarEdicion(cliente)}
                className="flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm text-foreground hover:bg-muted transition-colors"
              >
                <Edit size={14} /> Editar
              </button>
            )}
            {user?.rol === "admin" && (
              <button
                onClick={() => {
                  if (confirm("¿Desactivar este cliente?")) desactivar.mutate()
                }}
                className="flex items-center gap-1.5 rounded-md border border-destructive/40 px-3 py-2 text-sm text-destructive hover:bg-destructive/10 transition-colors"
              >
                <AlertTriangle size={14} />
                {cliente.activo ? "Desactivar" : "Eliminar"}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="border-b border-border">
        <div className="flex gap-0">
          {tabs.map(({ id: tid, label, icon: Icon }) => (
            <button
              key={tid}
              onClick={() => setTab(tid)}
              className={cn(
                "flex items-center gap-1.5 px-4 py-3 text-sm font-medium border-b-2 transition-colors",
                tab === tid
                  ? "border-primary-400 text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab: Datos */}
      {tab === "datos" && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">

          {/* ── Formulario de edición inline ── */}
          {editando ? (
            <div className="sm:col-span-2 rounded-xl border border-border bg-card p-5 space-y-4">
              {/* Datos generales */}
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Datos Generales</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">Nombre comercial</label>
                  <input
                    value={nombre}
                    onChange={(e) => { setNombre(e.target.value); clearFieldError("nombre_comercial") }}
                    className={cn("w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400", fieldErrors.nombre_comercial ? "border-red-500 focus:ring-red-400" : "border-input")}
                  />
                  {fieldErrors.nombre_comercial && <p className="text-xs text-red-600">{fieldErrors.nombre_comercial}</p>}
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">Notas</label>
                  <input
                    value={notas}
                    onChange={(e) => setNotas(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">Descripción</label>
                  <textarea
                    value={descripcion}
                    onChange={(e) => setDescripcion(e.target.value)}
                    rows={2}
                    placeholder="Breve reseña sobre el cliente..."
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 resize-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">Diferenciador único</label>
                  <textarea
                    value={diferenciadorUnico}
                    onChange={(e) => setDiferenciadorUnico(e.target.value)}
                    rows={2}
                    placeholder="¿Qué hace único a este cliente?"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 resize-none"
                  />
                </div>
              </div>

              {/* Datos fiscales */}
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground pt-1">Datos Fiscales</p>

              {/* Widget constancia */}
              <div className={cn(
                "rounded-lg border-2 border-dashed p-3 transition-colors",
                analizando ? "border-primary-400 bg-primary-400/5"
                  : extraccionMsg?.tipo === "ok" ? "border-green-400 bg-green-50/50"
                  : "border-border hover:border-primary-400/50"
              )}>
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted">
                    <FileText size={15} className="text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-foreground">Constancia de Situación Fiscal</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {archivoNombre ?? "Sube el PDF del SAT para auto-rellenar los campos"}
                    </p>
                  </div>
                  <label className={cn(
                    "flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    analizando ? "cursor-not-allowed bg-muted text-muted-foreground"
                      : "cursor-pointer bg-pl-red text-white hover:bg-pl-red-hover"
                  )}>
                    {analizando ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                    {analizando ? "Analizando..." : archivoNombre ? "Cambiar" : "Subir PDF"}
                    <input
                      ref={constanciaRef}
                      type="file"
                      accept=".pdf,application/pdf"
                      className="hidden"
                      disabled={analizando}
                      onChange={handleConstanciaChange}
                    />
                  </label>
                </div>
                {extraccionMsg && (
                  <div className={cn(
                    "mt-2 flex items-start gap-1.5 text-xs",
                    extraccionMsg.tipo === "ok" ? "text-green-700" : "text-amber-700"
                  )}>
                    {extraccionMsg.tipo === "ok"
                      ? <CheckCircle2 size={13} className="mt-0.5 shrink-0" />
                      : <AlertCircle size={13} className="mt-0.5 shrink-0" />}
                    {extraccionMsg.texto}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">RFC</label>
                  <input
                    value={rfc}
                    onChange={(e) => { setRfc(e.target.value.toUpperCase()); clearFieldError("rfc") }}
                    className={cn("w-full rounded-md border bg-background px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary-400", fieldErrors.rfc ? "border-red-500 focus:ring-red-400" : "border-input")}
                  />
                  {fieldErrors.rfc && <p className="text-xs text-red-600">{fieldErrors.rfc}</p>}
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-medium text-muted-foreground">Razón Social</label>
                  <input
                    value={razonSocial}
                    onChange={(e) => { setRazonSocial(e.target.value); clearFieldError("razon_social") }}
                    className={cn("w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400", fieldErrors.razon_social ? "border-red-500 focus:ring-red-400" : "border-input")}
                  />
                  {fieldErrors.razon_social && <p className="text-xs text-red-600">{fieldErrors.razon_social}</p>}
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">Régimen Fiscal</label>
                  <input
                    value={regimenFiscal}
                    onChange={(e) => { setRegimenFiscal(e.target.value); clearFieldError("regimen_fiscal") }}
                    className={cn("w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400", fieldErrors.regimen_fiscal ? "border-red-500 focus:ring-red-400" : "border-input")}
                  />
                  {fieldErrors.regimen_fiscal && <p className="text-xs text-red-600">{fieldErrors.regimen_fiscal}</p>}
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">C.P. Fiscal</label>
                  <input
                    value={cpFiscal}
                    onChange={(e) => { setCpFiscal(e.target.value); clearFieldError("codigo_postal_fiscal") }}
                    className={cn("w-full rounded-md border bg-background px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary-400", fieldErrors.codigo_postal_fiscal ? "border-red-500 focus:ring-red-400" : "border-input")}
                  />
                  {fieldErrors.codigo_postal_fiscal && <p className="text-xs text-red-600">{fieldErrors.codigo_postal_fiscal}</p>}
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">CURP</label>
                  <input
                    value={curp}
                    onChange={(e) => { setCurp(e.target.value.toUpperCase()); clearFieldError("curp") }}
                    className={cn("w-full rounded-md border bg-background px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary-400", fieldErrors.curp ? "border-red-500 focus:ring-red-400" : "border-input")}
                  />
                  {fieldErrors.curp && <p className="text-xs text-red-600">{fieldErrors.curp}</p>}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={cancelarEdicion}
                  className="rounded-md px-4 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => actualizar.mutate()}
                  disabled={actualizar.isPending || !nombre.trim() || !rfc.trim()}
                  className="flex items-center gap-1.5 rounded-md bg-primary-400 px-4 py-2 text-sm font-medium text-black hover:bg-primary-500 disabled:opacity-70 transition-colors"
                >
                  {actualizar.isPending ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
                  Guardar
                </button>
              </div>
            </div>
          ) : (
            /* ── Vista de solo lectura ── */
            <>
            {/* Datos Fiscales */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h3 className="font-semibold text-foreground text-sm">Datos Fiscales</h3>
              {cliente.datos_fiscales ? (
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">RFC</dt>
                    <dd className="font-mono font-medium text-foreground">{cliente.datos_fiscales.rfc}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Razón Social</dt>
                    <dd className="font-medium text-foreground text-right">{cliente.datos_fiscales.razon_social}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Régimen Fiscal</dt>
                    <dd className="text-foreground">{getRegimenLabel(cliente.datos_fiscales.regimen_fiscal)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">C.P. Fiscal</dt>
                    <dd className="font-mono text-foreground">{cliente.datos_fiscales.codigo_postal_fiscal ?? <span className="text-muted-foreground/50">—</span>}</dd>
                  </div>
                  {cliente.datos_fiscales.curp && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">CURP</dt>
                      <dd className="font-mono text-foreground">{cliente.datos_fiscales.curp}</dd>
                    </div>
                  )}
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground/60 italic">Sin datos fiscales registrados</p>
              )}
            </div>

            {/* Domicilio Fiscal */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h3 className="font-semibold text-foreground text-sm">Domicilio Fiscal</h3>
              {cliente.datos_fiscales?.domicilio_municipio ? (
                <dl className="space-y-2 text-sm">
                  {cliente.datos_fiscales.domicilio_calle && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">Vialidad</dt>
                      <dd className="text-foreground">{cliente.datos_fiscales.domicilio_calle}</dd>
                    </div>
                  )}
                  {cliente.datos_fiscales.domicilio_colonia && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">Colonia</dt>
                      <dd className="text-foreground">{cliente.datos_fiscales.domicilio_colonia}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Municipio</dt>
                    <dd className="text-foreground">{cliente.datos_fiscales.domicilio_municipio}</dd>
                  </div>
                  {cliente.datos_fiscales.domicilio_estado && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">Estado</dt>
                      <dd className="text-foreground">{cliente.datos_fiscales.domicilio_estado}</dd>
                    </div>
                  )}
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground/60 italic">Sin domicilio fiscal registrado</p>
              )}
            </div>

            {/* Config. Comercial */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h3 className="font-semibold text-foreground text-sm">Config. Comercial</h3>
              {cliente.config_facturacion ? (
                <dl className="space-y-2 text-sm">
                  {cliente.config_facturacion.email_facturacion && (
                    <div className="flex items-center gap-2">
                      <Mail size={13} className="text-muted-foreground flex-shrink-0" />
                      <span className="text-foreground">{cliente.config_facturacion.email_facturacion}</span>
                    </div>
                  )}
                  {cliente.config_facturacion.metodo_pago_sat && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">Método pago</dt>
                      <dd className="text-foreground">{cliente.config_facturacion.metodo_pago_sat}</dd>
                    </div>
                  )}
                  {cliente.config_facturacion.forma_pago_sat && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">Forma de pago</dt>
                      <dd className="text-foreground">{cliente.config_facturacion.forma_pago_sat}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Días de crédito</dt>
                    <dd className="text-foreground">{cliente.config_facturacion.dias_credito}</dd>
                  </div>
                  {cliente.config_facturacion.facturacion_programada && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">Facturación</dt>
                      <dd className="text-foreground capitalize">
                        {cliente.config_facturacion.frecuencia_facturacion}
                        {cliente.config_facturacion.dia_facturacion &&
                          `, día ${cliente.config_facturacion.dia_facturacion}`}
                      </dd>
                    </div>
                  )}
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground/60 italic">Sin configuración comercial</p>
              )}
            </div>

            {/* Descripción */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-2">
              <h3 className="font-semibold text-foreground text-sm">Descripción</h3>
              {cliente.descripcion
                ? <p className="text-sm text-muted-foreground whitespace-pre-wrap">{cliente.descripcion}</p>
                : <p className="text-sm text-muted-foreground/60 italic">Sin descripción</p>}
            </div>

            {/* Diferenciador único */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-2">
              <h3 className="font-semibold text-foreground text-sm">Diferenciador único</h3>
              {cliente.diferenciador_unico
                ? <p className="text-sm text-muted-foreground whitespace-pre-wrap">{cliente.diferenciador_unico}</p>
                : <p className="text-sm text-muted-foreground/60 italic">Sin diferenciador registrado</p>}
            </div>

            {/* Notas */}
            <div className="sm:col-span-2 rounded-xl border border-border bg-card p-5 space-y-2">
              <h3 className="font-semibold text-foreground text-sm">Notas</h3>
              {cliente.notas
                ? <p className="text-sm text-muted-foreground whitespace-pre-wrap">{cliente.notas}</p>
                : <p className="text-sm text-muted-foreground/60 italic">Sin notas</p>}
            </div>
            </>
          )}
        </div>
      )}

      {/* Tab: Sucursales */}
      {tab === "sucursales" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              {sucursalesData?.total ?? 0} sucursal(es)
            </p>
            {canEdit && !showSucursalForm && (
              <button
                onClick={() => setShowSucursalForm(true)}
                className="flex items-center gap-1.5 text-sm font-medium text-secondary-600 hover:text-secondary-700 transition-colors"
              >
                <Plus size={15} /> Agregar sucursal
              </button>
            )}
          </div>

          {sucursalesData?.items.length ? (
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b border-border">
                  <tr>
                    <th className="w-8" />
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Nombre</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden sm:table-cell">Tipo</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden md:table-cell">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {sucursalesData.items.map((s) => {
                    const isExpanded = expandedSucursalId === s.id
                    return (
                      <React.Fragment key={s.id}>
                        <tr
                          className="border-b border-border last:border-0 cursor-pointer hover:bg-muted/30 transition-colors"
                          onClick={() => setSelectedSucursal(s)}
                        >
                          <td className="pl-2" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => setExpandedSucursalId(isExpanded ? null : s.id)}
                              className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                              title={isExpanded ? "Ocultar horarios" : "Ver horarios"}
                            >
                              {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            </button>
                          </td>
                          <td className="px-4 py-3 font-medium text-foreground">
                            <div className="flex items-center gap-2">
                              {s.nombre_sucursal}
                              {isExpanded && <Clock size={12} className="text-muted-foreground" />}
                            </div>
                          </td>
                          <td className="px-4 py-3 hidden sm:table-cell">
                            {s.es_matriz ? (
                              <span className="inline-flex rounded-full bg-primary-400/20 text-primary-600 dark:text-primary-400 px-2 py-0.5 text-xs font-medium">
                                Matriz
                              </span>
                            ) : (
                              <span className="text-muted-foreground text-xs">Sucursal</span>
                            )}
                          </td>
                          <td className="px-4 py-3 hidden md:table-cell">
                            <span className="inline-flex rounded-full bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 px-2 py-0.5 text-xs font-medium">
                              Activa
                            </span>
                          </td>
                        </tr>
                        {isExpanded && <SucursalHorariosRow sucursalId={s.id} colSpan={4} />}
                      </React.Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : !showSucursalForm ? (
            <div className="rounded-xl border-2 border-dashed border-border py-12 text-center">
              <MapPin className="mx-auto mb-2 text-muted-foreground" size={24} />
              <p className="text-sm text-muted-foreground">Sin sucursales registradas</p>
              {canEdit && (
                <button
                  onClick={() => setShowSucursalForm(true)}
                  className="mt-3 flex items-center gap-1.5 mx-auto text-sm font-medium text-secondary-600 hover:text-secondary-700 transition-colors"
                >
                  <Plus size={15} /> Agregar sucursal
                </button>
              )}
            </div>
          ) : null}

          {/* Formulario inline para nueva sucursal */}
          {showSucursalForm && (
            <div className="rounded-lg border border-primary-400/40 bg-primary-400/5 p-4 space-y-4">
              <h3 className="text-sm font-semibold text-foreground">Nueva sucursal</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">
                    Nombre <span className="text-destructive">*</span>
                  </label>
                  <input
                    value={sucursalNombre}
                    onChange={(e) => setSucursalNombre(e.target.value)}
                    placeholder="Ej: Sucursal Centro"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  />
                </div>
                <div className="flex items-end pb-0.5">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={sucursalEsMatriz}
                      onChange={(e) => setSucursalEsMatriz(e.target.checked)}
                      className="h-4 w-4 accent-primary-400 rounded"
                    />
                    <span className="text-sm text-foreground">Es la sede principal (Matriz)</span>
                  </label>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">
                    Calle <span className="text-destructive">*</span>
                  </label>
                  <input
                    value={sucursalCalle}
                    onChange={(e) => setSucursalCalle(e.target.value)}
                    placeholder="Av. Insurgentes 123"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">Núm. Exterior</label>
                  <input
                    value={sucursalNumExt}
                    onChange={(e) => setSucursalNumExt(e.target.value)}
                    placeholder="123"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">Colonia</label>
                  <input
                    value={sucursalColonia}
                    onChange={(e) => setSucursalColonia(e.target.value)}
                    placeholder="Col. Centro"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">C.P.</label>
                  <input
                    value={sucursalCP}
                    onChange={(e) => setSucursalCP(e.target.value)}
                    placeholder="00000"
                    maxLength={5}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">Ciudad</label>
                  <input
                    value={sucursalCiudad}
                    onChange={(e) => setSucursalCiudad(e.target.value)}
                    placeholder="Monterrey"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">Estado</label>
                  <select
                    value={sucursalEstado}
                    onChange={(e) => setSucursalEstado(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 cursor-pointer"
                  >
                    <option value="">Seleccionar...</option>
                    {ESTADOS_MX.map((e) => (
                      <option key={e} value={e}>{e}</option>
                    ))}
                  </select>
                </div>
              </div>
              {/* Horarios de atención */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-foreground flex items-center gap-1.5">
                  <Clock size={12} />
                  Horarios de atención
                </p>
                <div className="space-y-1.5">
                  {sucursalHorarios.map((h, i) => (
                    <div key={h.dia_semana} className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...sucursalHorarios]
                          next[i] = { ...next[i], abierto: !next[i].abierto }
                          setSucursalHorarios(next)
                        }}
                        className={cn(
                          "relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none",
                          h.abierto ? "bg-primary-400" : "bg-muted-foreground/30"
                        )}
                      >
                        <span className={cn("pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow ring-0 transition-transform duration-200", h.abierto ? "translate-x-4" : "translate-x-0")} />
                      </button>
                      <span className="w-16 text-xs font-medium text-foreground shrink-0">{DIAS_FULL[h.dia_semana]}</span>
                      {h.abierto ? (
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center gap-2">
                            <input
                              type="time"
                              value={h.hora_apertura}
                              onChange={(e) => { const n = [...sucursalHorarios]; n[i] = { ...n[i], hora_apertura: e.target.value }; setSucursalHorarios(n) }}
                              className="w-28 rounded border border-input bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-primary-400"
                            />
                            <span className="text-muted-foreground text-xs">—</span>
                            <input
                              type="time"
                              value={h.hora_cierre}
                              onChange={(e) => { const n = [...sucursalHorarios]; n[i] = { ...n[i], hora_cierre: e.target.value }; setSucursalHorarios(n) }}
                              className="w-28 rounded border border-input bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-primary-400"
                            />
                            <button
                              type="button"
                              onClick={() => { const n = [...sucursalHorarios]; n[i] = { ...n[i], tiene_descanso: !n[i].tiene_descanso }; setSucursalHorarios(n) }}
                              className={cn("text-xs px-2 py-1 rounded border transition-colors", h.tiene_descanso ? "border-primary-400 text-primary-600 bg-primary-50" : "border-input text-muted-foreground hover:border-primary-300")}
                            >
                              {h.tiene_descanso ? "Comida ✓" : "+ Comida"}
                            </button>
                          </div>
                          {h.tiene_descanso && (
                            <div className="flex items-center gap-2 pl-1">
                              <span className="text-xs text-muted-foreground w-12 shrink-0">Comida:</span>
                              <input
                                type="time"
                                value={h.hora_inicio_descanso}
                                onChange={(e) => { const n = [...sucursalHorarios]; n[i] = { ...n[i], hora_inicio_descanso: e.target.value }; setSucursalHorarios(n) }}
                                className="w-28 rounded border border-input bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-primary-400"
                              />
                              <span className="text-muted-foreground text-xs">—</span>
                              <input
                                type="time"
                                value={h.hora_fin_descanso}
                                onChange={(e) => { const n = [...sucursalHorarios]; n[i] = { ...n[i], hora_fin_descanso: e.target.value }; setSucursalHorarios(n) }}
                                className="w-28 rounded border border-input bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-primary-400"
                              />
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Cerrado</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              {sucursalError && <p className="text-xs text-destructive">{sucursalError}</p>}
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setShowSucursalForm(false)
                    setSucursalNombre(""); setSucursalEsMatriz(false); setSucursalCalle("")
                    setSucursalNumExt(""); setSucursalColonia(""); setSucursalCP("")
                    setSucursalCiudad(""); setSucursalEstado(""); setSucursalError(null)
                    setSucursalHorarios([1, 2, 3, 4, 5, 6, 7].map((d) => ({ dia_semana: d, abierto: d <= 5, hora_apertura: "09:00", hora_cierre: "18:00", tiene_descanso: false, hora_inicio_descanso: "13:00", hora_fin_descanso: "15:00" })))
                  }}
                  className="rounded-md px-4 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => crearSucursal.mutate()}
                  disabled={crearSucursal.isPending || !sucursalNombre.trim() || !sucursalCalle.trim()}
                  className="flex items-center gap-1.5 rounded-md bg-secondary-600 px-4 py-2 text-sm font-medium text-white hover:bg-secondary-700 transition-colors disabled:opacity-70"
                >
                  {crearSucursal.isPending && <Loader2 size={14} className="animate-spin" />}
                  Guardar sucursal
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: Agentes */}
      {tab === "agentes" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">{agentesData?.total ?? 0} agente(s)</p>
            {canEdit && !showAgenteForm && (
              <button
                onClick={() => setShowAgenteForm(true)}
                className="flex items-center gap-1.5 text-sm font-medium text-secondary-600 hover:text-secondary-700 transition-colors"
              >
                <Plus size={15} /> Agregar agente
              </button>
            )}
          </div>

          {agentesData?.items.length ? (
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b border-border">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Nombre</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden sm:table-cell">Contacto</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden md:table-cell">Puesto</th>
                    {canEdit && <th className="w-10" />}
                  </tr>
                </thead>
                <tbody>
                  {agentesData.items.map((a) => (
                    <tr key={a.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-medium text-foreground">{a.nombre}</td>
                      <td className="px-4 py-3 hidden sm:table-cell">
                        <div className="space-y-0.5 text-xs text-muted-foreground">
                          {a.telefono && (
                            <div className="flex items-center gap-1"><Phone size={11} />{a.telefono}</div>
                          )}
                          {a.email && (
                            <div className="flex items-center gap-1"><Mail size={11} />{a.email}</div>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{a.puesto ?? "—"}</td>
                      {canEdit && (
                        <td className="px-2">
                          <button
                            onClick={() => eliminarAgente.mutate(a.id)}
                            disabled={eliminarAgente.isPending}
                            className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : !showAgenteForm ? (
            <div className="rounded-xl border-2 border-dashed border-border py-12 text-center">
              <Users className="mx-auto mb-2 text-muted-foreground" size={24} />
              <p className="text-sm text-muted-foreground">Sin agentes registrados</p>
              {canEdit && (
                <button
                  onClick={() => setShowAgenteForm(true)}
                  className="mt-3 flex items-center gap-1.5 mx-auto text-sm font-medium text-secondary-600 hover:text-secondary-700 transition-colors"
                >
                  <Plus size={15} /> Agregar agente
                </button>
              )}
            </div>
          ) : null}

          {/* Formulario inline para nuevo agente */}
          {showAgenteForm && (
            <div className="rounded-lg border border-primary-400/40 bg-primary-400/5 p-4 space-y-4">
              <h3 className="text-sm font-semibold text-foreground">Nuevo agente</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">
                    Nombre <span className="text-destructive">*</span>
                  </label>
                  <input
                    value={agenteNombre}
                    onChange={(e) => { setAgenteNombre(e.target.value); clearAgenteField("nombre") }}
                    placeholder="Juan Pérez"
                    className={cn("w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400", agenteErrors.nombre ? "border-destructive ring-1 ring-destructive/40" : "border-input")}
                  />
                  {agenteErrors.nombre && <p className="text-xs text-destructive">{agenteErrors.nombre}</p>}
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">Puesto</label>
                  <input
                    value={agentePuesto}
                    onChange={(e) => { setAgentePuesto(e.target.value); clearAgenteField("puesto") }}
                    placeholder="Gerente de ventas"
                    className={cn("w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400", agenteErrors.puesto ? "border-destructive ring-1 ring-destructive/40" : "border-input")}
                  />
                  {agenteErrors.puesto && <p className="text-xs text-destructive">{agenteErrors.puesto}</p>}
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">Teléfono</label>
                  <input
                    value={agenteTelefono}
                    onChange={(e) => { setAgenteTelefono(e.target.value); clearAgenteField("telefono") }}
                    placeholder="8112345678"
                    maxLength={10}
                    className={cn("w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400", agenteErrors.telefono ? "border-destructive ring-1 ring-destructive/40" : "border-input")}
                  />
                  {agenteErrors.telefono && <p className="text-xs text-destructive">{agenteErrors.telefono}</p>}
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">Email</label>
                  <input
                    value={agenteEmail}
                    onChange={(e) => { setAgenteEmail(e.target.value); clearAgenteField("email") }}
                    type="email"
                    placeholder="juan@empresa.com"
                    className={cn("w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400", agenteErrors.email ? "border-destructive ring-1 ring-destructive/40" : "border-input")}
                  />
                  {agenteErrors.email && <p className="text-xs text-destructive">{agenteErrors.email}</p>}
                </div>
              </div>
              {agenteErrors._global && <p className="text-xs text-destructive">{agenteErrors._global}</p>}
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => { setShowAgenteForm(false); setAgenteNombre(""); setAgenteTelefono(""); setAgenteEmail(""); setAgentePuesto(""); setAgenteErrors({}) }}
                  className="rounded-md px-4 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => crearAgente.mutate()}
                  disabled={crearAgente.isPending || !agenteNombre.trim()}
                  className="flex items-center gap-1.5 rounded-md bg-secondary-600 px-4 py-2 text-sm font-medium text-white hover:bg-secondary-700 transition-colors disabled:opacity-70"
                >
                  {crearAgente.isPending && <Loader2 size={14} className="animate-spin" />}
                  Guardar agente
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: Catálogos */}
      {tab === "catalogos" && (
        <div className="space-y-5">
          {/* Sub-tabs Bronze / Silver / Gold */}
          <div className="flex gap-0 border-b border-border">
            {(["bronze", "silver", "gold"] as CatalogoSubTab[]).map((sub) => (
              <button
                key={sub}
                onClick={() => setCatalogoSubTab(sub)}
                className={cn(
                  "px-4 py-2 text-sm font-medium border-b-2 transition-colors capitalize",
                  catalogoSubTab === sub
                    ? sub === "bronze"
                      ? "border-amber-600 text-amber-700 dark:text-amber-400"
                      : sub === "silver"
                      ? "border-slate-400 text-slate-600 dark:text-slate-300"
                      : "border-yellow-500 text-yellow-600 dark:text-yellow-400"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                {sub === "bronze" ? "Bronze" : sub === "silver" ? "Silver" : "Gold"}
              </button>
            ))}
          </div>

          {/* Bronze */}
          {catalogoSubTab === "bronze" && (
          <div className="space-y-5">
          {/* Llantas */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="font-semibold text-foreground flex items-center gap-2">
                <Package size={16} className="text-primary-500" />
                Llantas
                <span className="text-xs font-normal text-muted-foreground">({llantasData?.total ?? 0})</span>
              </h3>
              <div className="flex items-center gap-2">
                <label className={cn(
                  "flex items-center gap-1.5 cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  importarLlantasV3.isPending || v2Status?.estado === "procesando"
                    ? "border border-violet-400/50 bg-violet-400/10 text-violet-500 cursor-not-allowed"
                    : "border border-violet-500 bg-violet-500/10 text-violet-600 hover:bg-violet-500/20 dark:text-violet-400 dark:border-violet-400"
                )}>
                  {importarLlantasV3.isPending || v2Status?.estado === "procesando"
                    ? <Loader2 size={12} className="animate-spin" />
                    : <Upload size={12} />}
                  {importarLlantasV3.isPending ? "Analizando archivo..." : v2Status?.estado === "procesando" ? "Procesando IA..." : "Importar archivo"}
                  <input type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importarLlantasV3.mutate(f); e.target.value = "" }} disabled={importarLlantasV3.isPending || v2Status?.estado === "procesando"} />
                </label>
              </div>
            </div>
            {v2Status && (
              <div className={cn(
                "rounded-lg px-3 py-2 text-xs flex items-center gap-2",
                v2Status.estado === "procesando" ? "bg-primary-400/10 text-primary-700 dark:text-primary-300"
                  : v2Status.estado === "completado" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                  : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
              )}>
                {v2Status.estado === "procesando" && <Loader2 size={11} className="animate-spin flex-shrink-0" />}
                {v2Status.estado === "completado" && <CheckCircle size={11} className="flex-shrink-0" />}
                {v2Status.estado === "procesando"
                  ? `Procesando "${v2Status.nombre_archivo}" con IA…`
                  : v2Status.estado === "completado"
                  ? `Completado: ${v2Status.procesadas} productos válidos — revisa la pestaña Silver`
                  : `Error: ${v2Status.error_detalle ?? "fallo desconocido"}`}
                {(v2Status.estado === "completado" || v2Status.estado === "error") && (
                  <button onClick={() => setV2ImportId(null)} className="ml-auto text-muted-foreground hover:text-foreground">✕</button>
                )}
              </div>
            )}
            {llantasImported && !v2Status && (
              <p className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1"><CheckCircle size={12} /> Archivo recibido correctamente</p>
            )}
            {bronzeLlantas ? (
              <div className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-muted/30">
                  <span className="text-xs text-muted-foreground">
                    {bronzeLlantas.nombre_archivo} — {bronzeLlantas.total_filas} filas
                  </span>
                </div>
                <div className="overflow-x-auto max-h-72 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-card sticky top-0 z-10">
                      <tr>
                        {bronzeLlantas.columnas.map((col) => (
                          <th key={col} className="px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap border-b border-border">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {bronzeLlantas.filas.map((fila, i) => (
                        <tr key={i} className="border-b border-border last:border-0 hover:bg-muted/20">
                          {bronzeLlantas.columnas.map((col) => (
                            <td key={col} className="px-3 py-1.5 text-foreground whitespace-nowrap">
                              {String(fila[col] ?? "")}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border-2 border-dashed border-border py-8 text-center">
                <p className="text-sm text-muted-foreground">Sin catálogo de llantas</p>
              </div>
            )}
          </div>
          </div>
          )}

          {/* Silver */}
          {catalogoSubTab === "silver" && (
            <div className="space-y-3">
              {/* Filtro por estado */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-muted-foreground">Filtrar:</span>
                {(["", "pendiente", "aprobado", "corregido", "descartado"] as const).map((e) => (
                  <button
                    key={e}
                    onClick={() => setSilverEstado(e)}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                      silverEstado === e
                        ? "bg-foreground text-background"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {e === "" ? "Todos" : e.charAt(0).toUpperCase() + e.slice(1)}
                  </button>
                ))}
                <span className="ml-auto text-xs text-muted-foreground">
                  {silverData?.total ?? 0} importación(es)
                </span>
              </div>

              {silverLoading ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="animate-spin text-muted-foreground" size={24} />
                </div>
              ) : silverData?.items.length ? (
                <div className="space-y-2">
                  {silverData.items.map((silver: CatalogoFileSilverRecord) => {
                    const detalle = silverDetalles[silver.importacion_id]
                    const registros = detalle?.dato_limpio?.registros ?? []
                    // Auto-cargar detalle si aún no está
                    if (!detalle && !silverExpandido.has(silver.importacion_id)) {
                      toggleSilver(silver.importacion_id)
                    }
                    return (
                    <div key={silver.id} className="rounded-xl border border-border bg-card overflow-hidden">
                      <div className="flex items-start justify-between gap-4 flex-wrap p-4">
                        <div className="space-y-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">
                            {silver.nombre_archivo ?? `Importación ${silver.importacion_id.slice(0, 8)}…`}
                          </p>
                          <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                            <span>{silver.total_registros} registros</span>
                            <span className="text-green-600 dark:text-green-400">{silver.registros_validos} válidos</span>
                            {silver.registros_descartados > 0 && (
                              <span className="text-red-500">{silver.registros_descartados} descartados</span>
                            )}
                            <span className={cn(
                              "font-medium",
                              silver.score_promedio >= 0.8 ? "text-green-600 dark:text-green-400"
                                : silver.score_promedio >= 0.5 ? "text-yellow-600 dark:text-yellow-400"
                                : "text-red-500"
                            )}>
                              Score {Math.round(silver.score_promedio * 100)}%
                            </span>
                            <span>{new Date(silver.created_at).toLocaleDateString("es-MX")}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className={cn(
                            "inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
                            silver.estado === "aprobado" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                              : silver.estado === "pendiente" ? "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400"
                              : silver.estado === "corregido" ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                              : "bg-muted text-muted-foreground"
                          )}>
                            {silver.estado}
                          </span>
                          {canEdit && silver.estado === "pendiente" && (
                            <>
                              <button
                                onClick={() => aprobarImportacion.mutate(silver.importacion_id)}
                                disabled={aprobarImportacion.isPending}
                                title="Aprobar importación"
                                className="rounded p-1.5 text-green-600 hover:bg-green-100 dark:hover:bg-green-900/30 transition-colors"
                              >
                                <ThumbsUp size={13} />
                              </button>
                              <button
                                onClick={() => descartarImportacion.mutate(silver.importacion_id)}
                                disabled={descartarImportacion.isPending}
                                title="Descartar importación"
                                className="rounded p-1.5 text-destructive hover:bg-destructive/10 transition-colors"
                              >
                                <Trash2 size={13} />
                              </button>
                            </>
                          )}
                          {canEdit && (
                            <button
                              onClick={() => reprocesarImportacion.mutate(silver.importacion_id)}
                              disabled={reprocesarImportacion.isPending}
                              title="Re-analizar con IA desde Bronze"
                              className="rounded p-1.5 text-blue-500 hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors"
                            >
                              <RefreshCw size={13} className={reprocesarImportacion.isPending ? "animate-spin" : ""} />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="border-t border-border">
                          {!detalle ? (
                            <div className="flex justify-center py-6">
                              <Loader2 size={16} className="animate-spin text-muted-foreground" />
                            </div>
                          ) : registros.length === 0 ? (
                            <p className="text-xs text-muted-foreground text-center py-6">Sin registros</p>
                          ) : (
                            <div className="overflow-x-auto max-h-72 overflow-y-auto">
                              <table className="w-full text-xs">
                                <thead className="bg-gray-100 sticky top-0 z-10 border-b border-gray-200">
                                  <tr>
                                    <th className="px-3 py-2 text-left font-semibold text-gray-600 whitespace-nowrap">Medida</th>
                                    <th className="px-3 py-2 text-left font-semibold text-gray-600">Descripción</th>
                                    <th className="px-3 py-2 text-right font-semibold text-gray-600">Exist.</th>
                                    <th className="px-3 py-2 text-right font-semibold text-gray-600">Precio</th>
                                    <th className="px-3 py-2 text-right font-semibold text-gray-600">Score</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {registros.map((r, i) => {
                                    const precio = r.precios?.contado ?? r.precios?.lista ?? (r.precios ? Object.values(r.precios)[0] : null)
                                    return (
                                      <tr key={i} className="border-b border-border last:border-0 hover:bg-muted/20">
                                        <td className="px-3 py-1.5 font-mono text-foreground whitespace-nowrap">{r.medida ?? <span className="text-muted-foreground italic">—</span>}</td>
                                        <td className="px-3 py-1.5 text-foreground max-w-[200px] truncate">{r.descripcion ?? <span className="text-muted-foreground italic">—</span>}</td>
                                        <td className="px-3 py-1.5 text-right text-foreground">{r.existencias ?? <span className="text-muted-foreground">—</span>}</td>
                                        <td className="px-3 py-1.5 text-right text-foreground">{precio != null ? `$${Number(precio).toLocaleString("es-MX")}` : <span className="text-muted-foreground italic">—</span>}</td>
                                        <td className={cn(
                                          "px-3 py-1.5 text-right font-medium",
                                          r.score >= 0.8 ? "text-green-600 dark:text-green-400"
                                            : r.score >= 0.5 ? "text-yellow-600 dark:text-yellow-400"
                                            : "text-red-500"
                                        )}>{Math.round(r.score * 100)}%</td>
                                      </tr>
                                    )
                                  })}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                    </div>
                    )
                  })}
                </div>
              ) : (
                <div className="rounded-lg border-2 border-dashed border-border py-12 text-center">
                  <p className="text-sm text-muted-foreground">Sin importaciones Silver{silverEstado ? ` con estado "${silverEstado}"` : ""}</p>
                </div>
              )}
            </div>
          )}

          {/* Gold */}
          {catalogoSubTab === "gold" && (
            <div className="space-y-3">
              {/* Búsqueda client-side */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1 max-w-xs">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={goldBusqueda}
                    onChange={(e) => setGoldBusqueda(e.target.value)}
                    placeholder="Buscar medida o descripción..."
                    className="w-full rounded-md border border-input bg-background pl-7 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary-400"
                  />
                </div>
                {goldBusqueda && (
                  <button
                    onClick={() => setGoldBusqueda("")}
                    className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Limpiar
                  </button>
                )}
                <span className="ml-auto text-xs text-muted-foreground">
                  {goldFiltradas.length} producto(s)
                </span>
                {goldData?.items?.[0] && (
                  <button
                    onClick={async () => {
                      const importacion_id = goldData.items[0].importacion_id
                      const blob = await catalogosApi.exportarGoldCsv(importacion_id)
                      const url = URL.createObjectURL(blob)
                      const a = document.createElement("a")
                      a.href = url
                      a.download = `inventario_${importacion_id}.csv`
                      a.click()
                      URL.revokeObjectURL(url)
                    }}
                    className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground border border-border rounded-md px-2 py-1 hover:bg-muted/50 transition-colors"
                  >
                    <Download size={12} />
                    Exportar CSV
                  </button>
                )}
              </div>

              {goldLoading ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="animate-spin text-muted-foreground" size={24} />
                </div>
              ) : goldFiltradas.length ? (
                <div className="rounded-xl border border-border bg-card overflow-hidden">
                  <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-card sticky top-0 z-10 border-b border-border">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium text-muted-foreground">Medida</th>
                          <th className="px-3 py-2 text-left font-medium text-muted-foreground">Descripción</th>
                          <th className="px-3 py-2 text-right font-medium text-muted-foreground">Exist.</th>
                          <th className="px-3 py-2 text-right font-medium text-muted-foreground">Precio</th>
                        </tr>
                      </thead>
                      <tbody>
                        {goldFiltradas.map((r, i) => {
                          const precioContado = r.precios?.contado ?? r.precios?.lista ?? Object.values(r.precios ?? {})[0]
                          return (
                            <tr key={i} className="border-b border-border last:border-0 hover:bg-muted/20">
                              <td className="px-3 py-2 font-mono text-foreground whitespace-nowrap">
                                {r.medida ?? <span className="text-muted-foreground italic">—</span>}
                              </td>
                              <td className="px-3 py-2 text-foreground max-w-[240px] truncate">
                                {r.descripcion ?? <span className="text-muted-foreground italic">—</span>}
                              </td>
                              <td className="px-3 py-2 text-right text-foreground">
                                {r.existencias ?? <span className="text-muted-foreground">—</span>}
                              </td>
                              <td className="px-3 py-2 text-right font-medium text-foreground">
                                {precioContado != null
                                  ? `$${Number(precioContado).toLocaleString("es-MX")}`
                                  : <span className="text-muted-foreground italic">—</span>}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border-2 border-dashed border-border py-12 text-center">
                  <p className="text-sm text-muted-foreground">
                    {goldBusqueda ? `Sin resultados para "${goldBusqueda}"` : "Sin productos en catálogo Gold"}
                  </p>
                  {!goldBusqueda && (
                    <p className="text-xs text-muted-foreground mt-1">Importa un catálogo con IA para ver los productos aquí</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab: Planes */}
      {tab === "planes" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-foreground flex items-center gap-2">
              <CreditCard size={16} className="text-primary-400" />
              Plan Contratado
            </h3>
            {canEdit && (
              <button
                onClick={abrirNuevoPlan}
                className="flex items-center gap-1.5 rounded-md border border-primary-400 bg-primary-400/10 px-3 py-1.5 text-xs font-medium text-primary-600 hover:bg-primary-400/20 dark:text-primary-400 transition-colors"
              >
                <RefreshCw size={13} /> Actualizar plan
              </button>
            )}
          </div>

          {planesCliente && planesCliente.length > 0 ? (
            <div className="space-y-3">
              {planesCliente.map((cp) => (
                <div key={cp.id} className="rounded-xl border border-border bg-card p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-primary-400/10 flex items-center justify-center shrink-0">
                        <CreditCard size={18} className="text-primary-500" />
                      </div>
                      <div>
                        <p className="font-semibold text-foreground">{cp.plan.nombre}</p>
                        {cp.plan.descripcion && <p className="text-xs text-muted-foreground mt-0.5">{cp.plan.descripcion}</p>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={cn(
                        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
                        cp.estado === "activo" && "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
                        cp.estado === "pausado" && "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400",
                        cp.estado === "cancelado" && "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
                        cp.estado === "vencido" && "bg-muted text-muted-foreground",
                      )}>
                        {cp.estado}
                      </span>
                      {canEdit && (
                        <div className="flex items-center gap-1">
                          <button onClick={() => abrirEditarPlan(cp)} className="p-1 text-muted-foreground hover:text-foreground transition-colors rounded">
                            <Edit size={14} />
                          </button>
                          {user?.rol === "admin" && (
                            <button
                              onClick={() => setConfirmEliminarPlan(cp)}
                              className="p-1 text-muted-foreground hover:text-destructive transition-colors rounded"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3">
                    <div>
                      <p className="text-xs text-muted-foreground mb-0.5">Precio</p>
                      <p className="text-sm font-medium text-foreground">
                        {cp.precio_acordado != null
                          ? `$${cp.precio_acordado.toLocaleString("es-MX", { minimumFractionDigits: 2 })}`
                          : `$${cp.plan.precio.toLocaleString("es-MX", { minimumFractionDigits: 2 })}`}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-0.5">Inicio</p>
                      <p className="text-sm text-foreground">{cp.fecha_inicio}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-0.5">Vencimiento</p>
                      <p className="text-sm text-foreground">{cp.fecha_fin ?? "Sin fecha"}</p>
                    </div>
                    {cp.notas && (
                      <div className="col-span-2 sm:col-span-3">
                        <p className="text-xs text-muted-foreground mb-0.5">Notas</p>
                        <p className="text-sm text-foreground">{cp.notas}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border-2 border-dashed border-border py-10 text-center">
              <CreditCard size={24} className="mx-auto mb-2 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">Sin plan contratado</p>
            </div>
          )}

          {/* Modal actualizar / editar plan */}
          {showPlanModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="w-full max-w-md rounded-xl border border-border bg-card shadow-xl">
                <div className="flex items-center justify-between border-b border-border px-5 py-4">
                  <h2 className="font-semibold text-foreground">{editingPlan ? "Editar plan" : "Actualizar plan"}</h2>
                  <button onClick={() => setShowPlanModal(false)} className="text-muted-foreground hover:text-foreground"><X size={16} /></button>
                </div>
                <div className="space-y-4 p-5">
                  {!editingPlan && (
                    <div>
                      <label className="block text-xs font-medium text-muted-foreground mb-1">Plan *</label>
                      <select
                        value={planForm.plan_id}
                        onChange={(e) => setPlanForm(f => ({ ...f, plan_id: e.target.value }))}
                        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary-400"
                      >
                        <option value="">Selecciona un plan…</option>
                        {catalogoPlanes?.items.map((p) => (
                          <option key={p.id} value={p.id}>{p.nombre} — ${p.precio.toLocaleString("es-MX", { minimumFractionDigits: 2 })}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-muted-foreground mb-1">Fecha inicio *</label>
                      <input type="date" value={planForm.fecha_inicio} onChange={(e) => setPlanForm(f => ({ ...f, fecha_inicio: e.target.value }))}
                        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary-400" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-muted-foreground mb-1">Fecha fin</label>
                      <input type="date" value={planForm.fecha_fin} onChange={(e) => setPlanForm(f => ({ ...f, fecha_fin: e.target.value }))}
                        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary-400" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-muted-foreground mb-1">Estado</label>
                      <select value={planForm.estado} onChange={(e) => setPlanForm(f => ({ ...f, estado: e.target.value }))}
                        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary-400">
                        <option value="activo">Activo</option>
                        <option value="pausado">Pausado</option>
                        <option value="cancelado">Cancelado</option>
                        <option value="vencido">Vencido</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-muted-foreground mb-1">Precio acordado</label>
                      <input type="number" min="0" step="0.01" placeholder="Precio del plan" value={planForm.precio_acordado}
                        onChange={(e) => setPlanForm(f => ({ ...f, precio_acordado: e.target.value }))}
                        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary-400" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Notas</label>
                    <textarea rows={2} value={planForm.notas} onChange={(e) => setPlanForm(f => ({ ...f, notas: e.target.value }))}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary-400 resize-none" />
                  </div>
                </div>
                <div className="flex justify-end gap-2 border-t border-border px-5 py-4">
                  <button onClick={() => setShowPlanModal(false)} className="rounded-md border border-border px-4 py-2 text-sm hover:bg-muted transition-colors">
                    Cancelar
                  </button>
                  <button
                    disabled={(!editingPlan && !planForm.plan_id) || asignarPlan.isPending || actualizarPlanCliente.isPending}
                    onClick={() => editingPlan ? actualizarPlanCliente.mutate() : asignarPlan.mutate()}
                    className="flex items-center gap-1.5 rounded-md bg-primary-400 px-4 py-2 text-sm font-medium text-white hover:bg-primary-500 disabled:opacity-50 transition-colors"
                  >
                    {(asignarPlan.isPending || actualizarPlanCliente.isPending) && <Loader2 size={13} className="animate-spin" />}
                    {editingPlan ? "Guardar cambios" : "Actualizar"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Modal confirmar eliminación de plan */}
          {confirmEliminarPlan && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="w-full max-w-sm rounded-xl border border-border bg-card shadow-xl">
                <div className="flex items-center justify-between border-b border-border px-5 py-4">
                  <h2 className="font-semibold text-foreground flex items-center gap-2">
                    <AlertTriangle size={16} className="text-destructive" />
                    Eliminar asignación
                  </h2>
                  <button onClick={() => setConfirmEliminarPlan(null)} className="text-muted-foreground hover:text-foreground transition-colors">
                    <X size={16} />
                  </button>
                </div>
                <div className="p-5 space-y-4">
                  <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                    <AlertTriangle size={18} className="text-destructive mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        ¿Eliminar el plan "{confirmEliminarPlan.plan.nombre}"?
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Esta asignación se eliminará permanentemente.
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => setConfirmEliminarPlan(null)}
                      className="rounded-md px-4 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={() => { eliminarPlanCliente.mutate(confirmEliminarPlan.id); setConfirmEliminarPlan(null) }}
                      disabled={eliminarPlanCliente.isPending}
                      className="flex items-center gap-1.5 rounded-md bg-destructive px-4 py-2 text-sm font-medium text-white hover:bg-destructive/90 disabled:opacity-70 transition-colors"
                    >
                      {eliminarPlanCliente.isPending && <Loader2 size={14} className="animate-spin" />}
                      Confirmar eliminación
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: Servicios */}
      {tab === "servicios" && (
        <div className="space-y-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="font-semibold text-foreground flex items-center gap-2">
                <Wrench size={16} className="text-secondary-500" />
                Servicios
                <span className="text-xs font-normal text-muted-foreground">({serviciosData?.total ?? 0})</span>
              </h3>
              <label className={cn(
                "flex items-center gap-1.5 cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                importarServicios.isPending
                  ? "border border-violet-400/50 bg-violet-400/10 text-violet-500 cursor-not-allowed"
                  : "border border-violet-500 bg-violet-500/10 text-violet-600 hover:bg-violet-500/20 dark:text-violet-400 dark:border-violet-400"
              )}>
                {importarServicios.isPending ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                {importarServicios.isPending ? "Importando..." : "Importar archivo"}
                <input type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importarServicios.mutate(f); e.target.value = "" }} disabled={importarServicios.isPending} />
              </label>
            </div>
            {serviciosImported && (
              <p className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1"><CheckCircle size={12} /> Archivo recibido correctamente</p>
            )}
            {bronzeServicios ? (
              <div className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-muted/30">
                  <span className="text-xs text-muted-foreground">
                    {bronzeServicios.nombre_archivo} — {bronzeServicios.total_filas} filas
                  </span>
                </div>
                <div className="overflow-x-auto max-h-72 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-card sticky top-0 z-10">
                      <tr>
                        {bronzeServicios.columnas.map((col) => (
                          <th key={col} className="px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap border-b border-border">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {bronzeServicios.filas.map((fila, i) => (
                        <tr key={i} className="border-b border-border last:border-0 hover:bg-muted/20">
                          {bronzeServicios.columnas.map((col) => (
                            <td key={col} className="px-3 py-1.5 text-foreground whitespace-nowrap">
                              {String(fila[col] ?? "")}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border-2 border-dashed border-border py-8 text-center">
                <p className="text-sm text-muted-foreground">Sin catálogo de servicios</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>

      {/* Modal detalle sucursal */}
      {selectedSucursal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => { setSelectedSucursal(null); setEditandoSucursal(false); setConfirmEliminarSucursal(false) }}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-border bg-card shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-2 min-w-0">
                <MapPin size={16} className="text-secondary-500 shrink-0" />
                <h2 className="font-semibold text-foreground truncate">
                  {editandoSucursal ? "Editar sucursal" : selectedSucursal.nombre_sucursal}
                </h2>
                {!editandoSucursal && selectedSucursal.es_matriz && (
                  <span className="inline-flex shrink-0 rounded-full bg-primary-400/20 text-primary-600 dark:text-primary-400 px-2 py-0.5 text-xs font-medium">
                    Matriz
                  </span>
                )}
              </div>
              <button
                onClick={() => { setSelectedSucursal(null); setEditandoSucursal(false); setConfirmEliminarSucursal(false) }}
                className="ml-3 shrink-0 text-muted-foreground hover:text-foreground transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            {editandoSucursal ? (
              <div className="space-y-4 p-5 max-h-[70vh] overflow-y-auto">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">
                      Nombre <span className="text-destructive">*</span>
                    </label>
                    <input
                      value={editSucNombre}
                      onChange={(e) => setEditSucNombre(e.target.value)}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                    />
                  </div>
                  <div className="flex items-end pb-0.5">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={editSucEsMatriz}
                        onChange={(e) => setEditSucEsMatriz(e.target.checked)}
                        className="h-4 w-4 accent-primary-400 rounded"
                      />
                      <span className="text-sm text-foreground">Es la sede principal (Matriz)</span>
                    </label>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">Calle</label>
                    <input
                      value={editSucCalle}
                      onChange={(e) => setEditSucCalle(e.target.value)}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">Núm. Exterior</label>
                    <input
                      value={editSucNumExt}
                      onChange={(e) => setEditSucNumExt(e.target.value)}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">Colonia</label>
                    <input
                      value={editSucColonia}
                      onChange={(e) => setEditSucColonia(e.target.value)}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">C.P.</label>
                    <input
                      value={editSucCP}
                      onChange={(e) => setEditSucCP(e.target.value)}
                      maxLength={5}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">Ciudad</label>
                    <input
                      value={editSucCiudad}
                      onChange={(e) => setEditSucCiudad(e.target.value)}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">Estado</label>
                    <select
                      value={editSucEstado}
                      onChange={(e) => setEditSucEstado(e.target.value)}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 cursor-pointer"
                    >
                      <option value="">Seleccionar...</option>
                      {ESTADOS_MX.map((e) => (
                        <option key={e} value={e}>{e}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-medium text-foreground">Notas</label>
                    <textarea
                      value={editSucNotas}
                      onChange={(e) => setEditSucNotas(e.target.value)}
                      rows={2}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 resize-none"
                    />
                  </div>
                </div>

                {/* Horario de atención */}
                <div className="rounded-lg border border-border bg-muted/20 p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Clock size={14} className="text-muted-foreground" />
                    <span className="text-xs font-semibold text-foreground">Horario de atención</span>
                  </div>
                  <div className="space-y-2">
                    {editSucHorarios.map((h, i) => (
                      <div key={h.dia_semana} className="flex items-center gap-3">
                        {/* Toggle */}
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...editSucHorarios]
                            next[i] = { ...next[i], abierto: !next[i].abierto }
                            setEditSucHorarios(next)
                          }}
                          className={cn(
                            "relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none",
                            h.abierto ? "bg-primary-400" : "bg-muted-foreground/30"
                          )}
                        >
                          <span
                            className={cn(
                              "pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow ring-0 transition-transform duration-200",
                              h.abierto ? "translate-x-4" : "translate-x-0"
                            )}
                          />
                        </button>
                        <span className="w-16 text-xs font-medium text-foreground shrink-0">{DIAS_FULL[h.dia_semana]}</span>
                        {h.abierto ? (
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center gap-2">
                              <input
                                type="time"
                                value={h.hora_apertura}
                                onChange={(e) => {
                                  const next = [...editSucHorarios]
                                  next[i] = { ...next[i], hora_apertura: e.target.value }
                                  setEditSucHorarios(next)
                                }}
                                className="w-28 rounded border border-input bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-primary-400"
                              />
                              <span className="text-muted-foreground text-xs">—</span>
                              <input
                                type="time"
                                value={h.hora_cierre}
                                onChange={(e) => {
                                  const next = [...editSucHorarios]
                                  next[i] = { ...next[i], hora_cierre: e.target.value }
                                  setEditSucHorarios(next)
                                }}
                                className="w-28 rounded border border-input bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-primary-400"
                              />
                              <button
                                type="button"
                                onClick={() => { const next = [...editSucHorarios]; next[i] = { ...next[i], tiene_descanso: !next[i].tiene_descanso }; setEditSucHorarios(next) }}
                                className={cn("text-xs px-2 py-1 rounded border transition-colors", h.tiene_descanso ? "border-primary-400 text-primary-600 bg-primary-50" : "border-input text-muted-foreground hover:border-primary-300")}
                              >
                                {h.tiene_descanso ? "Comida ✓" : "+ Comida"}
                              </button>
                            </div>
                            {h.tiene_descanso && (
                              <div className="flex items-center gap-2 pl-1">
                                <span className="text-xs text-muted-foreground w-12 shrink-0">Comida:</span>
                                <input
                                  type="time"
                                  value={h.hora_inicio_descanso}
                                  onChange={(e) => { const next = [...editSucHorarios]; next[i] = { ...next[i], hora_inicio_descanso: e.target.value }; setEditSucHorarios(next) }}
                                  className="w-28 rounded border border-input bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-primary-400"
                                />
                                <span className="text-muted-foreground text-xs">—</span>
                                <input
                                  type="time"
                                  value={h.hora_fin_descanso}
                                  onChange={(e) => { const next = [...editSucHorarios]; next[i] = { ...next[i], hora_fin_descanso: e.target.value }; setEditSucHorarios(next) }}
                                  className="w-28 rounded border border-input bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-primary-400"
                                />
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">Cerrado</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    onClick={() => setEditandoSucursal(false)}
                    className="rounded-md px-4 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={() => actualizarSucursal.mutate({
                      nombre_sucursal: editSucNombre,
                      es_matriz: editSucEsMatriz,
                      calle: editSucCalle || undefined,
                      numero_exterior: editSucNumExt || undefined,
                      colonia: editSucColonia || undefined,
                      codigo_postal: editSucCP || undefined,
                      ciudad: editSucCiudad || undefined,
                      estado: editSucEstado || undefined,
                      notas: editSucNotas || undefined,
                    })}
                    disabled={actualizarSucursal.isPending || !editSucNombre.trim()}
                    className="flex items-center gap-1.5 rounded-md bg-primary-400 px-4 py-2 text-sm font-medium text-black hover:bg-primary-500 disabled:opacity-70 transition-colors"
                  >
                    {actualizarSucursal.isPending && <Loader2 size={14} className="animate-spin" />}
                    Guardar cambios
                  </button>
                </div>
              </div>
            ) : confirmEliminarSucursal ? (
              <div className="p-5 space-y-4">
                <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                  <AlertTriangle size={18} className="text-destructive mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      ¿Eliminar "{selectedSucursal.nombre_sucursal}"?
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      La sucursal quedará inactiva y dejará de aparecer en el listado.
                    </p>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setConfirmEliminarSucursal(false)}
                    className="rounded-md px-4 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={() => eliminarSucursal.mutate(selectedSucursal.id)}
                    disabled={eliminarSucursal.isPending}
                    className="flex items-center gap-1.5 rounded-md bg-destructive px-4 py-2 text-sm font-medium text-white hover:bg-destructive/90 disabled:opacity-70 transition-colors"
                  >
                    {eliminarSucursal.isPending && <Loader2 size={14} className="animate-spin" />}
                    Confirmar eliminación
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
                {/* Dirección */}
                {(selectedSucursal.calle || selectedSucursal.ciudad || selectedSucursal.estado) ? (
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Dirección</p>
                    <div className="text-sm text-foreground space-y-0.5">
                      {selectedSucursal.calle && (
                        <p>
                          {selectedSucursal.calle}
                          {selectedSucursal.numero_exterior ? ` #${selectedSucursal.numero_exterior}` : ""}
                        </p>
                      )}
                      {selectedSucursal.colonia && <p>Col. {selectedSucursal.colonia}</p>}
                      <p className="text-muted-foreground">
                        {[selectedSucursal.ciudad, selectedSucursal.estado].filter(Boolean).join(", ")}
                        {selectedSucursal.codigo_postal ? `, C.P. ${selectedSucursal.codigo_postal}` : ""}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground italic">Sin dirección registrada</p>
                )}

                {/* Horarios */}
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Horarios de atención</p>
                  {sucursalDetalleLoading ? (
                    <Loader2 size={14} className="animate-spin text-muted-foreground" />
                  ) : (() => {
                    const horarios = (sucursalDetalle?.horarios ?? [])
                      .filter((h) => !h.es_dia_festivo)
                      .sort((a, b) => a.dia_semana - b.dia_semana)
                    return horarios.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">Sin horarios registrados</p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5">
                        {horarios.map((h) => (
                          <div key={h.id} className="flex items-center gap-1.5 text-xs">
                            <span className="font-semibold text-foreground w-7 shrink-0">{DIAS[h.dia_semana]}</span>
                            {h.cerrado ? (
                              <span className="text-muted-foreground">Cerrado</span>
                            ) : (
                              <span className="text-muted-foreground">
                                {h.hora_apertura?.slice(0, 5)} – {h.hora_cierre?.slice(0, 5)}
                                {h.hora_inicio_descanso && h.hora_fin_descanso && (
                                  <> / {h.hora_inicio_descanso.slice(0, 5)} – {h.hora_fin_descanso.slice(0, 5)}</>
                                )}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )
                  })()}
                </div>

                {/* Notas */}
                {selectedSucursal.notas && (
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Notas</p>
                    <p className="text-sm text-foreground whitespace-pre-wrap">{selectedSucursal.notas}</p>
                  </div>
                )}
              </div>
            )}

            {/* Footer acciones */}
            {!editandoSucursal && !confirmEliminarSucursal && canEdit && (
              <div className="flex items-center justify-between border-t border-border px-5 py-3">
                <button
                  onClick={() => setConfirmEliminarSucursal(true)}
                  className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm text-destructive hover:bg-destructive/10 transition-colors"
                >
                  <Trash2 size={14} />
                  Eliminar
                </button>
                <button
                  onClick={() => abrirEditarSucursalModal(selectedSucursal)}
                  className="flex items-center gap-1.5 rounded-md bg-secondary-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-secondary-700 transition-colors"
                >
                  <Edit size={14} />
                  Editar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Overlay: actualizando */}
      {actualizar.isPending && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-6 py-4 shadow-xl">
            <Loader2 size={20} className="animate-spin text-primary-400" />
            <span className="text-sm font-medium text-foreground">Actualizando cliente…</span>
          </div>
        </div>
      )}

      {(crearSucursal.isPending || actualizarSucursal.isPending) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-6 py-4 shadow-xl">
            <Loader2 size={20} className="animate-spin text-primary-400" />
            <span className="text-sm font-medium text-foreground">
              {crearSucursal.isPending ? "Agregando sucursal…" : "Actualizando sucursal…"}
            </span>
          </div>
        </div>
      )}

      {/* Toast: sucursal guardada correctamente */}
      {sucursalGuardadoOk && (
        <div className="fixed top-20 right-6 z-[9999] flex items-center gap-2.5 rounded-xl border border-green-500/30 bg-green-500/10 px-5 py-3.5 shadow-lg backdrop-blur-sm">
          <CheckCircle2 size={18} className="text-green-500" />
          <span className="text-sm font-medium text-green-700 dark:text-green-400">{sucursalGuardadoMsg}</span>
        </div>
      )}

      {/* Overlay: guardando plan */}
      {(asignarPlan.isPending || actualizarPlanCliente.isPending) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-6 py-4 shadow-xl">
            <Loader2 size={20} className="animate-spin text-primary-400" />
            <span className="text-sm font-medium text-foreground">
              {asignarPlan.isPending ? "Asignando plan…" : "Actualizando plan…"}
            </span>
          </div>
        </div>
      )}

      {/* Toast: plan guardado correctamente */}
      {planGuardadoOk && (
        <div className="fixed top-20 right-6 z-[9999] flex items-center gap-2.5 rounded-xl border border-green-500/30 bg-green-500/10 px-5 py-3.5 shadow-lg backdrop-blur-sm">
          <CheckCircle2 size={18} className="text-green-500" />
          <span className="text-sm font-medium text-green-700 dark:text-green-400">{planGuardadoMsg}</span>
        </div>
      )}

      {/* Toast: guardado correctamente */}
      {guardadoOk && (
        <div className="fixed top-20 right-6 z-[9999] flex items-center gap-2.5 rounded-xl border border-green-500/30 bg-green-500/10 px-5 py-3.5 shadow-lg backdrop-blur-sm">
          <CheckCircle2 size={18} className="text-green-500" />
          <span className="text-sm font-medium text-green-700 dark:text-green-400">Cliente actualizado correctamente</span>
        </div>
      )}

      {/* Toast: error al guardar */}
      {guardadoError && (
        <div
          className="fixed top-20 right-6 z-[9999] flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-5 py-3.5 shadow-lg backdrop-blur-sm max-w-sm cursor-pointer"
          onClick={() => setGuardadoError(null)}
        >
          <AlertCircle size={18} className="text-red-500 shrink-0 mt-0.5" />
          <span className="text-sm font-medium text-red-700 dark:text-red-400">{guardadoError}</span>
        </div>
      )}

      {v3Schema && (
        <SchemaConfirmModal
          open={schemaModalOpen}
          onClose={() => {
            setSchemaModalOpen(false)
            setV3Schema(null)
            // Limpiar cache inmediatamente para evitar que el useEffect
            // re-abra el modal antes de que el refetch regrese null
            qc.setQueryData(["catalogos", "schema-pendiente", id], null)
          }}
          importacionId={v3Schema.importacion_id}
          schemaDetectado={v3Schema.schema_detectado}
          columnasDisponibles={v3Schema.columnas_disponibles}
          filasPreview={v3Schema.filas_preview}
          esNuevo={v3Schema.schema_es_nuevo}
          onConfirmado={handleSchemaConfirmado}
          onDescartado={() => {
            qc.invalidateQueries({ queryKey: ["catalogos", "bronze", "llantas", id] })
            qc.invalidateQueries({ queryKey: ["catalogos", "silver", id] })
          }}
        />
      )}
    </>
  )
}
