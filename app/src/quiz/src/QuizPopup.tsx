import { useEffect, useState, type ReactNode } from 'react'
import { IPC } from '@shared/ipc'
import type { Confidence, PetMood, QuizQuestion, QuizState } from '@shared/types'
import { Dog } from '../../overlay/src/Dog'
import { SessionCard } from './SessionCard'
import '../../overlay/src/dog.css'
import './quiz.css'

const invoke = (channel: Parameters<typeof window.studypaw.invoke>[0], ...args: unknown[]) =>
  void window.studypaw.invoke(channel, ...args)

export function QuizPopup() {
  const [state, setState] = useState<QuizState | null>(null)

  useEffect(() => {
    void window.studypaw.invoke<QuizState | null>(IPC.quiz.getState).then(setState)
    return window.studypaw.on<QuizState>(IPC.quiz.state, setState)
  }, [])

  if (!state) return null
  const q = state.questions[state.index]
  const last = state.results.at(-1)
  const lastIsCurrent = last && q && last.questionId === q.id

  let mood: PetMood = 'watching'
  if (state.step === 'feedback' && lastIsCurrent) mood = last.correct ? 'happy' : 'frowning'
  if (state.step === 'done') mood = state.results.some((r) => r.correct) ? 'happy' : 'idle'
  if (state.step === 'error' || state.step === 'selfGrade') mood = 'idle'

  return (
    <div className="quiz">
      <button className="quiz-close" title="Close (skips the rest)" onClick={() => invoke(IPC.quiz.close)}>
        ×
      </button>
      <div className="quiz-head">
        <div className="quiz-pet">
          <Dog mood={mood} accessories={[]} />
        </div>
        <div className="quiz-bubble">
          <Bubble state={state} q={q} />
        </div>
      </div>
      <div className="quiz-body">
        <Body state={state} q={q} />
      </div>
    </div>
  )
}

/** What the pup says. */
function Bubble({ state, q }: { state: QuizState; q?: QuizQuestion }): ReactNode {
  const last = state.results.at(-1)
  switch (state.step) {
    case 'askContent':
      return 'Break time! What did you just study?'
    case 'loading':
      return 'Hmm… let me think of a good question.'
    case 'question':
      return q?.question
    case 'grading':
      return 'Let me check that…'
    case 'selfGrade':
      return "I can't reach my grader right now. Here's a good answer — how did you do?"
    case 'feedback':
      return last?.correct ? 'Yes! Good job! 🐾' : 'Not quite — here’s why.'
    case 'done': {
      const answered = state.results.filter((r) => !r.skipped)
      const right = answered.filter((r) => r.correct).length
      return answered.length === 0 ? 'No worries. Enjoy your break!' : `You got ${right} of ${state.questions.length}. Enjoy your break!`
    }
    case 'error':
      return state.error ?? 'Something went wrong.'
  }
}

const CONFIDENCE_CHOICES: { id: Confidence; label: string }[] = [
  { id: 'guess', label: 'Guessing' },
  { id: 'fairlySure', label: 'Fairly sure' },
  { id: 'certain', label: 'Certain' }
]

/** "How sure are you?" before answering: knowing what you don't know is part of learning. */
function ConfidencePicker({ value, onChange }: { value: Confidence | null; onChange: (c: Confidence | null) => void }) {
  return (
    <div className="quiz-confidence" role="radiogroup" aria-label="How sure are you?">
      <span className="quiz-confidence-label">How sure?</span>
      {CONFIDENCE_CHOICES.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={value === c.id}
          className={value === c.id ? 'quiz-chip on' : 'quiz-chip'}
          onClick={() => onChange(value === c.id ? null : c.id)}
        >
          {c.label}
        </button>
      ))}
    </div>
  )
}

/** How the answer compares with how sure they were. */
function CalibrationNote({ correct, confidence }: { correct: boolean; confidence?: Confidence }) {
  let note: string | null = null
  if (confidence === 'certain' && !correct) note = 'You were sure about this one. That makes it the most useful mistake to fix: it will come back first.'
  else if (confidence === 'guess' && correct) note = 'You guessed, and got it. You know more than you think.'
  else if (confidence === 'certain' && correct) note = 'Sure and right: that one has stuck.'
  return note ? <div className="quiz-calibration">{note}</div> : null
}

function Body({ state, q }: { state: QuizState; q?: QuizQuestion }) {
  const [text, setText] = useState('')
  const [confidence, setConfidence] = useState<Confidence | null>(null)
  // Clear the text box and confidence for each new step/question.
  useEffect(() => {
    setText('')
    setConfidence(null)
  }, [state.step, state.index])
  const submit = (given: number | string) => invoke(IPC.quiz.answer, q!.id, given, confidence ?? undefined)

  const counter = q && state.questions.length > 0 && (
    <div className="quiz-meta">
      Question {state.index + 1} of {state.questions.length} · {q.review ? '🔁 Review: ' : ''}{q.topic}
    </div>
  )

  switch (state.step) {
    case 'askContent':
      return (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (text.trim()) invoke(IPC.quiz.submitContent, text)
          }}
        >
          <input
            className="quiz-input"
            autoFocus
            maxLength={2000}
            placeholder={state.suggestion ? `e.g. ${state.suggestion}` : 'e.g. Photosynthesis, chapter 8'}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="quiz-actions">
            <button type="button" className="quiz-link" onClick={() => invoke(IPC.quiz.close)}>
              Skip quiz
            </button>
            <button type="submit" className="quiz-btn primary" disabled={!text.trim()}>
              Quiz me
            </button>
          </div>
        </form>
      )

    case 'loading':
    case 'grading':
      return <div className="quiz-dots" aria-label="Loading"><span /><span /><span /></div>

    case 'question':
      if (!q) return null
      return (
        <>
          {counter}
          <ConfidencePicker value={confidence} onChange={setConfidence} />
          {q.type === 'multipleChoice' ? (
            <div className="quiz-options">
              {q.options.map((opt, i) => (
                <button key={i} className="quiz-option" onClick={() => submit(i)}>
                  {opt}
                </button>
              ))}
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (text.trim()) submit(text)
              }}
            >
              <textarea
                className="quiz-input"
                autoFocus
                rows={3}
                maxLength={2000}
                placeholder="Your answer, in your own words"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && text.trim()) submit(text)
                }}
              />
              <div className="quiz-actions">
                <button type="button" className="quiz-link" onClick={() => invoke(IPC.quiz.skip, q.id)}>
                  Skip
                </button>
                <button type="submit" className="quiz-btn primary" disabled={!text.trim()}>
                  Check
                </button>
              </div>
            </form>
          )}
          {q.type === 'multipleChoice' && (
            <div className="quiz-actions">
              <button className="quiz-link" onClick={() => invoke(IPC.quiz.skip, q.id)}>
                Skip
              </button>
            </div>
          )}
        </>
      )

    case 'selfGrade':
      if (!q) return null
      return (
        <>
          {counter}
          <div className="quiz-card">
            <div className="quiz-label">A good answer</div>
            {q.answer}
            <div className="quiz-explain">{q.explanation}</div>
          </div>
          <div className="quiz-actions">
            <button className="quiz-link" onClick={() => invoke(IPC.quiz.skip, q.id)}>
              Skip
            </button>
            <button className="quiz-btn" onClick={() => invoke(IPC.quiz.selfGrade, false)}>
              I missed it
            </button>
            <button className="quiz-btn primary" onClick={() => invoke(IPC.quiz.selfGrade, true)}>
              I got it
            </button>
          </div>
        </>
      )

    case 'feedback': {
      const last = state.results.at(-1)
      if (!q || !last) return null
      const isLast = state.index + 1 >= state.questions.length
      return (
        <>
          {counter}
          <div className={last.correct ? 'quiz-card good' : 'quiz-card bad'}>
            {q.type === 'multipleChoice' && typeof last.answer === 'number' && (
              <div className="quiz-label">
                You picked: {q.options[last.answer]}
                {!last.correct && <> · Answer: {q.answer}</>}
              </div>
            )}
            {q.type === 'shortAnswer' && !last.correct && <div className="quiz-label">A good answer: {q.answer}</div>}
            <div className="quiz-explain">{last.explanation}</div>
            <CalibrationNote correct={last.correct} confidence={last.confidence} />
            {!last.correct && <div className="quiz-weak">Saved “{q.topic}” to review later.</div>}
          </div>
          <div className="quiz-actions">
            <button className="quiz-btn primary" autoFocus onClick={() => invoke(IPC.quiz.next)}>
              {isLast ? 'Finish' : 'Next question'}
            </button>
          </div>
        </>
      )
    }

    case 'done':
      return (
        <>
          <SessionCard sessionId={state.sessionId} results={state.results} />
          <div className="quiz-actions">
            <button className="quiz-btn primary" autoFocus onClick={() => invoke(IPC.quiz.close)}>
              Close
            </button>
          </div>
        </>
      )

    case 'error':
      return (
        <div className="quiz-actions">
          <button className="quiz-link" onClick={() => invoke(IPC.quiz.close)}>
            Skip quiz
          </button>
          <button className="quiz-btn primary" onClick={() => invoke(IPC.quiz.retry)}>
            Try again
          </button>
        </div>
      )
  }
}
