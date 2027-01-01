import { useId, useState } from 'react'
import type { CrsName } from '../types'

export type NewProjectOptions = {
  title: string
  crs: CrsName
  localTiles: boolean
}

type NewProjectDialogProps = {
  open: boolean
  busy?: boolean
  onCancel: () => void
  onSubmit: (options: NewProjectOptions) => void
}

export function NewProjectDialog({ open, busy, onCancel, onSubmit }: NewProjectDialogProps) {
  const titleId = useId()
  const [title, setTitle] = useState('Lageplan')
  const [crs, setCrs] = useState<CrsName>('EPSG3857')
  const [localTiles, setLocalTiles] = useState(false)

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
          Neue GeoPackage
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-600">
          Anschließend wählen Sie einen <strong>Projektordner</strong> (mit Schreibrecht). Dort werden{' '}
          <span className="font-mono">Titel.gpkg</span>, die Ebene <span className="font-mono">objekte</span> und
          die Sidecar <span className="font-mono">Titel.fsmap.json</span> angelegt.
        </p>
        <div className="mt-3 space-y-3">
          <label className="block text-sm">
            <span className="text-zinc-700">Titel / Dateiname</span>
            <input
              className="mt-1 w-full rounded-md border border-zinc-300 px-2 py-1.5"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
          </label>
          <fieldset className="text-sm">
            <legend className="text-zinc-700">Koordinaten</legend>
            <label className="mt-2 flex cursor-pointer items-start gap-2">
              <input
                type="radio"
                name="crs"
                className="mt-1"
                checked={crs === 'EPSG3857'}
                onChange={() => setCrs('EPSG3857')}
              />
              <span>
                <span className="font-medium text-zinc-900">GPS (EPSG:3857)</span>
                <span className="block text-xs text-zinc-500">Web-Basemap (z. B. OpenStreetMap)</span>
              </span>
            </label>
            <label className="mt-2 flex cursor-pointer items-start gap-2">
              <input
                type="radio"
                name="crs"
                className="mt-1"
                checked={crs === 'Simple'}
                onChange={() => setCrs('Simple')}
              />
              <span>
                <span className="font-medium text-zinc-900">Simple (Pixel)</span>
                <span className="block text-xs text-zinc-500">Plan ohne GPS, z. B. mit eigenen Kacheln</span>
              </span>
            </label>
          </fieldset>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-800">
            <input
              type="checkbox"
              checked={localTiles}
              onChange={(e) => setLocalTiles(e.target.checked)}
            />
            Lokale XYZ-Kacheln vorsehen (Sidecar + später Kachelordner verknüpfen)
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
            disabled={busy || !title.trim()}
            className="rounded-md bg-teal-700 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            onClick={() =>
              onSubmit({
                title: title.trim(),
                crs,
                localTiles,
              })
            }
          >
            Projektordner wählen…
          </button>
        </div>
      </div>
    </div>
  )
}