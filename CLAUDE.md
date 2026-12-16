# StudyPaw

A desktop study companion app (Windows first, macOS nice-to-have). A cute pet watches the user study, gets angry and barks when they get distracted, and quizzes them at breaks on what they studied.

## Structure

- `/app`: Electron + Vite + React + TypeScript desktop app
- `/backend`: Vercel serverless backend that holds all secrets

## Stack

- Electron, React, TypeScript
- Local JSON storage
- `get-windows` (formerly `active-win`)
- Recharts
- zod
- AI: Vercel AI Gateway via the AI SDK (`ai`), called **only** from `/backend`, in `backend/lib/ai.ts`, so the provider can be swapped later. On Vercel it authenticates with the project's OIDC token (no AI provider key).

## Features

1. **Custom Pomodoro timer**: the user sets study, break and long-break lengths, and how many sessions come before a long break.
2. **Pet overlay**: a small transparent, always-on-top, click-through window in a screen corner with an ORIGINAL cute dog (SVG + CSS, not based on any existing character). Moods: idle, happy, watching, suspicious, frowning, growling, barking, sleeping.
3. **Distraction detection**: read the active window title every second; blocklist/allowlist + AI classification for ambiguous titles.
4. **Escalation**: on a distraction during study, the pet escalates step by step over ~20s and barks; it calms down gradually when the user returns. Only active during study phases; the pet sleeps during breaks.
5. **"This is for study" button**: calms the pet, allows that title for the session, logs the override.
6. **Tasks**: a local task manager for now. A Notion connector comes LATER through a `TaskSource` interface.
7. **AI planner**: split a task into pomodoro-sized chunks with time estimates.
8. **Break quiz**: 1–2 AI questions at each break, testing understanding and application of what was studied; explanations for wrong answers; weak topics saved.
9. **Session report + weekly view**: focus score, distraction timeline, top distracting sites, overrides, tasks done, quiz results, streak.
10. **Streaks + rewards**: pet XP, levels, unlockable accessories (hat, scarf, glasses, bowtie).

## Rules

- **No secrets in the app.** AI credentials live only on the backend (AI Gateway via Vercel OIDC). The app calls the backend with an `X-App-Key` header.
- **Privacy:** no screenshots; only window titles and task text leave the device; never send browsing history. Use AI models with zero data retention and no training on prompts.
- Bark volume is adjustable, and there is a visual-only mode.
- **Folder ownership:**
  - `app/src/main/timer`
  - `app/src/overlay`
  - `app/src/main/detection`
  - `app/src/main/tasks`
  - `app/src/main/ai`
  - `app/src/main/report`
  - `app/src/main/rewards`
  - `app/src/renderer`
  - `backend/`
- **Shared types and IPC channel names live ONLY in `app/src/shared`.** Never redefine them elsewhere.
- Multiple agents may work in parallel on separate git branches: stay inside your assigned folders, and only change `app/src/shared` if your task says so.
- Build one feature at a time; working features over polish.

## Git workflow

- Commit and push after every small, self-contained change (one logical step per commit), not in large batches.
- Write clear, specific commit messages describing that one change.
- Never commit secrets (`.env`, API keys).
- Do not add `Co-Authored-By` trailers or any AI attribution to commit messages or PR descriptions.
