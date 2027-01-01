import { useEffect, useId, useState } from 'react'
import { CRS_OPTIONS } from '../lib/map-crs'
import type { CrsName } from '../types'

type LayerCreateDialogProps = {
  open: boolean
  busy?: boolean
  /** Projekt-Standard, Voreinstellung für neue Ebenen. */
  projectDefaultCrs: CrsName
  onCancel: () => void
  onSubmit: (value: { label: string; idPrefix?: string; crs: CrsName }) => void
}

export function LayerCreateDialog({
  open,
  busy,
  projectDefaultCrs,
  onCancel,
  onSubmit,
}: LayerCreateDialogProps) {
  const titleId = useId()
  const [label, setLabel] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [prefix, setPrefix] = useState('')
  const [crs, setCrs] = useState<CrsName>(projectDefaultCrs)

  useEffect(() => {
    if (open) {
      setLabel('')
      setPrefix('')
      setShowAdvanced(false)
      setCrs(projectDefaultCrs)
    }
  }, [open, projectDefaultCrs])

  if (!open) return null

  const crsHint = CRS_OPTIONS.find((o) => o.id === crs)?.hint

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
          <div className="block text-sm">
            <span className="text-zinc-700">Projektion</span>
            <div className="mt-1 space-y-1">
              {CRS_OPTIONS.map((opt) => (
                <label
                  key={opt.id}
                  className="flex cursor-pointer items-start gap-2 rounded-md border border-zinc-200 px-2 py-1.5 has-[:checked]:border-teal-600 has-[:checked]:bg-teal-50/50"
                >
                  <input
                    type="radio"
                    name="layer-crs"
                    className="mt-0.5"
                    checked={crs === opt.id}
                    onChange={() => setCrs(opt.id)}
                  />
                  <span>
                    <span className="font-medium text-zinc-900">{opt.label}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-zinc-600">
                      {opt.hint}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            {crsHint && (
              <p className="mt-1 text-[11px] text-zinc-500">
                Die Kartenansicht wechselt zur Projektion der <strong>aktiven</strong> Ebene.
                Später änderbar ist die Projektion einer Ebene nicht (Geometrien behalten ihr
                Koordinatensystem).
              </p>
            )}
          </div>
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
                crs,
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