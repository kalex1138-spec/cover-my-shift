---
name: codex-delegate
description: Hand a self-contained task to Codex (OpenAI, on the user's ChatGPT plan) to save Claude usage, and read Codex's handoff notes. Use when a task is bulk mechanical work (refactors, renames across files, test runs and fixing failures, render-script or build fixes, data cleanup, scraping/parsing, boilerplate, batch file conversion, a second-opinion code review), when the user says "give this to Codex", "have Codex do it", "save tokens", or when Claude usage is running low and work should continue. Also use when a session starts with "Codex worked while Claude was away", to check its work. Not for taste, copy, comedy, creative review or anything the user will judge on taste: Claude keeps those.
---

# Codex delegation

The user has Claude Code (main agent) and Codex (via the ChatGPT app, signed in). They share:

- `~/.codex/AGENTS.md`: Codex's global rules, GENERATED from `~/.claude/CLAUDE.md` + memory by
  `~/agent-bridge/build-agents-md.mjs` (hooks rerun it when memory changes). Never edit it by hand.
- `~/handoff/now.md`: Claude's recent sessions, written by the Stop/PreCompact/SessionEnd hook.
- `~/handoff/notes.md`: next steps Claude leaves on purpose (`~/agent-bridge/note.sh "<project>" "<steps>"`).
- `~/handoff/codex-log.md`: Codex's entries. The SessionStart hook shows Claude any unseen ones.
- `~/handoff/delegations/`: brief, log and final report of every delegated run.

## When to delegate

Delegate: work with a clear done-state that needs no taste call, where reading Codex's report
costs far less than doing it. Examples: "make every build script use the same Node path",
"run the test suite and fix failures", "convert these CSVs into one JSON", "find every place X
is used and list them", "review this diff for bugs" (as a second opinion).

Keep: anything creative or judged by the user's taste (writing, jokes, copy, designs, picks),
anything that uses Claude's connectors or MCP tools,
anything that spends credits or posts, and quick edits (a handful of tool calls).

## How

```bash
~/agent-bridge/codex-delegate.sh <folder> "<brief>" [--read-only] [--effort low|medium|high]
```

- Write the brief like one for a fresh colleague: goal, files/folders, constraints, what done
  looks like, how to verify. Codex has none of this conversation.
- Runs take minutes: use `run_in_background: true` on the Bash call and keep working.
- Cap the report ("under 150 lines, material findings only, no OK rows") and say what counts
  as evidence. Codex is thorough but literal: an uncapped audit can come back huge and full of
  false positives.
- `--read-only` for research/review tasks; default lets it write inside `<folder>`.
- Long brief: pipe it on stdin with `-` as the brief.
- When it finishes, READ the report and check the changed files (diff or spot-check) before
  telling the user it is done. Codex's report is a claim, not proof.
- Tell the user in one line what went to Codex, so they know where the work happened.

## When Claude usage is running low

Before the session hits its limit, leave a precise note so Codex can continue:

```bash
~/agent-bridge/note.sh "<project folder>" "Next: 1) ... 2) ...  Done so far: ...  Watch out for: ..."
```

Then tell the user: open Codex (ChatGPT app > Codex, or `codex` in Terminal, in the project folder)
and say "pick up". The handoff file already lists this session.

## When Codex worked while Claude was away

The SessionStart hook prints new codex-log entries. Look at the files it lists before building
on them, run the project's checks, and tell the user what Codex finished and anything that looks off.
