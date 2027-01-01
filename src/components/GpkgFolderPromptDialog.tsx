type GpkgFolderPromptDialogProps = {
  open: boolean
  gpkgFileName: string
  busy?: boolean
  onCancel: () => void
  onPickFolder: () => void
}

export function GpkgFolderPromptDialog({
  open,
  gpkgFileName,
  busy,
  onCancel,
  onPickFolder,
}: GpkgFolderPromptDialogProps) {
  if (!open) return null

  return (
    <div className="pointer-events-auto fixed inset-0 z-[2000] flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-base font-semibold text-zinc-900">Ordner zu GeoPackage</h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-700">
          Ihr Browser verknüpft <span className="font-mono text-xs">„{gpkgFileName}“</span> nicht automatisch
          mit seinem Ordner (häufig bei Brave). Wählen Sie im nächsten Schritt genau den Ordner, in dem diese
          Datei liegt — für die Sidecar <span className="font-mono text-xs">*.fsmap.json</span>.
        </p>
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
            disabled={busy}
            className="rounded-md bg-teal-700 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            onClick={onPickFolder}
          >
            Ordner wählen…
          </button>
        </div>
      </div>
    </div>
  )
}