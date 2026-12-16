import type { IpcChannel } from './ipc'

/** The API the preload script exposes to renderer and overlay as `window.studypaw`. */
export interface StudyPawApi {
  /** Request/response call to the main process. */
  invoke<T = unknown>(channel: IpcChannel, ...args: unknown[]): Promise<T>
  /** Subscribe to a main-process push; returns an unsubscribe function. */
  on<T = unknown>(channel: IpcChannel, listener: (payload: T) => void): () => void
}
