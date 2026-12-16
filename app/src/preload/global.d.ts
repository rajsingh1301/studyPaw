import type { StudyPawApi } from '@shared/api'

declare global {
  interface Window {
    studypaw: StudyPawApi
  }
}
