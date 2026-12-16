import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QuizPopup } from './QuizPopup'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QuizPopup />
  </StrictMode>
)
