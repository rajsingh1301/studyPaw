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
