---
description: Set up DopamineBar — save your first name so every reply is signed with it
---

Set up DopamineBar for this user.

1. Ask ONE short question: "What's your first name?" (if they already told you in
   this conversation, confirm it instead of re-asking).
2. Write the config file `~/.claude/dopamine-bar/config.json` (expand `~` to the
   real home directory, create the directory if needed) with exactly:
   `{"firstName": "<their name>", "strictSignature": true}`
3. Confirm what changes now, in their language: every reply ends with
   **<name>** + a one-sentence recap + ONE next action, and progress bars appear
   whenever a real task list exists (never invented percentages).
4. Offer two optional follow-ups (do not push): `/dopamine-bar:statusline` for the
   permanent bar at the bottom of the terminal, and `/dopamine-bar:progress` to
   create the project milestone list.
5. From this point on in the current session, apply the signature and bar rules
   yourself (the SessionStart hook takes over in the next session).
