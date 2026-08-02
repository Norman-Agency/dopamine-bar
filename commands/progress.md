---
description: Create or update PROGRESS.md — the finite milestone list behind the Project bar
---

Manage the project milestone list (PROGRESS.md at the project root).

If PROGRESS.md does not exist:
1. Propose 3 to 8 milestones for THIS project based on the conversation and the
   repo state — a finite list, one GitHub checkbox per milestone:
   `- [ ] Milestone name`
2. Get the user's approval (adjust if asked), then write PROGRESS.md starting with
   `# Project progress` followed by the checkboxes.

If PROGRESS.md exists:
1. Read it, show the current state: X/Y done and the computed percentage. If the file
   contains no checkboxes at all, do not compute any percentage — say no milestones are
   defined yet and offer to add some.
2. Check off (`- [x]`) only milestones that are GENUINELY complete; when unsure, ask.
3. Adding/renaming milestones is allowed; inventing a percentage is not — the
   Project bar is always checked/total from this file.
