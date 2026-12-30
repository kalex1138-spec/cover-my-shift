#!/bin/bash
# Claude Code -> Codex delegation. Runs one Codex task headless and prints its final report.
# Usage: codex-delegate.sh <folder> <brief text | -> [--read-only] [--model <m>, default: your Codex default] [--effort <low|medium|high>]
#   brief "-" reads the brief from stdin.
# Output: final report on stdout; full log + report kept in ~/handoff/delegations/.
set -euo pipefail

CODEX="$(command -v codex || true)"
[ -x "$CODEX" ] || CODEX="$HOME/.local/bin/codex"
[ -x "$CODEX" ] || CODEX="/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex"

DIR="${1:?folder required}"; shift
BRIEF="${1:?brief required}"; shift
[ "$BRIEF" = "-" ] && BRIEF="$(cat)"
SANDBOX="workspace-write"; EXTRA=()
while [ $# -gt 0 ]; do
  case "$1" in
    --read-only) SANDBOX="read-only" ;;
    --model) EXTRA+=(-m "$2"); shift ;;
    --effort) EXTRA+=(-c "model_reasoning_effort=\"$2\""); shift ;;
    *) echo "unknown option $1" >&2; exit 2 ;;
  esac; shift
done

OUT="$HOME/handoff/delegations"; mkdir -p "$OUT"
STAMP="$(date +%Y%m%d-%H%M%S)-$$"
REPORT="$OUT/$STAMP.report.md"; LOG="$OUT/$STAMP.log"

PROMPT="You were delegated this task by Claude Code (the user's main agent). Follow ~/.codex/AGENTS.md.
Do only this task, stay inside $DIR unless the brief names other paths, never post/send/publish, never spend credits.
When done, append your entry to ~/handoff/codex-log.md (type: delegated), then end with a short report:
what you changed (paths), how you verified it, what is left.

TASK:
$BRIEF"

printf '%s\n' "$PROMPT" > "$OUT/$STAMP.brief.md"
set +e
"$CODEX" exec -C "$DIR" --skip-git-repo-check -s "$SANDBOX" --add-dir "$HOME/handoff" \
  -c 'approval_policy="never"' ${EXTRA[@]+"${EXTRA[@]}"} -o "$REPORT" "$PROMPT" < /dev/null > "$LOG" 2>&1
CODE=$?
set -e
if [ -s "$REPORT" ]; then cat "$REPORT"; else echo "(no final report; last log lines)"; tail -30 "$LOG"; fi
echo; echo "[codex exit $CODE | report $REPORT | log $LOG]"
exit $CODE
