---
description: Install the DopamineBar status line (permanent progress bar at the bottom of the terminal)
---

Install the DopamineBar status line for the user. A plugin cannot configure the
status line by itself — this command does it WITH the user's explicit consent.

Steps, in order:
1. Copy `${CLAUDE_PLUGIN_ROOT}/scripts/statusline.js` to `~/.claude/dopamine-bar/statusline.js`
   (create the directory if needed; expand `~` to the real home directory).
2. Read `~/.claude/settings.json` (create `{}` if missing). If the file exists but does
   not parse as valid JSON, do NOT overwrite it — tell the user it looks corrupted, show
   them the exact line to add by hand, and stop here. Show the user the exact
   change you are about to make: adding
   `"statusLine": {"type": "command", "command": "node <home>/.claude/dopamine-bar/statusline.js"}`
   (with `<home>` expanded to the absolute path). If a statusLine already exists, show
   the current value and ask whether to replace it.
3. Ask for explicit confirmation. Only after a clear yes, write the merged settings.json
   (preserve every other key untouched).
4. Tell the user the bar appears at the bottom of the terminal and updates as tasks
   complete. If they ever want it gone: remove the `statusLine` key from settings.json.
