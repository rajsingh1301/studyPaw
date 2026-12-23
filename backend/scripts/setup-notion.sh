#!/usr/bin/env bash
# One-time Notion setup for the StudyPaw backend, step by step.
#
#   bash backend/scripts/setup-notion.sh
#
# Opens Notion's integrations page, copies each value you need to paste to the
# clipboard, asks for the OAuth client ID and secret, saves them to Vercel
# (production), redeploys and checks it worked. After this, every StudyPaw user
# connects Notion with one click. The secret is typed here, sent only to Vercel,
# and never written to disk.
set -euo pipefail
cd "$(dirname "$0")/.."

BACKEND="https://studypaw-backend.vercel.app"
REDIRECT="$BACKEND/api/notion/callback"
REPO="https://github.com/rajsingh1301/studyPaw"

bold() { printf '\033[1m%s\033[0m\n' "$*"; }
copy() { if command -v pbcopy >/dev/null; then printf '%s' "$1" | pbcopy; echo "   (copied, paste it with Cmd+V)"; fi; }
next() { read -r -p "   Press Enter when done… " _; echo; }

command -v vercel >/dev/null || { echo "Install the Vercel CLI first: npm i -g vercel"; exit 1; }
vercel whoami >/dev/null 2>&1 || { echo "Log in to Vercel first: vercel login"; exit 1; }

bold "StudyPaw × Notion: one-time setup (about 5 minutes)"
echo "Opening Notion's integrations page…"
open "https://www.notion.so/profile/integrations" 2>/dev/null || echo "Open https://www.notion.so/profile/integrations"
echo

bold "Step 1. Click “New integration”."
echo "   Type: Public. Name: StudyPaw. Pick your workspace."
next

bold "Step 2. Fill in the links Notion asks for (press Enter to copy each one):"
for pair in "Website|$REPO" "Privacy policy|$REPO/blob/main/docs/PRIVACY.md" "Terms of use|$REPO/blob/main/LICENSE"; do
  label="${pair%%|*}"; value="${pair#*|}"
  read -r -p "   $label: $value  [Enter to copy] " _
  copy "$value"
done
echo "   Support email: your own email."
next

bold "Step 3. Redirect URI. It must be exactly:"
echo "   $REDIRECT"
copy "$REDIRECT"
next

bold "Step 4. Capabilities: turn on “Read content” and “Update content”."
echo "   User information: “No user information”. Then click Save."
next

bold "Step 5. Copy the OAuth client ID and secret from the integration page."
read -r -p "   OAuth client ID: " CLIENT_ID
read -r -s -p "   OAuth client secret (hidden): " CLIENT_SECRET
echo
[ -n "$CLIENT_ID" ] && [ -n "$CLIENT_SECRET" ] || { echo "Both are needed. Run the script again."; exit 1; }
echo

bold "Saving to Vercel and redeploying…"
for NAME in NOTION_CLIENT_ID NOTION_CLIENT_SECRET NOTION_REDIRECT_URI; do
  vercel env rm "$NAME" production --yes >/dev/null 2>&1 || true
done
printf '%s' "$CLIENT_ID" | vercel env add NOTION_CLIENT_ID production >/dev/null
printf '%s' "$CLIENT_SECRET" | vercel env add NOTION_CLIENT_SECRET production --sensitive >/dev/null
printf '%s' "$REDIRECT" | vercel env add NOTION_REDIRECT_URI production >/dev/null
unset CLIENT_SECRET
# Rebuild the live production deployment so it picks up the new variables.
vercel redeploy studypaw-backend.vercel.app --target production >/dev/null

echo "Checking…"
for _ in 1 2 3 4 5 6; do
  if curl -fsS "$BACKEND/api/notion/login?check=1" | grep -q '"configured":true'; then
    echo
    bold "✅ Done! Notion is ready for every StudyPaw user."
    echo "   In StudyPaw: Tasks → Connect Notion → pick your pages → Allow access."
    exit 0
  fi
  sleep 10
done
echo "The server doesn't report Notion as set up yet. Wait a minute and open:"
echo "   $BACKEND/api/notion/login?check=1   (it should say \"configured\":true)"
exit 1
