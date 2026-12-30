import { useCallback, useEffect, useRef, useState } from 'react'
import {
  RBASE_HOST_MUTATED_MESSAGE,
  RBASE_HOST_READY_MESSAGE,
  RBASE_HOST_ROOT_MESSAGE,
  RBASE_MIN_HOST_PROTOCOL_VERSION,
  buildRBaseEmbedUrl,
  parseRBaseHostMessage,
  rbaseEmbedOrigin,
} from '../lib/rbase-embed'

type RBaseEmbedProps = {
  rootHandle: FileSystemDirectoryHandle
  locId: string
  onHostMutated?: () => void
}

export function RBaseEmbed({ rootHandle, locId, onHostMutated }: RBaseEmbedProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const origin = rbaseEmbedOrigin()
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const onHostMutatedRef = useRef(onHostMutated)
  useEffect(() => {
    onHostMutatedRef.current = onHostMutated
  }, [onHostMutated])

  const sendRoot = useCallback(() => {
    iframeRef.current?.contentWindow?.postMessage(
      {
        type: RBASE_HOST_ROOT_MESSAGE,
        rootHandle,
        locId,
        hostProtocol: RBASE_MIN_HOST_PROTOCOL_VERSION,
      },
      origin,
    )
    setStatus('ready')
    setError(null)
  }, [rootHandle, locId, origin])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin) return
      const msg = parseRBaseHostMessage(event.data)
      if (!msg?.type) return
      if (msg.type === RBASE_HOST_READY_MESSAGE) {
        const protocol = typeof msg.hostProtocol === 'number' ? msg.hostProtocol : 0
        if (protocol < RBASE_MIN_HOST_PROTOCOL_VERSION) {
          setStatus('error')
          setError(`R-Base-Host-Protokoll zu alt (${protocol}).`)
          return
        }
        sendRoot()
        return
      }
      if (msg.type === RBASE_HOST_MUTATED_MESSAGE) {
        onHostMutatedRef.current?.()
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [origin, sendRoot])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {status === 'error' && error && (
        <p className="shrink-0 border-b border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      )}
      {status === 'loading' && !error && (
        <p className="shrink-0 border-b border-zinc-200 px-3 py-2 text-xs text-zinc-500">
          R-Base wird geladen…
        </p>
      )}
      <iframe
        ref={iframeRef}
        title={`R-Base ${locId}`}
        src={buildRBaseEmbedUrl(locId)}
        className="min-h-0 w-full flex-1 border-0 bg-white"
        allow="clipboard-read; clipboard-write"
      />
    </div>
  )
}
