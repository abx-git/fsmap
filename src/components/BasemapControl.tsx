import { useEffect, useState } from 'react'
import { BASEMAP_DEFINITIONS, basemapIdsForCrs } from '../lib/basemaps'
import { CRS_OPTIONS } from '../lib/map-crs'
import type { BasemapId, CrsName, PlanImageConfig } from '../types'

type BasemapControlProps = {
  crs: CrsName
  basemap: BasemapId
  localTiles: boolean
  planImage?: PlanImageConfig
  canPersist: boolean
  saving?: boolean
  localTilesAvailable?: boolean
  onChange: (next: { basemap: BasemapId; localTiles: boolean }) => void
  onCrsChange: (nextCrs: CrsName) => void
  onPlanImageChange: (spec: PlanImageConfig) => void
  onPlanImageFilePick: (file: File) => void
}

export function BasemapControl({
  crs,
  basemap,
  localTiles,
  planImage,
  canPersist,
  saving,
  localTilesAvailable,
  onChange,
  onCrsChange,
  onPlanImageChange,
  onPlanImageFilePick,
}: BasemapControlProps) {
  const [open, setOpen] = useState(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 768,
  )
  const options = basemapIdsForCrs(crs)
  const showLocalExtra =
    basemap !== 'localTiles' && crs === 'EPSG3857'
  const [planPath, setPlanPath] = useState(planImage?.file ?? '')
  useEffect(() => {
    setPlanPath(planImage?.file ?? '')
  }, [planImage?.file])

  return (
    <div className="pointer-events-auto w-full rounded-lg border border-zinc-200 bg-white/95 p-2 shadow-md backdrop-blur md:w-64">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between px-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500"
      >
        Hintergrund
        <span className="normal-case tracking-normal text-zinc-400">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="mt-1 space-y-2 px-1">
          <label className="block text-[11px] font-medium text-zinc-600">Projektion</label>
          <select
            className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900"
            value={crs}
            onChange={(e) => onCrsChange(e.target.value as CrsName)}
          >
            {CRS_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
          <p className="text-[10px] leading-snug text-zinc-500">
            {CRS_OPTIONS.find((o) => o.id === crs)?.hint}
            {crs === 'EPSG3857' && (
              <>
                {' '}
                Koordinaten in den Ebenen müssen Längen-/Breitengrade sein, damit die Karte zur
                Basemap passt.
              </>
            )}
          </p>
          <label className="block text-[11px] font-medium text-zinc-600">Basemap</label>
          <select
            className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900"
            value={basemap}
            onChange={(e) => {
              const next = e.target.value as BasemapId
              onChange({
                basemap: next,
                localTiles: next === 'localTiles' ? true : localTiles,
              })
            }}
          >
            {options.map((id) => {
              const def = BASEMAP_DEFINITIONS.find((d) => d.id === id)
              return (
                <option key={id} value={id}>
                  {def?.label ?? id}
                </option>
              )
            })}
          </select>
          {showLocalExtra && (
            <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-800">
              <input
                type="checkbox"
                checked={localTiles}
                onChange={(e) => onChange({ basemap, localTiles: e.target.checked })}
              />
              <span>Lokale Kacheln (Extra)</span>
            </label>
          )}
          {showLocalExtra && localTiles && localTilesAvailable === false && (
            <p className="text-[10px] leading-snug text-amber-800">
              Keine Kacheln unter <code className="text-[10px]">tiles/</code> gefunden — Häkchen
              entfernen oder Ordner befüllen, sonst stört nichts die Basemap.
            </p>
          )}
          {crs === 'Simple' && basemap === 'planImage' && (
            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium text-zinc-600">
                Plan-Bild (relativ zu Kartenordner)
              </label>
              <input
                className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900"
                value={planPath}
                placeholder="plan/lageplan.png"
                onChange={(e) => setPlanPath(e.target.value)}
                onBlur={() => {
                  const file = planPath.trim()
                  if (file) onPlanImageChange({ file, bounds: planImage?.bounds })
                }}
              />
              {canPersist && (
                <label className="inline-flex cursor-pointer items-center rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50">
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (file) onPlanImageFilePick(file)
                    }}
                  />
                  Bild in Workspace speichern…
                </label>
              )}
              <p className="text-[10px] leading-snug text-zinc-500">
                Lege alternativ manuell z. B. <code className="text-[10px]">_map/plan/plan.png</code>{' '}
                ab. Ohne <code className="text-[10px]">bounds</code> in der Config gilt die
                Bildgröße in Pixel-Koordinaten (0/0 oben links).
              </p>
            </div>
          )}
          {!canPersist && (
            <p className="text-[10px] leading-snug text-zinc-500">
              Nur Vorschau — Ordner mit Schreibzugriff öffnen, um Projektion und Basemap in
              map.config.json zu speichern.
            </p>
          )}
          {saving && <p className="text-[10px] text-zinc-500">Speichern…</p>}
        </div>
      )}
    </div>
  )
}