import { useEffect, useRef, useState, type FormEvent } from 'react'
import { IPC, type IpcChannel } from '@shared/ipc'
import { timeAgo, useNotion } from './useNotion'
import './notion.css'

const INTEGRATIONS_URL = 'https://www.notion.so/profile/integrations'
const openNotion = (url: string) => void window.studypaw.invoke(IPC.notion.open, url)

/** The "Connect Notion" box: what to do, a place to paste the key, and Connect. */
function ConnectDialog({ open, onClose, error, oneClick }: { open: boolean; onClose: () => void; error?: string; oneClick: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      // Ready to paste straight away.
      inputRef.current?.focus()
    }
    if (!open && d.open) d.close()
  }, [open])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!key.trim()) return
    setBusy(true)
    await window.studypaw.invoke(IPC.notion.connectKey, key.trim())
    setBusy(false)
    setKey('')
  }

  return (
    <dialog ref={ref} className="notion-dialog" aria-labelledby="notion-dialog-title" onClose={onClose} onCancel={onClose}>
      <form onSubmit={(e) => void submit(e)}>
        <header className="notion-dialog-head">
          <NotionLogo />
          <h3 id="notion-dialog-title">Connect Notion</h3>
          <button type="button" className="notion-dialog-x" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <p className="notion-dialog-intro">Bring your Notion task lists and to-dos into StudyPaw. It takes about a minute.</p>

        {oneClick && (
          <>
            <button type="button" className="btn primary notion-signin" onClick={() => void window.studypaw.invoke(IPC.notion.connect)}>
              Sign in with Notion
            </button>
            <div className="notion-or">or connect with a key</div>
          </>
        )}

        <ol className="notion-steps">
          <li>
            <button type="button" className="link-btn" onClick={() => openNotion(INTEGRATIONS_URL)}>
              Open Notion integrations
            </button>{' '}
            and click <b>New integration</b>. Name it <b>StudyPaw</b> and save.
          </li>
          <li>
            Copy the <b>Internal Integration Secret</b> and paste it below.
          </li>
          <li>
            In Notion, open your task list or to-do page, click <b>•••</b> → <b>Connections</b> → <b>StudyPaw</b>.
          </li>
        </ol>

        <label className="notion-key-label" htmlFor="notion-key">
          Notion key
        </label>
        <input
          id="notion-key"
          ref={inputRef}
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="ntn_…"
          autoComplete="off"
          spellCheck={false}
        />
        {error && <div className="notion-error">{error}</div>}
        <div className="notion-key-help muted">Stored only on this computer, encrypted.</div>

        <footer className="notion-dialog-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy || !key.trim()}>
            {busy ? 'Connecting…' : 'Connect'}
          </button>
        </footer>
      </form>
    </dialog>
  )
}

const NotionLogo = () => (
  <div className="notion-logo" aria-hidden>
    N
  </div>
)

/** Connect Notion in one click; once connected, what was found and Sync / Disconnect. */
export function NotionCard({ compact = false, hideWhenConnected = false }: { compact?: boolean; hideWhenConnected?: boolean }) {
  const status = useNotion()
  const [confirm, setConfirm] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [showShareHint, setShowShareHint] = useState(false)
  // Close the box once Notion is connected.
  useEffect(() => {
    if (status?.connected) setDialogOpen(false)
  }, [status?.connected])
  if (!status || (hideWhenConnected && status.connected && !status.error)) return null

  const invoke = (channel: IpcChannel) => void window.studypaw.invoke(channel)

  if (status.connecting) {
    return (
      <div className="notion-card">
        <NotionLogo />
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
        <NotionLogo />
        <div className="notion-main">
          <div className="notion-title">Notion</div>
          <div className="notion-sub">Bring in your task lists and to-dos{compact ? '' : ', and your pup plans your day from them'}.</div>
        </div>
        <button className="btn primary" onClick={() => setDialogOpen(true)}>
          Connect
        </button>
        <ConnectDialog open={dialogOpen} onClose={() => setDialogOpen(false)} error={status.error} oneClick={status.oneClick === true} />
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
