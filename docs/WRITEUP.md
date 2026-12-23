# StudyPaw: a study buddy that won't let you stop at the right answer

*ConstructEd 2026 write-up. Track: app/software development.*

## Inspiration

Most students study by re-reading and highlighting. It feels productive, but it never asks the brain to *retrieve* anything, and review studies rate it among the least effective techniques. Then comes the break: five minutes that turn into thirty on a phone. The two habits that research rates most useful, **practice testing** and **spacing reviews out over time** (Dunlosky et al., 2013), are the ones students rarely do on their own, because nobody prompts them at the right moment.

We wanted something that sits *beside* a student's normal studying, rather than another app they must remember to open, and nudges them at exactly those two moments: when attention drifts, and when a break begins.

## What it does

A small, original cartoon pup lives in the corner of the screen.

- **While you study**, it watches the active window's title (never screenshots, never browsing history). Open Instagram and it gets suspicious, frowns, growls and, after 20 seconds, barks. Return to your notes and it calms down. YouTube lectures and other ambiguous pages are judged by AI from the title alone, and "This is for study" overrides it.
- **At every break**, the pup asks one or two questions written from *your* current task and notes: questions about understanding and application, not trivia. Before you answer it asks **"How sure?"** (guessing / fairly sure / certain).
- **Beyond the right answer:** wrong answers get an explanation, and the topic becomes a *weak topic*. A mistake made while "certain" counts double, because corrected high-confidence errors are remembered especially well (the hypercorrection effect; Butterfield & Metcalfe, 2001). The most-missed topics come back as 🔁 **review questions** at later breaks, and each right answer counts a topic down until it's mastered.
- **Right after each quiz**, the pup hands over a report card (focus ring, distractions, answers, streak, XP; paw confetti for a great session).
- **A knowledge garden** (Learning tab) turns every quiz topic into a plant: 🥀 needs review, 🌱 growing, 🌸 learned from a mistake, 🌳 mastered, so progress in *understanding*, not just hours, is visible.
- **Reports** show a focus score, a distraction timeline, top distracting sites, and a **confidence tile**: *sure & right*, *sure & wrong*, *lucky guesses*. So a student sees not just what they got right, but whether they know what they know.
- **Your tasks, where they already are.** One click on **Connect Notion** opens Notion's own consent page; the student picks their task databases or to-do pages, and the tasks appear in StudyPaw. Ticking one done ticks it in Notion too.
- **Plan my day, and where to be.** The AI reads every open task (due dates, notes, what's in progress) and orders today's work. For each task it also says **where to stay on screen** ("LeetCode, VS Code") and **what to avoid** ("Instagram, YouTube Shorts"). When a session starts, the pup says it in a speech bubble; detection then treats those places as focus or distraction for that task; and when the pup barks, it reminds the student where to go back to.
- **Smart allowlist:** sites marked "for study" in two sessions get an "always allow?" offer, so the pup learns each student's study sources. **Share my week** makes a picture card of the week to post or send.
- An **AI planner** breaks a big task into Pomodoro-sized chunks to tick off. Streaks, XP and unlockable accessories for the pup reward showing up.

## How we built it

- **Desktop app:** Electron, React and TypeScript, with three windows: the main app, a transparent click-through overlay for the pup (hand-drawn SVG and CSS, eight moods), and the quiz popup. Local JSON storage; window titles read with `get-windows`.
- **Notion connector:** OAuth with a loopback hand-off (the app listens on `127.0.0.1`, the backend exchanges the code with the client secret), tokens encrypted with the OS keychain and refreshed automatically, Notion API `2026-12-01` data sources and to-do blocks, written back when a task is ticked. Tested end to end against a fake Notion server.
- **Backend:** Vercel serverless functions hold every API key. The AI SDK calls the free tiers of Groq and Google Gemini with zod-validated structured output, falling through a chain of models when one is busy. The app only ever sends window titles and task text.
- **Safety and robustness:** sandboxed renderers, an app key plus per-minute and daily rate limits (shared through Upstash Redis when connected), sleep/lock handling, and crash-safe sessions that come back paused.

## Challenges

- **Telling a lecture from a cat video.** Titles alone are ambiguous; we combine allow/block lists, AI classification with caching and back-off, and a one-click override that's logged in the report.
- **A pet that doesn't eat your battery.** The first version used 43–64 % CPU. Measuring per process showed the culprit wasn't window polling but 60 fps CSS animations in a transparent window. Drawing the calm moods at 8 fps, and holding thumbnails still, brought it to about 8–10 %.
- **A connector a student can actually use.** No token copy-pasting: one button, Notion's own page, back to the app. Doing that without a custom URL scheme or server-side token storage meant passing only the one-time code through localhost and keeping the secret on the server.
- **Keeping secrets out of a desktop app.** Anything shipped can be extracted, so keys live only on the server, and daily caps protect the free AI quota even if the app key leaks.

## Accomplishments we're proud of

- The full learning loop works end to end: study → distraction caught → break quiz → confidence → explanation → weak topic → spaced review → mastery.
- It's private by design: titles and task text only, no screenshots, no history.
- A real engineering evaluation: endpoint tests, crash and sleep tests, live AI probes, contrast checks and before/after CPU numbers (see [EVALUATION.md](EVALUATION.md)).

## What we learned

The most useful feedback isn't "right" or "wrong". It's *"you were sure, and wrong"*. Confidence turns a quiz from a score into a map of misconceptions. We also learned to measure before optimising: our guess about the CPU cost was wrong.

## Evaluation and what's next

- **Pilot (planned, see [EVALUATION.md](EVALUATION.md)):** 3–5 students, 3 days, real coursework. We track focus score and quiz accuracy from early to late sessions, "sure & wrong" answers over time, weak topics recovered, and a four-question survey. An included script summarises everyone's data anonymously.
- **Next:** a within-student experiment (quiz on vs off), Google Classroom and Todoist alongside Notion, teacher-provided question banks, and a phone companion for spaced reviews between sessions.

## Built with

Electron · React · TypeScript · Vite · Vercel Functions · AI SDK · Groq · Google Gemini · Notion API · zod · Recharts · get-windows · Upstash Redis

## Try it

- **Download:** [latest release](https://github.com/rajsingh1301/studyPaw/releases/latest) (macOS Apple Silicon `.dmg`, Windows `.exe`; both unsigned, see the release notes)
- **Code:** <https://github.com/rajsingh1301/studyPaw> (MIT)

## References

- Butterfield, B., & Metcalfe, J. (2001). Errors committed with high confidence are hypercorrected. *JEP: Learning, Memory, and Cognition, 27*(6), 1491–1494.
- Cepeda, N. J., et al. (2006). Distributed practice in verbal recall tasks. *Psychological Bulletin, 132*(3), 354–380.
- Dunlosky, J., et al. (2013). Improving students' learning with effective learning techniques. *Psychological Science in the Public Interest, 14*(1), 4–58.
- Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning. *Psychological Science, 17*(3), 249–255.
