import { useId, useState } from 'react'
import { logoFromFile } from '../../lib/images'
import { Button } from '../ui/Button'

/** Optional team logo for the letter, shrunk in the browser before it is saved. */
export function LogoField({ label, value, onChange, removable = true }: { readonly label: string; readonly value?: string; readonly onChange: (dataUrl: string | undefined) => void; readonly removable?: boolean }) {
  const id = useId()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="flex items-baseline gap-2 text-sm font-medium text-ink">{label}<span className="text-xs font-normal text-muted">Optional</span></label>
      <div className="flex flex-wrap items-center gap-3">
        {value && <img src={value} alt="" className="size-12 rounded-lg border border-line object-contain" />}
        <input id={id} type="file" accept="image/png,image/jpeg,image/webp" disabled={busy}
          className="max-w-full text-sm text-muted file:mr-3 file:rounded-lg file:border file:border-line-strong file:bg-card file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-ink hover:file:bg-sand"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            setBusy(true)
            const result = await logoFromFile(file)
            setBusy(false)
            if (result.ok) {
              setError(undefined)
              onChange(result.value)
            } else setError(result.error)
          }} />
        {value && removable && <Button type="button" size="sm" variant="ghost" onClick={() => onChange(undefined)}>Remove</Button>}
      </div>
      <p className="text-[13px] text-muted">{busy ? 'Preparing image…' : 'PNG, JPEG or WebP. Printed at the top of the letter.'}</p>
      {error && <p className="text-[13px] font-medium text-danger">{error}</p>}
    </div>
  )
}
