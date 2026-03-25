import { useState } from "react"
import { Link } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { Search, PlusCircle, ChevronLeft, ChevronRight, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { clientesApi } from "@/api/clientes"
import { useAuth } from "@/contexts/AuthContext"

export default function ClientesList() {
  const { user } = useAuth()
  const [busqueda, setBusqueda] = useState("")
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState("")

  const canCreate = user?.rol === "admin" || user?.rol === "capturista"

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["clientes", "list", query, page],
    queryFn: () => clientesApi.listar({ busqueda: query || undefined, page, size: 20 }),
    placeholderData: (prev) => prev,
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
          <Link
            to="/clientes/nuevo"
            className="flex items-center gap-2 rounded-md bg-secondary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-secondary-700 transition-colors"
          >
            <PlusCircle size={16} />
            Nuevo Cliente
          </Link>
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
                <tr key={c.id} className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3">
                    <Link
                      to={`/clientes/${c.id}`}
                      className="font-medium text-foreground hover:text-primary-600 dark:hover:text-primary-400 transition-colors"
                    >
                      {c.nombre_comercial}
                    </Link>
                    {c.notas && (
                      <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-xs">{c.notas}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground hidden md:table-cell">
                    —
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
          <p className="text-muted-foreground">
            Página {page} de {pages}
          </p>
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
    </div>
  )
}
