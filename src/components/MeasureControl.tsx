import { Ruler } from 'lucide-react'
import type { MeasureTool } from '../lib/measure-tool'

type MeasureControlProps = {
  tool: MeasureTool
  summary: string
  onTool: (tool: MeasureTool) => void
  onClear: () => void
}

export function MeasureControl({ tool, summary, onTool, onClear }: MeasureControlProps) {
  return (
    <div className="pointer-events-auto w-full rounded-lg border border-zinc-200 bg-white/95 p-2 shadow-md backdrop-blur md:w-56">
      <p className="flex items-center gap-1 px-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
        <Ruler className="h-3.5 w-3.5" />
        Messen
      </p>
      <div className="mt-1 flex flex-wrap gap-1 px-1">
        {(
          [
            ['distance', 'Strecke'],
            ['area', 'Fläche'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => onTool(tool === id ? null : id)}
            className={`rounded-md px-2 py-1 text-xs font-medium ${
              tool === id
                ? 'bg-teal-700 text-white'
                : 'border border-zinc-300 text-zinc-800 hover:bg-zinc-50'
            }`}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={onClear}
          disabled={!tool && !summary}
          className="rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-40"
        >
          Löschen
        </button>
      </div>
      <p className="mt-1 px-1 text-[11px] leading-snug text-zinc-700">
        {summary ||
          (tool === 'distance'
            ? 'Punkte auf die Karte setzen. Doppelklick beendet die Strecke.'
            : tool === 'area'
              ? 'Ecken der Fläche setzen. Doppelklick schließt die Messung.'
              : 'Strecke oder Fläche wählen, dann auf die Karte klicken.')}
      </p>
    </div>
  )
}