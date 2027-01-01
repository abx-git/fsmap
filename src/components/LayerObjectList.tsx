import { ChevronLeft, ChevronRight, List } from 'lucide-react'
import type { DatasetRecord } from '../types'
import { layerObjectRowLabel, objectListIndex } from '../lib/layer-objects'

type LayerObjectListProps = {
  layerLabel: string
  locIds: string[]
  records: Map<string, DatasetRecord>
  selectedLocId: string | null
  onSelect: (locId: string) => void
  onStep?: (delta: -1 | 1) => void
}

export function LayerObjectList({
  layerLabel,
  locIds,
  records,
  selectedLocId,
  onSelect,
  onStep,
}: LayerObjectListProps) {
  const count = locIds.length
  const idx = objectListIndex(locIds, selectedLocId)
  const positionLabel = count === 0 ? '0 / 0' : idx >= 0 ? `${idx + 1} / ${count}` : `— / ${count}`

  return (
    <div className="space-y-1 border-t border-zinc-100 pt-2">
      <div className="flex items-center justify-between gap-1 px-1">
        <p className="flex min-w-0 items-center gap-1 text-[10px] font-semibold uppercase text-zinc-500">
          <List className="h-3 w-3 shrink-0" />
          <span className="truncate">Objekte · {layerLabel}</span>
        </p>
        {count > 0 && onStep && (
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              className="rounded p-0.5 text-zinc-600 hover:bg-zinc-100 disabled:opacity-40"
              title="Vorheriges Objekt"
              aria-label="Vorheriges Objekt"
              disabled={count <= 1}
              onClick={() => onStep(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[3.25rem] text-center font-mono text-[10px] text-zinc-600">
              {positionLabel}
            </span>
            <button
              type="button"
              className="rounded p-0.5 text-zinc-600 hover:bg-zinc-100 disabled:opacity-40"
              title="Nächstes Objekt"
              aria-label="Nächstes Objekt"
              disabled={count <= 1}
              onClick={() => onStep(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {count === 0 ? (
        <p className="px-1 text-[10px] text-zinc-500">In dieser Ebene sind noch keine Objekte.</p>
      ) : (
        <ul className="max-h-36 space-y-0.5 overflow-y-auto rounded-md border border-zinc-100 bg-zinc-50/80 p-0.5">
          {locIds.map((locId) => {
            const active = locId === selectedLocId
            return (
              <li key={locId}>
                <button
                  type="button"
                  onClick={() => onSelect(locId)}
                  className={`flex w-full flex-col rounded px-2 py-1 text-left ${
                    active
                      ? 'bg-teal-700 text-white'
                      : 'text-zinc-800 hover:bg-white hover:shadow-sm'
                  }`}
                >
                  <span className="font-mono text-[11px] font-semibold leading-tight">{locId}</span>
                  <span
                    className={`truncate text-[10px] leading-tight ${
                      active ? 'text-teal-100' : 'text-zinc-500'
                    }`}
                  >
                    {layerObjectRowLabel(locId, records)}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}