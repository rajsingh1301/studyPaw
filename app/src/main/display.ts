import { screen, type Display, type Rectangle } from 'electron'

// Which screen the pet (and its quiz popup) live on: the one with the window
// the user is working in, falling back to the one with the mouse pointer.

let followed: number | null = null

export function petDisplay(): Display {
  return (
    screen.getAllDisplays().find((d) => d.id === followed) ??
    screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  )
}

/** The active window is at `bounds`; returns true when that's a different screen, so the pet should move. */
export function followWindow(bounds: Rectangle): boolean {
  if (bounds.width <= 0 || bounds.height <= 0) return false
  const id = screen.getDisplayMatching(bounds).id
  if (id === followed) return false
  followed = id
  return true
}
