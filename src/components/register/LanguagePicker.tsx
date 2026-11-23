import { useState } from 'react'
import { LANGUAGES } from '../../data/options'
import { Button } from '../ui/Button'
import { ChipGroup, toOptions } from '../ui/Chips'

const titleCase = (value: string) => value.trim().replace(/\s+/g, ' ').replace(/(^|[\s-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase())
const VALID = /^[\p{L}][\p{L}\s'’-]{1,39}$/u

/** Pick from common languages, or add any other language by name. */
export function LanguagePicker({ label, value, onChange, error }: { readonly label: string; readonly value: readonly string[]; readonly onChange: (next: string[]) => void; readonly error?: string }) {
  const [draft, setDraft] = useState('')
  const [problem, setProblem] = useState<string>()
  const options = [...new Set([...LANGUAGES, ...value])]

  const add = () => {
    const name = titleCase(draft)
    if (!VALID.test(name)) return setProblem('Enter a language name using letters only (2–40 characters).')
    setProblem(undefined)
    setDraft('')
    if (!value.some((v) => v.toLowerCase() === name.toLowerCase())) onChange([...value, name])
  }

  return (
    <div className="space-y-3">
      <ChipGroup label={label} options={toOptions(options)} value={[...value]} onChange={onChange} error={error} size="sm" />
      <div>
        <label htmlFor="add-language" className="mb-1 block text-[13px] font-medium text-ink-soft">Not listed? Add a language</label>
        <div className="flex gap-2">
          <input
            id="add-language"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              setProblem(undefined)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                add()
              }
            }}
            aria-invalid={Boolean(problem)}
            placeholder="e.g. Catalan"
            className="h-9 min-w-0 flex-1 rounded-lg border border-line-strong bg-card px-3 text-sm focus:border-ink focus:outline-none"
          />
          <Button variant="secondary" size="sm" className="h-9" onClick={add} disabled={!draft.trim()}>Add</Button>
        </div>
        {problem && <p className="mt-1 text-[13px] font-medium text-danger" role="alert">{problem}</p>}
      </div>
    </div>
  )
}
