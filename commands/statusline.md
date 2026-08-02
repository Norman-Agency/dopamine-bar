---
description: Install the DopamineBar status line (permanent progress bar at the bottom of the terminal)
---

Install the DopamineBar status line for the user. A plugin cannot configure the
status line by itself — this command does it WITH the user's explicit consent.

Steps, in order:

1. Copy `${CLAUDE_PLUGIN_ROOT}/scripts/statusline.js` to `~/.claude/dopamine-bar/statusline.js`
   (create the directory if needed; expand `~` to the real home directory).

2. Build the command value safely, BEFORE touching any JSON:
   - Take the absolute path to the copied file and normalize it to forward
     slashes only — e.g. on Windows `C:\Users\xxx\.claude\dopamine-bar\statusline.js`
     becomes `C:/Users/xxx/.claude/dopamine-bar/statusline.js`. Never place a
     raw backslash in a value you are about to insert into JSON.
   - Never hand-build the JSON text by string concatenation. Produce it with
     a real JSON serializer, for example:
     `node -e "console.log(JSON.stringify({type:'command', command:'node ' + process.argv[1]}))" "<normalized-path>"`
     (or `python -c "import json,sys; print(json.dumps({'type':'command','command':'node '+sys.argv[1]}))" "<normalized-path>"`).
     This is what guarantees valid JSON regardless of what the home path
     looks like.

3. Read `~/.claude/settings.json`:
   - Missing → treat its content as `{}`.
   - Exists → parse it as JSON. If parsing fails, STOP here: write nothing.
     Tell the user the file looks corrupted, show them the exact
     `"statusLine": {...}` line (built in step 2) to add by hand, and end the
     command.

4. If parsing succeeded, show the user the exact change before writing
   anything:
   - No `statusLine` key yet → show the key/value you are about to add.
   - A `statusLine` key already exists → show its current value next to the
     new one and ask whether to replace it or leave it as is.

5. Ask for explicit confirmation. Only after a clear yes:
   a. Copy the current file, byte for byte, to
      `~/.claude/settings.json.dopamine-bar.bak`. Tell the user this backup
      now exists and is what makes restoring possible.
   b. Merge the new `statusLine` key into the parsed object — preserve every
      other key untouched — then serialize the whole merged object with a
      JSON serializer (never string concatenation) and write it to
      `~/.claude/settings.json`.

6. Verify immediately: re-read `~/.claude/settings.json` and parse it again.
   - Parses fine → success, continue to step 7.
   - Fails to parse → restore `~/.claude/settings.json` from
     `~/.claude/settings.json.dopamine-bar.bak` right away, tell the user the
     write was rolled back and nothing was left broken, and stop.

7. Tell the user: the bar appears at the bottom of the terminal and updates
   as tasks complete; the backup file from step 5a is still there; to remove
   the bar later, delete the `statusLine` key from `~/.claude/settings.json`.
