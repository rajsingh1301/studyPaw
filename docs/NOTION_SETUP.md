# Setting up the Notion connector (one time, for whoever runs the backend)

Students only ever click **Connect Notion**. For that button to work, the StudyPaw backend needs a Notion **public integration** (Notion's name for an OAuth app). Creating it takes about five minutes and is done once.

## 1. Create the integration in Notion

1. Open <https://www.notion.so/profile/integrations> and click **New integration**.
2. Type: **Public**. Name: **StudyPaw**. Pick your workspace. Upload `app/resources/icon.png` as the logo if you like.
3. Fill in the links Notion asks for:
   - Website: `https://github.com/rajsingh1301/studyPaw`
   - Privacy policy: `https://github.com/rajsingh1301/studyPaw/blob/main/docs/PRIVACY.md`
   - Terms of use: `https://github.com/rajsingh1301/studyPaw/blob/main/LICENSE`
   - Support email: your email
4. **Redirect URI** (under OAuth / "OAuth Domain & URIs"), exactly:

   ```
   https://studypaw-backend.vercel.app/api/notion/callback
   ```

5. **Capabilities**: turn on **Read content** and **Update content** (ticking a task done in StudyPaw ticks it in Notion). Leave comments off. User information: **No user information**.
6. Save, then copy the **OAuth client ID** and **OAuth client secret**.

## 2. Give them to the backend

From the repo root, with the Vercel CLI logged in:

```bash
bash backend/scripts/setup-notion.sh
```

It asks for the client ID and secret (the secret is hidden and never written to disk), saves them as production environment variables on Vercel, and redeploys. Doing it by hand instead: set `NOTION_CLIENT_ID`, `NOTION_CLIENT_SECRET` and `NOTION_REDIRECT_URI` (the URI above) in Vercel → Project → Settings → Environment Variables, then redeploy.

## 3. Check it

1. Open `https://studypaw-backend.vercel.app/api/notion/login?port=51234&state=abcdefghijklmnopqrstuvwxyz`. You should land on Notion's consent page. Close it; nothing happens without the app.
2. In StudyPaw: **Tasks → Connect Notion**. Pick a task database (any database with a checkbox or a Status column) or a page with to-do checkboxes, and click **Allow access**. The tab says "Connected", and your tasks appear in StudyPaw within a few seconds.

## How it works (for reviewers)

```
StudyPaw app ──(1) opens browser──▶ backend /api/notion/login ──▶ Notion consent page
     ▲                                                                   │ user picks pages
     │ (3) code arrives on 127.0.0.1:<port>                              ▼
     └──────────────── backend /api/notion/callback ◀──(2) ?code&state── Notion
StudyPaw app ──(4) POST code──▶ backend /api/notion/token ──▶ Notion /v1/oauth/token (with the secret)
             ◀── access + refresh token (stored encrypted on the student's computer) ──┘
StudyPaw app ──(5) reads tasks directly from api.notion.com with the student's own token
```

- The client secret never leaves the backend; the backend never stores a student's token.
- The code passes through `127.0.0.1` only. The callback refuses anything but a loopback port it can parse from `state`, so it can't be used as an open redirect.
- Tokens are refreshed automatically when Notion says they've expired.
- Where tasks come from: databases (Notion "data sources") with a checkbox or a Status property whose groups include something like "Complete"/"Done", and `to_do` blocks on ordinary pages, up to two levels into toggles and columns. Notion API version `2026-12-01`.
