import { useQuery } from "@tanstack/react-query"
import { Users, UserCheck, UserPlus, PlusCircle, List } from "lucide-react"
import { Link } from "react-router-dom"
import { clientesApi } from "@/api/clientes"
import { useAuth } from "@/contexts/AuthContext"
import { cn } from "@/lib/utils"

function StatCard({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: React.ElementType
  label: string
  value: number | string
  color: string
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 flex items-center gap-4">
      <div className={cn("flex h-12 w-12 items-center justify-center rounded-lg", color)}>
        <Icon size={22} className="text-white" />
      </div>
      <div>
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-2xl font-bold text-foreground">{value}</p>
      </div>
    </div>
  )
}

export default function Dashboard() {
  const { user } = useAuth()

  const { data: todos } = useQuery({
    queryKey: ["clientes", "all"],
    queryFn: () => clientesApi.listar({ size: 1 }),
  })

  const { data: activos } = useQuery({
    queryKey: ["clientes", "activos"],
    queryFn: () => clientesApi.listar({ activo: true, size: 1 }),
  })

  // Clientes nuevos este mes
  const { data: nuevos } = useQuery({
    queryKey: ["clientes", "nuevos"],
    queryFn: () => clientesApi.listar({ size: 5, page: 1 }),
  })

  const canCreate = user?.rol === "admin" || user?.rol === "capturista"

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
        <p className="text-muted-foreground mt-1">
          Bienvenido, <span className="font-medium text-foreground">{user?.nombre}</span>
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          icon={Users}
          label="Total Clientes"
          value={todos?.total ?? "—"}
          color="bg-blue-500"
        />
        <StatCard
          icon={UserCheck}
          label="Clientes Activos"
          value={activos?.total ?? "—"}
          color="bg-green-500"
        />
        <StatCard
          icon={UserPlus}
          label="Registros Recientes"
          value={nuevos?.items.length ?? "—"}
          color="bg-primary-500"
        />
      </div>

      {/* Accesos rápidos */}
      <div>
        <h2 className="text-lg font-semibold text-foreground mb-3">Accesos rápidos</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Link
            to="/clientes"
            className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 hover:bg-accent transition-colors group"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-400 group-hover:bg-primary-500 transition-colors">
              <List size={20} className="text-black" />
            </div>
            <div>
              <p className="font-medium text-foreground">Ver Clientes</p>
              <p className="text-sm text-muted-foreground">Listado completo</p>
            </div>
          </Link>

          {canCreate && (
            <Link
              to="/clientes/nuevo"
              className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 hover:bg-accent transition-colors group"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary-600 group-hover:bg-secondary-700 transition-colors">
                <PlusCircle size={20} className="text-white" />
              </div>
              <div>
                <p className="font-medium text-foreground">Nuevo Cliente</p>
                <p className="text-sm text-muted-foreground">Iniciar onboarding</p>
              </div>
            </Link>
          )}
        </div>
      </div>

      {/* Últimos clientes */}
      {nuevos?.items && nuevos.items.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold text-foreground mb-3">Últimos registros</h2>
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/50">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Cliente</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden sm:table-cell">Registrado</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Estado</th>
                </tr>
              </thead>
              <tbody>
                {nuevos.items.map((c) => (
                  <tr key={c.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <Link to={`/clientes/${c.id}`} className="font-medium text-foreground hover:text-primary-500 transition-colors">
                        {c.nombre_comercial}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground hidden sm:table-cell">
                      {new Date(c.created_at).toLocaleDateString("es-MX")}
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn(
                        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
                        c.activo
                          ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                          : "bg-muted text-muted-foreground"
                      )}>
                        {c.activo ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
