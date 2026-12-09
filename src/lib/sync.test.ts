import { describe, expect, it } from 'vitest'
import { importableBouts, mergeBouts } from './sync'
import type { Bout } from '../types'

function bout(id: string, updatedAt?: string): Bout {
  return { id, title: id, side: 'left', createdAt: '2026-10-01T00:00:00.000Z', updatedAt, hasVideo: false, phrases: [] }
}

describe('mergeBouts', () => {
  it('keeps the newest copy of each bout by id', () => {
    const local = [bout('a', '2026-10-05T00:00:00.000Z'), bout('b', '2026-10-01T00:00:00.000Z'), bout('c', '2026-10-03T00:00:00.000Z')]
    const remote = [bout('a', '2026-10-02T00:00:00.000Z'), bout('b', '2026-10-04T00:00:00.000Z'), bout('c', '2026-10-03T00:00:00.000Z')]
    const { toLocal, toRemote } = mergeBouts(local, remote)
    expect(toLocal.map((b) => b.id)).toEqual(['b'])
    expect(toLocal[0]?.updatedAt).toBe('2026-10-04T00:00:00.000Z')
    expect(toRemote.map((b) => b.id)).toEqual(['a'])
  })

  it('falls back to createdAt when updatedAt is missing', () => {
    const { toLocal, toRemote } = mergeBouts([bout('a')], [bout('a', '2026-10-02T00:00:00.000Z')])
    expect(toLocal.map((b) => b.id)).toEqual(['a'])
    expect(toRemote).toEqual([])
  })

  it('pulls account-only bouts and counts device-only bouts for the import prompt', () => {
    const { toLocal, localOnly } = mergeBouts(
      [bout('mine-1'), bout('shared'), bout('mine-2')],
      [bout('shared'), bout('other-device')],
    )
    expect(toLocal.map((b) => b.id)).toEqual(['other-device'])
    expect(localOnly.map((b) => b.id)).toEqual(['mine-1', 'mine-2'])
  })

  it('offers nothing to import when every local bout is in the account', () => {
    expect(mergeBouts([bout('a')], [bout('a')]).localOnly).toHaveLength(0)
  })
})

describe('importableBouts', () => {
  it("leaves out bouts that belong to another account on a shared device", () => {
    const localOnly = [bout('signed-out'), bout('mine'), bout('someone-else')]
    const owners = { mine: 'b@example.com', 'someone-else': 'a@example.com' }
    expect(importableBouts(localOnly, owners, 'b@example.com').map((b) => b.id)).toEqual(['signed-out', 'mine'])
  })
})
