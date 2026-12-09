import { describe, expect, it } from 'vitest'

// Runs against a Neon dev branch when NEON_RLS_AUTH_URL and NEON_RLS_DATA_API_URL are set; skipped otherwise.
const authUrl = process.env.NEON_RLS_AUTH_URL
const dataApiUrl = process.env.NEON_RLS_DATA_API_URL
const origin = 'http://localhost:5173'

async function newUserToken(): Promise<string> {
  const email = `rls-${crypto.randomUUID()}@example.com`
  const res = await fetch(`${authUrl}/sign-up/email`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: crypto.randomUUID(), name: '' }),
  })
  expect(res.status).toBe(200)
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
  const tokenRes = await fetch(`${authUrl}/token`, { headers: { Origin: origin, Cookie: cookie } })
  const { token } = (await tokenRes.json()) as { token: string }
  return token
}

function boutsApi(token: string, query = '', init: RequestInit = {}) {
  return fetch(`${dataApiUrl}/bouts${query}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
  })
}

describe.skipIf(!authUrl || !dataApiUrl)('bouts RLS on Neon', () => {
  it('lets each user read only their own bouts', async () => {
    const [a, b] = await Promise.all([newUserToken(), newUserToken()])
    const id = crypto.randomUUID()
    const row = { id, title: 'A bout', side: 'left', payload: { id } }

    expect((await boutsApi(a, '', { method: 'POST', body: JSON.stringify(row) })).status).toBe(201)
    expect(await (await boutsApi(a, `?id=eq.${id}`)).json()).toHaveLength(1)
    expect(await (await boutsApi(b, `?id=eq.${id}`)).json()).toHaveLength(0)

    const update = await boutsApi(b, `?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ title: 'taken' }) })
    expect(await update.json()).toHaveLength(0)
    const spoof = await boutsApi(b, '', { method: 'POST', body: JSON.stringify({ ...row, id: crypto.randomUUID(), user_id: 'someone-else' }) })
    expect(spoof.status).toBe(403)
    const [kept] = (await (await boutsApi(a, `?id=eq.${id}`)).json()) as { title: string }[]
    expect(kept?.title).toBe('A bout')
  }, 30_000)
})
