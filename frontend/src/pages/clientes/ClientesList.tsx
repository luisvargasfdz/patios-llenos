import { useState, useEffect, useRef } from "react"
import { Link } from "react-router-dom"
import { useQuery, useMutation } from "@tanstack/react-query"
import * as Dialog from "@radix-ui/react-dialog"
import {
  Search, PlusCircle, ChevronLeft, ChevronRight,
  Loader2, X, ExternalLink, Link2, Copy, Check, Edit,
  Users, Clock, ChevronDown,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { getRegimenLabel } from "@/lib/regimenes"
import { clientesApi } from "@/api/clientes"
import { invitacionesApi } from "@/api/invitaciones"
import { planesApi } from "@/api/planes"
import { useAuth } from "@/contexts/AuthContext"

export default function ClientesList() {
  const { user } = useAuth()
  const [busqueda, setBusqueda] = useState("")
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState("")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [linkModal, setLinkModal] = useState(false)
  const [generatedLink, setGeneratedLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const [planesSeleccionados, setPlanesSeleccionados] = useState<string[]>([])
  const [planDropdownOpen, setPlanDropdownOpen] = useState(false)
  const planDropdownRef = useRef<HTMLDivElement>(null)

  const canCreate = user?.rol === "admin" || user?.rol === "capturista"

  const { data: planesData } = useQuery({
    queryKey: ["planes", "activos"],
    queryFn: () => planesApi.listar({ activo: true, size: 100 }),
  })
  const planes = planesData?.items ?? []

  // Cerrar dropdown al hacer click fuera
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (planDropdownRef.current && !planDropdownRef.current.contains(e.target as Node)) {
        setPlanDropdownOpen(false)
      }
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [])

  const generarLink = useMutation({
    mutationFn: invitacionesApi.crear,
    onSuccess: (inv) => {
      const base = window.location.origin
      setGeneratedLink(`${base}/onboarding?token=${inv.token}`)
      setLinkModal(true)
    },
  })

  const handleCopy = () => {
    if (!generatedLink) return
    navigator.clipboard.writeText(generatedLink)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["clientes", "list", query, page, planesSeleccionados],
    queryFn: () => clientesApi.listar({
      busqueda: query || undefined,
      page,
      size: 20,
      plan_ids: planesSeleccionados.length > 0 ? planesSeleccionados : undefined,
    }),
    placeholderData: (prev) => prev,
  })

  const { data: detalle, isLoading: loadingDetalle } = useQuery({
    queryKey: ["clientes", "detail", selectedId],
    queryFn: () => clientesApi.obtener(selectedId!),
    enabled: !!selectedId,
  })

  // Auto-filtro con debounce de 400ms
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(busqueda)
      setPage(1)
    }, 400)
    return () => clearTimeout(t)
  }, [busqueda])

  useEffect(() => {
    setPage(1)
  }, [planesSeleccionados])

  const items = data?.items ?? []
  const total = data?.total ?? 0
  const pages = data?.pages ?? 1
  const activos = items.filter((c) => c.activo).length
  const pendientes = items.filter((c) => !c.activo).length

  return (
    <div className="space-y-6">

      {/* ── Header de página ── */}
      <div className="flex items-center gap-2">
        <h1 className="text-xl font-medium text-gray-900">Clientes</h1>
        {total > 0 && (
          <span className="text-sm text-gray-500">{total} registros</span>
        )}
      </div>

      {/* ── Cards de estadísticas ── */}
      <div className="flex gap-4">
        <div className="flex items-center gap-3 bg-gray-50 px-4 py-3 rounded-xl">
          <div className="w-10 h-10 rounded-lg bg-pl-gray-100 flex items-center justify-center">
            <Users size={18} className="text-pl-gray-600" />
          </div>
          <div>
            <p className="text-xl font-medium text-gray-900">{total}</p>
            <p className="text-xs text-gray-500">Total clientes</p>
          </div>
        </div>
        <div className="flex items-center gap-3 bg-gray-50 px-4 py-3 rounded-xl">
          <div className="w-10 h-10 rounded-lg bg-green-100 flex items-center justify-center">
            <Users size={18} className="text-green-600" />
          </div>
          <div>
            <p className="text-xl font-medium text-gray-900">{activos}</p>
            <p className="text-xs text-gray-500">Activos</p>
          </div>
        </div>
        <div className="flex items-center gap-3 bg-gray-50 px-4 py-3 rounded-xl">
          <div className="w-10 h-10 rounded-lg bg-yellow-100 flex items-center justify-center">
            <Clock size={18} className="text-yellow-600" />
          </div>
          <div>
            <p className="text-xl font-medium text-gray-900">{pendientes}</p>
            <p className="text-xs text-gray-500">Inactivos</p>
          </div>
        </div>
      </div>

      {/* ── Barra de búsqueda + acciones ── */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre o RFC..."
            className="w-full bg-gray-50 border border-gray-200 rounded-lg pl-10 pr-4 py-2.5 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-pl-red/20 focus:bg-white focus:border-pl-red/30 transition"
          />
        </div>

        {/* ── Filtro por Plan ── */}
        <div className="relative" ref={planDropdownRef}>
          <button
            type="button"
            onClick={() => setPlanDropdownOpen((o) => !o)}
            className={cn(
              "flex items-center gap-2 border rounded-lg px-4 py-2.5 text-sm transition-colors min-w-[130px] justify-between",
              planesSeleccionados.length > 0
                ? "border-pl-red/40 bg-pl-red/5 text-pl-red font-medium"
                : "border-gray-200 text-gray-600 hover:bg-gray-50"
            )}
          >
            <span>
              {planesSeleccionados.length > 0 ? `${planesSeleccionados.length} plan${planesSeleccionados.length > 1 ? "es" : ""}` : "Filtrar por plan"}
            </span>
            <ChevronDown size={14} className={cn("transition-transform shrink-0", planDropdownOpen && "rotate-180")} />
          </button>

          {planDropdownOpen && (
            <div className="absolute left-0 top-full mt-1 z-20 w-72 bg-white border border-gray-200 rounded-xl shadow-lg py-1.5">
              <p className="px-4 pt-1 pb-2 text-xs font-semibold uppercase tracking-wider text-gray-400">Plan</p>
              {planes.length === 0 ? (
                <p className="px-4 py-3 text-sm text-gray-400">No hay planes disponibles</p>
              ) : (
                planes.map((plan) => {
                  const checked = planesSeleccionados.includes(plan.id)
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() =>
                        setPlanesSeleccionados((prev) =>
                          checked ? prev.filter((id) => id !== plan.id) : [...prev, plan.id]
                        )
                      }
                      className="w-full flex items-center gap-3 px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      <span
                        className={cn(
                          "w-4.5 h-4.5 w-[18px] h-[18px] rounded border flex items-center justify-center shrink-0 transition-colors",
                          checked ? "bg-pl-red border-pl-red" : "border-gray-300"
                        )}
                      >
                        {checked && <Check size={11} className="text-white" strokeWidth={3} />}
                      </span>
                      <span className="truncate">{plan.nombre}</span>
                    </button>
                  )
                })
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => { setBusqueda(""); setPlanesSeleccionados([]); setPage(1) }}
          disabled={!busqueda && planesSeleccionados.length === 0}
          className="flex items-center gap-1.5 border border-gray-200 text-gray-500 px-3 py-2.5 rounded-lg text-sm hover:bg-gray-50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <X size={14} />
          Limpiar filtro
        </button>

        <div className="flex items-center gap-2 ml-auto">
          {canCreate && (
            <>
              <button
                type="button"
                onClick={() => { setGeneratedLink(null); generarLink.mutate() }}
                disabled={generarLink.isPending}
                className="flex items-center gap-2 border border-gray-200 text-gray-600 px-4 py-2.5 rounded-lg text-sm hover:bg-gray-50 transition-colors disabled:opacity-70"
              >
                {generarLink.isPending ? <Loader2 size={15} className="animate-spin" /> : <Link2 size={15} />}
                Generar link
              </button>
              <Link
                to="/clientes/nuevo"
                className="flex items-center gap-2 bg-pl-red text-white px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-pl-red-hover transition-colors"
              >
                <PlusCircle size={15} />
                + Nuevo Cliente
              </Link>
            </>
          )}
        </div>
      </div>

      {/* ── Tabla ── */}
      <div className="border border-gray-100 rounded-xl overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="animate-spin text-gray-300" size={28} />
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-gray-400">
            <p className="text-sm">No se encontraron clientes{query && ` para "${query}"`}.</p>
            {canCreate && (
              <Link to="/clientes/nuevo" className="mt-2 inline-block text-sm text-pl-red hover:underline">
                + Registrar nuevo cliente
              </Link>
            )}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-center text-xs font-medium text-gray-500 uppercase tracking-wide">Cliente</th>
                <th className="px-6 py-4 text-center text-xs font-medium text-gray-500 uppercase tracking-wide hidden md:table-cell">RFC</th>
                <th className="px-6 py-4 text-center text-xs font-medium text-gray-500 uppercase tracking-wide hidden lg:table-cell">Plan</th>
                <th className="px-6 py-4 text-center text-xs font-medium text-gray-500 uppercase tracking-wide hidden sm:table-cell">Registrado</th>
                <th className="px-6 py-4 text-center text-xs font-medium text-gray-500 uppercase tracking-wide">Estado</th>
              </tr>
            </thead>
            <tbody className={cn(isFetching && "opacity-60 transition-opacity")}>
              {items.map((c) => {
                const initials = c.nombre_comercial
                  .split(" ").map((w: string) => w[0]).slice(0, 2).join("").toUpperCase()
                return (
                  <tr
                    key={c.id}
                    onClick={() => setSelectedId(c.id)}
                    className="border-t border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-center gap-3">
                        <div>
                          <p className="font-medium text-gray-900">{c.nombre_comercial}</p>
                          {c.notas && (
                            <p className="text-xs text-gray-400 mt-0.5 truncate max-w-xs">{c.notas}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono text-sm text-gray-500 hidden md:table-cell text-center">
                      {c.datos_fiscales?.rfc ?? "—"}
                    </td>
                    <td className="px-6 py-4 hidden lg:table-cell text-center">
                      {c.plan_activo ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700">
                          {c.plan_activo.nombre}
                        </span>
                      ) : (
                        <span className="text-gray-300 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 hidden sm:table-cell text-center">
                      {new Date(c.created_at).toLocaleDateString("es-MX")}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span
                        className={cn(
                          "inline-flex items-center px-3 py-1 rounded-full text-xs font-medium",
                          c.activo
                            ? "bg-green-50 text-green-700"
                            : "bg-gray-100 text-gray-600"
                        )}
                      >
                        {c.activo ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* ── Paginación ── */}
      {pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <p className="text-gray-400">Página {page} de {pages}</p>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="flex items-center gap-1 border border-gray-200 text-gray-600 px-3 py-1.5 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft size={14} /> Anterior
            </button>
            <button
              onClick={() => setPage((p) => Math.min(pages, p + 1))}
              disabled={page === pages}
              className="flex items-center gap-1 border border-gray-200 text-gray-600 px-3 py-1.5 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Siguiente <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* ── Modal: link de registro ── */}
      <Dialog.Root open={linkModal} onOpenChange={setLinkModal}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-gray-100 bg-white shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95">
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
              <Dialog.Title className="text-base font-semibold text-gray-900 flex items-center gap-2">
                <Link2 size={16} className="text-pl-red" /> Link de registro generado
              </Dialog.Title>
              <Dialog.Close className="rounded-lg p-1 text-gray-400 hover:bg-gray-50 hover:text-gray-700 transition-colors">
                <X size={16} />
              </Dialog.Close>
            </div>
            <div className="px-6 py-5 space-y-4">
              <p className="text-sm text-gray-500">
                Comparte este link con el cliente. Solo podrá usarse <span className="font-medium text-gray-900">una vez</span> y expira en <span className="font-medium text-gray-900">72 horas</span>.
              </p>
              <div className="rounded-lg border border-gray-100 bg-gray-50 p-3 break-all text-xs font-mono text-gray-700 select-all">
                {generatedLink}
              </div>
              <button
                onClick={handleCopy}
                className={cn(
                  "flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors",
                  copied
                    ? "bg-green-600 text-white"
                    : "bg-pl-red text-white hover:bg-pl-red-hover"
                )}
              >
                {copied ? <><Check size={16} /> ¡Copiado!</> : <><Copy size={16} /> Copiar link</>}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* ── Modal de detalle ── */}
      <Dialog.Root open={!!selectedId} onOpenChange={(open) => !open && setSelectedId(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-full max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl border border-gray-100 bg-white shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95">

            {loadingDetalle ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="animate-spin text-gray-300" size={28} />
              </div>
            ) : detalle ? (
              <>
                {/* Header */}
                <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center text-sm font-medium text-gray-600 shrink-0">
                      {detalle.nombre_comercial.split(" ").map((w: string) => w[0]).slice(0, 2).join("").toUpperCase()}
                    </div>
                    <div>
                      <Dialog.Title className="text-base font-semibold text-gray-900">
                        {detalle.nombre_comercial}
                      </Dialog.Title>
                      <Dialog.Description className="text-xs text-gray-400 mt-0.5">
                        Registrado el {new Date(detalle.created_at).toLocaleDateString("es-MX")}
                      </Dialog.Description>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-3 py-1 text-xs font-medium",
                        detalle.activo
                          ? "bg-green-50 text-green-700"
                          : "bg-gray-100 text-gray-600"
                      )}
                    >
                      {detalle.activo ? "Activo" : "Inactivo"}
                    </span>
                    <Dialog.Close className="rounded-lg p-1 text-gray-400 hover:bg-gray-50 hover:text-gray-700 transition-colors">
                      <X size={16} />
                    </Dialog.Close>
                  </div>
                </div>

                {/* Body */}
                <div className="px-6 py-5 space-y-5">
                  {/* Datos fiscales */}
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">
                      Datos Fiscales
                    </p>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                      <Field label="RFC" value={detalle.datos_fiscales?.rfc} mono />
                      <Field label="Razón Social" value={detalle.datos_fiscales?.razon_social} />
                      <Field label="Régimen Fiscal" value={getRegimenLabel(detalle.datos_fiscales?.regimen_fiscal)} />
                      <Field label="C.P. Fiscal" value={detalle.datos_fiscales?.codigo_postal_fiscal} />
                    </div>
                  </div>

                  {/* Config comercial */}
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">
                      Config. Comercial
                    </p>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                      <Field label="Email Facturación" value={detalle.config_facturacion?.email_facturacion} />
                      <Field label="Concepto Facturación" value={detalle.config_facturacion?.concepto_facturacion} />
                      <Field label="Método Pago SAT" value={detalle.config_facturacion?.metodo_pago_sat} />
                      <Field label="Forma de Pago" value={detalle.config_facturacion?.forma_pago_sat} />
                      <Field label="Uso CFDI" value={detalle.config_facturacion?.uso_cfdi} />
                      <Field label="Días Crédito" value={detalle.config_facturacion?.dias_credito?.toString()} />
                      <Field label="Frecuencia Facturación" value={detalle.config_facturacion?.frecuencia_facturacion} />
                      <Field label="Día Facturación" value={detalle.config_facturacion?.dia_facturacion?.toString()} />
                      <Field
                        label="Facturación Programada"
                        value={detalle.config_facturacion != null
                          ? detalle.config_facturacion.facturacion_programada ? "Sí" : "No"
                          : undefined}
                      />
                    </div>
                  </div>

                  {/* Plan */}
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">Plan</p>
                    {detalle.plan_activo ? (
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-sm font-medium text-blue-700">
                          {detalle.plan_activo.nombre}
                        </span>
                        <span className="text-sm text-gray-500">
                          ${detalle.plan_activo.precio.toLocaleString("es-MX", { minimumFractionDigits: 2 })} / mes
                        </span>
                      </div>
                    ) : (
                      <p className="text-sm text-gray-400 italic">Sin plan asignado</p>
                    )}
                  </div>

                  {/* Notas */}
                  {detalle.notas && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1">Notas</p>
                      <p className="text-sm text-gray-700 leading-relaxed">{detalle.notas}</p>
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="flex justify-end gap-2 border-t border-gray-100 px-6 py-4">
                  {canCreate && (
                    <Link
                      to={`/clientes/${detalle.id}?edit=true`}
                      onClick={() => setSelectedId(null)}
                      className="inline-flex items-center gap-2 border border-gray-200 text-gray-600 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
                    >
                      <Edit size={14} />
                      Editar
                    </Link>
                  )}
                  <Link
                    to={`/clientes/${detalle.id}`}
                    onClick={() => setSelectedId(null)}
                    className="inline-flex items-center gap-2 bg-pl-red text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-pl-red-hover transition-colors"
                  >
                    <ExternalLink size={14} />
                    Ver detalle completo
                  </Link>
                </div>
              </>
            ) : null}

          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}

function Field({ label, value, mono }: { label: string; value?: string | null; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs text-gray-400 mb-0.5">{label}</p>
      <p className={cn("text-sm text-gray-800", mono && "font-mono")}>
        {value ?? <span className="text-gray-300">—</span>}
      </p>
    </div>
  )
}
