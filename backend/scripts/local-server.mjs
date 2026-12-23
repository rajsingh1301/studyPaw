// Local stand-in for Vercel: compiles api/ + lib/ with tsc and serves the
// endpoints on http://localhost:3000. Reads backend/.env.local if present.
//
//   npm run local          -> real AI via Vercel AI Gateway (needs VERCEL_OIDC_TOKEN from `vercel env pull .env.local`, or AI_GATEWAY_API_KEY)
//   npm run local:mock     -> fake model answers, no key needed (for testing plumbing)
//   LOG_PROMPTS=1 npm run local:mock -> also print what would be sent to the model
//
// On Vercel none of this runs: each api/**/*.ts file is a function.
import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const mock = process.argv.includes('--mock')
const port = Number(process.env.PORT) || 3000

if (existsSync(join(root, '.env.local'))) process.loadEnvFile(join(root, '.env.local'))
if (mock) process.env.APP_KEY ??= 'dev-app-key'

execSync('npx tsc', { cwd: root, stdio: 'inherit' })
const build = join(root, '.local-build')
const load = (p) => import(pathToFileURL(join(build, p)).href)

if (mock) {
  const ai = await load('lib/ai.js')
  const seen = new Set()
  ai.setModelCaller(async ({ system, prompt }) => {
    if (process.env.LOG_PROMPTS) console.log('[local] model prompt:', prompt)
    if (prompt.includes('TRIGGER_429')) throw new ai.AiRateLimitError(12)
    if (system.includes('Pomodoro')) {
      return JSON.stringify({ chunks: [
        { title: 'Skim the chapter', estimatedSessions: 1, goal: 'List the 5 main ideas' },
        { title: 'Work examples', estimatedSessions: 2, goal: 'Solve 4 practice problems without notes' }
      ] })
    }
    if (system.includes('window a student')) {
      return JSON.stringify(prompt.toLowerCase().includes('cat')
        ? { label: 'distraction', reason: 'Cat videos are entertainment.' }
        : { label: 'study', reason: 'Looks like reference material.' })
    }
    if (system.includes('quiz')) {
      // First call returns a broken answer to exercise the retry path.
      if (!seen.has('quiz')) { seen.add('quiz'); return '{"questions": [{"type": "multipleChoice", "options": []' }
      return JSON.stringify({ questions: [
        { type: 'multipleChoice', topic: 'Photosynthesis', question: 'A plant is kept in the dark for a week. What happens first?',
          options: ['It stops making glucose', 'It grows faster', 'It makes more chlorophyll'], answer: 'It stops making glucose',
          explanation: 'Without light, the light reactions stop, so no glucose is made.' },
        { type: 'shortAnswer', topic: 'Photosynthesis', question: 'Why are most leaves green?', options: [],
          answer: 'Chlorophyll absorbs red and blue light and reflects green.', explanation: 'Reflected green light is what we see.' }
      ] })
    }
    if (system.includes('study planner')) {
      const { tasks } = JSON.parse(prompt)
      return JSON.stringify({
        message: 'Big day! Dynamic programming first while your brain is fresh, then a bit of reading. You got this. 🐾',
        items: tasks.slice(0, 3).map((t, i) => ({
          taskId: t.id, sessions: i === 0 ? 2 : 1, why: i === 0 ? 'Due soonest.' : 'Keeps it moving.',
          // One task (a guide for a task picked by hand): a different answer, so tests can tell them apart.
          stayOn: tasks.length === 1 ? ['Overleaf', 'Khan Academy'] : ['VS Code', 'LeetCode', 'Notion'],
          avoid: tasks.length === 1 ? ['Netflix', 'Instagram'] : ['Instagram', 'YouTube Shorts']
        }))
      })
    }
    if (system.includes('grade')) {
      return JSON.stringify(JSON.parse(prompt).userAnswer.toLowerCase().includes('chlorophyll')
        ? { correct: true, explanation: 'Yes — chlorophyll reflects green light.' }
        : { correct: false, explanation: 'Not quite: chlorophyll absorbs red/blue and reflects green.' })
    }
    return '{}'
  })
  console.log('[local] MOCK model enabled — APP_KEY =', process.env.APP_KEY)
}

const routes = {
  '/api/ai/plan': 'api/ai/plan.js',
  '/api/ai/classify': 'api/ai/classify.js',
  '/api/ai/quiz': 'api/ai/quiz.js',
  '/api/ai/grade': 'api/ai/grade.js',
  '/api/ai/agenda': 'api/ai/agenda.js',
  '/api/notion/login': 'api/notion/login.js',
  '/api/notion/callback': 'api/notion/callback.js',
  '/api/notion/token': 'api/notion/token.js'
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`)
  const file = routes[url.pathname]
  const mod = file && (await load(file))
  const handler = mod?.[req.method]
  let response
  if (!mod) response = new Response('Not found', { status: 404 })
  else if (!handler) response = new Response('Method not allowed', { status: 405 })
  else {
    const chunks = []
    for await (const c of req) chunks.push(c)
    const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks)
    response = await handler(new Request(url, { method: req.method, headers: req.headers, body }))
  }
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end(Buffer.from(await response.arrayBuffer()))
}).listen(port, () => console.log(`[local] StudyPaw backend on http://localhost:${port}`))
