/**
 * App configuration. These values are NOT secrets: the Gemini key lives only
 * in the backend. APP_KEY just identifies this client to the backend
 * (sent as the X-App-Key header).
 *
 * Override at build/dev time with MAIN_VITE_BACKEND_URL / MAIN_VITE_APP_KEY
 * (e.g. in app/.env, which is git-ignored).
 */
export const config = {
  BACKEND_URL: import.meta.env.MAIN_VITE_BACKEND_URL ?? 'http://localhost:3000',
  APP_KEY: import.meta.env.MAIN_VITE_APP_KEY ?? 'REPLACE_WITH_APP_KEY'
} as const
