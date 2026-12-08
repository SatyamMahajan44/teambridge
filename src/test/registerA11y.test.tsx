// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { emptyDraft } from '../components/register/draft'
import { StepBasics, StepContact, StepHelp, StepLooking, StepSetup } from '../components/register/Steps'

afterEach(cleanup)

const accessibleName = (el: HTMLElement): string => {
  const labelledBy = el.getAttribute('aria-labelledby')
  const fromIds = labelledBy ? labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ') : ''
  return (el.getAttribute('aria-label') ?? fromIds ?? '').trim() || (el.textContent ?? '').trim() || (el.getAttribute('title') ?? '').trim()
}

describe('registration steps', () => {
  it.each([
    ['basics', StepBasics],
    ['setup', StepSetup],
    ['help', StepHelp],
    ['looking', StepLooking],
    ['contact', StepContact],
  ] as const)('gives every button on the %s step a name', (_name, Step) => {
    render(<MemoryRouter><Step draft={emptyDraft()} update={() => {}} errors={{}} /></MemoryRouter>)
    const unnamed = Array.from(document.querySelectorAll<HTMLElement>('button, [role="button"], [role="radio"], [role="checkbox"]')).filter((b) => accessibleName(b) === '')
    expect(unnamed.map((b) => b.outerHTML.slice(0, 160))).toEqual([])
  })

  it('keeps links out of the contact step checkboxes and tells students to ask their coach first', () => {
    render(<MemoryRouter><StepContact draft={emptyDraft()} update={() => {}} errors={{}} /></MemoryRouter>)
    for (const box of Array.from(document.querySelectorAll('input[type="checkbox"]'))) expect(box.closest('label')!.querySelector('a')).toBeNull()
    expect(document.body.textContent).toMatch(/ask them before you tick these boxes/i)
  })
})
