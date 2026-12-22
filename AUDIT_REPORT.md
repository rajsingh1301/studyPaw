# StudyPaw audit report

Date: 2026-12-16 · Scope: `app/` (Electron) and `backend/` (Vercel) on `main` at `9a3d1e2` · Tested on macOS (Apple Silicon); Windows build produced but not run.

## How this was checked

- **Builds:** `app` typecheck ✅, `backend` typecheck ✅, Mac `.dmg` and Windows `.exe` build ✅.
- **Backend:** mock endpoint suite 10/10 ✅; live endpoints (`studypaw-backend.vercel.app`) with real AI ✅.
- **Live AI probes:** lecture vs entertainment titles, Hindi and Japanese titles, a 650-character title, empty task notes, messy notes.
- **In the installed Mac app:** detection, escalation timing, lecture vs MrBeast, Terminal, override, quiz, rewards (earlier sessions), CPU and memory sampling with `top`.
- **Secrets:** tracked files and full git history scanned for Groq/Gemini/Google keys and the app key: none found. Only `.env.example` files are tracked.
- **Contrast:** WCAG ratios computed for the main colour pairs.

**No P0 issues found.** Core flows work end to end; the items below are bugs, risks and polish.

## Issues

| ID | Priority | Area | Problem | How to reproduce | Suggested fix | Effort | Status |
|---|---|---|---|---|---|---|---|
| A1 | P1 | AI / detection | A window title longer than 500 characters is rejected by the backend (400). The app treats any classify failure as "AI unavailable" and **pauses AI checks for 60 s**; meanwhile ambiguous sites (YouTube, Reddit) fall back to "distraction", so a lecture can be flagged. | Study, open a window whose title is > 500 chars (long tab titles, some editors), then a YouTube lecture within 60 s. `curl` the classify endpoint with a 650-char title → `invalid_request`. | Truncate the title to 500 chars in the app before sending (and let the backend truncate instead of reject). Only back off on network/rate-limit errors, not on 400s. | S | Fixed |
| A2 | P1 | Edge case: sleep/wake | No sleep/lock handling. Time asleep counts as study time (report and XP), the timer jumps phases on wake, and an open distraction spans the sleep, wrecking the focus score; the pup may bark right after wake. | Start a study session, open YouTube, close the lid for a few minutes, reopen. | Use Electron `powerMonitor` `suspend`/`lock-screen` to pause the timer (which ends the open distraction and sleeps the pet); resume manually. | S | Fixed |
| A3 | P1 | Report / rewards | Two different "streak" numbers: Report → This week counts any day with a session, Home → Rewards counts only days with a full session. They can disagree on the same day. | Skip a session early today: Report shows streak ≥ 1, Home can show 0. | Make the Report tile use the rewards streak (one definition: a full session per day). | S | Fixed |
| A4 | P1 | Hackathon readiness | No root `README.md`: judges see no overview, setup, features, screenshots, privacy note or demo script. | Open the GitHub repo. | Add a README: pitch, features with screenshots/GIF, retrieval-practice angle, privacy, setup (Mac/Windows), 3-minute demo script. | M | Fixed |
| A5 | P1 | Windows build | The Windows `.exe` was built on macOS and **never run on Windows**. Unsigned (SmartScreen warning); window detection depends on a cross-downloaded native binary. A demo on Windows could break. | Install `app/release/0.1.0/StudyPaw-Setup-0.1.0.exe` on Windows. | Test on a real Windows PC or VM before the demo; document the "More info → Run anyway" step. | M | Open (needs a Windows machine) |
| A6 | P1 | Security | The Groq and Gemini API keys were pasted into a chat. Not in the repo or git history, but they should be treated as exposed. | — | Create new keys, update `backend/.env.local` and the Vercel env vars, redeploy, revoke the old keys. | S | Open (needs the account owner) |
| B1 | P2 | Performance | ~6–15 % CPU while studying (`top`), ~1 % idle; ~320–390 MB RAM across Electron processes. Exact source not proven (hiding the pet didn't change it); likely the once-a-second window check spawning a helper on macOS plus page re-renders. No 1-hour leak test done. | Start a study session; watch Activity Monitor. | Profile; poll every 2 s on macOS or only re-check when the app changes; pause Home animations when the window is hidden. | M | Fixed: measured with `top`, the cost was the pup's CSS animations (60 fps), not window polling. Calm moods now draw at 8 fps and the accessory thumbnails hold still: whole app ~43–64 % → ~8–10 % (Home and pet visible) |
| B2 | P2 | Edge case: multiple monitors | Pet overlay and quiz popup always use the primary display. | Use a second screen as main work area. | Place them on the display with the cursor / the active window, and follow display changes. | S–M | Fixed: pet and quiz follow the screen of the active window (or the pointer) and re-place on screen changes |
| B3 | P2 | Edge case: restart mid-session | Timer state isn't saved: quitting or crashing during study loses the session (no report, no XP). | Start studying, quit and reopen. | Save the timer state and restore (paused) on launch. | M | Fixed: timer, report and rewards save the session; after a quit or crash it comes back paused |
| B4 | P2 | Report | Session summaries always have `xpEarned: 0`; rewards computes XP separately. | Report data after a session. | Rewards writes the XP it awarded into the session summary (or Report reads it). | S | Fixed |
| B5 | P2 | Tasks / report | Plan chunks can't be ticked off, so "chunks completed" can't be reported; only whole tasks. | Plan a task, finish a chunk. | Add a checkbox per chunk; record completions in the session summary. | M | Fixed: checkbox per chunk; chunks done appear in the session and weekly reports |
| B6 | P2 | Pet UX | The bark is a synthesized beep (no `bark.mp3`). | Let the pup reach barking. | Add a short, friendly bark sound file. | S | Fixed: original synthesized bark (`app/scripts/make-bark.py`) |
| B7 | P2 | Accessibility | Contrast below WCAG AA: muted grey text 3.9:1, white on the orange primary buttons 2.95:1 (needs 4.5:1). | Any page. | Darken muted text (e.g. `#6f604f`) and the button orange (e.g. `#c4573b`). | S | Fixed: `#6f604f` muted text, `#b04e34` accent (5.3:1) |
| B8 | P2 | Code quality | No ESLint setup; duplicated `localDate` helpers in `report/compute.ts` and `rewards/rules.ts`; unused IPC channel `ai:classify`. | — | Add ESLint (typescript-eslint); share one date helper; remove the unused channel. | S | Fixed: oxlint (typescript-eslint doesn't support TypeScript 7 yet), one date helper, channel removed |
| B9 | P2 | Security hardening | Windows run with `sandbox: false` (needed for the ESM preload); no `setWindowOpenHandler` / `will-navigate` guard. | — | Build the preload as CommonJS and enable the sandbox; deny new windows and navigation. | S–M | Fixed: sandbox on in every window (CommonJS preload); new windows, navigation and webviews denied |
| B10 | P2 | Backend abuse | `APP_KEY` ships inside the app, so anyone who extracts it can spend the backend's free AI quota; the rate limit is in-memory per instance. | Unpack `app.asar`. | Move the rate limit to a shared store (Upstash Redis via the Vercel Marketplace) and add daily caps per IP. | M | Fixed in code: daily caps per IP and in total; counts shared via Upstash Redis once it is connected on Vercel |
| B11 | P2 | Privacy note | Free tiers of Groq/Gemini may use requests to improve their services; the onboarding note doesn't say so. | Onboarding → Privacy. | Add one line: "Free AI tiers may use this text to improve their models." | S | Open |
| B12 | P2 | Rewards | Test-mode sessions (1 minute) count as full sessions for streak and XP, and fill reports with test data. | Run a test-mode session. | Skip XP/streak (or mark sessions as test) when test mode is on. | S | Fixed: test runs earn no XP or streak and stay out of the weekly view |
| B13 | P2 | Detection limit | The YouTube desktop/web-app window only shows "YouTube" as its title, so lectures can't be told from entertainment there (Home now explains this). | Watch a lecture in the YouTube app. | Known limitation; recommend browser tabs. Optional: offer "allow YouTube for this session" from the pet. | — | Mitigated |

### Not implemented (out of scope today, not bugs)

- **Notion tasks:** only the `TaskSource` interface and a `501` backend placeholder exist (CLAUDE.md marks Notion as "later"). Token storage with `safeStorage` therefore doesn't apply yet.
- **`studypaw://` protocol:** not built and not in the spec.

### Verified working

Timer phases and test mode · escalation (watching 5 s → suspicious → frowning → growling → bark at 20 s) and calm-down · pet sleeps on pause/break · "This is for study" (instant calm, logged) · tasks, plan cache and session goal · break quiz with local and AI grading, skips logged · report and weekly charts · XP, levels, unlocks on the overlay · onboarding · tray · friendly error states · macOS permission notice · Terminal/editors allowed · non-English titles classified correctly · AI quiz asks application questions with correct explanations.

## Top 5 improvements to impress judges

1. **Weak-topic warm-up (retrieval practice):** *(Done in the break quiz: the most-missed topics come back as a 🔁 review question, and a right answer counts a topic down until it's gone.)* at the start of a session the pup asks one quick question on the most-missed weak topic. It closes the learning loop and is easy to explain to judges as spaced retrieval practice.
2. **One-click demo mode:** 10-second phases and 2-second escalation steps, so the whole story (focus → distraction → bark → "for study" → quiz → XP and a new accessory) fits in about 60 seconds on stage.
3. **End-of-session report card from the pup:** a small animated card with focus score, XP gained and a streak flame, shown next to the pet when study ends, before the quiz.
4. **Smart allow suggestions:** when the same site is marked "for study" twice, the pup offers to add it to the allowlist, so it learns your study sources.
5. **Shareable weekly card:** export the weekly report (focus minutes, streak, pet with accessories) as an image for social media, with the pet as the mascot.
