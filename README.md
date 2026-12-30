# Claude Code + Codex bridge

Claude Code and Codex, working as a team.

I have Claude Code and Codex (the coding agent on a ChatGPT plan) passing work back and forth on my
Mac. Neither one talks to the other live. They share a folder of notes and a set of rules, and a
few small hooks keep those notes current. No API keys are involved: each one runs on its own plan.

## What it gets me

- **Claude saves its usage for the work that needs it.** Boring, mechanical jobs (renames across
  files, running tests and fixing failures, data cleanup, a second-opinion code review) go to
  Codex. Claude writes the brief, Codex does the job in the background, and Claude checks the
  result before telling me it's done.
- **Work keeps going when Claude hits its limit.** I open Codex, type "pick up", and it carries on
  from where the last Claude session stopped. It knows what I asked for, what Claude last said
  and which files were touched.
- **Claude knows what Codex did.** Next time I start a Claude session, Claude is shown Codex's
  notes and checks that work before building on it.
- **Same rules for both.** Codex follows my Claude instructions (style rules, "never post for me",
  project notes), built automatically from my Claude files, so I only write them once.
- **A second opinion on tap.** For big pieces of work, Codex reviews in read-only mode and can't
  change anything.

## How it works

Everything lives in two folders: `~/agent-bridge` (the scripts) and `~/handoff` (the notes).

| Piece | What it does |
| --- | --- |
| `codex-delegate.sh <folder> "<brief>"` | Claude hands Codex one task. Runs `codex exec` without a window, limited to that folder, and prints Codex's final report. `--read-only` for reviews. Saves the brief, log and report in `~/handoff/delegations/`. |
| `handoff-hook.mjs` | A Claude Code hook (Stop, PreCompact, SessionEnd). Uses no tokens. Reads the end of the session transcript and keeps `~/handoff/now.md` current: the latest sessions, what was asked, the last reply, files touched. |
| `note.sh "<project>" "<next steps>"` | Claude leaves deliberate next steps in `~/handoff/notes.md` when it's about to run out. |
| `~/handoff/codex-log.md` | Codex adds an entry here every time it finishes (what changed, how it checked it, what's left). |
| `session-start.mjs` | A Claude Code SessionStart hook. Shows Claude any Codex log entries it hasn't seen yet. |
| `build-agents-md.mjs` | Builds Codex's global instructions (`~/.codex/AGENTS.md`) from `~/.claude/CLAUDE.md` and Claude's memory, including the "pick up" routine and the logging rule. The Stop hook reruns it when those files change. |
| A `codex-delegate` skill | Tells Claude when to delegate (clear, mechanical jobs) and when not to (anything taste-based, anything that needs Claude's connectors). |

## Install

You need macOS or Linux, Claude Code, Node 18 or newer, and Codex signed in with your ChatGPT
account (the Codex CLI, or the ChatGPT desktop app, which includes it).

```bash
git clone https://github.com/kalex1138-spec/claude-codex-bridge.git
cd claude-codex-bridge
node install.mjs
```

The installer:
- copies the scripts to `~/agent-bridge` and creates `~/handoff`
- adds the four hooks to `~/.claude/settings.json` (it backs the file up first and keeps your
  existing hooks)
- installs the `codex-delegate` skill in `~/.claude/skills`
- adds a short Codex bridge rule to `~/.claude/CLAUDE.md`
- builds `~/.codex/AGENTS.md` from your Claude instructions

Running it again is safe. Start a new Claude Code session afterward so the hooks load. Then try
it: ask Claude to "give Codex a read-only task: list the files in this folder and what each does."

To remove it: `node uninstall.mjs`. Your notes in `~/handoff` stay.

**Heads up:** `~/.codex/AGENTS.md` is rebuilt from your Claude files, so edit those instead.
Delegated Codex runs use `approval_policy="never"` inside the folder you give them (or read-only
with `--read-only`), so only delegate folders you're fine with Codex changing.

## Prefer to build it yourself?

The `bridge/` folder is small and readable. You can also paste this into Claude Code and let it
build its own version:


> Build me a Claude Code + Codex bridge so the two can share work on this computer through files.
> No API keys: Codex runs on my ChatGPT plan, Claude on mine.
>
> 1. Find my `codex` command (on its own or inside the ChatGPT app) and check that it's signed in.
> 2. Create `~/agent-bridge/codex-delegate.sh <folder> <brief or -> [--read-only] [--model m]`. It
>    runs `codex exec -C <folder> --skip-git-repo-check -s workspace-write` (or `read-only`),
>    adds `~/handoff` as a writable folder, sets `approval_policy="never"`, and writes the final
>    message to a report file with `-o`. Its prompt tells Codex to do only this task, stay in the
>    folder, never post, send or publish anything, never spend credits, and add an entry to
>    `~/handoff/codex-log.md` when done. Save each brief, log and report in
>    `~/handoff/delegations/`, then print the report.
> 3. Create `~/agent-bridge/handoff-hook.mjs` and register it for the Stop, PreCompact and
>    SessionEnd hooks in `~/.claude/settings.json` (back up the file, keep my existing hooks). It
>    reads the hook input, reads the last few MB of the transcript, and rewrites `~/handoff/now.md`
>    (write to a temp file, then rename) with my 10 most recent sessions: title, working folder,
>    my last request, Claude's last reply (shortened), files edited, transcript path. It must not
>    call any model.
> 4. Create `~/agent-bridge/note.sh "<project>" "<next steps>"` that adds a dated entry to
>    `~/handoff/notes.md`.
> 5. Create `~/agent-bridge/session-start.mjs` and register it as a SessionStart hook. It prints
>    any new part of `~/handoff/codex-log.md` since the last time it ran (keep a byte offset in a
>    file), headed "Codex worked while Claude was away. Check its work before building on it."
> 6. Create `~/agent-bridge/build-agents-md.mjs` that writes `~/.codex/AGENTS.md` from my
>    `~/.claude/CLAUDE.md` and Claude's memory index, plus a fixed section explaining the setup
>    to Codex. When I say "pick up", read `~/handoff/now.md` and `~/handoff/notes.md`, then
>    continue the session I name (or the most recent one). Before stopping, always add a
>    codex-log entry saying what changed, how it was checked and what's left. Skip the rebuild
>    when nothing has changed, and have the Stop hook run it.
> 7. Make a `codex-delegate` skill for yourself: delegate clear, mechanical jobs; keep anything
>    creative, anything judged on taste, and anything that uses your connectors; always check
>    Codex's work before telling me it's done.
> 8. Add to my `~/.claude/CLAUDE.md`: when a session is close to its usage limit mid-task, leave
>    next steps with `note.sh` and tell me to open Codex and say "pick up".
> 9. Test it: run one small read-only delegation, finish a turn and check `now.md` updated, then
>    confirm the SessionStart hook shows the new codex-log entry. Show me the results.

## Using it

- "Give this to Codex" or "save tokens": Claude delegates and checks the result.
- Claude is about to hit its limit: it leaves a note and tells you to open Codex and say "pick up".
- Back in Claude later: it tells you what Codex did while it was away.

Neither one ever posts or sends anything for you. Both are told so in their rules.
