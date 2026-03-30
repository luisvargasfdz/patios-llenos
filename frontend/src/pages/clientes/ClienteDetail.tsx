import { useState, useEffect } from "react"
import { useParams, Link, useNavigate, useSearchParams } from "react-router-dom"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import {
  ArrowLeft, Building2, Users, Package, Edit, Loader2, CheckCircle,
  MapPin, Phone, Mail, AlertTriangle, Upload, ThumbsUp, Trash2, Search, Wrench, Disc3, ChevronDown, RefreshCw
} from "lucide-react"
import { cn } from "@/lib/utils"
import { clientesApi } from "@/api/clientes"
import { sucursalesApi } from "@/api/sucursales"
import { agentesApi } from "@/api/agentes"
import { catalogosApi, type CatalogoFileSilverRecord, type CatalogoFileSilverDetalle, type GoldRegistro } from "@/api/catalogos"
import { useAuth } from "@/contexts/AuthContext"

type Tab = "datos" | "sucursales" | "agentes" | "catalogos" | "servicios"
type CatalogoSubTab = "bronze" | "silver" | "gold"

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

  const canEdit = user?.rol === "admin" || user?.rol === "capturista"

  const { data: cliente, isLoading } = useQuery({
    queryKey: ["cliente", id],
    queryFn: () => clientesApi.obtener(id!),
    enabled: !!id,
  })

  useEffect(() => {
    if (cliente && searchParams.get("edit") === "true" && canEdit) {
      setNombre(cliente.nombre_comercial)
      setNotas(cliente.notas ?? "")
      setEditando(true)
    }
  }, [cliente])

  const { data: sucursalesData } = useQuery({
    queryKey: ["sucursales", id],
    queryFn: () => sucursalesApi.listar({ cliente_id: id!, size: 50 }),
    enabled: tab === "sucursales" && !!id,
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

  const importarLlantasV2 = useMutation({
    mutationFn: (file: File) => catalogosApi.importarLlantasV2(id!, file),
    onSuccess: (data) => {
      setV2ImportId(data.importacion_id)
      qc.invalidateQueries({ queryKey: ["catalogos", "bronze", "llantas", id] })
    },
  })

  const importarServicios = useMutation({
    mutationFn: (file: File) => catalogosApi.importarServicios(id!, file),
    onSuccess: () => {
      setServiciosImported(true)
      qc.invalidateQueries({ queryKey: ["catalogos", "servicios", id] })
      qc.invalidateQueries({ queryKey: ["catalogos", "bronze", "servicios", id] })
    },
  })

  const actualizar = useMutation({
    mutationFn: () =>
      clientesApi.actualizar(id!, { nombre_comercial: nombre, notas: notas || undefined }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cliente", id] })
      setEditando(false)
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
  ]

  return (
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
                onClick={() => {
                  setNombre(cliente.nombre_comercial)
                  setNotas(cliente.notas ?? "")
                  setEditando(true)
                }}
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

      {/* Modal edición inline */}
      {editando && (
        <div className="rounded-xl border border-primary-400/40 bg-primary-400/5 p-5 space-y-4">
          <h3 className="font-semibold text-foreground">Editar datos generales</h3>
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-sm font-medium text-foreground">Nombre comercial</label>
              <input
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-foreground">Notas</label>
              <textarea
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                rows={2}
                className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 resize-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setEditando(false)}
              className="rounded-md px-4 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
            >
              Cancelar
            </button>
            <button
              onClick={() => actualizar.mutate()}
              disabled={actualizar.isPending}
              className="flex items-center gap-1.5 rounded-md bg-primary-400 px-4 py-2 text-sm font-medium text-black hover:bg-primary-500 disabled:opacity-70 transition-colors"
            >
              {actualizar.isPending ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
              Guardar
            </button>
          </div>
        </div>
      )}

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
          {/* Datos fiscales */}
          {cliente.datos_fiscales && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h3 className="font-semibold text-foreground text-sm">Datos Fiscales</h3>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">RFC</dt>
                  <dd className="font-mono font-medium text-foreground">{cliente.datos_fiscales.rfc}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Razón Social</dt>
                  <dd className="font-medium text-foreground text-right">{cliente.datos_fiscales.razon_social}</dd>
                </div>
                {cliente.datos_fiscales.regimen_fiscal && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Régimen Fiscal</dt>
                    <dd className="text-foreground">{cliente.datos_fiscales.regimen_fiscal}</dd>
                  </div>
                )}
                {cliente.datos_fiscales.codigo_postal_fiscal && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">C.P. Fiscal</dt>
                    <dd className="font-mono text-foreground">{cliente.datos_fiscales.codigo_postal_fiscal}</dd>
                  </div>
                )}
                {cliente.datos_fiscales.curp && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">CURP</dt>
                    <dd className="font-mono text-foreground">{cliente.datos_fiscales.curp}</dd>
                  </div>
                )}
                {cliente.datos_fiscales.fecha_inicio_operaciones && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Inicio operaciones</dt>
                    <dd className="text-foreground">{cliente.datos_fiscales.fecha_inicio_operaciones}</dd>
                  </div>
                )}
                {cliente.datos_fiscales.estado_padron && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Estatus padrón</dt>
                    <dd className="text-foreground">{cliente.datos_fiscales.estado_padron}</dd>
                  </div>
                )}
              </dl>
            </div>
          )}

          {/* Domicilio fiscal */}
          {cliente.datos_fiscales?.domicilio_municipio && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h3 className="font-semibold text-foreground text-sm">Domicilio Fiscal</h3>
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
                {cliente.datos_fiscales.domicilio_municipio && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Municipio</dt>
                    <dd className="text-foreground">{cliente.datos_fiscales.domicilio_municipio}</dd>
                  </div>
                )}
                {cliente.datos_fiscales.domicilio_estado && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Estado</dt>
                    <dd className="text-foreground">{cliente.datos_fiscales.domicilio_estado}</dd>
                  </div>
                )}
              </dl>
            </div>
          )}

          {/* Config facturación */}
          {cliente.config_facturacion && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h3 className="font-semibold text-foreground text-sm">Config. Comercial</h3>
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
            </div>
          )}

          {/* Notas */}
          {cliente.notas && (
            <div className="sm:col-span-2 rounded-xl border border-border bg-card p-5 space-y-2">
              <h3 className="font-semibold text-foreground text-sm">Notas</h3>
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">{cliente.notas}</p>
            </div>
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
            {canEdit && (
              <Link
                to={`/clientes/nuevo`}
                className="text-sm text-secondary-600 hover:underline"
              >
                Gestionar en wizard
              </Link>
            )}
          </div>
          {sucursalesData?.items.length ? (
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b border-border">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Nombre</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden sm:table-cell">Tipo</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {sucursalesData.items.map((s) => (
                    <tr key={s.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-medium text-foreground">{s.nombre_sucursal}</td>
                      <td className="px-4 py-3 hidden sm:table-cell">
                        {s.es_matriz ? (
                          <span className="inline-flex rounded-full bg-primary-400/20 text-primary-600 dark:text-primary-400 px-2 py-0.5 text-xs font-medium">
                            Matriz
                          </span>
                        ) : (
                          <span className="text-muted-foreground text-xs">Sucursal</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-full bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 px-2 py-0.5 text-xs font-medium">
                          Activa
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl border-2 border-dashed border-border py-12 text-center">
              <MapPin className="mx-auto mb-2 text-muted-foreground" size={24} />
              <p className="text-sm text-muted-foreground">Sin sucursales registradas</p>
            </div>
          )}
        </div>
      )}

      {/* Tab: Agentes */}
      {tab === "agentes" && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{agentesData?.total ?? 0} agente(s)</p>
          {agentesData?.items.length ? (
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b border-border">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Nombre</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden sm:table-cell">Contacto</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden md:table-cell">Puesto</th>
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl border-2 border-dashed border-border py-12 text-center">
              <Users className="mx-auto mb-2 text-muted-foreground" size={24} />
              <p className="text-sm text-muted-foreground">Sin agentes registrados</p>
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
                <label className="flex items-center gap-1.5 cursor-pointer rounded-md border border-dashed border-border px-3 py-1.5 text-xs text-muted-foreground hover:border-primary-400 hover:text-primary-600 transition-colors">
                  {importarLlantas.isPending ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                  {importarLlantas.isPending ? "Importando..." : "Solo Bronze"}
                  <input type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importarLlantas.mutate(f); e.target.value = "" }} disabled={importarLlantas.isPending} />
                </label>
                <label className={cn(
                  "flex items-center gap-1.5 cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  importarLlantasV2.isPending || v2Status?.estado === "procesando"
                    ? "border border-primary-400/50 bg-primary-400/10 text-primary-600 cursor-not-allowed"
                    : "border border-primary-400 bg-primary-400/10 text-primary-600 hover:bg-primary-400/20"
                )}>
                  {importarLlantasV2.isPending || v2Status?.estado === "procesando"
                    ? <Loader2 size={12} className="animate-spin" />
                    : <Upload size={12} />}
                  {importarLlantasV2.isPending ? "Enviando..." : v2Status?.estado === "procesando" ? "Procesando IA..." : "Importar con IA"}
                  <input type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importarLlantasV2.mutate(f); e.target.value = "" }} disabled={importarLlantasV2.isPending || v2Status?.estado === "procesando"} />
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
                    const expandido = silverExpandido.has(silver.importacion_id)
                    const detalle = silverDetalles[silver.importacion_id]
                    const registros = detalle?.dato_limpio?.registros ?? []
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
                          <button
                            onClick={() => toggleSilver(silver.importacion_id)}
                            title={expandido ? "Ocultar filas" : "Ver filas"}
                            className="rounded p-1.5 text-muted-foreground hover:bg-muted transition-colors"
                          >
                            <ChevronDown size={14} className={cn("transition-transform", expandido && "rotate-180")} />
                          </button>
                        </div>
                      </div>

                      {expandido && (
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
                                <thead className="bg-muted/30 sticky top-0 z-10 border-b border-border">
                                  <tr>
                                    <th className="px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap">Medida</th>
                                    <th className="px-3 py-2 text-left font-medium text-muted-foreground">Descripción</th>
                                    <th className="px-3 py-2 text-right font-medium text-muted-foreground">Exist.</th>
                                    <th className="px-3 py-2 text-right font-medium text-muted-foreground">Precio</th>
                                    <th className="px-3 py-2 text-right font-medium text-muted-foreground">Score</th>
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
                      )}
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
              <label className="flex items-center gap-1.5 cursor-pointer rounded-md border border-dashed border-border px-3 py-1.5 text-xs text-muted-foreground hover:border-primary-400 hover:text-primary-600 transition-colors">
                {importarServicios.isPending ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                {importarServicios.isPending ? "Importando..." : serviciosImported ? "Reimportar" : "Importar archivo"}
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
  )
}
