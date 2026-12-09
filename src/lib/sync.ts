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
  return data.session?.user.email?.trim().toLowerCase() ?? null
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
  const { error } = await (await cloud()).auth.signOut()
  if (error) throw new Error(error.message)
}

const OWNERS_KEY = 'touchstat:bout-owners:v1'

/** Which account each bout on this device was saved to or pulled from. Local only, never synced. */
function readOwners(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(OWNERS_KEY) ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}

function writeOwners(owners: Record<string, string>) {
  localStorage.setItem(OWNERS_KEY, JSON.stringify(owners))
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
  const local = await listBouts()
  const localIds = new Set(local.map((b) => b.id))
  const { toLocal, toRemote, localOnly } = mergeBouts(local, remote)
  // Videos aren't stored, so a bout pulled onto a device that never had it has no video.
  await putBouts(toLocal.map((bout) => (localIds.has(bout.id) ? bout : { ...bout, hasVideo: false })))
  await uploadBouts(toRemote)
  const email = (await currentEmail()) ?? ''
  const owners = readOwners()
  for (const bout of [...remote, ...toRemote]) owners[bout.id] = email
  writeOwners(owners)
  return importableBouts(localOnly, owners, email)
}

/** Device-only bouts the import prompt may offer: unowned ones, or ones this account already owns. */
export function importableBouts(localOnly: Bout[], owners: Record<string, string>, email: string): Bout[] {
  return localOnly.filter((bout) => !owners[bout.id] || owners[bout.id] === email)
}

export function markBoutsOwned(bouts: Bout[], email: string) {
  const owners = readOwners()
  for (const bout of bouts) owners[bout.id] = email
  writeOwners(owners)
}

/** Saves on this device, then to the account when signed in. */
export async function saveBout(bout: Bout): Promise<void> {
  const saved = await saveLocalBout(bout)
  try {
    const email = await currentEmail()
    if (email) {
      markBoutsOwned([saved], email)
      await uploadBouts([saved])
    }
  } catch (err) {
    reportSyncError(err instanceof Error ? err.message : "Couldn't save to your account.")
  }
}
