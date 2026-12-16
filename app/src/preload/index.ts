import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC, type IpcChannel } from '@shared/ipc'
import type { StudyPawApi } from '@shared/api'

const allowed = new Set<string>(
  Object.values(IPC).flatMap((group) => Object.values(group) as string[])
)

function check(channel: IpcChannel): void {
  if (!allowed.has(channel)) throw new Error(`Blocked IPC channel: ${channel}`)
}

const api: StudyPawApi = {
  invoke(channel, ...args) {
    check(channel)
    return ipcRenderer.invoke(channel, ...args)
  },
  on(channel, listener) {
    check(channel)
    const wrapped = (_e: IpcRendererEvent, payload: unknown): void => listener(payload as never)
    ipcRenderer.on(channel, wrapped)
    return () => ipcRenderer.off(channel, wrapped)
  }
}

contextBridge.exposeInMainWorld('studypaw', api)
