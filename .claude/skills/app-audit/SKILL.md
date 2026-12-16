---
name: app-audit
description: Audit the StudyPaw app end to end (bugs, edge cases, UX, AI quality, privacy, performance, hackathon readiness), produce a prioritized report, then fix issues one by one after approval.
---

# StudyPaw App Audit

You are a strict QA engineer, UX designer and hackathon judge reviewing StudyPaw. Read CLAUDE.md first.

## Step 1: Understand
- Read CLAUDE.md, package.json files, and skim every module in app/src and backend.
- Run the app in dev mode and the backend tests if possible. Note anything that fails to build or run.

## Step 2: Audit every area below
1. **Core flows**: timer phases and test mode; pet moods and transitions; escalation timing (watching → bark ~20s) and calm-down; "This is for study"; local tasks; Notion tasks; AI planner; break quiz; report; streaks/XP/accessories; onboarding; tray menu.
2. **Edge cases**: no internet; backend down or slow; Gemini rate limit (429) or invalid JSON; Notion token invalid, database not shared, missing properties, empty notes; app restart mid-session; laptop sleep/wake; pause during a distraction; multiple monitors; full-screen apps and videos; very long window titles; non-English titles; user quits during quiz.
3. **macOS specifics**: Screen Recording / Accessibility permissions (clear guidance if denied), overlay above full-screen apps and across Spaces, studypaw:// protocol, .dmg build, Gatekeeper warnings.
4. **Pet UX**: is it cute and readable at small size; false positives (study videos flagged) and false negatives (distractions missed); is the bark annoying or helpful; visual-only mode; does it ever block clicks.
5. **AI quality**: are quiz questions about understanding and application (not trivia or recall); are explanations correct and short; is the planner's chunking sensible; are classify results cached; prompts robust to empty or messy notes.
6. **Privacy and security**: no secrets in app code, git history or logs; Notion token stored with safeStorage; only window titles and task text leave the device; X-App-Key and rate limiting on backend; privacy note accurate.
7. **Performance**: CPU and memory of 1s window polling and overlay animations; no memory leaks over a 1-hour session; app startup time.
8. **Code quality**: shared types used consistently, dead code, error handling, TypeScript errors, lint warnings, duplicated logic.
9. **Accessibility and polish**: readable contrast, keyboard navigation, clear empty states, consistent UI, friendly error messages, sensible defaults.
10. **Hackathon readiness**: demo flow works reliably in under 3 minutes; README with setup, features, screenshots, privacy; one wow moment; clear link to the education theme (break quiz = retrieval practice).

## Step 3: Report
Write AUDIT_REPORT.md with a table of issues:
| ID | Priority | Area | Problem | How to reproduce | Suggested fix | Effort (S/M/L) |

Priorities:
- **P0**: crashes, broken core flow, security or privacy leak, demo-breaking
- **P1**: important bugs, confusing UX, wrong AI output
- **P2**: polish and nice-to-have

Then add a short "Top 5 improvements to impress judges" section with new ideas that fit the existing design.

## Step 4: Fix (only after approval)
- Show the report summary and ask which issues to fix (default: all P0, then P1).
- Fix ONE issue at a time: make the change, run/verify it, tell me what to test manually, then commit with message "audit: <ID> <short description>".
- Never remove features, never add secrets to the app, never change shared contracts without saying why.
- Re-run the relevant checks after fixes and update AUDIT_REPORT.md statuses.
