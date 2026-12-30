import { useEffect, useState } from 'react'
import { ExternalLink, FileText, X } from 'lucide-react'
import type { DatasetRecord } from '../types'
import type { WorkspaceFs } from '../lib/workspace-fs'
import { RBaseEmbed } from './RBaseEmbed'

type DetailPanelProps = {
  locId: string
  record: DatasetRecord | undefined
  fs: WorkspaceFs
  onClose: () => void
  onHostMutated: () => void
  canEdit?: boolean
  onDelete?: () => void
}

const HIDDEN_KEYS = new Set(['schemaVersion', 'files', 'sync', 'data'])

export function DetailPanel({
  locId,
  record,
  fs,
  onClose,
  onHostMutated,
  canEdit,
  onDelete,
}: DetailPanelProps) {
  const canEmbed = Boolean(fs.rootHandle)
  const [tab, setTab] = useState<'meta' | 'rbase'>(canEmbed ? 'rbase' : 'meta')
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({})

  useEffect(() => {
    let cancelled = false
    const urls: string[] = []
    async function load() {
      if (!record) {
        setAttachmentUrls({})
        return
      }
      const next: Record<string, string> = {}
      for (const name of record.attachments) {
        const blob = await fs.readBlob(`${record.folderName}/${name}`)
        if (!blob) continue
        const url = URL.createObjectURL(blob)
        urls.push(url)
        next[name] = url
      }
      if (!cancelled) setAttachmentUrls(next)
    }
    void load()
    return () => {
      cancelled = true
      for (const url of urls) URL.revokeObjectURL(url)
    }
  }, [fs, record])

  const fields = record
    ? Object.entries(record.meta).filter(([key, value]) => {
        if (HIDDEN_KEYS.has(key)) return false
        return value !== '' && value !== null && value !== undefined
      })
    : []

  return (
    <aside className="flex h-full min-h-0 w-full flex-col border-l border-zinc-200 bg-white">
      <div className="flex shrink-0 items-start justify-between gap-2 border-b border-zinc-200 px-3 py-2">
        <div className="min-w-0">
          <p className="font-mono text-sm font-semibold text-zinc-900">{locId}</p>
          <p className="truncate text-xs text-zinc-500">
            {record?.meta.bezeichnung || 'Kein r-base-Datensatz im Workspace'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {canEdit && onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="rounded-md border border-red-200 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50"
            >
              Aus Karte entfernen
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
            aria-label="Seitenpanel schließen"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex shrink-0 gap-1 border-b border-zinc-200 px-3 py-1.5">
        <button
          type="button"
          onClick={() => setTab('meta')}
          className={`rounded-md px-2 py-1 text-xs font-medium ${
            tab === 'meta' ? 'bg-teal-700 text-white' : 'text-zinc-600 hover:bg-zinc-100'
          }`}
        >
          meta.json
        </button>
        <button
          type="button"
          onClick={() => setTab('rbase')}
          disabled={!canEmbed}
          className={`rounded-md px-2 py-1 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-40 ${
            tab === 'rbase' ? 'bg-teal-700 text-white' : 'text-zinc-600 hover:bg-zinc-100'
          }`}
        >
          R-Base
        </button>
      </div>

      {tab === 'rbase' && fs.rootHandle ? (
        <RBaseEmbed
          key={locId}
          rootHandle={fs.rootHandle}
          locId={locId}
          onHostMutated={onHostMutated}
        />
      ) : (
        <div className="min-h-0 flex-1 overflow-auto p-3 text-sm">
          {!record && (
            <p className="text-zinc-600">
              Für <span className="font-mono">{locId}</span> liegt kein Ordner mit{' '}
              <span className="font-mono">meta.json</span> im Workspace.
            </p>
          )}
          {record && (
            <dl className="space-y-2">
              {fields.map(([key, value]) => (
                <div key={key}>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                    {key}
                  </dt>
                  <dd className="break-words text-zinc-900">{String(value)}</dd>
                </div>
              ))}
            </dl>
          )}
          {record && record.attachments.length > 0 && (
            <div className="mt-4">
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                Anhänge
              </p>
              <ul className="space-y-1">
                {record.attachments.map((name) => (
                  <li key={name}>
                    {attachmentUrls[name] ? (
                      <a
                        href={attachmentUrls[name]}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-teal-800 underline"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        {name}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="text-zinc-500">{name}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!canEmbed && (
            <p className="mt-4 text-xs text-zinc-500">
              Die R-Base-Einbettung braucht einen lokalen Ordnerzugriff. Im Beispielmodus werden die
              Stammdaten direkt aus meta.json angezeigt.
            </p>
          )}
        </div>
      )}
    </aside>
  )
}
