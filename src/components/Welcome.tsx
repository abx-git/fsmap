import { FolderOpen, Map } from 'lucide-react'

type WelcomeProps = {
  canPick: boolean
  busy: boolean
  error: string | null
  onPick: () => void
  onSample: () => void
}

export function Welcome({ canPick, busy, error, onPick, onSample }: WelcomeProps) {
  return (
    <div className="flex h-full items-center justify-center bg-[#e8efe8] p-4">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-lg">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-800 text-white">
            <Map className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-zinc-900">fsmap</h1>
            <p className="text-sm text-zinc-600">Lageplan aus dem lokalen Workspace</p>
          </div>
        </div>
        <p className="text-sm leading-6 text-zinc-700">
          Öffnen Sie denselben Stammordner wie fsidx und r-base. fsmap liest{' '}
          <span className="font-mono text-xs">_map/map.config.json</span>, optional Basemap und
          lokale Kacheln sowie die
          GeoJSON-Ebenen und verknüpft jedes Objekt über <span className="font-mono text-xs">locId</span>{' '}
          mit dem r-base-Datensatz.
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={onPick}
            disabled={!canPick || busy}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-800 px-4 py-2 text-sm font-medium text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FolderOpen className="h-4 w-4" />
            Workspace öffnen
          </button>
          <button
            type="button"
            onClick={onSample}
            disabled={busy}
            className="inline-flex items-center justify-center rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
          >
            Beispiel-Lageplan laden
          </button>
        </div>
        {!canPick && (
          <p className="mt-3 text-xs text-amber-800">
            Der Ordnerzugriff braucht Chrome oder Edge. Der Beispiel-Lageplan läuft in jedem Browser.
          </p>
        )}
        {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
        {busy && <p className="mt-3 text-sm text-zinc-500">Karte wird geladen…</p>}
      </div>
    </div>
  )
}
