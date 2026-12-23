import { BrowserWindow, ipcMain } from 'electron'
import { randomUUID } from 'node:crypto'
import { IPC } from '@shared/ipc'
import type { Confidence, QuizQuestion, QuizResult, QuizState } from '@shared/types'
import { aiLimitedUntil, grade, quiz } from '../ai/client'
import { petDisplay } from '../display'
import { bus } from '../eventBus'
import { getSettings } from '../settings/store'
import { getCurrentTask } from '../tasks'
import { loadEntry, preloadPath } from '../windows'
import { addWeakTopic, listWeakTopics, resolveWeakTopic, saveResult } from './store'

// Break quiz (feature 8). When a study phase ends in a break, the pet asks 1-2
// questions about what was just studied in a small popup.
//   content: current plan chunk + task notes; if there's nothing, ask "What did you study?"
//   grading: multiple choice locally; short answers by the AI (self-grade if unreachable)
//   logging: every answer and skip is saved; wrong answers add a weak topic,
//            right answers on a weak topic count it down until it's gone

let state: QuizState | null = null
let content = ''
/** Answer waiting for a self-grade when the AI grader was unreachable. */
let pendingAnswer: string | null = null
let pendingConfidence: Confidence | undefined

const CONFIDENCES: readonly Confidence[] = ['guess', 'fairlySure', 'certain']
const asConfidence = (v: unknown): Confidence | undefined => (CONFIDENCES.includes(v as Confidence) ? (v as Confidence) : undefined)
let win: BrowserWindow | null = null

const WIDTH = 360
const HEIGHT = 500

// ---------- Window ----------

function openWindow(): void {
  if (win) {
    win.show()
    win.focus()
    return
  }
  // Same screen as the pet.
  const { workArea } = petDisplay()
  const pet = getSettings().pet
  const margin = 16
  const left = pet.corner.endsWith('Left')
  const top = pet.corner.startsWith('top')
  const x = left ? workArea.x + margin : workArea.x + workArea.width - WIDTH - margin
  // Next to the pet: above it in a bottom corner, below it in a top corner.
  const yWanted = top ? workArea.y + margin + pet.size + 8 : workArea.y + workArea.height - pet.size - HEIGHT - margin - 8
  const y = Math.min(Math.max(yWanted, workArea.y + margin), workArea.y + workArea.height - HEIGHT - margin)

  win = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
    x,
    y,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    alwaysOnTop: true,
    hasShadow: false,
    title: 'StudyPaw quiz',
    webPreferences: { preload: preloadPath, sandbox: true, contextIsolation: true }
  })
  win.setAlwaysOnTop(true, 'floating')
  win.once('ready-to-show', () => {
    win?.show()
    win?.focus()
  })
  // Closed by the OS (e.g. Alt+F4): treat like the Close button.
  win.on('closed', () => {
    win = null
    if (state) finish()
  })
  loadEntry(win, 'quiz')
}

function push(): void {
  if (state && win) win.webContents.send(IPC.quiz.state, state)
}

function set(patch: Partial<QuizState>): void {
  if (!state) return
  state = { ...state, ...patch }
  push()
}

// ---------- Flow ----------

async function start(sessionId: string): Promise<void> {
  if (state) finish()
  // The AI limit is used up: no quiz this break (the pup has said when it's back).
  if (aiLimitedUntil()) return
  const current = await getCurrentTask()
  const parts: string[] = []
  if (current?.chunk) parts.push(`Session goal: ${current.chunk.title} — ${current.chunk.goal}`)
  if (current?.task.notes.trim()) parts.push(`Notes: ${current.task.notes.trim()}`)
  // Only a goal or notes give the AI something to ask about; a bare title doesn't.
  content = parts.length ? [`Task: ${current!.task.title}`, ...parts].join('\n') : ''

  state = {
    step: content ? 'loading' : 'askContent',
    sessionId,
    questions: [],
    index: 0,
    results: [],
    ...(current ? { suggestion: current.task.title } : {})
  }
  openWindow()
  push()
  if (content) await generate()
}

async function generate(): Promise<void> {
  if (!state) return
  const sessionId = state.sessionId
  set({ step: 'loading' })
  // The most-missed topics come back as a review question (spaced retrieval practice).
  const reviewTopics = listWeakTopics()
    .slice(0, 3)
    .map((w) => w.topic)
  const res = await quiz({ content, reviewTopics })
  if (!state || state.sessionId !== sessionId) return // closed meanwhile
  if (!res.ok) return set({ step: 'error', error: res.error.message })

  const questions: QuizQuestion[] = res.data.questions.slice(0, 2).map((q) => {
    const correctIndex = q.type === 'multipleChoice' ? q.options.indexOf(q.answer) : -1
    const multipleChoice = q.type === 'multipleChoice' && correctIndex >= 0
    return {
      id: randomUUID(),
      sessionId,
      type: multipleChoice ? 'multipleChoice' : 'shortAnswer',
      topic: q.topic,
      question: q.question,
      options: multipleChoice ? q.options : [],
      ...(multipleChoice ? { correctIndex } : {}),
      answer: q.answer,
      explanation: q.explanation,
      ...(reviewTopics.some((t) => t.toLowerCase() === q.topic.trim().toLowerCase()) ? { review: true } : {})
    }
  })
  set({ step: 'question', questions, index: 0, results: [] })
}

function currentQuestion(id?: string): QuizQuestion | undefined {
  const q = state?.questions[state.index]
  return q && (!id || q.id === id) ? q : undefined
}

function record(
  q: QuizQuestion,
  fields: Pick<QuizResult, 'answer' | 'correct' | 'skipped' | 'gradedBy' | 'explanation'>,
  confidence?: Confidence
): void {
  if (!state) return
  const result: QuizResult = {
    questionId: q.id,
    sessionId: q.sessionId,
    topic: q.topic,
    question: q.question,
    answeredAt: Date.now(),
    ...fields,
    ...(confidence ? { confidence } : {})
  }
  saveResult(result)
  // A confident mistake counts double: it's a misconception, and correcting it
  // sticks especially well (the hypercorrection effect), so it comes back sooner.
  if (!result.correct && !result.skipped) addWeakTopic(q.topic, result.answeredAt, result.confidence === 'certain' ? 2 : 1)
  else if (result.correct) resolveWeakTopic(q.topic)
  state = { ...state, results: [...state.results, result] }
}

async function answer(id: string, given: number | string, confidence?: Confidence): Promise<void> {
  const q = currentQuestion(id)
  if (!q || state?.step !== 'question') return

  if (q.type === 'multipleChoice') {
    const correct = given === q.correctIndex
    record(q, { answer: given, correct, skipped: false, gradedBy: 'local', explanation: q.explanation }, confidence)
    return set({ step: 'feedback' })
  }

  const text = String(given).trim()
  set({ step: 'grading' })
  const res = await grade({ question: q.question, expectedAnswer: q.answer, userAnswer: text })
  if (!state || currentQuestion(id) !== q) return
  if (res.ok) {
    record(q, { answer: text, correct: res.data.correct, skipped: false, gradedBy: 'ai', explanation: res.data.explanation }, confidence)
    return set({ step: 'feedback' })
  }
  // Grader unreachable: show the model answer and let the user mark themselves.
  pendingAnswer = text
  pendingConfidence = confidence
  set({ step: 'selfGrade', error: res.error.message })
}

function selfGrade(correct: boolean): void {
  const q = currentQuestion()
  if (!q || state?.step !== 'selfGrade' || pendingAnswer === null) return
  record(q, { answer: pendingAnswer, correct, skipped: false, gradedBy: 'self', explanation: q.explanation }, pendingConfidence)
  pendingAnswer = null
  pendingConfidence = undefined
  set({ step: 'feedback' })
}

function skip(id: string): void {
  const q = currentQuestion(id)
  if (!q || (state?.step !== 'question' && state?.step !== 'selfGrade')) return
  record(q, { answer: '', correct: false, skipped: true, gradedBy: 'none' })
  pendingAnswer = null
  next()
}

function next(): void {
  if (!state) return
  const index = state.index + 1
  if (index >= state.questions.length) set({ step: 'done', index: state.questions.length })
  else set({ step: 'question', index })
}

/** Close the quiz; any question not answered yet is logged as skipped. */
function finish(): void {
  if (!state) return
  const answered = new Set(state.results.map((r) => r.questionId))
  for (const q of state.questions) {
    if (!answered.has(q.id)) record(q, { answer: '', correct: false, skipped: true, gradedBy: 'none' })
  }
  state = null
  pendingAnswer = null
  content = ''
  const w = win
  win = null
  if (w && !w.isDestroyed()) w.close()
}

export function initQuiz(): void {
  bus.on('timer:phaseChanged', ({ from, to, sessionId }) => {
    const studyEnded = (from === 'study' || from === 'paused') && (to === 'break' || to === 'longBreak')
    if (studyEnded) void start(sessionId)
    // The break is over (or the timer stopped): close the quiz.
    else if (state && (to === 'study' || to === 'idle')) finish()
  })

  ipcMain.handle(IPC.quiz.getState, () => state)
  ipcMain.handle(IPC.quiz.submitContent, (_e, text: string) => {
    if (!state || state.step !== 'askContent' || !String(text).trim()) return
    const title = state.suggestion
    content = [title ? `Task: ${title}` : '', `What I studied: ${String(text).trim()}`].filter(Boolean).join('\n')
    return generate()
  })
  ipcMain.handle(IPC.quiz.answer, (_e, id: string, given: number | string, confidence?: unknown) =>
    answer(id, given, asConfidence(confidence))
  )
  ipcMain.handle(IPC.quiz.selfGrade, (_e, correct: boolean) => selfGrade(Boolean(correct)))
  ipcMain.handle(IPC.quiz.skip, (_e, id: string) => skip(id))
  ipcMain.handle(IPC.quiz.next, () => state?.step === 'feedback' && next())
  ipcMain.handle(IPC.quiz.retry, () => (state?.step === 'error' ? generate() : undefined))
  ipcMain.handle(IPC.quiz.close, () => finish())
  ipcMain.handle(IPC.quiz.weakTopics, () => listWeakTopics())
}
