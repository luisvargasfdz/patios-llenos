import { useState } from "react"
import { Link } from "react-router-dom"
import { useQuery, useMutation } from "@tanstack/react-query"
import * as Dialog from "@radix-ui/react-dialog"
import {
  Search, PlusCircle, ChevronLeft, ChevronRight,
  Loader2, X, ExternalLink, Link2, Copy, Check, Edit,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { clientesApi } from "@/api/clientes"
import { invitacionesApi } from "@/api/invitaciones"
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

  const canCreate = user?.rol === "admin" || user?.rol === "capturista"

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
    queryKey: ["clientes", "list", query, page],
    queryFn: () => clientesApi.listar({ busqueda: query || undefined, page, size: 20 }),
    placeholderData: (prev) => prev,
  })

  const { data: detalle, isLoading: loadingDetalle } = useQuery({
    queryKey: ["clientes", "detail", selectedId],
    queryFn: () => clientesApi.obtener(selectedId!),
    enabled: !!selectedId,
  })

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setQuery(busqueda)
    setPage(1)
  }

  const items = data?.items ?? []
  const total = data?.total ?? 0
  const pages = data?.pages ?? 1

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Clientes</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            {total > 0 ? `${total} clientes registrados` : "Sin registros"}
          </p>
        </div>
        {canCreate && (
          <div className="flex gap-2">
            <button
              onClick={() => { setGeneratedLink(null); generarLink.mutate() }}
              disabled={generarLink.isPending}
              className="flex items-center gap-2 rounded-md border border-border px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-muted transition-colors disabled:opacity-70"
            >
              {generarLink.isPending ? <Loader2 size={16} className="animate-spin" /> : <Link2 size={16} />}
              Generar link
            </button>
            <Link
              to="/clientes/nuevo"
              className="flex items-center gap-2 rounded-md bg-secondary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-secondary-700 transition-colors"
            >
              <PlusCircle size={16} />
              Nuevo Cliente
            </Link>
          </div>
        )}
      </div>

      {/* Buscador */}
      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre..."
            className="w-full rounded-md border border-input bg-background pl-9 pr-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition"
          />
        </div>
        <button
          type="submit"
          className="rounded-md bg-primary-400 px-4 py-2.5 text-sm font-medium text-black hover:bg-primary-500 transition-colors"
        >
          Buscar
        </button>
        {query && (
          <button
            type="button"
            onClick={() => { setBusqueda(""); setQuery(""); setPage(1) }}
            className="rounded-md border border-border px-3 py-2.5 text-sm text-muted-foreground hover:bg-muted transition-colors"
          >
            Limpiar
          </button>
        )}
      </form>

      {/* Tabla */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="animate-spin text-muted-foreground" size={28} />
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground">
            <p className="text-sm">No se encontraron clientes{query && ` para "${query}"`}.</p>
            {canCreate && (
              <Link to="/clientes/nuevo" className="mt-2 inline-block text-sm text-secondary-600 hover:underline">
                + Registrar nuevo cliente
              </Link>
            )}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-muted/50">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-muted-foreground">Cliente</th>
                <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden md:table-cell">RFC</th>
                <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden sm:table-cell">Registrado</th>
                <th className="px-4 py-3 text-left font-medium text-muted-foreground">Estado</th>
              </tr>
            </thead>
            <tbody className={cn(isFetching && "opacity-60 transition-opacity")}>
              {items.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => setSelectedId(c.id)}
                  className="border-b border-border last:border-0 hover:bg-muted/40 cursor-pointer transition-colors"
                >
                  <td className="px-4 py-3">
                    <span className="font-medium text-foreground">{c.nombre_comercial}</span>
                    {c.notas && (
                      <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-xs">{c.notas}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground hidden md:table-cell">
                    {c.datos_fiscales?.rfc ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden sm:table-cell">
                    {new Date(c.created_at).toLocaleDateString("es-MX")}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
                        c.activo
                          ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {c.activo ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Paginación */}
      {pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <p className="text-muted-foreground">Página {page} de {pages}</p>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-foreground hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft size={14} /> Anterior
            </button>
            <button
              onClick={() => setPage((p) => Math.min(pages, p + 1))}
              disabled={page === pages}
              className="flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-foreground hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Siguiente <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Modal: link de registro */}
      <Dialog.Root open={linkModal} onOpenChange={setLinkModal}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <Dialog.Title className="text-base font-semibold text-foreground flex items-center gap-2">
                <Link2 size={16} /> Link de registro generado
              </Dialog.Title>
              <Dialog.Close className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                <X size={16} />
              </Dialog.Close>
            </div>
            <div className="px-6 py-5 space-y-4">
              <p className="text-sm text-muted-foreground">
                Comparte este link con el cliente. Solo podrá usarse <span className="font-medium text-foreground">una vez</span> y expira en <span className="font-medium text-foreground">72 horas</span>.
              </p>
              <div className="rounded-lg border border-border bg-muted/30 p-3 break-all text-xs font-mono text-foreground select-all">
                {generatedLink}
              </div>
              <button
                onClick={handleCopy}
                className={cn(
                  "flex w-full items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold transition-colors",
                  copied
                    ? "bg-green-600 text-white"
                    : "bg-secondary-600 text-white hover:bg-secondary-700"
                )}
              >
                {copied ? <><Check size={16} /> ¡Copiado!</> : <><Copy size={16} /> Copiar link</>}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Modal de detalle */}
      <Dialog.Root open={!!selectedId} onOpenChange={(open) => !open && setSelectedId(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-full max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95">

            {loadingDetalle ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="animate-spin text-muted-foreground" size={28} />
              </div>
            ) : detalle ? (
              <>
                {/* Header */}
                <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
                  <div>
                    <Dialog.Title className="text-base font-semibold text-foreground">
                      {detalle.nombre_comercial}
                    </Dialog.Title>
                    <Dialog.Description className="text-xs text-muted-foreground mt-0.5">
                      Registrado el {new Date(detalle.created_at).toLocaleDateString("es-MX")}
                    </Dialog.Description>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
                        detalle.activo
                          ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {detalle.activo ? "Activo" : "Inactivo"}
                    </span>
                    <Dialog.Close className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                      <X size={16} />
                    </Dialog.Close>
                  </div>
                </div>

                {/* Body */}
                <div className="px-6 py-5 space-y-5">

                  {/* Datos fiscales */}
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                      Datos Fiscales
                    </p>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                      <Field label="RFC" value={detalle.datos_fiscales?.rfc} mono />
                      <Field label="Razón Social" value={detalle.datos_fiscales?.razon_social} />
                      <Field label="Régimen Fiscal" value={detalle.datos_fiscales?.regimen_fiscal} />
                      <Field label="C.P. Fiscal" value={detalle.datos_fiscales?.codigo_postal_fiscal} />
                    </div>
                  </div>

                  {/* Config comercial */}
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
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

                  {/* Notas */}
                  {detalle.notas && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Notas</p>
                      <p className="text-sm text-foreground leading-relaxed">{detalle.notas}</p>
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
                  {canCreate && (
                    <Link
                      to={`/clientes/${detalle.id}?edit=true`}
                      onClick={() => setSelectedId(null)}
                      className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted transition-colors"
                    >
                      <Edit size={14} />
                      Editar
                    </Link>
                  )}
                  <Link
                    to={`/clientes/${detalle.id}`}
                    onClick={() => setSelectedId(null)}
                    className="inline-flex items-center gap-2 rounded-md bg-secondary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-secondary-700 transition-colors"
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
      <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
      <p className={cn("text-sm text-foreground", mono && "font-mono")}>
        {value ?? <span className="text-muted-foreground">—</span>}
      </p>
    </div>
  )
}
