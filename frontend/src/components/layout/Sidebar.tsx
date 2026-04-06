import { NavLink } from "react-router-dom"
import { LayoutDashboard, Users, UserCog, X, PackageCheck } from "lucide-react"
import { useAuth } from "@/contexts/AuthContext"
import { cn } from "@/lib/utils"

interface SidebarProps {
  open: boolean
  onClose: () => void
}

const navItems = [
  { to: "/", icon: LayoutDashboard, label: "Dashboard", badge: null, roles: ["admin", "capturista", "facturador"] },
  { to: "/planes", icon: PackageCheck, label: "Plan", badge: null, roles: ["admin"] },
  { to: "/clientes", icon: Users, label: "Clientes", badge: null, roles: ["admin", "capturista", "facturador"] },
  { to: "/usuarios", icon: UserCog, label: "Usuarios", badge: null, roles: ["admin"] },
]

export default function Sidebar({ open, onClose }: SidebarProps) {
  const { user } = useAuth()

  const initials = user?.nombre
    ? user.nombre.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase()
    : "?"

  return (
    <>
      {/* Overlay mobile */}
      {open && (
        <div
          className="fixed inset-0 z-20 bg-black/60 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 flex w-60 flex-col transition-transform duration-300",
          "bg-pl-black",
          open ? "translate-x-0" : "-translate-x-full",
          "lg:translate-x-0 lg:static lg:z-auto"
        )}
      >
        {/* Header del sidebar */}
        <div className="relative flex flex-col items-center px-5 pt-2 pb-4">
          <img
            src="/Logo Patios Llenos.png"
            alt="Patios Llenos"
            className="h-24 w-auto object-contain"
          />
          <p className="text-base font-bold text-white leading-tight">Patios Llenos</p>
          <button onClick={onClose} className="lg:hidden absolute top-2 right-4 text-pl-gray-500 hover:text-white">
            <X size={18} />
          </button>
        </div>

        {/* Separador sutil */}
        <div className="mx-4 mb-4 h-px bg-white/5" />

        {/* Navegación */}
        <nav className="flex-1 overflow-y-auto px-0 py-1">
          <ul className="space-y-0.5">
            {navItems
              .filter((item) => !user || item.roles.includes(user.rol))
              .map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === "/"}
                    onClick={onClose}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-3 px-4 py-3 mx-3 rounded-lg text-sm font-medium transition-colors",
                        isActive
                          ? "bg-pl-red text-white"
                          : "text-pl-gray-500 hover:text-white hover:bg-white/5"
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <item.icon size={18} className="shrink-0" />
                        <span className="flex-1">{item.label}</span>
                        {item.badge && isActive && (
                          <span className="bg-pl-gold text-pl-black text-[10px] font-bold px-1.5 py-0.5 rounded leading-tight">
                            {item.badge}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
          </ul>
        </nav>

        {/* Footer usuario */}
        <div className="mx-3 mb-3 rounded-xl bg-pl-dark p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-pl-red text-white text-sm font-medium">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{user?.nombre}</p>
              <p className="truncate text-xs text-pl-gray-500 capitalize">{user?.rol}</p>
            </div>
            <div className="w-2 h-2 bg-green-500 rounded-full shrink-0" />
          </div>
        </div>
      </aside>
    </>
  )
}
