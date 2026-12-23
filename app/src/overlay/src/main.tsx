import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/atkinson-hyperlegible-next'
import { Overlay } from './Overlay'
import { ErrorBoundary } from '../../renderer/src/components/ErrorBoundary'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* The pet must never show an error card on top of the user's screen: hide and retry. */}
    <ErrorBoundary fallback={(reset) => { setTimeout(reset, 3000); return null }}>
      <Overlay />
    </ErrorBoundary>
  </StrictMode>
)
