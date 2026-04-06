import { useState, useMemo } from "react"
import { useMutation } from "@tanstack/react-query"
import { catalogosApi, type FileSchemaPayload, type ConfirmarSchemaRequest } from "@/api/catalogos"

interface Props {
  open: boolean
  onClose: () => void
  importacionId: string
  schemaDetectado: FileSchemaPayload
  columnasDisponibles: string[]
  esNuevo: boolean
  onConfirmado: (importacionId: string) => void
  onDescartado?: () => void
  filasPreview?: unknown[][]
}

const SHEETS_TYPES = [
  { value: "unica", label: "Una sola hoja" },
  { value: "sucursales", label: "Hojas por sucursal / almacén" },
  { value: "categorias", label: "Hojas por categoría / tipo de vehículo" },
]

const FIELD_COLOR: Record<string, { cell: string; badge: string }> = {
  col_descripcion: { cell: "bg-blue-100 text-blue-900",     badge: "bg-blue-200 text-blue-800" },
  col_medida:      { cell: "bg-green-100 text-green-900",   badge: "bg-green-200 text-green-800" },
  col_existencias: { cell: "bg-orange-100 text-orange-900", badge: "bg-orange-200 text-orange-800" },
  col_precio:      { cell: "bg-amber-100 text-amber-900",   badge: "bg-amber-200 text-amber-800" },
}

const FIELD_LABEL: Record<string, string> = {
  col_descripcion: "Descripción",
  col_medida:      "Medida",
  col_existencias: "Existencias",
  col_precio:      "Precio",
}

export default function SchemaConfirmModal({
  open,
  onClose,
  importacionId,
  schemaDetectado,
  columnasDisponibles,
  esNuevo,
  onConfirmado,
  onDescartado,
  filasPreview = [],
}: Props) {
  const [schema, setSchema] = useState<FileSchemaPayload>({ ...schemaDetectado })
  const [guardar, setGuardar] = useState(true)
  const [confirmarDescartar, setConfirmarDescartar] = useState(false)

  const confirmar = useMutation({
    mutationFn: () => {
      const body: ConfirmarSchemaRequest = {
        schema_confirmado: schema,
        guardar_como_default: guardar,
      }
      return catalogosApi.confirmarSchema(importacionId, body)
    },
    onSuccess: () => onConfirmado(importacionId),
    onError: (err: unknown) => {
      const status = (err as { response?: { status?: number } })?.response?.status
      if (status === 404) onClose()
    },
  })

  const descartar = useMutation({
    mutationFn: () => catalogosApi.descartarImportacionPendiente(importacionId),
    onSuccess: () => {
      onClose()
      onDescartado?.()
    },
  })

  const columnasEfectivas = useMemo(() => {
    if (schema.header_row === -1) {
      const numCols = (filasPreview[0] as unknown[] | undefined)?.length ?? columnasDisponibles.length
      return Array.from({ length: numCols }, (_, i) => `col_${i}`)
    }
    if (filasPreview.length > 0 && schema.header_row >= 0 && schema.header_row < filasPreview.length) {
      const headerRow = filasPreview[schema.header_row] as unknown[]
      const cols = headerRow
        .map((c) => (c != null ? String(c).trim() : ""))
        .filter((c) => c.length > 0)
      if (cols.length > 0) return cols
    }
    return columnasDisponibles
  }, [filasPreview, schema.header_row, columnasDisponibles])

  const colIndexToField = useMemo(() => {
    if (filasPreview.length === 0 || schema.header_row < 0 || schema.header_row >= filasPreview.length)
      return {} as Record<number, string>

    const headerRow = filasPreview[schema.header_row] as unknown[]
    const findIdx = (name: string | null) =>
      name != null ? headerRow.findIndex((c) => String(c ?? "").trim() === name) : -1

    const map: Record<number, string> = {}
    const assign = (field: string, colName: string | null) => {
      const idx = findIdx(colName)
      if (idx >= 0) map[idx] = field
    }

    assign("col_descripcion", schema.col_descripcion)
    assign("col_medida", schema.col_medida)
    assign("col_existencias", schema.col_existencias)


    const precioArr = Array.isArray(schema.col_precio)
      ? schema.col_precio
      : schema.col_precio ? [schema.col_precio] : []
    precioArr.forEach((p) => {
      const idx = findIdx(p)
      if (idx >= 0) map[idx] = "col_precio"
    })

    return map
  }, [filasPreview, schema])

  if (!open) return null

  const colOpts = ["", ...columnasEfectivas]

  const set = (field: keyof FileSchemaPayload, value: unknown) =>
    setSchema((prev) => ({ ...prev, [field]: value || null }))

  const precioArray: string[] = Array.isArray(schema.col_precio)
    ? schema.col_precio
    : schema.col_precio ? [schema.col_precio] : []

  const togglePrecio = (col: string) => {
    const siguiente = precioArray.includes(col)
      ? precioArray.filter((c) => c !== col)
      : [...precioArray, col]
    setSchema((prev) => ({
      ...prev,
      col_precio: siguiente.length === 0 ? null : siguiente.length === 1 ? siguiente[0] : siguiente,
    }))
  }

  const maxCols = 20
  const totalCols = (filasPreview[0] as unknown[] | undefined)?.length ?? 0
  const visibleColIndices = Array.from({ length: Math.min(totalCols, maxCols) }, (_, i) => i)
  const truncated = totalCols > maxCols

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-5xl max-h-[92vh] overflow-y-auto">

        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Confirmar estructura del archivo</h2>
            <span className={`inline-block mt-1 text-xs px-2 py-0.5 rounded-full font-medium ${
              esNuevo ? "bg-blue-100 text-blue-700" : "bg-green-100 text-green-700"
            }`}>
              {esNuevo ? "Schema detectado por IA" : "Schema guardado del cliente"}
            </span>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl font-bold leading-none">×</button>
        </div>

        <div className="px-6 py-5 space-y-6">

          {/* ── Vista previa del archivo ── */}
          {filasPreview.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-medium text-gray-700">
                  Vista previa del archivo
                  <span className="ml-2 text-xs text-gray-400 font-normal">
                    — fila resaltada = cabecera actual · columnas coloreadas = campos mapeados
                  </span>
                </p>
                {truncated && (
                  <span className="text-xs text-gray-400">
                    Mostrando primeras {maxCols} de {totalCols} columnas
                  </span>
                )}
              </div>

              {/* Color legend */}
              <div className="flex flex-wrap gap-2 mb-2">
                {Object.entries(colIndexToField).length > 0
                  ? [...new Set(Object.values(colIndexToField))].map((field) => (
                      <span key={field} className={`text-xs px-2 py-0.5 rounded-full font-medium ${FIELD_COLOR[field]?.badge}`}>
                        {FIELD_LABEL[field]}
                      </span>
                    ))
                  : <span className="text-xs text-gray-400 italic">Sin columnas mapeadas aún</span>
                }
              </div>

              <div className="overflow-x-auto rounded-lg border border-gray-200">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-gray-50">
                      <th className="px-2 py-1.5 text-left font-medium text-gray-500 border-b border-gray-200 w-10">#</th>
                      {visibleColIndices.map((ci) => {
                        const field = colIndexToField[ci]
                        return (
                          <th key={ci} className={`px-2 py-1.5 text-left font-medium border-b border-gray-200 ${
                            field ? FIELD_COLOR[field].badge : "text-gray-500"
                          }`}>
                            {field ? FIELD_LABEL[field] : `Col ${ci}`}
                          </th>
                        )
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {filasPreview.map((fila, rowIdx) => {
                      const isHeader = rowIdx === schema.header_row
                      return (
                        <tr key={rowIdx} className={isHeader ? "bg-violet-50 font-semibold ring-1 ring-inset ring-violet-300" : "hover:bg-gray-50"}>
                          <td className={`px-2 py-1.5 border-b border-gray-100 text-gray-400 ${isHeader ? "text-violet-600" : ""}`}>
                            {isHeader ? (
                              <span className="flex items-center gap-1">
                                <span className="text-violet-500">▶</span>{rowIdx}
                              </span>
                            ) : rowIdx}
                          </td>
                          {visibleColIndices.map((ci) => {
                            const cell = (fila as unknown[])[ci]
                            const field = colIndexToField[ci]
                            const text = cell != null ? String(cell) : ""
                            return (
                              <td key={ci} title={text} className={`px-2 py-1.5 border-b border-gray-100 max-w-[140px] truncate ${
                                field ? FIELD_COLOR[field].cell : ""
                              } ${isHeader ? "font-semibold" : ""}`}>
                                {text || <span className="text-gray-300">—</span>}
                              </td>
                            )
                          })}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── Campos de configuración ── */}
          <div className="space-y-4">

            {/* Fila de cabecera */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Fila de cabecera</label>
              <div className="flex items-center gap-4">
                <input
                  type="number"
                  min={0}
                  disabled={schema.header_row === -1}
                  value={schema.header_row === -1 ? "" : schema.header_row}
                  onChange={(e) => {
                    const val = parseInt(e.target.value)
                    if (!isNaN(val) && val >= 0) setSchema((prev) => ({ ...prev, header_row: val }))
                  }}
                  placeholder="0"
                  className="w-24 border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 disabled:bg-gray-100 disabled:text-gray-400"
                />
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={schema.header_row === -1}
                    onChange={(e) => setSchema((prev) => ({ ...prev, header_row: e.target.checked ? -1 : 0 }))}
                    className="rounded text-violet-600"
                  />
                  <span className="text-sm text-gray-700">Sin cabecera</span>
                </label>
              </div>
              <p className="text-xs text-gray-400 mt-1">
                {schema.header_row === -1
                  ? "Las columnas se identificarán como col_0, col_1, col_2…"
                  : "Número de fila donde están los nombres de columna (0 = primera fila)"}
              </p>
            </div>

            {/* Descripción */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-blue-400 mr-1.5 align-middle" />
                Columna — Descripción
              </label>
              <select value={schema.col_descripcion ?? ""} onChange={(e) => set("col_descripcion", e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500">
                {colOpts.map((c) => <option key={c} value={c}>{c || "— ninguna —"}</option>)}
              </select>
            </div>

            {/* Medida */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-green-400 mr-1.5 align-middle" />
                Columna — Medida
                <span className="ml-1 text-gray-400 font-normal">(dejar vacío si viene dentro de la descripción)</span>
              </label>
              <select value={schema.col_medida ?? ""} onChange={(e) => set("col_medida", e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500">
                {colOpts.map((c) => <option key={c} value={c}>{c || "— ninguna / embebida en descripción —"}</option>)}
              </select>
            </div>

            {/* Existencias */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-orange-400 mr-1.5 align-middle" />
                Columna — Existencias
              </label>
              <select value={schema.col_existencias ?? ""} onChange={(e) => set("col_existencias", e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500">
                {colOpts.map((c) => <option key={c} value={c}>{c || "— ninguna —"}</option>)}
              </select>
            </div>

            {/* Precio (múltiple) */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400 mr-1.5 align-middle" />
                Columna(s) — Precio
                <span className="ml-1 text-gray-400 font-normal">(puedes seleccionar varias)</span>
              </label>
              <div className="flex flex-wrap gap-2 border border-gray-300 rounded-md p-2 min-h-[42px]">
                {columnasEfectivas.map((col) => (
                  <button key={col} type="button" onClick={() => togglePrecio(col)}
                    className={`text-xs px-2 py-1 rounded-full border transition-colors ${
                      precioArray.includes(col)
                        ? "bg-amber-500 text-white border-amber-500"
                        : "bg-white text-gray-600 border-gray-300 hover:border-amber-400"
                    }`}>
                    {col}
                  </button>
                ))}
                {columnasEfectivas.length === 0 && <span className="text-xs text-gray-400">Sin columnas disponibles</span>}
              </div>
              {precioArray.length > 0 && <p className="text-xs text-gray-500 mt-1">Seleccionadas: {precioArray.join(", ")}</p>}
            </div>

            {/* Tipo de hojas */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Tipo de hojas</label>
              <select value={schema.sheets_type}
                onChange={(e) => setSchema((prev) => ({ ...prev, sheets_type: e.target.value as FileSchemaPayload["sheets_type"] }))}
                className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500">
                {SHEETS_TYPES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>


          </div>

          {/* Checkbox guardar */}
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={guardar} onChange={(e) => setGuardar(e.target.checked)} className="rounded text-violet-600" />
            <span className="text-sm text-gray-700">Recordar este formato para futuras importaciones de este cliente</span>
          </label>

          {confirmar.isError && (
            <p className="text-sm text-red-600">
              {(confirmar.error as { response?: { status?: number } })?.response?.status === 404
                ? "Este archivo ya no existe. Súbelo nuevamente."
                : "Error al confirmar. Intenta de nuevo."}
            </p>
          )}
          {descartar.isError && <p className="text-sm text-red-600">Error al descartar. Intenta de nuevo.</p>}

          {/* Confirmación de descartar */}
          {confirmarDescartar && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3">
              <p className="text-sm font-medium text-red-700 mb-2">
                ¿Seguro que quieres descartar este archivo? Se borrará el Bronze y el registro de importación. Esta acción no se puede deshacer.
              </p>
              <div className="flex gap-2">
                <button onClick={() => descartar.mutate()} disabled={descartar.isPending}
                  className="px-3 py-1.5 text-sm text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50">
                  {descartar.isPending ? "Descartando…" : "Sí, descartar"}
                </button>
                <button onClick={() => setConfirmarDescartar(false)}
                  className="px-3 py-1.5 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50">
                  No, volver
                </button>
              </div>
            </div>
          )}

          {/* Botones */}
          <div className="flex items-center justify-end gap-3 pb-1">
            <button onClick={() => setConfirmarDescartar(true)} disabled={confirmarDescartar}
              className="px-4 py-2 text-sm text-red-600 border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50">
              Descartar archivo
            </button>
            <button onClick={() => confirmar.mutate()} disabled={confirmar.isPending}
              className="px-4 py-2 text-sm text-white bg-violet-600 rounded-lg hover:bg-violet-700 disabled:opacity-50">
              {confirmar.isPending ? "Procesando…" : "Confirmar y procesar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
