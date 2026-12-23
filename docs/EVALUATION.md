# Evaluating StudyPaw

Two questions: **does the software work well enough to rely on**, and **does it help students learn**. The first is measured below. The second needs real students, so this page sets out a small pilot and the tool that summarises it.

## 1. Does it work? (measured)

All on an Apple Silicon Mac, December 2026.

| What | How it was checked | Result |
|---|---|---|
| Core flows | Timer phases, detection, escalation, "This is for study", quiz, report, rewards, in the installed app (see [AUDIT_REPORT.md](../AUDIT_REPORT.md)) | All working; no P0 issues |
| Backend API | Endpoint suite against a mock model (`backend/scripts/test-endpoints.mjs`) | 10/10 pass |
| Weak-topic review | Live production call with `reviewTopics: ["Big-O notation"]` and dynamic-programming notes | Q1 on dynamic programming, Q2 a review question on Big-O notation |
| Confidence | Break quiz in the app: answered wrong after choosing **Certain** | "You were sure" note shown; topic saved with 2 misses; report shows 1 "sure & wrong" |
| Notion connect | Full flow in the app against a fake Notion (OAuth + API) and the backend: consent → loopback callback → token exchange → sync | Connected; 5 tasks from a status database, a checkbox database and to-dos on a page (including inside a toggle); a notes database without done/status correctly ignored |
| Notion write-back and tokens | Ticked tasks of each kind; expired the access token; restarted the app; checked the token file | Status, checkbox and to-do updated in Notion; token refreshed automatically and sync continued; connection survived restart; token stored encrypted (no plain text on disk) |
| Plan my day | Live production call with four real-looking tasks | Ordered by due date (tomorrow's problem set first, then the in-progress topic); sensible "stay on" (LeetCode, VS Code, PDF) and "avoid" (Instagram, Reddit) lists |
| Focus guide in detection | Same windows classified with and without the task's guide | LeetCode tab: unknown → focus; Discord: unknown → distraction; lecture slides PDF: unknown → focus; YouTube lecture still left to the AI |
| End to end (production) | Fresh profile, production backend and real AI: two tasks → Plan my day → Demo mode session → break quiz → report card → Learning tab | Sensible plan with stay-on/avoid lists; the pup announced the first task's guide; real quiz generated and graded; report card and knowledge garden updated; no errors in the logs |
| Crash safety | Started a session, force-killed the app, relaunched | Came back paused in the same session; study time before and after the crash both counted |
| Daily caps | Backend with `DAILY_LIMIT_PER_IP=3`; then with a fake Redis and with Redis down | 4th request refused with `daily_limit`; counts shared through Redis; falls back to memory when Redis is unreachable |
| CPU use | `top`, all StudyPaw processes, 8 s average, Home and pet visible, before vs after the animation fixes | Idle **64 % → 8 %**, studying **43 % → 10 %** |
| Accessibility | WCAG contrast ratios for text and buttons | Muted text 5.0:1, buttons 5.3:1 (AA needs 4.5:1) |
| Security | Renderer sandbox and preload checked in the running app; secrets scan of the repo and history | Sandbox on in every window; no keys in the repo |

## 2. Does it help students learn? (pilot)

### Hypotheses

1. **Focus:** focus scores rise, and distractions per hour fall, from a student's first sessions to their later ones.
2. **Learning:** quiz accuracy rises over the pilot, and topics missed early are answered correctly at a later break ("weak topics recovered").
3. **Self-knowledge:** students make fewer "sure & wrong" answers over time, i.e. their confidence gets more accurate.
4. **Acceptability:** students find the pup motivating rather than annoying, and the break questions useful.

### Protocol (3 days, 3–5 students)

1. Install StudyPaw from the latest release; finish onboarding; leave the default 25/5 timer.
2. Study for real coursework, **at least 2 sessions a day for 3 days**, with a current task and a few lines of notes (so the quiz has something to ask about). Rate "how sure?" on every question.
3. Afterwards, send the `data` folder (macOS `~/Library/Application Support/StudyPaw/data`, Windows `%APPDATA%\StudyPaw\data`). It holds window titles and task text, so **ask for consent first** and delete it after summarising.
4. Answer four questions (1 = strongly disagree … 5 = strongly agree):
   - The pup helped me notice when I got distracted.
   - The break questions made me think, not just remember.
   - Seeing which topics I was "sure but wrong" about was useful.
   - I'd keep using StudyPaw.
5. Summarise without names:

   ```bash
   node app/scripts/pilot-summary.mjs p1/data p2/data p3/data
   ```

   It prints one Markdown row per participant (P1, P2, …) with counts and scores only: days, sessions, focused minutes, focus score first half → second half, distractions per hour, quiz accuracy first half → second half, confidence ratings, and weak topics recovered.

### Results

*To be filled in from the pilot. Nothing here is estimated.*

| Participant | Days | Sessions | Focused min | Focus score (1st half → 2nd) | Distractions / h | Quiz answers | Quiz accuracy (1st half → 2nd) | Confidence ratings | Weak topics recovered |
|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | |

Survey (median of 1–5): noticing distraction __ · questions made me think __ · "sure but wrong" useful __ · keep using __

### Limitations

- A handful of students over three days shows whether the loop works and is liked. It cannot prove a learning gain: there's no control group, and students who volunteer are likely already motivated.
- Quiz questions differ from session to session, so accuracy over time mixes learning with question difficulty.
- **Next step:** a within-student comparison, alternating weeks with the break quiz on and off, followed by the same end-of-week test on that week's material.
