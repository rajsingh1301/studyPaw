import { useState, type FormEvent } from 'react'
import { IPC, type IpcChannel } from '@shared/ipc'
import { timeAgo, useNotion } from './useNotion'
import './notion.css'

const INTEGRATIONS_URL = 'https://www.notion.so/profile/integrations'
const openNotion = (url: string) => void window.studypaw.invoke(IPC.notion.open, url)

/** Connect with your own Notion key: three short steps, no server setup needed. */
function KeySteps({ error, compact }: { error?: string; compact: boolean }) {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!key.trim()) return
    setBusy(true)
    await window.studypaw.invoke(IPC.notion.connectKey, key.trim())
    setBusy(false)
    setKey('')
  }

  return (
    <ol className={compact ? 'notion-steps compact' : 'notion-steps'}>
      <li>
        <b>Make a key in Notion.</b>{' '}
        <button type="button" className="link-btn" onClick={() => openNotion(INTEGRATIONS_URL)}>
          Open Notion integrations
        </button>
        , click <b>New integration</b>, name it StudyPaw and save. Copy the <b>Internal Integration Secret</b>.
      </li>
      <li>
        <b>Paste it here.</b>
        <form className="notion-key" onSubmit={(e) => void submit(e)}>
          <input
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="ntn_…"
            aria-label="Notion key"
            autoComplete="off"
            spellCheck={false}
          />
          <button className="btn primary" disabled={busy || !key.trim()}>
            {busy ? 'Connecting…' : 'Connect'}
          </button>
        </form>
        {error && <div className="notion-error">{error}</div>}
      </li>
      <li>
        <b>Share your task pages with it.</b> In Notion, open a task list or a page with to-dos, click <b>•••</b> → <b>Connections</b> → <b>StudyPaw</b>.
      </li>
    </ol>
  )
}

/** Connect Notion in one click; once connected, what was found and Sync / Disconnect. */
export function NotionCard({ compact = false, hideWhenConnected = false }: { compact?: boolean; hideWhenConnected?: boolean }) {
  const status = useNotion()
  const [confirm, setConfirm] = useState(false)
  const [useKey, setUseKey] = useState(false)
  const [showShareHint, setShowShareHint] = useState(false)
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
    const keyFlow = status.oneClick !== true || useKey
    return (
      <div className="notion-card notion-connect">
        <div className="notion-logo" aria-hidden>N</div>
        <div className="notion-main">
          <div className="notion-title">Bring your tasks from Notion</div>
          {!compact && !keyFlow && (
            <div className="notion-sub">
              Your to-do lists and task databases show up here, and your pup plans your day from them. You choose which pages to share; StudyPaw only reads task titles and notes.
            </div>
          )}
          {keyFlow ? (
            <KeySteps error={status.error} compact={compact} />
          ) : (
            <>
              {status.error && <div className="notion-error">{status.error}</div>}
              <button className="link-btn notion-alt" onClick={() => setUseKey(true)}>
                Connect with a Notion key instead
              </button>
            </>
          )}
        </div>
        {!keyFlow && (
          <button className="btn primary" onClick={() => invoke(IPC.notion.connect)}>
            Connect Notion
          </button>
        )}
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
            {status.method === 'key' ? (
              <>
                No tasks found yet. In Notion, open your task list or to-do page, click <b>•••</b> → <b>Connections</b> → <b>StudyPaw</b>, then press <b>Sync now</b>.
              </>
            ) : (
              <>
                No tasks found yet. Use <b>Share more pages</b> to pick a task database or a page with to-do checkboxes.
              </>
            )}
          </div>
        )}
        {showShareHint && status.method === 'key' && (
          <div className="notion-sub">
            In Notion, open the page, click <b>•••</b> → <b>Connections</b> → <b>StudyPaw</b>. Then press <b>Sync now</b>.
          </div>
        )}
        {status.error && <div className="notion-error">{status.error}</div>}
      </div>
      <div className="notion-actions">
        <button className="btn small" disabled={status.syncing} onClick={() => invoke(IPC.notion.sync)}>
          Sync now
        </button>
        <button
          className="btn small"
          onClick={() => (status.method === 'key' ? setShowShareHint(!showShareHint) : invoke(IPC.notion.connect))}
          title="Pick more Notion pages to share with StudyPaw"
        >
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
