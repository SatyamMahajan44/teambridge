import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTeam, createTestDb } from './testDb'
import type { TestDb } from './testDb'

/**
 * The Parts Bank and acknowledgement letters (supabase/migrations/20261210000000_community.sql), run
 * against real Postgres with row-level security. Dana coaches "donor" and Rana coaches "rookies", both
 * in the UAE; Nina's team "abroad" is in another country; Paula's team "pending" is not verified yet;
 * Mo is a moderator (a Parts Bank coordinator). Mia is a mentor (not a coach) on "rookies".
 */
let db: TestDb
let dana: string, rana: string, nina: string, paula: string, mo: string, mia: string, sam: string

const rejects = async (p: Promise<unknown>, message?: RegExp): Promise<void> => {
  if (message) await expect(p).rejects.toThrow(message)
  else await expect(p).rejects.toThrow()
}
const one = async <T = unknown>(user: string | null, sql: string, params: unknown[] = []): Promise<T> => Object.values((await db.as(user, sql, params))[0] ?? {})[0] as T
const ids = (rows: Record<string, unknown>[], key = 'id'): unknown[] => rows.map((r) => r[key]).sort()
const today = (): string => new Date().toISOString().slice(0, 10)
const LONG = 'We received guidance on drivetrain design, autonomous routines and engineering portfolio structure over six sessions.'
const SIGNATURE = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8U'

const statement = (user: string, team: string) => db.as(user, `select public.parts_save_statement($1, 'very-limited', 'Our school covers the registration fee only; we share one kit between two teams.')`, [team])
const offer = (user: string, team: string, quantity = 4, forNeed: string | null = null) =>
  one<string>(user, `select public.parts_save_offer($1, 'REV Core Hex Motor', 'motors', 'used', $2, 'Tested last season', 'either', $3)`, [team, quantity, forNeed])
const request = (user: string, offerId: string, team: string, quantity = 2) =>
  one<string>(user, `select public.parts_request($1, $2, $3, 'For our intake and lift this season.')`, [offerId, team, quantity])

beforeAll(async () => {
  db = await createTestDb()
  dana = await db.user('dana')
  rana = await db.user('rana')
  nina = await db.user('nina')
  paula = await db.user('paula')
  mo = await db.user('mo')
  mia = await db.user('mia', 'mentor')
  sam = await db.user('sam')
  await db.admin('insert into public.moderators (user_id) values ($1)', [mo])
  await createTeam(db, dana, 'donor')
  await createTeam(db, rana, 'rookies')
  await createTeam(db, nina, 'abroad')
  await db.admin(`update public.teams set country = 'IN', city = 'Pune' where id = 'abroad'`)
  await createTeam(db, paula, 'pending', false)
  await createTeam(db, sam, 'spare')
  await db.admin(`insert into public.team_members (team_id, user_id, role) values ('rookies', $1, 'mentor')`, [mia])
}, 60_000)

afterAll(async () => { await db.close() })

describe('anonymous visitors', () => {
  it('cannot read any community table or change anything', async () => {
    for (const table of ['parts_bank_regions', 'parts_offers', 'parts_needs', 'parts_requests', 'parts_need_statements', 'ack_letters']) {
      await rejects(db.as(null, `select * from public.${table}`))
    }
    await rejects(db.as(null, `select public.parts_save_statement('donor', 'none', 'Twenty characters or more here')`))
  })
})

describe('Parts Bank', () => {
  let offerId: string
  let requestId: string

  it('is read-only to clients: every change goes through the functions', async () => {
    await rejects(db.as(dana, `insert into public.parts_offers (team_id, country, name, category, condition, quantity, available, handover, area) values ('donor', 'AE', 'Motor', 'motors', 'new', 1, 1, 'pickup', 'Dubai')`))
    await rejects(db.as(dana, `update public.parts_bank_regions set name = 'x'`))
    expect(ids(await db.as(dana, 'select country as id from public.parts_bank_regions'))).toEqual(['AE'])
  })

  it('is open only to verified teams in a participating country', async () => {
    await rejects(offer(nina, 'abroad'), /participating countries/)
    await rejects(offer(paula, 'pending'), /participating countries/)
    await rejects(offer(dana, 'rookies'), /participating countries/)
    offerId = await offer(dana, 'donor')
    expect(await db.admin('select available, area, country from public.parts_offers where id = $1', [offerId])).toEqual([{ available: 4, area: 'Dubai', country: 'AE' }])
  })

  it('shows listed parts to UAE teams only', async () => {
    expect(ids(await db.as(rana, 'select id from public.parts_offers'))).toEqual([offerId])
    expect(await db.as(nina, 'select id from public.parts_offers')).toEqual([])
    expect(await db.as(paula, 'select id from public.parts_offers')).toEqual([])
  })

  it('asks a team to describe its situation first, and keeps that private from every other team', async () => {
    await rejects(request(rana, offerId, 'rookies'), /situation first/)
    await statement(rana, 'rookies')
    expect(await db.as(rana, 'select funding from public.parts_need_statements')).toEqual([{ funding: 'very-limited' }])
    expect(await db.as(mia, 'select funding from public.parts_need_statements')).toEqual([{ funding: 'very-limited' }])
    expect(await db.as(dana, 'select * from public.parts_need_statements')).toEqual([])
    expect(await db.as(sam, 'select * from public.parts_need_statements')).toEqual([])
    expect(ids(await db.as(mo, 'select team_id from public.parts_need_statements'), 'team_id')).toEqual(['rookies'])
  })

  it('refuses requests for your own parts, too many parts, or on behalf of another team', async () => {
    await statement(dana, 'donor')
    await rejects(request(dana, offerId, 'donor'), /own parts/)
    await rejects(request(rana, offerId, 'rookies', 9), /Only 4 available/)
    await rejects(request(sam, offerId, 'rookies'), /participating countries/)
  })

  it('hides a request from the donor until a coordinator approves it', async () => {
    requestId = await request(rana, offerId, 'rookies', 3)
    await rejects(request(rana, offerId, 'rookies', 1))
    expect(await db.as(dana, 'select * from public.parts_requests')).toEqual([])
    expect(ids(await db.as(rana, 'select id from public.parts_requests'))).toEqual([requestId])
    await rejects(db.as(rana, `select public.parts_decide($1, 'approve')`, [requestId]), /coordinators/)
    await rejects(db.as(dana, `select public.parts_decide($1, 'approve')`, [requestId]), /coordinators/)
    // A coordinator on either team must leave the decision to another coordinator.
    await db.admin(`insert into public.team_members (team_id, user_id, role) values ('rookies', $1, 'mentor')`, [mo])
    await rejects(db.as(mo, `select public.parts_decide($1, 'approve')`, [requestId]), /Another coordinator/)
    await db.admin(`delete from public.team_members where team_id = 'rookies' and user_id = $1`, [mo])
  })

  it('lets a coordinator approve part of a request, reserving the parts and opening a conversation', async () => {
    await rejects(db.as(mo, `select public.parts_decide($1, 'approve', 5)`, [requestId]), /between 1 and 3/)
    await db.as(mo, `select public.parts_decide($1, 'approve', 2, 'Two now; more later if others do not need them.')`, [requestId])
    expect(await db.admin('select available from public.parts_offers where id = $1', [offerId])).toEqual([{ available: 2 }])
    // The donor learns who receives the parts and how many, never the purpose or the coordinator's note.
    expect(await db.as(dana, 'select * from public.parts_requests')).toEqual([])
    const [handover] = await db.as(dana, 'select * from public.parts_handovers')
    expect(handover).toMatchObject({ id: requestId, team_id: 'rookies', status: 'approved', quantity: 2 })
    expect(handover).not.toHaveProperty('purpose')
    expect(handover).not.toHaveProperty('coordinator_note')
    expect(await db.as(sam, 'select * from public.parts_handovers')).toEqual([])
    expect(await db.as(dana, 'select * from public.parts_need_statements where team_id = \'rookies\'')).toEqual([])
    const conversation = await db.as(dana, `select status from public.conversations where id = 'cv-donor~rookies'`)
    expect(conversation).toEqual([{ status: 'active' }])
    const lines = await db.as(rana, `select body from public.messages where conversation_id = 'cv-donor~rookies' and kind = 'system'`)
    expect(String(lines[0].body)).toMatch(/approved 2 × REV Core Hex Motor/)
    await rejects(db.as(mo, `select public.parts_decide($1, 'approve')`, [requestId]), /already been decided/)
  })

  it('cannot lower the quantity below what has been allocated', async () => {
    await rejects(db.as(dana, `select public.parts_save_offer('donor', 'REV Core Hex Motor', 'motors', 'used', 1, '', 'either', null, $1)`, [offerId]), /already allocated 2/)
    await db.as(dana, `select public.parts_save_offer('donor', 'REV Core Hex Motors', 'motors', 'used', 3, '', 'pickup', null, $1)`, [offerId])
    expect(await db.admin('select available, quantity from public.parts_offers where id = $1', [offerId])).toEqual([{ available: 1, quantity: 3 }])
  })

  it('lets only the receiving team confirm the parts arrived', async () => {
    await rejects(db.as(dana, 'select public.parts_confirm_received($1)', [requestId]))
    await db.as(mia, 'select public.parts_confirm_received($1)', [requestId])
    expect(await db.admin('select status from public.parts_requests where id = $1', [requestId])).toEqual([{ status: 'received' }])
  })

  it('requires a note to decline, and returns parts when an approved handover is cancelled', async () => {
    const second = await request(sam, offerId, 'spare', 1).catch(async () => { await statement(sam, 'spare'); return request(sam, offerId, 'spare', 1) })
    await rejects(db.as(mo, `select public.parts_decide($1, 'decline')`, [second]), /short note/)
    await db.as(mo, `select public.parts_decide($1, 'approve')`, [second])
    expect(await db.admin('select available from public.parts_offers where id = $1', [offerId])).toEqual([{ available: 0 }])
    await db.as(mo, `select public.parts_decide($1, 'cancel', null, 'The donor team is away until January.')`, [second])
    expect(await db.admin('select available from public.parts_offers where id = $1', [offerId])).toEqual([{ available: 1 }])
  })

  it('lets a team post a need, and a donor answer it with parts only that team can request', async () => {
    const need = await one<string>(rana, `select public.parts_save_need('rookies', 'Mecanum wheels', 'drivetrain', 4, 'Our only drivetrain uses broken omni wheels.')`)
    expect(ids(await db.as(dana, 'select id from public.parts_needs'))).toEqual([need])
    expect(await db.as(nina, 'select id from public.parts_needs')).toEqual([])
    const directed = await offer(dana, 'donor', 4, need)
    await rejects(request(sam, directed, 'spare'), /offered to another team/)
    const r = await request(rana, directed, 'rookies', 4)
    expect(await db.admin('select need_id from public.parts_requests where id = $1', [r])).toEqual([{ need_id: need }])
    await db.as(rana, 'select public.parts_close_need($1, true)', [need])
    expect(await db.as(sam, 'select id from public.parts_needs')).toEqual([])
    expect(ids(await db.as(dana, 'select id from public.parts_needs'))).toEqual([need])
    // Once the need is closed, what is left of the directed parts is open to any team.
    await db.as(mo, `select public.parts_decide($1, 'decline', null, 'Testing')`, [r])
    expect(await request(sam, directed, 'spare', 1)).toMatch(/^pr-/)
  })

  it('withdrawing parts declines requests still waiting', async () => {
    const extra = await offer(dana, 'donor', 2)
    const waiting = await request(sam, extra, 'spare', 1)
    await rejects(db.as(rana, 'select public.parts_withdraw_offer($1)', [extra]))
    await db.as(dana, 'select public.parts_withdraw_offer($1)', [extra])
    expect(await db.admin('select status from public.parts_requests where id = $1', [waiting])).toEqual([{ status: 'declined' }])
    expect(await db.as(rana, 'select id from public.parts_offers where id = $1', [extra])).toEqual([])
  })
})

describe('acknowledgement letters', () => {
  let partsRequest: string
  let letter: string
  const ask = (user: string, requester: string, recipient: string, kind: string, sourceKind: string | null, sourceId: string | null, body = LONG) =>
    one<string>(user, `select public.letter_request($1, $2, $3, 'Acknowledgement of support', $4, $5::date, $6::date, $7, $8, 'Thank you for working with us.')`,
      [requester, recipient, kind, body, today(), today(), sourceKind, sourceId])

  beforeAll(async () => {
    partsRequest = String((await db.admin(`select id from public.parts_requests where status = 'received' limit 1`))[0].id)
  })

  it('needs a real record that shows the asking team helped the other team', async () => {
    await rejects(ask(dana, 'donor', 'rookies', 'mentorship', null, null), /Choose the TeamBridge activity/)
    await rejects(ask(dana, 'donor', 'rookies', 'parts', 'connection', 'nope'), /does not show your team helping/)
    await rejects(ask(rana, 'rookies', 'donor', 'parts', 'parts', partsRequest), /does not show your team helping/)
    await rejects(ask(sam, 'donor', 'rookies', 'parts', 'parts', partsRequest), /verified team/)
    await rejects(ask(dana, 'donor', 'pending', 'outreach', null, null), /another verified team/)
    letter = await ask(dana, 'donor', 'rookies', 'parts', 'parts', partsRequest)
    await rejects(ask(dana, 'donor', 'rookies', 'parts', 'parts', partsRequest))
    expect(await db.as(sam, 'select id from public.ack_letters')).toEqual([])
    expect(ids(await db.as(mia, 'select id from public.ack_letters'))).toEqual([letter])
  })

  it('lets outreach letters cite no record', async () => {
    const outreach = await ask(dana, 'donor', 'spare', 'outreach', null, null)
    await db.as(dana, 'select public.letter_withdraw($1)', [outreach])
    expect(await db.admin('select status from public.ack_letters where id = $1', [outreach])).toEqual([{ status: 'withdrawn' }])
  })

  it('makes the wording the receiving team’s once it edits it', async () => {
    await db.as(dana, `select public.letter_edit($1, 'Acknowledgement of parts', $2, current_date, current_date)`, [letter, `${LONG} [[Describe the difference]]`])
    await db.as(mia, `select public.letter_edit($1, 'Acknowledgement of parts donation', $2, current_date, current_date)`, [letter, `${LONG} [[Describe the difference]]`])
    await rejects(db.as(dana, `select public.letter_edit($1, 'Changed by donor', $2, current_date, current_date)`, [letter, LONG]), /receiving team has edited/)
    await rejects(db.as(sam, `select public.letter_edit($1, 'Forged title here', $2, current_date, current_date)`, [letter, LONG]))
  })

  it('is signed only by an owner or coach of the receiving team, with no placeholders left', async () => {
    await rejects(db.as(mia, `select public.letter_sign($1, 'Mia Mentor', 'Mentor', $2, (select updated_at from public.ack_letters where id = $1))`, [letter, SIGNATURE]), /owner or coach/)
    await rejects(db.as(dana, `select public.letter_sign($1, 'Dana', 'Coach', $2, now())`, [letter, SIGNATURE]), /owner or coach/)
    await rejects(db.as(rana, `select public.letter_sign($1, 'Rana Coach', 'Head coach', $2, (select updated_at from public.ack_letters where id = $1))`, [letter, SIGNATURE]), /placeholder/)
    await db.as(mia, `select public.letter_edit($1, 'Acknowledgement of parts donation', $2, current_date, current_date)`, [letter, `${LONG} It let our team compete with a working intake.`])
    await rejects(db.as(rana, `select public.letter_sign($1, 'Rana Coach', 'Head coach', 'not-an-image', (select updated_at from public.ack_letters where id = $1))`, [letter]))
    // Wording that changed after the signer read it cannot be signed.
    await rejects(db.as(rana, `select public.letter_sign($1, 'Rana Coach', 'Head coach', $2, now() - interval '1 hour')`, [letter, SIGNATURE]), /changed since you opened it/)
    const code = await one<string>(rana, `select public.letter_sign($1, 'Rana Coach', 'Head coach', $2, (select updated_at from public.ack_letters where id = $1))`, [letter, SIGNATURE])
    expect(code).toMatch(/^TB-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/)
    const [row] = await db.as(dana, 'select status, recipient_name, requester_name, content_hash, signer_name from public.ack_letters where id = $1', [letter])
    expect(row).toMatchObject({ status: 'signed', recipient_name: 'rookies', requester_name: 'donor', signer_name: 'Rana Coach' })
    expect(String(row.content_hash)).toMatch(/^[0-9a-f]{64}$/)
    await rejects(db.as(rana, `select public.letter_edit($1, 'Changed after signing', $2, current_date, current_date)`, [letter, LONG]))
  })

  it('can be checked by anyone with the code, without an account', async () => {
    const code = String((await db.admin('select verify_code from public.ack_letters where id = $1', [letter]))[0].verify_code)
    const result = await one<Record<string, unknown>>(null, 'select public.verify_letter($1)', [code.toLowerCase()])
    expect(result).toMatchObject({ status: 'signed', requesterName: 'donor', recipientName: 'rookies', signerRole: 'Head coach', linkedRecord: true })
    expect(result).not.toHaveProperty('signature')
    // Images come only to the two teams (and moderators), one letter at a time.
    expect(await one<Record<string, unknown>>(dana, 'select public.letter_images($1)', [letter])).toMatchObject({ signature: SIGNATURE })
    expect(await one(sam, 'select public.letter_images($1)', [letter])).toBeNull()
    await rejects(db.as(null, 'select public.letter_images($1)', [letter]))
    expect(await one(null, 'select public.verify_letter($1)', ['TB-0000-0000-0000-0000'])).toBeNull()
  })

  it('can be revoked by the signing team, and verification then says so', async () => {
    await rejects(db.as(dana, `select public.letter_revoke($1, 'Not ours to revoke')`, [letter]))
    await db.as(rana, `select public.letter_revoke($1, 'Signed with the wrong dates.')`, [letter])
    const code = String((await db.admin('select verify_code from public.ack_letters where id = $1', [letter]))[0].verify_code)
    expect(await one<Record<string, unknown>>(null, 'select public.verify_letter($1)', [code])).toMatchObject({ status: 'revoked' })
  })

  it('stays verifiable after a team is deleted', async () => {
    const code = String((await db.admin('select verify_code from public.ack_letters where id = $1', [letter]))[0].verify_code)
    // Deleting a team keeps its signed letters (the names were frozen at signing); only the link is cleared.
    const column = await db.admin(`select is_nullable, (select confdeltype from pg_constraint where conrelid = 'public.ack_letters'::regclass and conname like '%requester_team_id%fkey') as on_delete from information_schema.columns where table_name = 'ack_letters' and column_name = 'requester_team_id'`)
    expect(column).toEqual([{ is_nullable: 'YES', on_delete: 'n' }])
    await db.admin(`update public.ack_letters set requester_team_id = null where id = $1`, [letter])
    expect(await one<Record<string, unknown>>(null, 'select public.verify_letter($1)', [code])).toMatchObject({ requesterName: 'donor' })
    await db.admin(`update public.ack_letters set requester_team_id = 'donor' where id = $1`, [letter])
  })

  it('cannot be requested or signed by someone on both teams', async () => {
    await db.admin(`insert into public.team_members (team_id, user_id, role) values ('rookies', $1, 'mentor')`, [dana])
    await rejects(ask(dana, 'donor', 'rookies', 'outreach', null, null), /both teams/)
    await db.admin(`delete from public.team_members where team_id = 'rookies' and user_id = $1`, [dana])
    const outreach = await ask(dana, 'donor', 'rookies', 'outreach', null, null)
    await db.as(rana, `select public.letter_edit($1, 'Acknowledgement of outreach', $2, current_date, current_date)`, [outreach, LONG])
    await db.admin(`insert into public.team_members (team_id, user_id, role) values ('donor', $1, 'mentor')`, [rana])
    await rejects(db.as(rana, `select public.letter_sign($1, 'Rana Coach', 'Head coach', $2, (select updated_at from public.ack_letters where id = $1))`, [outreach, SIGNATURE]), /both teams/)
    await rejects(db.as(rana, `select public.letter_edit($1, 'Edited by both', $2, current_date, current_date)`, [outreach, LONG]), /both teams/)
    await rejects(db.as(rana, 'select public.letter_decline($1, $2)', [outreach, 'Declined by someone on both teams.']))
    await db.admin(`delete from public.team_members where team_id = 'donor' and user_id = $1`, [rana])
    await db.as(rana, 'select public.letter_withdraw($1)', [outreach]).catch(() => db.as(dana, 'select public.letter_withdraw($1)', [outreach]))
  })

  it('can be declined with a note', async () => {
    const help = await ask(dana, 'donor', 'rookies', 'outreach', null, null)
    await rejects(db.as(rana, 'select public.letter_decline($1, $2)', [help, '']), /short note/)
    await rejects(db.as(mia, 'select public.letter_decline($1, $2)', [help, 'A student cannot decline this.']), /owner or coach/)
    await db.as(rana, 'select public.letter_decline($1, $2)', [help, 'We did not work together on outreach.'])
    expect(await db.as(dana, 'select status, decline_note from public.ack_letters where id = $1', [help])).toEqual([{ status: 'declined', decline_note: 'We did not work together on outreach.' }])
  })
})
