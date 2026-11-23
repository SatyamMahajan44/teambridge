import type { Attachment } from '../../types'
import { Icon } from '../ui/Icon'

export function AttachmentList({ items }: { readonly items: readonly Attachment[] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-2">
      {items.map((a) => (
        <li key={a.id} className="overflow-hidden rounded-lg border border-line bg-paper text-[12.5px]">
          {a.previewUrl ? <img src={a.previewUrl} alt={`Attachment: ${a.name}`} className="max-h-40 max-w-56 object-contain" /> : null}
          <p className="flex items-center gap-1.5 px-2 py-1"><Icon name="paperclip" className="size-3.5 text-muted" /><span className="max-w-44 truncate">{a.name}</span><span className="text-muted">{Math.max(1, Math.round(a.size / 1024))} KB{a.previewUrl ? '' : ' · preview not stored'}</span></p>
        </li>
      ))}
    </ul>
  )
}

