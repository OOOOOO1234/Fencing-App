import { hasSupabase } from './config'
import { getSupabase } from './supabase'
import {
  getSyncStatus,
  signInWithEmail as cloudSignIn,
  signOut as cloudSignOut,
  signUpWithEmail as cloudSignUp,
} from './sync'

const USERS_KEY = 'touchstat:local-users:v2'
const SESSION_KEY = 'touchstat:session:v1'
const PBKDF2_ITERATIONS = 120_000
const MIN_PASSWORD_LENGTH = 8

export type AuthMode = 'login' | 'signup'

export type AuthUser = {
  email: string
  source: 'supabase' | 'local'
}

type LocalUserRecord = {
  salt: string
  hash: string
  createdAt: string
}

type LocalUsers = Record<string, LocalUserRecord>

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

function assertEmail(email: string) {
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Enter a valid email address.')
  }
}

function assertPassword(password: string) {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
  }
}

function bytesToB64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function b64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

async function deriveHash(password: string, salt: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength) as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    key,
    256,
  )
  return new Uint8Array(bits)
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i]
  return diff === 0
}

function readUsers(): LocalUsers {
  try {
    const raw = localStorage.getItem(USERS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as LocalUsers
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeUsers(users: LocalUsers) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users))
}

function readLocalSession(): AuthUser | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY) ?? localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { email?: string }
    if (!parsed?.email) return null
    return { email: parsed.email, source: 'local' }
  } catch {
    return null
  }
}

function writeLocalSession(email: string) {
  const payload = JSON.stringify({ email, signedInAt: new Date().toISOString() })
  sessionStorage.setItem(SESSION_KEY, payload)
  localStorage.setItem(SESSION_KEY, payload)
}

function clearLocalSession() {
  sessionStorage.removeItem(SESSION_KEY)
  localStorage.removeItem(SESSION_KEY)
}

async function localSignUp(email: string, password: string): Promise<AuthUser> {
  const users = readUsers()
  if (users[email]) {
    throw new Error('An account with that email already exists. Log in instead.')
  }
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await deriveHash(password, salt)
  users[email] = {
    salt: bytesToB64(salt),
    hash: bytesToB64(hash),
    createdAt: new Date().toISOString(),
  }
  writeUsers(users)
  writeLocalSession(email)
  return { email, source: 'local' }
}

async function localSignIn(email: string, password: string): Promise<AuthUser> {
  const users = readUsers()
  const row = users[email]
  if (!row) throw new Error('No account for that email — create one first.')
  const actual = await deriveHash(password, b64ToBytes(row.salt))
  if (!timingSafeEqual(actual, b64ToBytes(row.hash))) {
    throw new Error('Incorrect password.')
  }
  writeLocalSession(email)
  return { email, source: 'local' }
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  if (hasSupabase()) {
    const status = await getSyncStatus()
    if (status.state === 'ready' && status.email) {
      return { email: status.email, source: 'supabase' }
    }
    if (status.state === 'ready') {
      return { email: 'signed-in', source: 'supabase' }
    }
    return null
  }
  return readLocalSession()
}

export async function signIn(email: string, password: string): Promise<AuthUser> {
  const normalized = normalizeEmail(email)
  assertEmail(normalized)
  assertPassword(password)

  if (hasSupabase()) {
    await cloudSignIn(normalized, password)
    return { email: normalized, source: 'supabase' }
  }

  return localSignIn(normalized, password)
}

export async function signUp(email: string, password: string): Promise<AuthUser> {
  const normalized = normalizeEmail(email)
  assertEmail(normalized)
  assertPassword(password)

  if (hasSupabase()) {
    await cloudSignUp(normalized, password)
    const sb = getSupabase()
    const session = sb ? (await sb.auth.getSession()).data.session : null
    if (!session) {
      throw new Error('Account created. Check your email to confirm it, then log in.')
    }
    return { email: normalized, source: 'supabase' }
  }

  return localSignUp(normalized, password)
}

export async function signOut(): Promise<void> {
  clearLocalSession()
  if (hasSupabase()) {
    await cloudSignOut()
  }
}
