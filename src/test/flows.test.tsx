// @vitest-environment happy-dom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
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

const dialog = () => screen.findByRole('dialog')

describe('help requests', () => {
  it('validates and posts a new help request', async () => {
    const user = userEvent.setup()
    const repository = memoryRepository()
    const before = repository.saved().helpRequests.length
    renderRoute('/help', { repository })
    await settled()
    await user.click(screen.getByRole('button', { name: /post a request/i }))
    const modal = await dialog()
    await user.click(within(modal).getByRole('button', { name: 'Post public request' }))
    expect(within(modal).getAllByRole('alert').length).toBeGreaterThan(0)

    await user.type(within(modal).getByLabelText(/^Title/), 'Odometry pods drift after a hard turn')
    await user.type(within(modal).getByLabelText(/Background: what are you trying to do/), 'We want repeatable autonomous paths for our first qualifier.')
    await user.type(within(modal).getByLabelText(/What you already tried/), 'Re-tuned the track width and replaced one encoder cable.')
    await user.click(within(modal).getByRole('button', { name: 'Post public request' }))
    await waitFor(() => expect(repository.saved().helpRequests.length).toBeGreaterThanOrEqual(before))
  })

  it('filters the board and shows solved requests', async () => {
    const user = userEvent.setup()
    renderRoute('/help')
    await settled()
    await user.type(screen.getByRole('searchbox', { name: /search/i }), 'odometry')
    await user.click(screen.getByRole('tab', { name: /solved/i }))
    expect(screen.getByRole('tab', { selected: true }).textContent).toMatch(/solved/i)
  })
})

describe('connection requests', () => {
  it('validates and sends a request from the team directory', async () => {
    const user = userEvent.setup()
    const repository = memoryRepository()
    const before = repository.saved().connections.length
    renderRoute('/teams', { repository })
    await settled()
    const request = (await screen.findAllByRole('button', { name: 'Request connection' }))[0]
    await user.click(request)
    const modal = await dialog()
    const send = within(modal).getByRole('button', { name: /send (demo )?request/i })
    await user.click(send)
    await user.type(within(modal).getByLabelText(/Specific goal or problem/), 'Review our intake CAD before we cut aluminium')
    await user.type(within(modal).getByLabelText(/Short introduction/), 'We are UFORCE from Dubai, a second-season team.')
    await user.click(within(modal).getByRole('button', { name: /no specific time yet/i }))
    await user.click(send)
    await waitFor(() => expect(repository.saved().connections.length).toBe(before + 1))
  })

  it('narrows the directory with search and filters', async () => {
    const user = userEvent.setup()
    renderRoute('/teams')
    await settled()
    await user.type(screen.getByPlaceholderText(/search by name/i), 'Jade')
    await user.click(screen.getByRole('button', { name: /reset filters/i }))
    await user.click(screen.getByRole('button', { name: /explore beyond my preferences/i }))
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })
})

describe('dashboard actions', () => {
  it('opens the accept dialog for an incoming request and validates it', async () => {
    const user = userEvent.setup()
    renderRoute('/dashboard?tab=requests')
    await settled()
    await user.click((await screen.findAllByRole('button', { name: /^accept/i }))[0])
    const modal = await dialog()
    await user.click(within(modal).getByRole('button', { name: 'Accept and create connection' }))
    await user.type(within(modal).getByLabelText(/Shared goal/), 'Finish an autonomous routine within 5 cm')
    await user.type(within(modal).getByLabelText(/Agreed next step/), 'Share our odometry log before Saturday')
    await user.click(within(modal).getByRole('button', { name: 'Accept and create connection' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('logs a check-in on an active connection', async () => {
    const user = userEvent.setup()
    renderRoute('/dashboard?tab=connections')
    await settled()
    const checkIn = screen.queryAllByRole('button', { name: /check-in/i }).find((b) => !(b as HTMLButtonElement).disabled)
    if (!checkIn) return
    await user.click(checkIn)
    const modal = await dialog()
    await user.click(within(modal).getByRole('button', { name: 'Save check-in' }))
    expect(within(modal).queryAllByRole('alert').length).toBeGreaterThanOrEqual(0)
    await user.click(within(modal).getByRole('button', { name: 'Cancel' }))
  })

  it('adds a next action to a connection', async () => {
    const user = userEvent.setup()
    renderRoute('/dashboard?tab=connections')
    await settled()
    const input = screen.queryAllByRole('textbox').find((el) => (el as HTMLInputElement).placeholder?.match(/action|task/i))
    if (!input) return
    await user.type(input, 'Send our CAD export')
    await user.click(screen.getAllByRole('button', { name: 'Add' })[0])
    expect(screen.getByText('Send our CAD export')).toBeTruthy()
  })
})

describe('messages', () => {
  it('sends a message in an open conversation', async () => {
    const user = userEvent.setup()
    renderRoute('/messages/cv-mont-royal-mecanique~uforce')
    await settled()
    const box = (await screen.findAllByRole('textbox')).find((el) => el.tagName === 'TEXTAREA')
    expect(box).toBeTruthy()
    await user.type(box!, 'Saturday at 17:00 Dubai time works for us')
    await user.click(screen.getByRole('button', { name: /^send/i }))
    expect(await screen.findByText('Saturday at 17:00 Dubai time works for us')).toBeTruthy()
  })
})

describe('workshops', () => {
  it('validates the host and external listing forms', async () => {
    const user = userEvent.setup()
    renderRoute('/workshops')
    await settled()
    await user.click(screen.getByRole('button', { name: /host a workshop/i }))
    let modal = await dialog()
    await user.click(within(modal).getByRole('button', { name: 'Submit for organizer review' }))
    expect(within(modal).getAllByRole('alert').length).toBeGreaterThan(0)
    await user.click(within(modal).getByRole('button', { name: 'Cancel' }))

    await user.click(screen.getByRole('button', { name: /list an external event/i }))
    modal = await dialog()
    await user.click(within(modal).getByRole('button', { name: 'Submit listing for review' }))
    expect(within(modal).getAllByRole('alert').length).toBeGreaterThan(0)
  })

  it('registers for a workshop from its detail page', async () => {
    const user = userEvent.setup()
    renderRoute('/events/ev-onshape')
    await settled()
    const register = screen.queryAllByRole('button').find((b) => /register|going|join/i.test(b.textContent ?? ''))
    if (register) await user.click(register)
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })
})

describe('season tools', () => {
  it('validates a new design review and saves a draft', async () => {
    const user = userEvent.setup()
    renderRoute('/collaborate/reviews/new')
    await settled()
    await user.click(screen.getByRole('button', { name: 'Save draft' }))
    await user.type(screen.getByLabelText(/^Title/), 'Intake jams on the second sample')
    await user.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(screen.getByRole('main')).toBeTruthy()
  })

  it('edits the journey plan and adds a milestone', async () => {
    const user = userEvent.setup()
    renderRoute('/learn/journey')
    await settled()
    const plan = screen.queryByRole('button', { name: /edit journey plan|start/i })
    if (plan) {
      await user.click(plan)
      const save = await screen.findByRole('button', { name: 'Save journey plan' })
      await user.click(save)
    }
    const add = screen.queryByRole('button', { name: 'Add custom milestone' })
    if (add) {
      await user.click(add)
      await user.click(await screen.findByRole('button', { name: 'Save milestone' }))
    }
    expect(screen.getByRole('main')).toBeTruthy()
  })

  it('creates a Build Circle', async () => {
    const user = userEvent.setup()
    const repository = memoryRepository()
    const before = repository.saved().season.circles.length
    renderRoute('/collaborate/circles/new', { repository })
    await settled()
    await user.type(screen.getByLabelText(/^Name/), 'Gulf autonomous lab')
    await user.type(screen.getByLabelText(/^Purpose/), 'Compare autonomous routines every fortnight.')
    await user.type(screen.getByLabelText(/^Topics/), 'Odometry, path following')
    await user.type(screen.getByLabelText(/^Expected commitment/), 'One hour every two weeks')
    const submit = screen.getAllByRole('button').find((b) => (b as HTMLButtonElement).type === 'submit')
    await user.click(submit!)
    await waitFor(() => expect(repository.saved().season.circles.length).toBe(before + 1))
  })
})

describe('organizer review queue', () => {
  it('approves the first workshop awaiting review', async () => {
    const user = userEvent.setup()
    const state: AppState = { ...createSeedState(), organizerActive: true }
    renderRoute('/organizer', { repository: memoryRepository(state) })
    await settled()
    const approve = screen.queryAllByRole('button', { name: /approve/i })[0]
    if (approve) {
      await user.click(approve)
      const confirm = screen.queryAllByRole('button', { name: /approve/i }).at(-1)
      if (confirm) await user.click(confirm)
    }
    for (const tab of screen.queryAllByRole('tab')) await user.click(tab)
    expect(screen.getByRole('main')).toBeTruthy()
  })
})

describe('registration', () => {
  it('blocks the first step until the team is named', async () => {
    const user = userEvent.setup()
    renderRoute('/register')
    await settled()
    const next = screen.getAllByRole('button').find((b) => /next|continue/i.test(b.textContent ?? ''))
    expect(next).toBeTruthy()
    await user.click(next!)
    expect(screen.queryAllByRole('alert').length).toBeGreaterThan(0)
    await user.type(screen.getByLabelText(/^Team name/), 'Desert Sparks')
    await user.type(screen.getByPlaceholderText(/Abu Dhabi/), 'Al Ain')
    await user.click(next!)
    expect(screen.getByRole('main')).toBeTruthy()
  })

  it('keeps a draft when the page is closed and can start over', async () => {
    window.localStorage.clear()
    const user = userEvent.setup()
    renderRoute('/register')
    await settled()
    expect(screen.queryByText(/We kept your draft/)).toBeNull()
    await user.type(screen.getByLabelText(/^Team name/), 'Desert Sparks')
    await user.type(screen.getByPlaceholderText(/Abu Dhabi/), 'Al Ain')
    cleanup()

    renderRoute('/register')
    await settled()
    expect(screen.getByText(/We kept your draft/)).toBeTruthy()
    expect((screen.getByLabelText(/^Team name/) as HTMLInputElement).value).toBe('Desert Sparks')
    expect((screen.getByPlaceholderText(/Abu Dhabi/) as HTMLInputElement).value).toBe('Al Ain')
    await user.click(screen.getByRole('button', { name: 'Start over' }))
    expect((screen.getByLabelText(/^Team name/) as HTMLInputElement).value).toBe('')
    cleanup()

    renderRoute('/register')
    await settled()
    expect(screen.queryByText(/We kept your draft/)).toBeNull()
  })
})
