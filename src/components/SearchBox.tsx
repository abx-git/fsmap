import { Search } from 'lucide-react'
import type { FeatureHit } from '../types'

type SearchBoxProps = {
  query: string
  hits: FeatureHit[]
  onQuery: (value: string) => void
  onPick: (hit: FeatureHit) => void
}

export function SearchBox({ query, hits, onQuery, onPick }: SearchBoxProps) {
  return (
    <div className="pointer-events-auto w-full md:w-[min(100%,20rem)]">
      <label className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white/95 px-2 py-1.5 shadow-md backdrop-blur">
        <Search className="h-4 w-4 shrink-0 text-zinc-500" />
        <input
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="locId oder Kennzeichen"
          className="w-full bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-400"
        />
      </label>
      {query.trim() && (
        <ul className="mt-1 max-h-56 overflow-auto rounded-lg border border-zinc-200 bg-white shadow-md">
          {hits.length === 0 && (
            <li className="px-3 py-2 text-sm text-zinc-500">Keine Treffer</li>
          )}
          {hits.slice(0, 12).map((hit) => (
            <li key={`${hit.layerId}-${hit.locId}`}>
              <button
                type="button"
                onClick={() => onPick(hit)}
                className="flex w-full flex-col items-start px-3 py-1.5 text-left hover:bg-teal-50"
              >
                <span className="font-mono text-sm text-zinc-900">{hit.locId}</span>
                <span className="text-xs text-zinc-500">
                  {hit.kennzeichen || hit.label} · {hit.layerLabel}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
