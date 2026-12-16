# 🐾 StudyPaw

**A desktop study buddy that keeps you focused and checks you actually learned something.**

A small cartoon pup sits in the corner of your screen while you study. Open Instagram mid-session and it gets suspicious, then frowns, growls and finally barks. Go back to your notes and it calms down. At every break it asks you one or two questions about what you just studied, so the break becomes retrieval practice instead of doom-scrolling.

Windows first, macOS supported. Electron + React + TypeScript app with a small Vercel backend for the AI.

<p align="center">
  <img src="docs/screenshots/pet-happy.png" width="140" alt="The StudyPaw pup, happy">
  &nbsp;&nbsp;&nbsp;
  <img src="docs/screenshots/pet-barking.png" width="140" alt="The StudyPaw pup, barking WOOF!">
</p>

| Home | Weekly report |
|---|---|
| ![Home: Pomodoro timer, current task, pet level, streak and accessories](docs/screenshots/home.png) | ![This week: streak, focused hours, focus score, charts and top distracting sites](docs/screenshots/week.png) |
| **Session report** | **Tasks** |
| ![Session report: focus score, distraction timeline, top sites, work done](docs/screenshots/report.png) | ![Tasks with AI "Plan" button](docs/screenshots/tasks.png) |

<sub>Screenshots use sample data.</sub>

## Why it helps you learn

- **Focus you can see.** The pup reacts within seconds, which is a gentler nudge than a site blocker and harder to ignore than a timer.
- **Retrieval practice at every break.** Questions are generated from your current task and notes and test understanding and application, not trivia. Wrong answers get a short explanation, and missed topics are saved as *weak topics*.
- **Planning that fits a Pomodoro.** The AI splits a big task ("Revise dynamic programming") into chunks of 1–N study sessions, each with a concrete goal.
- **Honest feedback.** A focus score per session, a distraction timeline, your top distracting sites, and a weekly view.

## Features

1. **Custom Pomodoro timer:** study, break and long-break lengths, sessions before a long break, and a 1-minute test mode for demos.
2. **Pet overlay:** an original SVG/CSS dog in a screen corner. It is transparent, always on top and click-through, so it never blocks your clicks. Moods: idle, happy, watching, suspicious, frowning, growling, barking and sleeping. It sleeps during breaks and when the timer is paused.
3. **Distraction detection:** the active window title is read once a second and checked against an allowlist and a blocklist. Ambiguous sites (YouTube, Reddit) and unknown windows are classified by AI from the title alone, and each title is asked about only once per session.
4. **Escalation:** during study the pup goes suspicious (5 s), frowning (10 s), growling (15 s), then barks (20 s) and keeps barking every 10 s. It calms down step by step when you return. Every timing is adjustable.
5. **"This is for study":** a button on Home and in the tray calms the pup, allows that window for the rest of the session, and logs the override in your report.
6. **Tasks:** a local task list with a current task and a session goal. Notion comes later through a `TaskSource` interface.
7. **AI planner:** splits a task into Pomodoro-sized chunks with estimates.
8. **Break quiz:** 1–2 questions per break (multiple choice or short answer, which the AI grades), explanations for wrong answers, and saved weak topics.
9. **Reports:** a session report and a weekly view with focus score, timeline, top sites, overrides, tasks done, quiz results and streak. Charts have a table view.
10. **Streaks and rewards:** XP for focused minutes, full sessions and correct answers. Levels unlock a hat, scarf, glasses and bowtie. The streak counts days with at least one full study session.

Also included:
- adjustable bark volume, plus a visual-only mode with no sound
- a tray menu (start, pause, "This is for study", show pet)
- a pause when the laptop sleeps or the screen locks
- first-run onboarding
- friendly error messages when you're offline or the AI is busy

## Privacy

- **No screenshots, no browsing history, no URLs.** Only the active window's title and app name are read, and only during study.
- **Only window titles and task text ever leave your computer.** They go to the StudyPaw backend, which forwards them to the free tiers of Groq and Google Gemini to classify a title, plan a task or write a quiz. Free tiers may use this data to improve their services, so don't put anything private in task notes.
- Everything else stays on your computer as JSON files in the app's data folder: sessions, distractions, quiz results, XP and tasks.
- **No secrets in the app.** The AI keys live only in the backend's environment variables. The app sends an `X-App-Key` header.

## Getting started

### Requirements

- Node.js 22+
- macOS (Apple Silicon) or Windows 10/11 (x64)

### Run the app from source

```bash
git clone https://github.com/rajsingh1301/studyPaw.git
cd studyPaw/app
npm install
cp .env.example .env    # set MAIN_VITE_BACKEND_URL and MAIN_VITE_APP_KEY (see below)
npm run dev
```

The app works without a backend: the timer, pet, block and allow lists, tasks, reports and rewards all run offline. The backend only adds the AI features: classifying ambiguous windows, the planner and the quiz.

**macOS:** grant **Screen Recording** to StudyPaw (or to your terminal in dev mode) under System Settings → Privacy & Security. macOS hides window titles without it. The app shows a notice with a button that opens the right settings page.

### Run the backend

```bash
cd backend
npm install
cp .env.example .env.local   # add GROQ_API_KEY and/or GEMINI_API_KEY (both free, no card) and an APP_KEY
npm run local                # http://localhost:3000
npm run local:mock           # fake AI answers, no keys needed (APP_KEY = dev-app-key)
```

Then put the same URL and `APP_KEY` in `app/.env`. To deploy, import the repo on Vercel with **Root Directory = `backend`** and set the same environment variables. See [backend/README.md](backend/README.md) for the endpoints and error codes.

### Build installers

```bash
cd app
npm run build:mac   # app/release/<version>/StudyPaw-<version>-mac-arm64.dmg
npm run build:win   # app/release/<version>/StudyPaw-Setup-<version>.exe
```

The installers are unsigned:
- **macOS:** right-click the app → Open the first time.
- **Windows:** SmartScreen → More info → Run anyway.

## 3-minute demo

1. **Home (20 s):** show the timer, the pup's level and streak, and the accessories. Turn on **Test mode** so every phase lasts 1 minute.
2. **Plan (30 s):** in Tasks, add "Revise dynamic programming" with a few notes and click **Plan** to see the AI chunks with session estimates. Set the task as current and pick a chunk as the session goal.
3. **Study and get caught (60 s):**
   - Press **Start**. Open your notes or VS Code: the pup stays calm.
   - Open Instagram or Netflix: it goes suspicious, frowns, growls, then **WOOF!** at 20 s.
   - Go back to your notes and watch it calm down.
   - Open a YouTube lecture and show the AI marks it as study. If it doesn't, press **This is for study**.
4. **Break quiz (50 s):** when the study minute ends, the pup sleeps and the quiz pops up with a question about dynamic programming. Answer one wrong to show the explanation and the new weak topic.
5. **Report (20 s):** show the focus score, the distraction timeline with the Instagram visit, and the weekly view with the streak.

## How it's built

```
app/                    Electron + Vite + React + TypeScript
  src/main/             main process: timer, detection, escalation, tasks, ai client, quiz, report, rewards, tray
  src/overlay/          the transparent pet window
  src/renderer/         the main window (Home, Tasks, Report, Settings, quiz)
  src/shared/           the only place for shared types, IPC channel names and the settings schema
backend/                Vercel serverless functions (all secrets live here)
  api/ai/               plan, classify, quiz, grade
  lib/ai.ts             the only file that talks to AI providers (Groq → Gemini fallback chain)
```

- Window titles come from [`get-windows`](https://github.com/sindresorhus/get-windows). Settings, requests and AI answers are validated with zod, and charts use Recharts.
- The AI chain uses free models in order: Groq `gpt-oss-120b` → `gpt-oss-20b` → Gemini Flash Lite. A busy or out-of-quota model falls through to the next.

## Known limitations

- The pet appears on the primary display only.
- The timer state is not kept if the app quits mid-session.
- Notion tasks are not built yet (the `TaskSource` interface is ready).
- The YouTube desktop app's window title is just "YouTube", so it can't tell a lecture from other videos. Use a browser tab or **This is for study**.

See [AUDIT_REPORT.md](AUDIT_REPORT.md) for the full list.
