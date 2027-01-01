import { useState } from 'react'
import { Layers, Pencil, Plus, Trash2 } from 'lucide-react'
import type { DrawTool } from '../lib/layer-data'
import { layerCrs } from '../lib/layer-crs'
import { CRS_OPTIONS } from '../lib/map-crs'
import type { CrsName, DatasetRecord, LayerKind, MapLayerConfig } from '../types'
import { LayerObjectList } from './LayerObjectList'

function crsLabel(crs: CrsName): string {
  return CRS_OPTIONS.find((o) => o.id === crs)?.label ?? crs
}

type LayerManagePanelProps = {
  projectDefaultCrs: CrsName
  layers: MapLayerConfig[]
  visible: Record<string, boolean>
  activeLayerId: string | null
  drawTool: DrawTool
  canEdit: boolean
  busy?: boolean
  onToggleVisible: (id: string) => void
  onSelectLayer: (id: string) => void
  onDrawTool: (tool: DrawTool) => void
  onAddLayer: () => void
  onDeleteLayer: (id: string) => void
  activeLayerLabel?: string
  activeLayerLocIds?: string[]
  records?: Map<string, DatasetRecord>
  selectedLocId?: string | null
  onSelectObject?: (locId: string) => void
  onStepObject?: (delta: -1 | 1) => void
}

const KIND_LABEL: Record<LayerKind, string> = {
  mixed: 'Gemischt (Punkt/Linie/Fläche)',
  point: 'Punkte',
  line: 'Linien',
  polygon: 'Flächen',
  multipolygon: 'Multipolygone',
}

export function LayerManagePanel({
  projectDefaultCrs,
  layers,
  visible,
  activeLayerId,
  drawTool,
  canEdit,
  busy,
  onToggleVisible,
  onSelectLayer,
  onDrawTool,
  onAddLayer,
  onDeleteLayer,
  activeLayerLabel,
  activeLayerLocIds = [],
  records,
  selectedLocId = null,
  onSelectObject,
  onStepObject,
}: LayerManagePanelProps) {
  const [open, setOpen] = useState(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 768,
  )

  return (
    <div className="pointer-events-auto w-full rounded-lg border border-zinc-200 bg-white/95 p-2 shadow-md backdrop-blur md:w-72">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between px-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500"
      >
        <span className="inline-flex items-center gap-1">
          <Layers className="h-3.5 w-3.5" />
          Ebenen & Daten
        </span>
        <span className="normal-case tracking-normal text-zinc-400">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="mt-1 space-y-2">
          <ul className="max-h-40 space-y-0.5 overflow-y-auto">
            {layers.map((layer) => {
              const active = layer.id === activeLayerId
              return (
                <li
                  key={layer.id}
                  className={`rounded-md border px-1 py-1 ${
                    active ? 'border-teal-600 bg-teal-50/80' : 'border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={visible[layer.id] !== false}
                      onChange={() => onToggleVisible(layer.id)}
                      title="Sichtbarkeit"
                    />
                    <button
                      type="button"
                      className="min-w-0 flex-1 truncate text-left text-sm font-medium text-zinc-900"
                      onClick={() => onSelectLayer(layer.id)}
                    >
                      {layer.label}
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        className="rounded p-0.5 text-zinc-400 hover:bg-red-50 hover:text-red-700"
                        title="Ebene löschen"
                        onClick={() => onDeleteLayer(layer.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="pl-6 text-[10px] text-zinc-500">
                    {KIND_LABEL[layer.type]}
                    {` · ${crsLabel(layerCrs(layer, projectDefaultCrs))}`}
                    {layer.idPrefix ? ` · ${layer.idPrefix}` : ''}
                  </p>
                </li>
              )
            })}
          </ul>

          {activeLayerId && activeLayerLabel && records && onSelectObject && (
            <LayerObjectList
              layerLabel={activeLayerLabel}
              locIds={activeLayerLocIds}
              records={records}
              selectedLocId={selectedLocId}
              onSelect={onSelectObject}
              onStep={onStepObject}
            />
          )}

          {canEdit && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={onAddLayer}
                className="flex w-full items-center justify-center gap-1 rounded-md border border-dashed border-zinc-300 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Neue Ebene
              </button>
              {activeLayerId && (
                <div className="space-y-1 border-t border-zinc-100 pt-2">
                  <p className="flex items-center gap-1 px-1 text-[10px] font-semibold uppercase text-zinc-500">
                    <Pencil className="h-3 w-3" />
                    Objekt zeichnen
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        ['point', 'Punkt'],
                        ['line', 'Linie'],
                        ['polygon', 'Fläche'],
                      ] as const
                    ).map(([tool, label]) => (
                      <button
                        key={tool}
                        type="button"
                        disabled={busy}
                        onClick={() => onDrawTool(drawTool === tool ? null : tool)}
                        className={`rounded-md px-2 py-1 text-xs font-medium ${
                          drawTool === tool
                            ? 'bg-teal-700 text-white'
                            : 'border border-zinc-300 text-zinc-800 hover:bg-zinc-50'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className="px-1 text-[10px] leading-snug text-zinc-500">
                    {drawTool
                      ? 'Weiteres Objekt: Karte antippen und Polygon/Linie/Punkt wie zuvor schließen. Fläche bleibt aktiv, bis Sie den Button erneut abwählen.'
                      : 'Ebene wählen, Werkzeug antippen, auf der Karte zeichnen. Fläche anklicken: Ecken ziehen oder die Fläche selbst verschieben. Duplizieren im Detailpanel.'}
                  </p>
                </div>
              )}
            </>
          )}
          {!canEdit && (
            <p className="text-[10px] text-zinc-500">
              Daten bearbeiten: Workspace mit Schreibzugriff öffnen (nicht nur Beispiel).
            </p>
          )}
        </div>
      )}
    </div>
  )
}