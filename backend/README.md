# StudyPaw backend

Serverless backend for the StudyPaw desktop app, deployed on Vercel. It holds every secret: the desktop app never talks to an AI provider directly, it only sends an `X-App-Key` header.

- **AI:** free tiers, no credit card, through the AI SDK with structured output checked against zod schemas. Models are tried in order and a busy, rate-limited or out-of-quota one is skipped: Groq `openai/gpt-oss-120b` → Groq `openai/gpt-oss-20b` → Gemini `gemini-3.5-flash-lite` → Gemini `gemini-3.1-flash-lite`. Each model has its own free limit, so together they cover a lot of daily use. All AI code is in `lib/ai.ts`.
- **Validation:** every request body and every model answer is checked with zod. An invalid model answer is retried once.
- **Protection:** `X-App-Key` must match `APP_KEY`; rate limits per IP per minute (30), per IP per day (300) and for the whole backend per day (5000), shared across instances through Upstash Redis when connected; AI provider overload becomes a friendly `ai_busy` error.
- **Privacy:** only window titles and task/study text are sent here, never URLs, history or screenshots. Nothing is stored.

## Endpoints

All endpoints are `POST`, take JSON and need the header `X-App-Key: <APP_KEY>`.

| Endpoint | Body | Response |
|---|---|---|
| `/api/ai/plan` | `{ taskTitle, taskNotes?, studyMinutes? }` | `{ chunks: [{ title, estimatedSessions, goal }] }` |
| `/api/ai/classify` | `{ windowTitle, currentTaskTitle? }` | `{ label: "study" \| "distraction", reason }` |
| `/api/ai/quiz` | `{ content }` | `{ questions: [{ type: "multipleChoice" \| "shortAnswer", topic, question, options, answer, explanation }] }` (1–2 questions; `options` is empty for short answers; for multiple choice `answer` is the text of the correct option) |
| `/api/ai/grade` | `{ question, expectedAnswer, userAnswer }` | `{ correct, explanation }` |
| `/api/notion/callback` | — | `501` placeholder for the future Notion connector (`GET`) |

Errors always look like `{ "error": { "code", "message", ... } }`:

| Status | `code` | When |
|---|---|---|
| 400 | `invalid_request` / `bad_json` | Body missing fields or not JSON |
| 401 | `unauthorized` | `X-App-Key` missing or wrong |
| 413 | `too_large` | Body over 32 KB |
| 429 | `rate_limited` | This IP sent too many requests this minute; see `retryAfterSeconds` / `Retry-After` |
| 429 | `daily_limit` | This IP, or the whole backend, used up today's requests (UTC day); see `retryAfterSeconds` |
| 429 | `ai_busy` | The AI providers are overloaded or rate-limited for a moment; see `retryAfterSeconds` / `Retry-After` |
| 429 | `ai_quota` | Every model's free quota is used up (retry is hours away) |
| 500 | `server_misconfigured` | `APP_KEY` not set, or no valid AI key |
| 502 | `ai_bad_output` / `ai_failed` | The AI failed or gave an unusable answer twice |

## Environment variables

| Name | Required | Value |
|---|---|---|
| `APP_KEY` | yes | A long random string. The desktop app sends the same value as `X-App-Key`. Secret. |
| `GROQ_API_KEY` | one of these two | Free key from https://console.groq.com (API Keys). Secret. |
| `GEMINI_API_KEY` | one of these two | Free key from https://aistudio.google.com/apikey. Secret. |
| `AI_MODELS` | no | Custom order, e.g. `groq:openai/gpt-oss-120b,google:gemini-3.5-flash-lite`. |
| `AI_TIMEOUT_MS` | no | Longest wait for one model before trying the next (default 20000). |
| `NOTION_CLIENT_ID`, `NOTION_CLIENT_SECRET` | for Notion | OAuth client of the Notion public integration. Without them "Connect Notion" shows "not set up yet". |
| `NOTION_REDIRECT_URI` | no | Defaults to `<backend origin>/api/notion/callback`; must match the integration's redirect URI exactly. |
| `RATE_LIMIT_PER_MINUTE` | no | Requests per IP per minute. Default `30`. |
| `DAILY_LIMIT_PER_IP` | no | Requests per IP per UTC day. Default `300`. |
| `DAILY_LIMIT_TOTAL` | no | Requests for the whole backend per UTC day, to stay inside the free AI tiers. Default `5000`. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | no | Upstash Redis (set for you when you add Upstash from the Vercel Marketplace; `UPSTASH_REDIS_REST_URL`/`_TOKEN` also work). Makes the limits global across function instances; without it each instance counts in memory. |

Free tiers have daily limits and the providers may use free-tier data to improve their services.

## Run locally

```bash
cd backend
npm install
cp .env.example .env.local      # then fill in GROQ_API_KEY / GEMINI_API_KEY and APP_KEY
npm run local                   # http://localhost:3000, real AI (free tiers)
npm run local:mock              # fake model answers, no key needed; APP_KEY defaults to dev-app-key
```

`npm run local` is a small stand-in for Vercel (see `scripts/local-server.mjs`). `vercel dev` also works once the project is linked.

## Test every endpoint

```bash
cd backend
BASE_URL=http://localhost:3000 APP_KEY=dev-app-key npm run test:endpoints
# against your deployment:
BASE_URL=https://<your-project>.vercel.app APP_KEY=<your APP_KEY> npm run test:endpoints
# also check the per-IP rate limit (sends up to 100 cheap requests):
CHECK_RATE_LIMIT=1 BASE_URL=... APP_KEY=... npm run test:endpoints
```

It checks auth (401), validation (400), each AI endpoint's response shape and the Notion placeholder, and exits non-zero if anything fails.

## Deploy to Vercel, step by step

### 1. Get the keys (all free, no card)

1. **Groq:** https://console.groq.com → API Keys → Create API Key.
2. **Gemini:** https://aistudio.google.com/apikey → Create API key.
3. **App key:** `openssl rand -hex 32`. It goes into Vercel *and* into the desktop app.

### 2a. Deploy from the Vercel dashboard (easiest)

1. Go to <https://vercel.com/new> and sign in with GitHub.
2. **Import** the `studyPaw` repository.
3. Under **Root Directory**, click **Edit** and choose `backend`.
4. **Framework Preset:** `Other`. Leave the build and output settings empty.
5. Open **Environment Variables** and add, for Production and Preview:
   - `GROQ_API_KEY` = your Groq key (mark it **Sensitive**)
   - `GEMINI_API_KEY` = your Gemini key (mark it **Sensitive**)
   - `APP_KEY` = your random app key (mark it **Sensitive**)
6. Click **Deploy**. When it finishes, copy the production URL, e.g. `https://studypaw-backend.vercel.app`.

Vercel deploys the repo's production branch (`main`). Until the `backend` branch is merged, either merge it first or pick the `backend` branch's preview deployment.

### 2b. Or deploy with the CLI

```bash
npm i -g vercel@latest
cd backend
vercel login
vercel link                                   # create/link the project; root directory is this folder
vercel env add GROQ_API_KEY production --sensitive   # paste the Groq key
vercel env add GEMINI_API_KEY production --sensitive # paste the Gemini key
vercel env add APP_KEY production --sensitive        # paste the app key
vercel deploy --prod
```

Repeat the `vercel env add` lines with `preview` instead of `production` if you want preview deployments to work too.

### Automatic deploys (current setup)

The Vercel project `studypaw-backend` is linked to the GitHub repo with **Root Directory = `backend`**, so every push to `main` deploys the backend automatically. Keep that Root Directory setting: with `.`, Vercel builds the repo root, finds no API and every endpoint returns 404. For a manual deploy, run `vercel deploy --prod` from the **repo root** (not from `backend/`).

### 3. Check it

```bash
cd backend
BASE_URL=https://<your-project>.vercel.app APP_KEY=<your APP_KEY> npm run test:endpoints
```

Preview deployments are protected by Vercel Authentication by default, so test against the production URL (or turn protection off for previews under Project Settings → Deployment Protection).

### 4. Point the desktop app at it

Create `app/.env` (git-ignored) in the desktop app:

```bash
MAIN_VITE_BACKEND_URL=https://<your-project>.vercel.app
MAIN_VITE_APP_KEY=<your APP_KEY>
```

### Changing the model or keys later

Edit the variable in Vercel (Project Settings → Environment Variables), then **Redeploy**: env changes only apply to new deployments.

## Notes

- Without Upstash Redis connected, the rate limits live in each function instance's memory: that stops bursts from one client but isn't a hard global limit. Add Upstash from the Vercel Marketplace to make them global. The app key still ships inside the app, so the daily caps are what really protect the free AI quota.
- `APP_KEY` ships inside the desktop app, so it identifies the app rather than truly hiding anything. The AI keys never leave the server.
