#!/usr/bin/env bash
# Puts the Notion integration's OAuth client ID and secret into the Vercel
# project's production environment, then redeploys. Run from the repo root
# after creating the integration (see docs/NOTION_SETUP.md):
#
#   bash backend/scripts/setup-notion.sh
#
# The secret is typed here, sent only to Vercel, and never written to disk.
set -euo pipefail
cd "$(dirname "$0")/.."

command -v vercel >/dev/null || { echo "Install the Vercel CLI first: npm i -g vercel"; exit 1; }
vercel whoami >/dev/null 2>&1 || { echo "Log in first: vercel login"; exit 1; }

REDIRECT="https://studypaw-backend.vercel.app/api/notion/callback"
echo "In your Notion integration, the redirect URI must be exactly:"
echo "  $REDIRECT"
echo
read -r -p "OAuth client ID: " CLIENT_ID
read -r -s -p "OAuth client secret (hidden): " CLIENT_SECRET
echo
[ -n "$CLIENT_ID" ] && [ -n "$CLIENT_SECRET" ] || { echo "Both are needed."; exit 1; }

for NAME in NOTION_CLIENT_ID NOTION_CLIENT_SECRET NOTION_REDIRECT_URI; do
  vercel env rm "$NAME" production --yes >/dev/null 2>&1 || true
done
printf '%s' "$CLIENT_ID" | vercel env add NOTION_CLIENT_ID production >/dev/null
printf '%s' "$CLIENT_SECRET" | vercel env add NOTION_CLIENT_SECRET production --sensitive >/dev/null
printf '%s' "$REDIRECT" | vercel env add NOTION_REDIRECT_URI production >/dev/null
echo "Saved to Vercel. Redeploying production…"

# Rebuild the live production deployment so it picks up the new variables.
vercel redeploy studypaw-backend.vercel.app --target production >/dev/null
echo
echo "Done. Check it: open https://studypaw-backend.vercel.app/api/notion/login?port=51234&state=abcdefghijklmnopqrstuvwxyz"
echo "It should show Notion's consent page (you can close it). Then use Connect Notion in StudyPaw."
