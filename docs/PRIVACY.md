# StudyPaw privacy policy

*Last updated: 23 December 2026*

StudyPaw is a desktop study app. This page explains what it reads, what leaves your computer, and what it never touches.

## What stays on your computer

Everything StudyPaw records is stored as files in its own folder on your computer (macOS `~/Library/Application Support/StudyPaw`, Windows `%APPDATA%\StudyPaw`): your tasks, study sessions, focus scores, distractions, quiz answers, weak topics, XP and settings. There is no StudyPaw account and no StudyPaw database of users.

## What StudyPaw reads

- **The title and app name of the active window, during study sessions only**, to notice distractions. Never screenshots, never page contents, never URLs, never your browsing history.
- **Your tasks**: the ones you type in, and, if you connect Notion, the pages and databases **you choose** in Notion's own consent screen. From those it reads task titles, done/not-done status, due dates and the text on a task's page (used as notes).

## What leaves your computer

- **To the StudyPaw server** (`studypaw-backend.vercel.app`), only for AI features: window titles (to judge unclear windows), and task titles and notes (to plan your day, split tasks into sessions and write break quizzes). The server forwards them to the free tiers of **Groq** and **Google Gemini** and returns the answer. It does not store them. Free AI tiers may use requests to improve their services, so don't put anything private in task notes.
- **To Notion**, if you connect it: requests to read the pages you shared, and to tick a task done when you tick it in StudyPaw.

## Notion

- Connecting uses Notion's official sign-in (OAuth), or a key from an integration you make yourself in Notion. Either way StudyPaw sees only the pages you share with it, and you can change that any time in Notion (a page's ••• → Connections, or Settings → Connections).
- Your Notion access token or key is stored on your computer only, encrypted with your operating system's keychain. A pasted key never leaves your computer except to Notion; with sign-in, the StudyPaw server sees the token only for a moment while exchanging Notion's code, and never stores it.
- **Disconnect** in StudyPaw deletes the token and every Notion task from your computer. To revoke access completely, also remove StudyPaw under Settings → Connections in Notion.
- StudyPaw never creates, deletes or edits Notion content except ticking (or un-ticking) a task's checkbox or status when you do that in StudyPaw.

## Children

StudyPaw is meant for students aged 13 and over.

## Contact

Questions or requests: open an issue at <https://github.com/rajsingh1301/studyPaw/issues>.
