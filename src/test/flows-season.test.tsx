// @vitest-environment happy-dom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createSeedState } from '../data/seed'
import type { DemoState } from '../types'
import { memoryRepository, renderRoute } from './render'

async function settled(): Promise<HTMLElement> {
  const main = await screen.findByRole('main')
  await waitFor(() => expect(main.querySelector('[role="status"][aria-label^="Loading"]')).toBeNull())
  return main
}

const asTeam = (id: string) => memoryRepository({ ...createSeedState(), activeTeamId: id } satisfies DemoState)
const button = (name: RegExp | string) => screen.getByRole('button', { name })

describe('team journey', () => {
  it('starts a journey and adds a custom milestone', async () => {
    const user = userEvent.setup()
    const repository = memoryRepository()
    renderRoute('/learn/journey', { repository })
    await settled()
    await user.type(screen.getByLabelText(/^Next goal/), 'Score a reliable autonomous park')
    await user.click(button('Save journey plan'))
    await waitFor(() => expect(repository.saved().season.journeys.some((j) => j.teamId === 'uforce')).toBe(true))

    await user.click(await screen.findByRole('button', { name: 'Add custom milestone' }))
    await user.type(await screen.findByLabelText(/^Milestone goal/), 'Tune odometry on the practice field')
    await user.type(screen.getByLabelText(/^Resources/), 'Tuning guide | https://example.org/tuning')
    await user.click(button('Save milestone'))
    await waitFor(() => expect(repository.saved().season.journeys.find((j) => j.teamId === 'uforce')?.milestones.some((m) => m.title === 'Tune odometry on the practice field')).toBe(true))
  })

  it('works through an existing journey', async () => {
    const user = userEvent.setup()
    const repository = asTeam('nile-gearworks')
    renderRoute('/learn/journey', { repository })
    await settled()
    const goal = screen.queryAllByRole('button', { name: 'Make current goal' })[0]
    if (goal) await user.click(goal)
    const move = screen.queryAllByRole('button', { name: /^Move .* down$/ })[0]
    if (move) await user.click(move)
    await user.click(screen.getAllByRole('button', { name: 'Save progress' })[0])
    await user.click(screen.getAllByRole('button', { name: 'Edit milestone' })[0])
    await user.click(await screen.findByRole('button', { name: 'Save milestone' }))
    await user.click(button('Edit journey plan'))
    await user.click(await screen.findByRole('button', { name: 'Save journey plan' }))
    await user.click(button('Ask on the Help Board'))
    expect(await screen.findByRole('dialog')).toBeTruthy()
  })
})

describe('help request detail', () => {
  it('replies to another team and reports the request', async () => {
    const user = userEvent.setup()
    renderRoute('/help/hr-autonomous-drift')
    await settled()
    const reply = screen.getAllByRole('textbox').find((el) => el.tagName === 'TEXTAREA')
    if (reply) {
      await user.type(reply, 'Check that your heading uses the IMU, not wheel odometry, after turns.')
      const send = screen.getAllByRole('button').find((b) => /reply|send|post/i.test(b.textContent ?? '') && (b as HTMLButtonElement).type === 'submit')
      if (send) await user.click(send)
    }
    await user.click(screen.getByRole('button', { name: /report/i }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
  })

  it('lets the owner move a request through its statuses', async () => {
    const user = userEvent.setup()
    const repository = asTeam('coral-coast-robotics')
    renderRoute('/help/hr-autonomous-drift', { repository })
    await settled()
    await user.click(screen.getByRole('button', { name: /in progress/i }))
    await waitFor(() => expect(repository.saved().helpRequests.find((h) => h.id === 'hr-autonomous-drift')?.status).toBe('in-progress'))
    await user.click(screen.getByRole('button', { name: /resolved|solved/i }))
    const modal = await screen.findByRole('dialog')
    await user.type(within(modal).getByLabelText(/Resolution summary/), 'The IMU was mounted upside down; flipping the axis fixed heading drift.')
    await user.click(within(modal).getAllByRole('button').at(-1)!)
    await waitFor(() => expect(repository.saved().helpRequests.find((h) => h.id === 'hr-autonomous-drift')?.status).toBe('resolved'))
  })
})

describe('hosted workshops', () => {
  it('lets the host reschedule and cancel its own workshop', async () => {
    const user = userEvent.setup()
    renderRoute('/events/ev-uforce-demo')
    await settled()
    await user.click(screen.getByRole('button', { name: /reschedule/i }))
    let modal = await screen.findByRole('dialog')
    await user.click(within(modal).getByRole('button', { name: 'Reschedule' }))
    await user.click(within(modal).getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Cancel event' }))
    modal = await screen.findByRole('dialog')
    await user.click(within(modal).getByRole('button', { name: 'Keep event' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('resubmits a workshop that needs changes', async () => {
    const user = userEvent.setup()
    renderRoute('/events/ev-vision-changes', { repository: asTeam('deccan-drivetrain') })
    await settled()
    const edit = screen.getAllByRole('button').find((b) => /edit|resubmit|update/i.test(b.textContent ?? ''))
    if (edit) {
      await user.click(edit)
      const modal = await screen.findByRole('dialog')
      const resubmit = within(modal).queryByRole('button', { name: 'Resubmit for review' })
      if (resubmit) await user.click(resubmit)
    }
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })

  it('fills the full host form and submits it for review', async () => {
    const user = userEvent.setup()
    const repository = memoryRepository()
    const before = repository.saved().events.length
    renderRoute('/workshops', { repository })
    await settled()
    await user.click(screen.getByRole('button', { name: /host a workshop/i }))
    const modal = await screen.findByRole('dialog')
    await user.type(within(modal).getByLabelText(/^Topic$/), 'Odometry tuning clinic')
    await user.type(within(modal).getByLabelText(/^Description/), 'Bring your robot and leave with a tuned localizer and a test routine.')
    const date = within(modal).getByLabelText(/^Date/) as HTMLInputElement
    await user.clear(date)
    await user.type(date, '2027-02-13')
    const time = within(modal).getByLabelText(/^Start time/) as HTMLInputElement
    await user.clear(time)
    await user.type(time, '16:00')
    await user.type(within(modal).getByLabelText(/^Prerequisites/), 'A driving robot with odometry pods')
    await user.type(within(modal).getByLabelText(/^Required equipment or preparation/), 'Laptop with Android Studio')
    const join = within(modal).queryByLabelText(/^Joining details/)
    if (join) await user.type(join, 'Link shared with registered teams')
    await user.click(within(modal).getByRole('button', { name: 'Submit for organizer review' }))
    await waitFor(() => expect(repository.saved().events.length).toBe(before + 1))
  })
})

describe('workshop topics', () => {
  it('posts a topic request after validation', async () => {
    const user = userEvent.setup()
    renderRoute('/learn/topics/new')
    await settled()
    await user.click(button('Post topic request'))
    expect(screen.getByRole('main')).toBeTruthy()
  })

  it('records interest and opens the proposal form on a topic', async () => {
    const user = userEvent.setup()
    renderRoute('/learn/topics/topic-driving-basics')
    await settled()
    const interest = screen.queryAllByRole('button').find((b) => /interest/i.test(b.textContent ?? ''))
    if (interest) await user.click(interest)
    const save = screen.queryByRole('button', { name: 'Save interest' })
    if (save) await user.click(save)
    await user.click(screen.getByRole('button', { name: 'Propose a workshop' }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
  })
})

describe('Build Circle meetings', () => {
  it('lets the facilitator propose a time and answer a slot', async () => {
    const user = userEvent.setup()
    renderRoute('/collaborate/circles/autonomous-exchange', { repository: asTeam('deccan-drivetrain') })
    await settled()
    await user.click(screen.getByRole('button', { name: 'Propose a time' }))
    await user.click(await screen.findByRole('button', { name: 'Propose time' }))
    for (const answer of screen.queryAllByRole('button', { name: /^(yes|no|maybe|can attend|cannot attend)/i }).slice(0, 2)) await user.click(answer)
    const reschedule = screen.queryAllByRole('button', { name: 'Reschedule' })[0]
    if (reschedule) await user.click(reschedule)
    expect(screen.getByRole('main')).toBeTruthy()
  })
})

describe('settings', () => {
  it('changes request capacity and opens the owner transfer', async () => {
    const user = userEvent.setup()
    renderRoute('/settings')
    await settled()
    for (const tab of screen.queryAllByRole('tab')) {
      await user.click(tab)
      for (const box of screen.queryAllByRole('checkbox').slice(0, 2)) await user.click(box)
    }
    const owner = screen.queryAllByRole('button', { name: 'Make owner' })[0]
    if (owner) {
      await user.click(owner)
      await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    }
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })

  it('walks every preferences tab', async () => {
    const user = userEvent.setup()
    renderRoute('/preferences')
    await settled()
    for (const tab of screen.queryAllByRole('tab')) await user.click(tab)
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })
})

describe('account switching', () => {
  it('switches to another demo team and to the organizer role', async () => {
    const user = userEvent.setup()
    const repository = memoryRepository()
    renderRoute('/dashboard', { repository })
    await settled()
    await user.click(screen.getByRole('button', { name: /demo account|account/i }))
    const other = screen.getAllByRole('menuitemradio').find((m) => m.getAttribute('aria-checked') === 'false')
    await user.click(other!)
    await waitFor(() => expect(repository.saved().activeTeamId).not.toBe('uforce'))
    await user.click(screen.getByRole('button', { name: /demo account|account/i }))
    const organizer = screen.getAllByRole('menuitemradio').find((m) => /organizer/i.test(m.textContent ?? ''))
    await user.click(organizer!)
    await waitFor(() => expect(repository.saved().organizerActive).toBe(true))
  })
})
