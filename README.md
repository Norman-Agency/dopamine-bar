# DopamineBar

> ADHD-friendly progress bars & memory for Claude Code.

Task ▓▓▓▓▓▓░░░░ 60% (3/5) · Project ▓▓▓░░░░░░░ 25% (1/4)

**Norman** — config is done and tested. Next: run the install.

Progress bars are dopamine. DopamineBar makes Claude Code show you two of them —
real ones, computed from real task lists, never invented — and sign every
reply with your first name, a one-sentence recap, and exactly ONE next action.
Built by a dev with ADHD who needed it, for everyone whose brain works this way.

## What you get

- **Two honest bars.** Task bar = the live todo list (X done / Y total).
  Project bar = `PROGRESS.md`, a finite checkbox milestone list in your repo.
  The % is always a count, never a guess.
- **It remembers you.** Every reply ends with your name + a plain-words recap +
  ONE next action. A Stop hook catches a missing signature once and asks for a
  redo — never a second time, so you're never stuck in a blocked session.
- **One thing at a time.** The signature never gives you a task list to feel
  behind on. One action. That's the point.
- **Optional permanent bar** in the terminal status line (guided install).

## Install

/plugin marketplace add Norman-Agency/dopamine-bar
/plugin install dopamine-bar@norman-agency

Then run `/dopamine-bar:setup` (10 seconds — it asks your first name once).

## Commands

| Command | What it does |
|---|---|
| `/dopamine-bar:setup` | One-time setup: your name + preferences |
| `/dopamine-bar:progress` | Create/update the PROGRESS.md milestone list |
| `/dopamine-bar:statusline` | Optional: permanent bar in the terminal status line |

## How it stays honest

DopamineBar never lets the model invent a percentage. A PostToolUse hook tracks
the real todo list; PROGRESS.md is parsed by counting checkboxes; the status
line reads that same state file. The bars reflect only what's live right now:
clear the todo list or delete PROGRESS.md and its bar disappears, and task
progress never carries over from one session into the next. If there is no
list, there is no bar — by design.

Turn the strict signature off anytime: set `"strictSignature": false` in
`~/.claude/dopamine-bar/config.json`.

## Why

I have ADHD. Long AI replies with no anchor made me close the terminal.
Two honest bars + my own name at the end of every reply keep me in the loop:
where am I *right now*, where is the project, what is the ONE next thing.
It worked so well on me that I shipped it.

MIT — do whatever brings you dopamine.
