import { FileBox, FilePlus, Map } from 'lucide-react'

type WelcomeProps = {
  canPick: boolean
  busy: boolean
  error: string | null
  onOpen: () => void
  onCreate: () => void
  onSample: () => void
}

export function Welcome({ canPick, busy, error, onOpen, onCreate, onSample }: WelcomeProps) {
  return (
    <div className="flex h-full items-center justify-center bg-[#e8efe8] p-4">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-lg">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-800 text-white">
            <Map className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-zinc-900">fsmap</h1>
            <p className="text-sm text-zinc-600">Viewer und Editor für GeoPackage-Dateien</p>
          </div>
        </div>
        <p className="text-sm leading-6 text-zinc-700">
          Öffnen Sie eine <span className="font-mono text-xs">.gpkg</span>-Datei. Dazu gehört optional
          eine Sidecar <span className="font-mono text-xs">*.fsmap.json</span> (Ebenen, Basemap,
          Koordinaten). Geometrie und Stammdaten liegen ausschließlich in der GeoPackage. Als
          optionaler XYZ-Hintergrund können Sie ein separates{' '}
          <span className="font-mono text-xs">Kachelverzeichnis</span> verknüpfen — so bleiben große
          Kachelsets außerhalb der Datei. In Brave o. Ä. wählen Sie nach der Datei ggf. noch einmal
          den Ordner, in dem die GeoPackage liegt (Sidecar-Zugriff).
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onOpen}
            disabled={!canPick || busy}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-800 px-4 py-2 text-sm font-medium text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileBox className="h-4 w-4" />
            GeoPackage öffnen
          </button>
          <button
            type="button"
            onClick={onCreate}
            disabled={!canPick || busy}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-teal-800 px-4 py-2 text-sm font-medium text-teal-900 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FilePlus className="h-4 w-4" />
            Neue GeoPackage anlegen
          </button>
          <button
            type="button"
            onClick={onSample}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
          >
            Beispiel anzeigen
          </button>
        </div>
        {error && (
          <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}