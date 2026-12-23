/**
 * Shared types for StudyPaw. This is the ONLY place these types are defined:
 * main, preload, renderer and overlay all import from here.
 */

// ---------- Timer ----------

export type TimerPhase = 'idle' | 'study' | 'break' | 'longBreak' | 'paused'

export interface TimerState {
  phase: TimerPhase
  /** Milliseconds left in the current phase. */
  remainingMs: number
  /** 1-based count of study sessions in the current cycle. */
  sessionNumber: number
}

// ---------- Pet ----------

export type PetMood =
  | 'idle'
  | 'happy'
  | 'watching'
  | 'suspicious'
  | 'frowning'
  | 'growling'
  | 'barking'
  | 'sleeping'

export type Accessory = 'hat' | 'scarf' | 'glasses' | 'bowtie'

// ---------- Detection ----------

export interface WindowInfo {
  /** Owning application name, e.g. "Google Chrome". */
  app: string
  /** Active window title. */
  title: string
  /** Epoch ms when the window was observed. */
  timestamp: number
}

export type Classification = 'focus' | 'distraction' | 'unknown'

export interface ClassifiedWindow {
  window: WindowInfo
  classification: Classification
  /** Where the verdict came from. */
  source: 'allowlist' | 'blocklist' | 'ambiguous' | 'override' | 'ai' | 'default'
}

/** The user pressed "This is for study" for a window. */
export interface OverrideEvent {
  id: string
  sessionId: string
  window: WindowInfo
  at: number
  /** The distraction this ended, if one was in progress. */
  distractionId?: string
}

/** Result of pressing "This is for study". */
export type AllowResult =
  | { ok: true; title: string }
  | { ok: false; reason: 'notStudying' | 'noWindow'; message: string }

export interface DistractionEvent {
  id: string
  sessionId: string
  window: WindowInfo
  startedAt: number
  /** Undefined while the distraction is still ongoing. */
  endedAt?: number
  /** Highest pet mood reached during this distraction. */
  peakMood: PetMood
  /** True if the user pressed "This is for study". */
  overridden: boolean
}

// ---------- Tasks ----------

export type TaskStatus = 'todo' | 'inProgress' | 'done'
export type TaskSourceKind = 'local' | 'notion'

export interface Task {
  id: string
  title: string
  notes: string
  status: TaskStatus
  /** ISO date string (YYYY-MM-DD), optional. */
  dueDate?: string
  source: TaskSourceKind
  /** Where the task lives outside StudyPaw (e.g. its Notion page). */
  url?: string
  /** The list it came from, e.g. a Notion database or page title. */
  listName?: string
}

export type NewTask = Pick<Task, 'title'> & Partial<Pick<Task, 'notes' | 'dueDate'>>
export type TaskUpdate = Partial<Pick<Task, 'title' | 'notes' | 'status' | 'dueDate'>>

export interface TaskChunk {
  id: string
  taskId: string
  title: string
  /** Concrete, checkable outcome for this chunk. */
  goal: string
  /** How many study sessions the AI thinks this chunk needs. */
  estimatedSessions: number
  /** estimatedSessions x the study length when planned. */
  estimateMinutes: number
  order: number
  done: boolean
}

/** An AI plan for a task, cached per task until its title/notes change. */
export interface TaskPlan {
  taskId: string
  chunks: TaskChunk[]
  createdAt: number
  studyMinutes: number
  /** Title + notes the plan was made from, to detect a stale plan. */
  basedOn: string
}

/** The task (and optional plan chunk as session goal) the user is working on. */
export interface CurrentTask {
  taskId: string | null
  chunkId: string | null
}

// ---------- Plan my day ----------

/** Where to be on screen for a task, and what to keep away from. */
export interface FocusGuide {
  stayOn: string[]
  avoid: string[]
}

export interface AgendaItem extends FocusGuide {
  taskId: string
  /** Title when planned, in case the task changes or disappears. */
  title: string
  sessions: number
  why: string
}

/** Today's plan across all open tasks (local and Notion), made by the AI. */
export interface Agenda {
  /** Local date it was made for, YYYY-MM-DD. */
  date: string
  createdAt: number
  /** The pup's note about the plan. */
  message: string
  items: AgendaItem[]
}

/** What the pup says in a speech bubble next to it. */
export interface PetSpeech {
  text: string
  /** Which side of the pet the bubble goes (towards the middle of the screen). */
  side: 'left' | 'right'
}

// ---------- Notion ----------

/** What the Settings/Tasks pages show about the Notion connection. */
export interface NotionStatus {
  connected: boolean
  workspaceName?: string
  /** A sync is running now. */
  syncing: boolean
  lastSyncAt?: number
  /** Open tasks found in Notion at the last sync. */
  openTasks: number
  /** Databases and pages tasks were found in, at the last sync. */
  lists: string[]
  /** Friendly message from the last connect or sync, if it failed. */
  error?: string
  /** The connect flow is waiting for the browser. */
  connecting: boolean
  /** One-click sign-in is set up on the StudyPaw server (null until checked). Otherwise users connect with their own Notion key. */
  oneClick: boolean | null
  /** How this device is connected: Notion sign-in, or a key the user pasted. */
  method?: 'oauth' | 'key'
}

// ---------- AI (backend) calls ----------

export type AiErrorKind =
  | 'notConfigured'
  | 'offline'
  | 'timeout'
  | 'rateLimited'
  | 'unauthorized'
  | 'server'
  | 'badResponse'

export interface AiError {
  kind: AiErrorKind
  /** Friendly message to show the user. */
  message: string
  retryAfterSeconds?: number
}

/** Result of an AI call over IPC: errors are values, not exceptions. */
export type AiResult<T> = { ok: true; data: T } | { ok: false; error: AiError }

// ---------- Quiz ----------

export interface QuizQuestion {
  id: string
  sessionId: string
  type: 'multipleChoice' | 'shortAnswer'
  topic: string
  question: string
  /** Multiple-choice options; empty for short-answer questions. */
  options: string[]
  /** Index into options for multiple choice. */
  correctIndex?: number
  /** Model answer (the correct option's text for multiple choice). */
  answer: string
  explanation: string
  /** A spaced-review question on a topic the user got wrong before. */
  review?: boolean
}

export interface QuizResult {
  questionId: string
  sessionId: string
  topic: string
  question: string
  /** Chosen option index, or free-text answer ('' when skipped). */
  answer: number | string
  correct: boolean
  skipped: boolean
  /** How it was marked: locally (multiple choice), by the AI, by the user (AI unreachable), or not at all (skipped). */
  gradedBy: 'local' | 'ai' | 'self' | 'none'
  /** Feedback shown to the user. */
  explanation?: string
  /** How sure they said they were (optional; not asked for skips). */
  confidence?: Confidence
  answeredAt: number
}

/** How sure the user said they were before seeing if they were right. */
export type Confidence = 'guess' | 'fairlySure' | 'certain'

/** A topic the user got wrong in a quiz. */
export interface WeakTopic {
  topic: string
  misses: number
  lastMissedAt: number
}

/** Everything the quiz popup needs to render; owned by the main process. */
export interface QuizState {
  step: 'askContent' | 'loading' | 'question' | 'grading' | 'selfGrade' | 'feedback' | 'done' | 'error'
  sessionId: string
  questions: QuizQuestion[]
  /** Index of the current question. */
  index: number
  results: QuizResult[]
  /** Pre-fill for "What did you study?" (e.g. the current task title). */
  suggestion?: string
  /** Friendly error for step 'error'. */
  error?: string
}

// ---------- Reports ----------

export interface SessionSummary {
  /** Same id as the timer's study session (links distractions, overrides and quiz results). */
  id: string
  startedAt: number
  endedAt: number
  /** Time actually spent in the study phase, excluding pauses, in ms. */
  studyMs: number
  /** Time spent distracted in ms (distractions marked "for study" don't count). */
  distractedMs: number
  /** 0–100: % of study time focused, minus a penalty per distraction. */
  focusScore: number
  distractions: DistractionEvent[]
  /** "This is for study" presses during the session. */
  overrides: number
  /** Ids of tasks marked done during the session or its break. */
  tasksCompleted: string[]
  /** Titles of those tasks, kept in case a task is later deleted. */
  completedTaskTitles: string[]
  /** Plan chunks ticked off during the session or its break (missing in older sessions). */
  completedChunkTitles?: string[]
  /** Current task and session goal (plan chunk) when the session started. */
  taskTitle?: string
  goalTitle?: string
  /** Quiz answered in the break after this session. */
  quizResults: QuizResult[]
  xpEarned: number
  /** Ran in demo mode: shown in the session list, left out of the weekly view, no XP or streak. */
  test?: boolean
}

/** A site or app that distracted the user. */
export interface SiteStat {
  /** Site/app name taken from the window title (e.g. "YouTube"). */
  site: string
  count: number
  ms: number
}

export interface QuizScore {
  correct: number
  answered: number
  skipped: number
  /** Answers given with a confidence rating, and how well that confidence matched. */
  rated: number
  /** Said "certain" but were wrong: misconceptions to fix first. */
  confidentWrong: number
  /** Said "certain" and were right. */
  confidentRight: number
  /** Said "guessing" but were right: knowledge they didn't trust. */
  guessedRight: number
}

/** Everything the Report page shows for one session. */
export interface SessionReport {
  summary: SessionSummary
  topSites: SiteStat[]
  quiz: QuizScore
  /** Most-missed quiz topics overall. */
  weakTopics: WeakTopic[]
}

/** Where a quiz topic stands, from every answer so far. */
export type MasteryStage = 'needsReview' | 'growing' | 'recovered' | 'mastered'

export interface TopicMastery {
  topic: string
  stage: MasteryStage
  answered: number
  correct: number
  /** Misses still to make up (from weak topics); 0 once recovered. */
  missesLeft: number
  /** Answered "certain" and got it wrong. */
  confidentWrong: number
  lastAnsweredAt: number
}

/** The "Learning" tab: every topic the quiz has asked about. */
export interface LearningReport {
  topics: TopicMastery[]
  answered: number
  correct: number
  /** Topics missed at some point and answered right later. */
  recovered: number
  /** Of answers rated "certain", how many were right (null if none rated). */
  certainRight: number | null
  certainTotal: number
}

export interface DayStat {
  /** Local date, YYYY-MM-DD. */
  date: string
  focusMinutes: number
  sessions: number
}

/** The last 7 days, oldest first. */
export interface WeeklyReport {
  days: DayStat[]
  /** Same as RewardsState.streakDays: days in a row with at least one full study session. */
  streak: number
  focusMinutes: number
  sessions: number
  /** Average focus score over the week's sessions, or null with none. */
  avgFocusScore: number | null
  topSites: SiteStat[]
  overrides: number
  quiz: QuizScore
  tasksCompleted: number
  chunksCompleted: number
}

// ---------- Rewards ----------

export interface RewardsState {
  xp: number
  level: number
  /** Days in a row with at least one full study session (0 once a day is missed). */
  streakDays: number
  /** YYYY-MM-DD of the last day with a full study session. */
  lastStudyDate?: string
  /** True once today has a full study session (today counts toward the streak). */
  studiedToday: boolean
  /** Total XP at which the current level started, and at which the next one starts. */
  levelStartXp: number
  nextLevelXp: number
  unlocked: Accessory[]
  equipped: Accessory[]
  /** The next accessory to unlock, if any are left. */
  nextUnlock?: { accessory: Accessory; level: number; xpToGo: number }
  /** Most recent XP award, for a "+N XP" note. */
  lastGain?: { xp: number; reason: string; at: number }
}

// ---------- Settings ----------
// Settings is derived from its zod schema in ./settings.ts
export type { Settings } from './settings'
