import type { createClient } from '@neon/neon-js/supabase'
import type { Bout } from '../types'
import { listBouts, putBouts, saveBout as saveLocalBout } from './storage'

const authUrl = import.meta.env.VITE_NEON_AUTH_URL?.trim()
const dataApiUrl = import.meta.env.VITE_NEON_DATA_API_URL?.trim()

/** Accounts are optional; without the Neon env the app stays local-only. */
export const accountsEnabled = Boolean(authUrl && dataApiUrl)

let client: ReturnType<typeof createClient> | null = null

async function cloud() {
  // Loaded on demand so the local-only app doesn't download the auth SDK up front.
  const { createClient } = await import('@neon/neon-js/supabase')
  client ??= createClient({
    // Netlify (and the Vite dev proxy) forward /api/auth to Neon Auth, so the session cookie is first-party.
    auth: { url: `${window.location.origin}/api/auth` },
    dataApi: { url: dataApiUrl ?? '' },
  })
  return client
}

let reportSyncError: (message: string) => void = () => {}

export function onSyncError(listener: (message: string) => void) {
  reportSyncError = listener
}

function authMessage(error: { code?: string; message: string }): string {
  switch (error.code) {
    case 'invalid_credentials':
      return 'Wrong email or password.'
    case 'user_already_exists':
    case 'email_exists':
      return 'That email already has an account. Log in instead.'
    case 'weak_password':
      return 'Use a password with at least 8 characters.'
    default:
      return error.message
  }
}

export async function currentEmail(): Promise<string | null> {
  if (!accountsEnabled) return null
  const { data } = await (await cloud()).auth.getSession()
  return data.session?.user.email ?? null
}

export async function signUp(email: string, password: string): Promise<void> {
  const { error } = await (await cloud()).auth.signUp({ email, password })
  if (error) throw new Error(authMessage(error))
}

export async function logIn(email: string, password: string): Promise<void> {
  const { error } = await (await cloud()).auth.signInWithPassword({ email, password })
  if (error) throw new Error(authMessage(error))
}

export async function logOut(): Promise<void> {
  await (await cloud()).auth.signOut()
}

const stamp = (bout: Bout) => bout.updatedAt ?? bout.createdAt

/** Matches bouts by id; the newer updatedAt wins on either side. */
export function mergeBouts(local: Bout[], remote: Bout[]) {
  const localById = new Map(local.map((b) => [b.id, b]))
  const remoteById = new Map(remote.map((b) => [b.id, b]))
  return {
    toLocal: remote.filter((r) => {
      const l = localById.get(r.id)
      return !l || stamp(r) > stamp(l)
    }),
    toRemote: local.filter((l) => {
      const r = remoteById.get(l.id)
      return r !== undefined && stamp(l) > stamp(r)
    }),
    /** Bouts only on this device: what the import prompt offers to save. */
    localOnly: local.filter((l) => !remoteById.has(l.id)),
  }
}

export async function uploadBouts(bouts: Bout[]): Promise<void> {
  if (bouts.length === 0) return
  const rows = bouts.map((bout) => ({
    id: bout.id,
    title: bout.title,
    side: bout.side,
    payload: bout,
    created_at: bout.createdAt,
    updated_at: stamp(bout),
  }))
  const { error } = await (await cloud()).from('bouts').upsert(rows, { onConflict: 'user_id,id' })
  if (error) throw new Error(`Couldn't save bouts to your account. ${error.message}`)
}

/** Pulls account bouts, keeps the newest copy of each, and returns bouts only on this device. */
export async function syncAccount(): Promise<Bout[]> {
  const { data, error } = await (await cloud()).from('bouts').select('payload')
  if (error) throw new Error(`Couldn't load your account bouts. ${error.message}`)
  const remote = data.map((row: { payload: Bout }) => row.payload)
  const { toLocal, toRemote, localOnly } = mergeBouts(await listBouts(), remote)
  await putBouts(toLocal)
  await uploadBouts(toRemote)
  return localOnly
}

/** Saves on this device, then to the account when signed in. */
export async function saveBout(bout: Bout): Promise<void> {
  const saved = await saveLocalBout(bout)
  try {
    if (await currentEmail()) await uploadBouts([saved])
  } catch (err) {
    reportSyncError(err instanceof Error ? err.message : "Couldn't save to your account.")
  }
}
