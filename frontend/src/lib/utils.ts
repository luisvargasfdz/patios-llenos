import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Extrae errores de campo desde una respuesta de API (FastAPI/Pydantic o string) */
export function parseApiErrors(e: unknown): Record<string, string> {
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
  return { _global: (e as Error).message ?? "Error desconocido" }
}

/** Devuelve el mensaje de error más legible de una respuesta de API */
export function getApiErrorMsg(e: unknown): string {
  const errs = parseApiErrors(e)
  return Object.values(errs).join(" | ") || "Error al guardar. Revisa los datos e intenta de nuevo."
}
