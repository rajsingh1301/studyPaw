import { z } from 'zod'

// Request bodies (validated on the way in) and model outputs (validated on the
// way out, and also sent to Gemini as the JSON response schema).

const text = (max: number) => z.string().trim().max(max)

// ---------- /api/ai/plan ----------
export const PlanRequest = z.object({
  taskTitle: text(200).min(1),
  taskNotes: text(4000).default(''),
  studyMinutes: z.number().int().min(5).max(180).default(25)
})
export const PlanOutput = z.object({
  chunks: z
    .array(
      z.object({
        title: text(120).min(1).describe('Short name for this chunk of work'),
        estimatedSessions: z.number().int().min(1).max(8).describe('How many study sessions this chunk needs'),
        goal: text(300).min(1).describe('Concrete, checkable outcome for this chunk')
      })
    )
    .min(1)
    .max(12)
})

// ---------- /api/ai/classify ----------
// Long titles are cut, not rejected: the start of a title says enough to classify it.
const clipped = (max: number) => z.string().trim().transform((s) => s.slice(0, max).trim())
export const ClassifyRequest = z.object({
  windowTitle: clipped(500).pipe(z.string().min(1)),
  currentTaskTitle: clipped(200).optional()
})
export const ClassifyOutput = z.object({
  label: z.enum(['study', 'distraction']),
  reason: text(200).min(1).describe('One short sentence explaining the label')
})

// ---------- /api/ai/quiz ----------
export const QuizRequest = z.object({
  content: text(8000).min(1),
  /** Topics the student got wrong in earlier quizzes; one question may review one of them. */
  reviewTopics: z.array(text(80).min(1)).max(3).default([])
})
const QuizQuestion = z
  .object({
    type: z.enum(['multipleChoice', 'shortAnswer']),
    topic: text(80).min(1).describe('Short topic name, used to track weak topics'),
    question: text(600).min(1),
    options: z.array(text(200).min(1)).max(6).describe('3-5 options for multipleChoice; empty for shortAnswer'),
    answer: text(600).min(1).describe('For multipleChoice: the exact text of the correct option'),
    explanation: text(800).min(1).describe('Why the answer is right, to show when the user gets it wrong')
  })
  .superRefine((q, ctx) => {
    if (q.type === 'multipleChoice') {
      if (q.options.length < 3) ctx.addIssue({ code: 'custom', message: 'multipleChoice needs 3-5 options' })
      if (!q.options.includes(q.answer)) ctx.addIssue({ code: 'custom', message: 'answer must be one of the options' })
    } else if (q.options.length > 0) {
      ctx.addIssue({ code: 'custom', message: 'shortAnswer must have no options' })
    }
  })
export const QuizOutput = z.object({ questions: z.array(QuizQuestion).min(1).max(2) })

// ---------- /api/ai/grade ----------
export const GradeRequest = z.object({
  question: text(1000).min(1),
  expectedAnswer: text(1000).min(1),
  userAnswer: text(2000)
})
export const GradeOutput = z.object({
  correct: z.boolean(),
  explanation: text(800).min(1).describe('Feedback for the student; explain the right answer if they were wrong')
})

// ---------- /api/notion/token ----------
export const NotionTokenRequest = z.object({ code: z.string().trim().min(1).max(512) })
export const NotionRefreshRequest = z.object({ refreshToken: z.string().trim().min(1).max(2048) })

// ---------- /api/ai/agenda ----------
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
export const AgendaRequest = z.object({
  today: isoDate,
  studyMinutes: z.number().int().min(5).max(180).default(25),
  /** How many study sessions the student has today. */
  sessions: z.number().int().min(1).max(16).default(4),
  tasks: z
    .array(
      z.object({
        id: text(100).min(1),
        title: text(200).min(1),
        notes: text(1500).default(''),
        dueDate: isoDate.optional(),
        status: z.enum(['todo', 'inProgress']).default('todo'),
        list: text(120).optional()
      })
    )
    .min(1)
    .max(40)
})
const place = text(60).min(1)
export const AgendaOutput = z.object({
  message: text(300).min(1).describe("The pup's short, friendly summary of today's plan, addressed to the student"),
  items: z
    .array(
      z.object({
        taskId: text(100).min(1).describe('The id of one of the given tasks, exactly as given'),
        sessions: z.number().int().min(1).max(8).describe('Study sessions to spend on it today'),
        why: text(200).min(1).describe('One short sentence: why this task, now'),
        stayOn: z.array(place).max(6).describe('Apps or websites to work in for this task, as their names appear in window titles'),
        avoid: z.array(place).max(6).describe('Apps or websites most likely to pull the student away from this task')
      })
    )
    .min(1)
    .max(8)
})
