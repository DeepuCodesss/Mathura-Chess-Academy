import { useEffect, useRef, useState } from 'react'

export function CopyControl({ value, label, kind, className = 'inline-flex min-h-11 items-center font-semibold underline underline-offset-4' }: { value: string; label: string; kind: string; className?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle')
  const fallback = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (state === 'manual') {
      fallback.current?.focus()
      fallback.current?.select()
    }
  }, [state])
  return <div className="min-w-0">
    <button type="button" className={className} onClick={async () => {
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
        await navigator.clipboard.writeText(value)
        setState('copied')
      } catch {
        setState('manual')
      }
    }}>{label}</button>
    <span role="status" aria-live="polite" className={state === 'idle' ? 'sr-only' : 'mt-1 block text-sm'}>
      {state === 'copied' ? `${kind} copied.` : state === 'manual' ? `The ${kind.toLowerCase()} is selected below. Copy it from that field.` : ''}
    </span>
    {state === 'manual' && <textarea ref={fallback} aria-label={`${kind} to copy`} readOnly value={value} rows={Math.min(4, Math.max(1, value.split('\n').length))} className="mt-2 w-full min-w-0 rounded border border-rule bg-paper p-3 text-base text-ink" />}
  </div>
}
