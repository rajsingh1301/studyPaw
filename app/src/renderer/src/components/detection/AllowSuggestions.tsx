import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'

/** "You keep using X for study. Always allow it?" for sites marked "for study" in several sessions. */
export function AllowSuggestions() {
  const [sites, setSites] = useState<string[]>([])
  useEffect(() => {
    void window.studypaw.invoke<string[]>(IPC.detection.suggestions).then(setSites)
    return window.studypaw.on<string[]>(IPC.detection.suggestionsChanged, setSites)
  }, [])
  if (!sites.length) return null

  const answer = (channel: typeof IPC.detection.acceptSuggestion | typeof IPC.detection.dismissSuggestion, site: string) =>
    void window.studypaw.invoke<string[]>(channel, site).then(setSites)

  return (
    <div className="allow-suggestions">
      {sites.slice(0, 3).map((site) => (
        <div key={site} className="allow-suggestion">
          <span>
            🐾 You've marked <b>{site}</b> as study in more than one session. Always allow it?
          </span>
          <span className="allow-actions">
            <button className="btn small primary" onClick={() => answer(IPC.detection.acceptSuggestion, site)}>
              Always allow
            </button>
            <button className="btn small" onClick={() => answer(IPC.detection.dismissSuggestion, site)}>
              No
            </button>
          </span>
        </div>
      ))}
    </div>
  )
}
