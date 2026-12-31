import { useId, useState } from 'react'
import type { LayerKind } from '../types'

type LayerCreateDialogProps = {
  open: boolean
  busy?: boolean
  onCancel: () => void
  onSubmit: (value: { label: string; type: LayerKind; rbasePrefix: string }) => void
}

export function LayerCreateDialog({ open, busy, onCancel, onSubmit }: LayerCreateDialogProps) {
  const titleId = useId()
  const [label, setLabel] = useState('')
  const [type, setType] = useState<LayerKind>('polygon')
  const [prefix, setPrefix] = useState('OBJ')

  if (!open) return null

  return (
    <div className="pointer-events-auto fixed inset-0 z-[2000] flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="text-base font-semibold text-zinc-900">
          Neue Ebene
        </h2>
        <p className="mt-1 text-xs text-zinc-600">
          Legt einen GeoJSON-Eintrag in map.config.json an. Objekte darauf erzeugen r-base-Datensätze.
        </p>
        <div className="mt-3 space-y-3">
          <label className="block text-sm">
            <span className="text-zinc-700">Name</span>
            <input
              className="mt-1 w-full rounded-md border border-zinc-300 px-2 py-1.5"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              autoFocus
            />
          </label>
          <label className="block text-sm">
            <span className="text-zinc-700">Geometrietyp</span>
            <select
              className="mt-1 w-full rounded-md border border-zinc-300 px-2 py-1.5"
              value={type}
              onChange={(e) => setType(e.target.value as LayerKind)}
            >
              <option value="point">Punkte</option>
              <option value="line">Linien</option>
              <option value="polygon">Flächen</option>
              <option value="multipolygon">Multipolygone (GeoJSON)</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-zinc-700">r-base-Präfix (locId)</span>
            <input
              className="mt-1 w-full rounded-md border border-zinc-300 px-2 py-1.5 font-mono text-sm"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value.toUpperCase())}
            />
          </label>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm"
            disabled={busy}
            onClick={onCancel}
          >
            Abbrechen
          </button>
          <button
            type="button"
            disabled={busy || !label.trim()}
            className="rounded-md bg-teal-700 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            onClick={() =>
              onSubmit({
                label: label.trim(),
                type,
                rbasePrefix: prefix.trim() || 'OBJ',
              })
            }
          >
            Anlegen
          </button>
        </div>
      </div>
    </div>
  )
}