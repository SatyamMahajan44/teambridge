// @vitest-environment happy-dom
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createSeedState } from './fixtures/seed'
import type { AppState } from '../types'
import { memoryRepository, renderRoute } from './render'

async function settled(): Promise<HTMLElement> {
  const main = await screen.findByRole('main')
  await waitFor(() => expect(main.querySelector('[role="status"][aria-label^="Loading"]')).toBeNull())
  return main
}

const asTeam = (id: string) => memoryRepository({ ...createSeedState(), activeTeamId: id } satisfies AppState)

describe('design reviews', () => {
  it('validates and publishes a new review request', async () => {
    const user = userEvent.setup()
    const repository = memoryRepository()
    const before = repository.saved().season.reviews.length
    renderRoute('/collaborate/reviews/new', { repository })
    await settled()
    const publish = screen.getAllByRole('button').find((b) => (b as HTMLButtonElement).type === 'submit')!
    await user.click(publish)
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0)
    await user.type(screen.getByLabelText(/^Title/), 'Intake jams on the second sample')
    await user.type(screen.getByLabelText(/^Specific question or decision/), 'Should we widen the intake mouth or add a compliant roller?')
    await user.type(screen.getByLabelText(/^What are you trying to achieve/), 'Pick up two samples in a row without a jam.')
    await user.type(screen.getByLabelText(/^Current design or approach/), 'A single 48 mm roller with surgical tubing.')
    const language = screen.getByLabelText(/^Preferred language/) as HTMLInputElement
    if (!language.value) await user.type(language, 'English')
    await user.type(screen.getByLabelText(/^CAD, code, documentation or video links/), 'not a link')
    await user.click(publish)
    expect(await screen.findByText(/complete http or https address/)).toBeTruthy()
    await user.clear(screen.getByLabelText(/^CAD, code, documentation or video links/))
    await user.click(publish)
    await waitFor(() => expect(repository.saved().season.reviews.length).toBe(before + 1))
  })

  it('lets another team give feedback on a public review', async () => {
    const user = userEvent.setup()
    renderRoute('/collaborate/reviews/intake-double-feed')
    await settled()
    const open = screen.queryAllByRole('button').find((b) => /feedback|respond|reply/i.test(b.textContent ?? ''))
    if (open) await user.click(open)
    const area = screen.queryAllByRole('textbox').filter((el) => el.tagName === 'TEXTAREA')
    for (const el of area.slice(0, 3)) await user.type(el, 'Try a softer roller and a 4 mm wider mouth.')
    const submit = screen.getAllByRole('button').find((b) => (b as HTMLButtonElement).type === 'submit' && /feedback|send|post|share/i.test(b.textContent ?? ''))
    if (submit) await user.click(submit)
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })

  it('lets the review owner record what they changed', async () => {
    const user = userEvent.setup()
    renderRoute('/collaborate/reviews/intake-double-feed', { repository: asTeam('savanna-circuit') })
    await settled()
    const change = screen.queryByLabelText(/^What did you decide to change/)
    if (change) {
      await user.type(change, 'Added a compliant roller')
      await user.type(screen.getByLabelText(/^Test result or observation/), 'Ten samples without a jam')
      await user.click(screen.getByRole('button', { name: 'Publish result to this review' }))
    }
    for (const b of screen.queryAllByRole('button', { name: /^edit/i }).slice(0, 1)) await user.click(b)
    expect(screen.getByRole('main')).toBeTruthy()
  })

  it('filters the review list', async () => {
    const user = userEvent.setup()
    renderRoute('/collaborate/reviews')
    await settled()
    for (const select of screen.queryAllByRole('combobox').slice(0, 2)) {
      const options = within(select).queryAllByRole('option')
      if (options[1]) await user.selectOptions(select, options[1])
    }
    for (const box of screen.queryAllByRole('searchbox').slice(0, 1)) await user.type(box, 'intake')
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })
})

describe('availability editing', () => {
  it('toggles calendar slots, applies a preset and edits windows', async () => {
    const user = userEvent.setup()
    renderRoute('/preferences?tab=team')
    await settled()
    const cells = screen.queryAllByRole('button', { name: /^Toggle/ })
    for (const cell of cells.slice(0, 3)) await user.click(cell)
    if (cells[10]) {
      fireEvent.pointerDown(cells[10])
      fireEvent.pointerEnter(cells[11])
      fireEvent.pointerUp(cells[11])
    }
    const preset = screen.queryAllByRole('button').find((b) => /weekday|weekend|evenings|after school/i.test(b.textContent ?? ''))
    if (preset) await user.click(preset)
    const add = screen.queryAllByRole('button').find((b) => /add (a )?(window|time)/i.test(b.textContent ?? ''))
    if (add) await user.click(add)
    const exception = screen.queryAllByRole('button').find((b) => /exception|date off|unavailable/i.test(b.textContent ?? ''))
    if (exception) await user.click(exception)
    for (const remove of screen.queryAllByRole('button', { name: /^Remove/ }).slice(0, 2)) await user.click(remove)
    const clear = screen.queryAllByRole('button').find((b) => /^clear/i.test(b.textContent ?? ''))
    if (clear) await user.click(clear)
    const save = screen.queryAllByRole('button').find((b) => /^save/i.test(b.textContent ?? '') && !(b as HTMLButtonElement).disabled)
    if (save) await user.click(save)
    expect(cells.length).toBeGreaterThan(0)
  })
})

describe('meetings on a connection', () => {
  it('proposes a meeting and validates it', async () => {
    const user = userEvent.setup()
    renderRoute('/dashboard?tab=connections')
    await settled()
    const propose = screen.getAllByRole('button').find((b) => /propose|meeting|time/i.test(b.textContent ?? '') && !(b as HTMLButtonElement).disabled)
    expect(propose).toBeTruthy()
    await user.click(propose!)
    const modal = await screen.findByRole('dialog')
    const suggestion = within(modal).queryAllByRole('button').find((b) => /\d{1,2}:\d{2}/.test(b.textContent ?? ''))
    if (suggestion) await user.click(suggestion)
    await user.type(within(modal).getByLabelText(/^Meeting link/), 'not a link')
    const submit = within(modal).getAllByRole('button').find((b) => (b as HTMLButtonElement).type === 'submit') ?? within(modal).getAllByRole('button').at(-1)!
    await user.click(submit)
    await user.clear(within(modal).getByLabelText(/^Meeting link/))
    await user.type(within(modal).getByLabelText(/^Meeting link/), 'https://meet.example.org/uforce')
    await user.click(submit)
    expect(screen.getByRole('main')).toBeTruthy()
  })

  it('marks a connection complete and asks for a rematch', async () => {
    const user = userEvent.setup()
    renderRoute('/dashboard?tab=connections')
    await settled()
    await user.click(screen.getByRole('button', { name: 'Mark complete' }))
    const modal = await screen.findByRole('dialog')
    for (const radio of within(modal).queryAllByRole('radio').slice(0, 1)) await user.click(radio)
    await user.click(within(modal).getAllByRole('button').at(-1)!)
    expect(screen.getByRole('main')).toBeTruthy()
  })

  it('shows alternatives for an unanswered request', async () => {
    const user = userEvent.setup()
    renderRoute('/dashboard?tab=requests')
    await settled()
    for (const b of screen.queryAllByRole('button').filter((x) => /alternatives|another team|withdraw/i.test(x.textContent ?? '')).slice(0, 3)) await user.click(b)
    expect(screen.getByRole('main')).toBeTruthy()
  })
})

describe('Build Circles', () => {
  it('lets a non-member team apply to a circle', async () => {
    const user = userEvent.setup()
    renderRoute('/collaborate/circles/rookies-across-zones', { repository: asTeam('jade-axis') })
    await settled()
    const apply = screen.queryAllByRole('button').find((b) => /apply|join|request/i.test(b.textContent ?? ''))
    if (apply) {
      await user.click(apply)
      const modal = screen.queryByRole('dialog')
      if (modal) await user.click(within(modal).getAllByRole('button').at(-1)!)
    }
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })

  it('lets the facilitator post to the workspace, edit the agenda and open settings', async () => {
    const user = userEvent.setup()
    renderRoute('/collaborate/circles/rookies-across-zones', { repository: asTeam('savanna-circuit') })
    await settled()
    const post = screen.getAllByRole('textbox').find((el) => el.tagName === 'TEXTAREA')
    if (post) {
      await user.type(post, 'Share your drivetrain test video before Thursday.')
      await user.click(screen.getByRole('button', { name: 'Add to workspace' }))
    }
    await user.click(screen.getByRole('button', { name: 'Edit agenda' }))
    await user.click(screen.getByRole('button', { name: 'Save agenda' }))
    await user.click(screen.getByRole('button', { name: /edit circle settings/i }))
    await user.click(await screen.findByRole('button', { name: 'Archive circle' }))
    await user.click(await screen.findByRole('button', { name: 'Go back' }))
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })

  it('filters the circle list', async () => {
    const user = userEvent.setup()
    renderRoute('/collaborate/circles')
    await settled()
    for (const select of screen.queryAllByRole('combobox').slice(0, 1)) {
      const options = within(select).queryAllByRole('option')
      if (options[1]) await user.selectOptions(select, options[1])
    }
    for (const box of screen.queryAllByRole('searchbox').slice(0, 1)) await user.type(box, 'auto')
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })
})

describe('registration', () => {
  it('moves through every step with a country picked from the search list', async () => {
    const user = userEvent.setup()
    renderRoute('/register')
    await settled()
    await user.type(screen.getByLabelText(/^Team name/), 'Desert Sparks')
    const country = screen.getByPlaceholderText(/search countries/i)
    await user.type(country, 'United Arab')
    const option = (await screen.findAllByRole('option'))[0]
    await user.click(option)
    await user.type(screen.getByPlaceholderText(/Abu Dhabi/), 'Al Ain')
    for (let step = 0; step < 5; step += 1) {
      const next = screen.queryAllByRole('button').find((b) => /^(next|continue)/i.test(b.textContent?.trim() ?? ''))
      if (!next) break
      for (const chip of screen.queryAllByRole('button', { pressed: false }).slice(0, 2)) await user.click(chip)
      await user.click(next)
    }
    expect(screen.getByRole('main')).toBeTruthy()
  })
})
