# StudyPaw backend

Serverless backend for the StudyPaw desktop app, deployed on Vercel. It holds every secret: the desktop app never talks to an AI provider directly, it only sends an `X-App-Key` header.

- **AI:** [Vercel AI Gateway](https://vercel.com/docs/ai-gateway) through the AI SDK, with structured output checked against zod schemas. Main model `anthropic/claude-haiku-5.5`, falling back to `openai/gpt-5.4-nano` and `google/gemini-3.8-flash` when a provider is busy. All three have zero data retention and no training on prompts. On Vercel it authenticates with the project's OIDC token: no AI provider key to manage. All AI code is in `lib/ai.ts`.
- **Validation:** every request body and every model answer is checked with zod. An invalid model answer is retried once.
- **Protection:** `X-App-Key` must match `APP_KEY`; basic per-IP rate limit (30 requests/minute by default); AI provider overload becomes a friendly `ai_busy` error.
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
| 429 | `rate_limited` | This IP sent too many requests; see `retryAfterSeconds` / `Retry-After` |
| 429 | `ai_busy` | The AI providers are overloaded or rate-limited for a moment; see `retryAfterSeconds` / `Retry-After` |
| 429 | `ai_quota` | The AI Gateway credit or a provider quota is used up (retry is hours away) |
| 500 | `server_misconfigured` | `APP_KEY` not set, or AI Gateway credentials missing/refused |
| 502 | `ai_bad_output` / `ai_failed` | The AI failed or gave an unusable answer twice |

## Environment variables

| Name | Required | Value |
|---|---|---|
| `APP_KEY` | yes | A long random string. The desktop app sends the same value as `X-App-Key`. Secret. |
| `AI_GATEWAY_MODEL` | no | Main model id from `https://ai-gateway.vercel.sh/v1/models`. Default `anthropic/claude-haiku-5.5`. |
| `AI_GATEWAY_FALLBACK_MODELS` | no | Comma-separated fallback model ids. Default `openai/gpt-5.4-nano,google/gemini-3.8-flash`. |
| `AI_GATEWAY_API_KEY` | no | Only outside Vercel. On Vercel, auth is automatic (OIDC). |
| `AI_TIMEOUT_MS` | no | Longest wait for one AI call, including fallbacks (default 45000). |
| `RATE_LIMIT_PER_MINUTE` | no | Requests per IP per minute. Default `30`. |

AI usage is paid from the Vercel team's AI Gateway credit (Vercel's dashboard → AI Gateway shows balance and logs).

## Run locally

```bash
cd backend
npm install
vercel link && vercel env pull .env.local   # gets VERCEL_OIDC_TOKEN for AI Gateway (~12h)
echo 'APP_KEY=dev-app-key' >> .env.local
npm run local                   # http://localhost:3000, real AI via AI Gateway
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

### 1. Make an app key

```bash
openssl rand -hex 32
```
Keep it: it goes into Vercel *and* into the desktop app. No AI provider key is needed: Vercel AI Gateway authenticates the deployment automatically.

### 2a. Deploy from the Vercel dashboard (easiest)

1. Go to <https://vercel.com/new> and sign in with GitHub.
2. **Import** the `studyPaw` repository.
3. Under **Root Directory**, click **Edit** and choose `backend`.
4. **Framework Preset:** `Other`. Leave the build and output settings empty.
5. Open **Environment Variables** and add, for Production and Preview:
   - `APP_KEY` = your random app key (mark it **Sensitive**)
6. Click **Deploy**. When it finishes, copy the production URL, e.g. `https://studypaw-backend.vercel.app`.

Vercel deploys the repo's production branch (`main`). Until the `backend` branch is merged, either merge it first or pick the `backend` branch's preview deployment.

### 2b. Or deploy with the CLI

```bash
npm i -g vercel@latest
cd backend
vercel login
vercel link                                   # create/link the project; root directory is this folder
vercel env add APP_KEY production --sensitive # paste the app key
vercel deploy --prod
```

Repeat the `vercel env add` lines with `preview` instead of `production` if you want preview deployments to work too.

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

- The rate limiter lives in each function instance's memory. That stops bursts from one client but isn't a hard global limit; for that, move the counter to Redis from the Vercel Marketplace.
- `APP_KEY` ships inside the desktop app, so it identifies the app rather than truly hiding anything. AI access is tied to the Vercel project (OIDC), so there's no AI key to leak.
