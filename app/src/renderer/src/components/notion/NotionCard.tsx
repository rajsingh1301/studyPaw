import { useState } from 'react'
import { IPC, type IpcChannel } from '@shared/ipc'
import { timeAgo, useNotion } from './useNotion'
import './notion.css'

/** Connect Notion in one click; once connected, what was found and Sync / Disconnect. */
export function NotionCard({ compact = false, hideWhenConnected = false }: { compact?: boolean; hideWhenConnected?: boolean }) {
  const status = useNotion()
  const [confirm, setConfirm] = useState(false)
  if (!status || (hideWhenConnected && status.connected && !status.error)) return null

  const invoke = (channel: IpcChannel) => void window.studypaw.invoke(channel)

  if (status.connecting) {
    return (
      <div className="notion-card">
        <div className="notion-logo" aria-hidden>N</div>
        <div className="notion-main">
          <div className="notion-title">Waiting for Notion…</div>
          <div className="notion-sub">
            In the browser tab that just opened, pick the pages or databases with your tasks, then click <b>Allow access</b>.
          </div>
        </div>
        <button className="btn" onClick={() => invoke(IPC.notion.cancelConnect)}>
          Cancel
        </button>
      </div>
    )
  }

  if (!status.connected) {
    return (
      <div className="notion-card">
        <div className="notion-logo" aria-hidden>N</div>
        <div className="notion-main">
          <div className="notion-title">Bring your tasks from Notion</div>
          {!compact && (
            <div className="notion-sub">
              Your to-do lists and task databases show up here, and your pup plans your day from them. You choose which pages to share; StudyPaw only reads task titles and notes.
            </div>
          )}
          {status.error && <div className="notion-error">{status.error}</div>}
        </div>
        <button className="btn primary" onClick={() => invoke(IPC.notion.connect)}>
          Connect Notion
        </button>
      </div>
    )
  }

  const lists = status.lists.length ? ` from ${status.lists.slice(0, 3).join(', ')}${status.lists.length > 3 ? ` and ${status.lists.length - 3} more` : ''}` : ''
  return (
    <div className="notion-card connected">
      <div className="notion-logo" aria-hidden>N</div>
      <div className="notion-main">
        <div className="notion-title">
          ✓ Connected{status.workspaceName ? ` to ${status.workspaceName}` : ' to Notion'}
        </div>
        <div className="notion-sub">
          {status.syncing
            ? 'Syncing…'
            : `${status.openTasks} open task${status.openTasks === 1 ? '' : 's'}${lists}${status.lastSyncAt ? ` · synced ${timeAgo(status.lastSyncAt)}` : ''}`}
        </div>
        {status.openTasks === 0 && !status.syncing && !status.error && (
          <div className="notion-sub">
            No tasks found yet. Use <b>Share more pages</b> to pick a task database or a page with to-do checkboxes.
          </div>
        )}
        {status.error && <div className="notion-error">{status.error}</div>}
      </div>
      <div className="notion-actions">
        <button className="btn small" disabled={status.syncing} onClick={() => invoke(IPC.notion.sync)}>
          Sync now
        </button>
        <button className="btn small" onClick={() => invoke(IPC.notion.connect)} title="Pick more Notion pages to share with StudyPaw">
          Share more pages
        </button>
        {confirm ? (
          <>
            <button className="btn small danger" onClick={() => (setConfirm(false), invoke(IPC.notion.disconnect))}>
              Disconnect?
            </button>
            <button className="btn small" onClick={() => setConfirm(false)}>
              Keep
            </button>
          </>
        ) : (
          <button className="btn small" onClick={() => setConfirm(true)}>
            Disconnect
          </button>
        )}
      </div>
    </div>
  )
}
