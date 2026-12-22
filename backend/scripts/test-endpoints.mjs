// Calls every endpoint and checks the response shape.
//
//   BASE_URL=http://localhost:3000 APP_KEY=dev-app-key npm run test:endpoints
//   BASE_URL=https://your-project.vercel.app APP_KEY=... npm run test:endpoints
//
// Set CHECK_RATE_LIMIT=1 to also hammer one endpoint until it returns 429.
const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const APP_KEY = process.env.APP_KEY
if (!APP_KEY) {
  console.error('Set APP_KEY (the same value as the server’s APP_KEY env var).')
  process.exit(1)
}

let failures = 0
const ok = (name, cond, detail) => {
  console.log(`${cond ? '✔' : '✘'} ${name}${detail ? `\n    ${detail}` : ''}`)
  if (!cond) failures++
}

async function call(path, body, { key = APP_KEY, method = 'POST' } = {}) {
  const headers = { 'content-type': 'application/json' }
  if (key) headers['x-app-key'] = key
  const res = await fetch(BASE_URL + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await res.text()
  let json
  try { json = JSON.parse(text) } catch { json = text }
  return { status: res.status, json }
}
const show = (v) => JSON.stringify(v).slice(0, 400)

console.log(`Testing ${BASE_URL}\n`)

// --- auth + validation ---
let r = await call('/api/ai/classify', { windowTitle: 'x' }, { key: null })
ok('rejects missing X-App-Key (401)', r.status === 401, show(r.json))
r = await call('/api/ai/classify', { windowTitle: 'x' }, { key: 'wrong-key' })
ok('rejects wrong X-App-Key (401)', r.status === 401, show(r.json))
r = await call('/api/ai/plan', { taskTitle: '' })
ok('rejects invalid body (400)', r.status === 400, show(r.json))

// --- plan ---
r = await call('/api/ai/plan', { taskTitle: 'Learn photosynthesis for biology test', taskNotes: 'Chapter 8, light and dark reactions', studyMinutes: 25 })
ok('plan returns chunks', r.status === 200 && Array.isArray(r.json.chunks) && r.json.chunks.length > 0 &&
  r.json.chunks.every((c) => c.title && Number.isInteger(c.estimatedSessions) && c.goal), show(r.json))

// --- classify ---
r = await call('/api/ai/classify', { windowTitle: 'Funny cat compilation 2026 - YouTube', currentTaskTitle: 'Biology chapter 8' })
ok('classify labels a cat video', r.status === 200 && ['study', 'distraction'].includes(r.json.label) && r.json.reason, show(r.json))
r = await call('/api/ai/classify', { windowTitle: 'Photosynthesis - Khan Academy', currentTaskTitle: 'Biology chapter 8' })
ok('classify labels a study page', r.status === 200 && ['study', 'distraction'].includes(r.json.label), show(r.json))

// --- quiz ---
r = await call('/api/ai/quiz', { content: 'Photosynthesis: light reactions in the thylakoids make ATP and NADPH; the Calvin cycle in the stroma uses them to fix CO2 into glucose. Chlorophyll absorbs red and blue light.' })
const qs = r.json?.questions
ok('quiz returns 1-2 questions with answers + explanations', r.status === 200 && Array.isArray(qs) && qs.length >= 1 && qs.length <= 2 &&
  qs.every((q) => q.question && q.answer && q.explanation && (q.type === 'shortAnswer' || q.options.includes(q.answer))), show(r.json))

// --- grade ---
const question = 'Why are most leaves green?'
const expectedAnswer = 'Chlorophyll absorbs red and blue light and reflects green light.'
r = await call('/api/ai/grade', { question, expectedAnswer, userAnswer: 'because chlorophyll reflects the green part of light' })
ok('grade accepts a correct answer', r.status === 200 && r.json.correct === true && r.json.explanation, show(r.json))
r = await call('/api/ai/grade', { question, expectedAnswer, userAnswer: 'because leaves are full of water' })
ok('grade rejects a wrong answer', r.status === 200 && r.json.correct === false && r.json.explanation, show(r.json))

// --- agenda ---
r = await call('/api/ai/agenda', { today: '2026-12-23', sessions: 4, tasks: [
  { id: 'notion:p-dp', title: 'Revise dynamic programming', notes: 'coin change, LIS', dueDate: '2026-12-26', status: 'inProgress' },
  { id: 'local-1', title: 'Read CLRS chapter 15' }
] })
ok('agenda orders tasks with stay-on / avoid lists', r.status === 200 && r.json.items?.length >= 1 && Array.isArray(r.json.items[0].stayOn) && typeof r.json.message === 'string', show(r.json))

// --- notion ---
r = await call('/api/notion/callback', undefined, { method: 'GET', key: null })
ok('notion callback without a valid state is refused (400)', r.status === 400, show(r.json))
{
  const res = await fetch(`${BASE_URL}/api/notion/callback?code=abc&state=${encodeURIComponent('51234.' + 'x'.repeat(20))}`, { redirect: 'manual' })
  const loc = res.headers.get('location') ?? ''
  ok('notion callback only forwards to the app on 127.0.0.1', res.status === 302 && loc.startsWith('http://127.0.0.1:51234/notion/callback?') && loc.includes('code=abc'), loc)
}
r = await call('/api/notion/token', { nope: 1 })
ok('notion token rejects a body without code or refreshToken (400)', r.status === 400, show(r.json))

// --- optional: rate limit ---
if (process.env.CHECK_RATE_LIMIT) {
  let hit = null
  for (let i = 0; i < 100 && !hit; i++) {
    const x = await call('/api/ai/plan', { taskTitle: '' })
    if (x.status === 429) hit = x
  }
  ok('per-IP rate limit returns 429', !!hit, hit && show(hit.json))
}

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed')
process.exit(failures ? 1 : 0)
