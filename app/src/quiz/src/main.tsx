import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/atkinson-hyperlegible-next'
import { QuizPopup } from './QuizPopup'
import { IPC } from '@shared/ipc'
import { ErrorBoundary } from '../../renderer/src/components/ErrorBoundary'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary
      fallback={() => (
        <div className="quiz">
          <div className="quiz-bubble">Oops — the quiz hit a snag. You can skip it this time.</div>
          <div className="quiz-actions">
            <button className="quiz-btn primary" onClick={() => void window.studypaw.invoke(IPC.quiz.close)}>
              Close
            </button>
          </div>
        </div>
      )}
    >
      <QuizPopup />
    </ErrorBoundary>
  </StrictMode>
)
