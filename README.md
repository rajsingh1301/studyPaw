# 🐾 StudyPaw

**A desktop study buddy that turns every study break into retrieval practice, and keeps you focused in between.**

Students spend most of their study time re-reading and highlighting, which *feels* like learning but tests nothing; then they "rest" by scrolling. StudyPaw puts a small cartoon pup in the corner of your screen. While you study, it watches: open Instagram and it gets suspicious, frowns, growls and finally barks. At every break it asks one or two questions about what you just studied, asks **how sure you are** before you answer, explains what you got wrong, and brings your weakest topics back at later breaks until you've mastered them.

**Download:** see the latest [Release](https://github.com/rajsingh1301/studyPaw/releases/latest) (macOS Apple Silicon `.dmg`, Windows `.exe`). Hackathon write-up: [docs/WRITEUP.md](docs/WRITEUP.md).

Windows first, macOS supported. Electron + React + TypeScript app with a small Vercel backend for the AI.

<p align="center">
  <img src="docs/screenshots/pet-happy.png" width="140" alt="The StudyPaw pup, happy">
  &nbsp;&nbsp;&nbsp;
  <img src="docs/screenshots/pet-barking.png" width="140" alt="The StudyPaw pup, barking WOOF!">
</p>

| **Knowledge garden** (Learning tab) | |
|---|---|
| ![Learning tab: every quiz topic as a plant, from needs review to mastered](docs/screenshots/garden.png) | Every topic the break quiz has asked about grows from 🥀 *needs review* to 🌳 *mastered*; 🌸 marks a topic learned from a mistake. The tiles show quiz accuracy and how often you're right when you say you're certain. |

| Home | Weekly report |
|---|---|
| ![Home: Pomodoro timer, current task, pet level, streak and accessories](docs/screenshots/home.png) | ![This week: streak, focused hours, focus score, charts and top distracting sites](docs/screenshots/week.png) |
| **Session report** | **Tasks** |
| ![Session report: focus score, distraction timeline, top sites, work done](docs/screenshots/report.png) | ![Tasks with AI "Plan" button](docs/screenshots/tasks.png) |

| **Break quiz: a confident mistake** | |
|---|---|
| <img src="docs/screenshots/quiz-feedback.png" width="300" alt="Break quiz feedback: the student said Certain but was wrong; the pup explains the answer and saves the topic for review"> | The student said they were **certain**, and were wrong. The pup explains the right answer, points out that a confident mistake is the most useful one to fix, and saves the topic so it comes back as a 🔁 review question at a later break. |

<sub>Screenshots use sample data.</sub>

## Why it helps you learn

StudyPaw is built on a few of the best-supported findings in learning science:

- **Retrieval practice (the testing effect).** Trying to recall something strengthens memory far more than re-reading it (Roediger & Karpicke, 2006). Every break asks 1–2 questions written from *your* current task and notes, testing understanding and application (why/how, apply it to a new example), not word-for-word recall. Wrong answers get a short explanation.
- **Spaced review.** Reviewing material again after a gap beats cramming it once (Cepeda et al., 2006). Topics you miss become *weak topics*; the most-missed ones come back as a 🔁 review question in later breaks, and each right answer counts a topic down until it's gone.
- **Confidence and the hypercorrection effect.** Before answering you say how sure you are. Errors made with high confidence, once corrected, are remembered especially well (Butterfield & Metcalfe, 2001), so a confident mistake counts double and returns first. The report shows "sure & right", "sure & wrong" and "lucky guesses": going *beyond the right answer* to whether you know what you know.
- **Focus you can see.** Attention is the gate to all of the above. The pup reacts within seconds: a gentler nudge than a site blocker, harder to ignore than a timer, and it only watches during study, never during breaks.
- **Planning that fits a Pomodoro.** The AI splits a big task ("Revise dynamic programming") into session-sized chunks with a concrete goal each, which you tick off as you go.

Practice testing and distributed practice are the two techniques rated "high utility" in Dunlosky et al.'s (2013) review of ten common study techniques; re-reading and highlighting were rated "low".

<details><summary>References</summary>

- Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning: Taking memory tests improves long-term retention. *Psychological Science, 17*(3), 249–255.
- Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006). Distributed practice in verbal recall tasks: A review and quantitative synthesis. *Psychological Bulletin, 132*(3), 354–380.
- Butterfield, B., & Metcalfe, J. (2001). Errors committed with high confidence are hypercorrected. *Journal of Experimental Psychology: Learning, Memory, and Cognition, 27*(6), 1491–1494.
- Dunlosky, J., Rawson, K. A., Marsh, E. J., Nathan, M. J., & Willingham, D. T. (2013). Improving students' learning with effective learning techniques. *Psychological Science in the Public Interest, 14*(1), 4–58.

</details>

## Features

1. **Custom Pomodoro timer:** study, break and long-break lengths, sessions before a long break, and a **Demo mode** (30-second study, the whole escalation in 8 seconds, quiz right after) for showing it off.
2. **Pet overlay:** an original SVG/CSS dog in a screen corner. It is transparent, always on top and click-through, so it never blocks your clicks. Moods: idle, happy, watching, suspicious, frowning, growling, barking and sleeping. It sleeps during breaks and when the timer is paused.
3. **Distraction detection:** the active window title is read once a second and checked against an allowlist and a blocklist. Ambiguous sites (YouTube, Reddit) and unknown windows are classified by AI from the title alone, and each title is asked about only once per session.
4. **Escalation:** during study the pup goes suspicious (5 s), frowning (10 s), growling (15 s), then barks (20 s) and keeps barking every 10 s. It calms down step by step when you return. Every timing is adjustable.
5. **"This is for study":** a button on Home and in the tray calms the pup, allows that window for the rest of the session, and logs the override in your report.
6. **Tasks, and Notion in one click:** a local task list with a current task and a session goal. **Connect Notion** opens Notion's own consent page; pick your task databases or pages with to-do checkboxes, and they appear in StudyPaw (synced every 10 minutes). Ticking one done in StudyPaw ticks it in Notion. No server setup? Students can instead paste their own Notion key (make an integration in Notion, paste its secret, share the task pages with it): three short steps shown right in the app. One-click setup for whoever runs the backend: [docs/NOTION_SETUP.md](docs/NOTION_SETUP.md).
7. **AI planner and "Plan my day":** splits a task into Pomodoro-sized chunks to tick off, and plans the day across *all* open tasks (Notion too): what to do first, how many sessions each, and for every task **where to stay on screen and what to avoid**. When a session starts the pup says it in a speech bubble ("✅ Stay on: LeetCode, VS Code · 🚫 Avoid: Instagram"), detection treats those places as focus or distraction for that task, and when it barks it reminds you where to go back to.
8. **Break quiz:** 1–2 questions per break (multiple choice or short answer, which the AI grades), a "how sure?" rating before each answer, explanations for wrong answers, weak topics saved and brought back as review questions until mastered.
9. **Reports:** the pup's **report card** right after each break quiz (focus ring, distractions, answers, streak, XP, paw confetti for a great session); a session report and a weekly view with focus score, timeline, top sites, overrides, tasks done, quiz results and streak (charts have a table view); a **Learning tab, your knowledge garden**: every quiz topic as a plant (🥀 needs review, 🌱 growing, 🌸 learned from a mistake, 🌳 mastered) with how often you're right when you're certain; and **Share my week**, a picture card of your week with your pup, copied or saved as PNG.
10. **Streaks and rewards:** XP for focused minutes, full sessions and correct answers. Levels unlock a hat, scarf, glasses and bowtie. The streak counts days with at least one full study session.

Also included:
- **Smart allowlist:** mark the same site "for study" in two sessions and the pup offers to always allow it (never YouTube or Reddit as a whole)
- adjustable bark volume, plus a visual-only mode with no sound
- a tray menu (start, pause, "This is for study", show pet)
- a pause when the laptop sleeps or the screen locks
- first-run onboarding
- friendly error messages when you're offline or the AI is busy

## Privacy

- **No screenshots, no browsing history, no URLs.** Only the active window's title and app name are read, and only during study.
- **Only window titles and task text ever leave your computer.** They go to the StudyPaw backend, which forwards them to the free tiers of Groq and Google Gemini to classify a title, plan a task or write a quiz. Free tiers may use this data to improve their services, so don't put anything private in task notes.
- **Notion (optional):** StudyPaw sees only the pages you pick on Notion's consent page, reads task titles, status, due dates and page text, and writes nothing but the done checkbox/status. The token is stored encrypted with your OS keychain; **Disconnect** deletes it and all Notion tasks from your computer.
- Everything else stays on your computer as JSON files in the app's data folder: sessions, distractions, quiz results, XP and tasks.
- Full policy: [docs/PRIVACY.md](docs/PRIVACY.md).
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

Recording a video? Use the scene-by-scene script in [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

1. **Home (20 s):** show the timer, the pup's level and streak, and the accessories. Turn on **Demo mode**: 30-second study, 1-minute break, and the pup escalates in 8 seconds.
2. **Plan (30 s):** in Tasks, add "Revise dynamic programming" with a few notes and click **Plan** to see the AI chunks with session estimates. Set the task as current and pick a chunk as the session goal.
3. **Study and get caught (60 s):**
   - Press **Start**. Open your notes or VS Code: the pup stays calm.
   - Open Instagram or Netflix: it goes suspicious, frowns, growls, then **WOOF!** within 8 s.
   - Go back to your notes and watch it calm down.
   - Open a YouTube lecture and show the AI marks it as study. If it doesn't, press **This is for study**.
4. **Break quiz (50 s), the heart of it:** when the study minute ends, the pup sleeps and the quiz pops up with a question about dynamic programming. Pick **Certain**, then answer wrong on purpose: show the explanation, the "you were sure" note and the weak topic it saved (counted double). Say why: a confident mistake, once corrected, sticks best.
5. **The loop closes (20 s):** start another short session and skip to the break: the second question is a 🔁 **Review** of the topic you missed. Answer it right and the topic counts down.
6. **Report (30 s):** the pup's report card after the quiz, then Report: the distraction timeline with the Instagram visit, the **Confidence** tile, the **Learning 🌱** knowledge garden, and **Share my week** (copy the card and paste it into a chat).

## How it's built

```
app/                    Electron + Vite + React + TypeScript
  src/main/             main process: timer, detection, escalation, tasks, ai client, quiz, report, rewards, tray
  src/overlay/          the transparent pet window
  src/renderer/         the main window (Home, Tasks, Report, Settings, quiz)
  src/shared/           the only place for shared types, IPC channel names and the settings schema
backend/                Vercel serverless functions (all secrets live here)
  api/ai/               plan, classify, quiz, grade, agenda (Plan my day)
  api/notion/           Notion sign-in hand-off (login, callback, token)
  lib/ai.ts             the only file that talks to AI providers (Groq → Gemini fallback chain)
```

- Window titles come from [`get-windows`](https://github.com/sindresorhus/get-windows). Settings, requests and AI answers are validated with zod, and charts use Recharts.
- The AI chain uses free models in order: Groq `gpt-oss-120b` → `gpt-oss-20b` → Gemini `3.5-flash-lite` → `3.1-flash-lite`. A busy or out-of-quota model falls through to the next.

### When the AI limit runs out

The AI runs on free tiers, which have limits. StudyPaw spends little, and it keeps working when the limit is reached.

- **Few calls:** the AI checks a window only when the allow and block lists can't decide. Each title is asked about once per task and remembered for 8 hours across sessions, in memory only. Window checks ask the model to think less, at about 430 tokens a check. A task's plan is kept until the task changes, and Plan my day runs once a day.
- **Four models:** each model has its own free limit. When one is used up, the next one answers.
- **Fair share:** by default the server allows each user 30 AI calls a minute and 300 a day, and the whole backend 5,000 a day, so one user can't use up everyone's AI. Without Upstash Redis connected, each server instance keeps its own count.
- **When all of it is used up:** the pup says when the AI is back, and the app sends no AI requests until then. The timer, the pet, the allow and block lists, Plan my day's stay-on and avoid lists, tasks and Notion keep working. YouTube and Reddit count as distractions, and break quizzes pause until the reset.

## Known limitations

- The pet appears on the primary display only.
- The timer state is not kept if the app quits mid-session.
- The YouTube desktop app's window title is just "YouTube", so it can't tell a lecture from other videos. Use a browser tab or **This is for study**.

See [AUDIT_REPORT.md](AUDIT_REPORT.md) for the full list.
