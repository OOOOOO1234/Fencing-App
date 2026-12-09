# TouchStat

Single page: upload one sabre bout video, pick left or right, see Moneyball attempt / success / fail rates by action.

**Live:** https://fencing-app.netlify.app

**Demo bout (sample video + tags):** append `?demo=1` — e.g. https://fencing-app.netlify.app/?demo=1

```bash
npm install
npm run dev
```

```bash
npm test
npm run build
```

**Analyze bout** samples frames and drafts phrases via `/.netlify/functions/analyze` (OpenAI key stays on the server as `OPENAI_API_KEY`). Manual marks still work. See `docs/env.md`.

**Accounts (optional):** set `VITE_NEON_AUTH_URL` and `VITE_NEON_DATA_API_URL` to sign up / log in and sync bouts across devices (Neon Auth + Data API, `db/schema.sql`). Videos never leave the device. Unset, the app is local-only. See `docs/env.md`.
