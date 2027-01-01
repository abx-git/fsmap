import { useId, useState } from 'react'

type LayerCreateDialogProps = {
  open: boolean
  busy?: boolean
  onCancel: () => void
  onSubmit: (value: { label: string; idPrefix?: string }) => void
}

export function LayerCreateDialog({ open, busy, onCancel, onSubmit }: LayerCreateDialogProps) {
  const titleId = useId()
  const [label, setLabel] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [prefix, setPrefix] = useState('')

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
        <p className="mt-1 text-xs leading-relaxed text-zinc-600">
          Legt eine neue Feature-Tabelle in der GeoPackage an (Geometrietyp{' '}
          <span className="font-mono">GEOMETRY</span>). In der Ebene können Sie später Punkte,
          Linien und Flächen zeichnen — das Werkzeug wählen Sie jeweils beim Anlegen eines Objekts.
        </p>
        <div className="mt-3 space-y-3">
          <label className="block text-sm">
            <span className="text-zinc-700">Name</span>
            <input
              className="mt-1 w-full rounded-md border border-zinc-300 px-2 py-1.5"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="z. B. Hydranten, Leitungen"
              autoFocus
            />
          </label>
          <button
            type="button"
            className="text-xs font-medium text-teal-800 hover:underline"
            onClick={() => setShowAdvanced((v) => !v)}
          >
            {showAdvanced ? 'Weniger Optionen' : 'Objekt-ID-Präfix anpassen (optional)'}
          </button>
          {showAdvanced && (
            <label className="block text-sm">
              <span className="text-zinc-700">Präfix für neue loc_id</span>
              <input
                className="mt-1 w-full rounded-md border border-zinc-300 px-2 py-1.5 font-mono text-sm"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value.toUpperCase())}
                placeholder="Leer = aus Ebenennamen (z. B. HYD-A01)"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                Nur für automatische IDs beim Zeichnen. Bestehende Objekte behalten ihre loc_id.
              </p>
            </label>
          )}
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
                idPrefix: prefix.trim() || undefined,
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