import { useState } from "react"
import { useParams, Link, useNavigate } from "react-router-dom"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import {
  ArrowLeft, Building2, Users, Package, Edit, Loader2, CheckCircle,
  MapPin, Phone, Mail, AlertTriangle
} from "lucide-react"
import { cn } from "@/lib/utils"
import { clientesApi } from "@/api/clientes"
import { sucursalesApi } from "@/api/sucursales"
import { agentesApi } from "@/api/agentes"
import { catalogosApi } from "@/api/catalogos"
import { useAuth } from "@/contexts/AuthContext"

type Tab = "datos" | "sucursales" | "agentes" | "catalogos"

export default function ClienteDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { user } = useAuth()
  const [tab, setTab] = useState<Tab>("datos")
  const [editando, setEditando] = useState(false)
  const [nombre, setNombre] = useState("")
  const [notas, setNotas] = useState("")

  const canEdit = user?.rol === "admin" || user?.rol === "capturista"

  const { data: cliente, isLoading } = useQuery({
    queryKey: ["cliente", id],
    queryFn: () => clientesApi.obtener(id!),
    enabled: !!id,
  })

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
    enabled: tab === "catalogos" && !!id,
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
    { id: "catalogos", label: "Catálogos", icon: Package },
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
          {/* Llantas */}
          <div className="space-y-2">
            <h3 className="font-semibold text-foreground flex items-center gap-2">
              <Package size={16} className="text-primary-500" />
              Llantas
              <span className="text-xs font-normal text-muted-foreground">({llantasData?.total ?? 0})</span>
            </h3>
            {llantasData?.items.length ? (
              <div className="rounded-xl border border-border bg-card overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 border-b border-border">
                    <tr>
                      <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">Marca / Modelo</th>
                      <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">Medida</th>
                      <th className="px-4 py-2.5 text-right font-medium text-muted-foreground">Precio</th>
                      <th className="px-4 py-2.5 text-right font-medium text-muted-foreground hidden sm:table-cell">Exist.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {llantasData.items.map((l) => (
                      <tr key={l.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-foreground">{l.marca}</p>
                          {l.modelo && <p className="text-xs text-muted-foreground">{l.modelo}</p>}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-foreground">{l.medida}</td>
                        <td className="px-4 py-2.5 text-right text-foreground">
                          ${l.precio_venta.toLocaleString("es-MX", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-2.5 text-right text-muted-foreground hidden sm:table-cell">{l.existencia}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-lg border-2 border-dashed border-border py-8 text-center">
                <p className="text-sm text-muted-foreground">Sin catálogo de llantas</p>
              </div>
            )}
          </div>

          {/* Servicios */}
          <div className="space-y-2">
            <h3 className="font-semibold text-foreground flex items-center gap-2">
              <Package size={16} className="text-secondary-500" />
              Servicios
              <span className="text-xs font-normal text-muted-foreground">({serviciosData?.total ?? 0})</span>
            </h3>
            {serviciosData?.items.length ? (
              <div className="rounded-xl border border-border bg-card overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 border-b border-border">
                    <tr>
                      <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">Servicio</th>
                      <th className="px-4 py-2.5 text-left font-medium text-muted-foreground hidden sm:table-cell">Categoría</th>
                      <th className="px-4 py-2.5 text-right font-medium text-muted-foreground">Precio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {serviciosData.items.map((s) => (
                      <tr key={s.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-2.5 font-medium text-foreground">{s.nombre}</td>
                        <td className="px-4 py-2.5 text-muted-foreground hidden sm:table-cell">{s.categoria ?? "—"}</td>
                        <td className="px-4 py-2.5 text-right text-foreground">
                          ${s.precio.toLocaleString("es-MX", { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
