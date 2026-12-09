import { describe, expect, it, vi } from 'vitest'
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

describe('saveBout ownership', () => {
  it("keeps a bout owned by the signed-in account when the upload fails", async () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    })
    vi.stubGlobal('window', { location: { origin: 'http://localhost' } })
    vi.stubEnv('VITE_NEON_AUTH_URL', 'https://auth.example.test')
    vi.stubEnv('VITE_NEON_DATA_API_URL', 'https://data.example.test')
    const saved: Bout[] = []
    vi.doMock('./storage', () => ({
      listBouts: async () => saved,
      putBouts: async () => {},
      saveBout: async (b: Bout) => {
        saved.push({ ...b, updatedAt: '2026-10-02T00:00:00.000Z' })
        return saved[saved.length - 1]
      },
    }))
    vi.doMock('@neon/neon-js/supabase', () => ({
      createClient: () => ({
        auth: { getSession: async () => ({ data: { session: { user: { email: 'A@Example.com' } } } }) },
        from: () => ({ upsert: async () => ({ error: { message: 'offline' } }) }),
      }),
    }))
    vi.resetModules()
    const sync = await import('./sync')
    const errors: string[] = []
    sync.onSyncError((m) => errors.push(m))
    await sync.saveBout(bout('a-bout'))
    expect(errors).toHaveLength(1)
    const owners = JSON.parse(store.get('touchstat:bout-owners:v1') ?? '{}') as Record<string, string>
    expect(owners['a-bout']).toBe('a@example.com')
    expect(sync.importableBouts([bout('a-bout')], owners, 'b@example.com')).toEqual([])
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.doUnmock('./storage')
    vi.doUnmock('@neon/neon-js/supabase')
  })
})
