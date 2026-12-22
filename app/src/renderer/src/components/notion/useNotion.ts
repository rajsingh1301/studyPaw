import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { NotionStatus } from '@shared/types'

/** Live Notion connection status from the main process. */
export function useNotion(): NotionStatus | null {
  const [status, setStatus] = useState<NotionStatus | null>(null)
  useEffect(() => {
    void window.studypaw.invoke<NotionStatus>(IPC.notion.status).then(setStatus)
    return window.studypaw.on<NotionStatus>(IPC.notion.changed, setStatus)
  }, [])
  return status
}

export function timeAgo(ms: number, now = Date.now()): string {
  const min = Math.round((now - ms) / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  const h = Math.round(min / 60)
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`
}
