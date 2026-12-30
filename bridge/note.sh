#!/bin/bash
# Leave next steps for Codex (or a later Claude). Usage: note.sh "<project>" "<next steps>"
mkdir -p "$HOME/handoff"
{ printf '\n## %s | %s | from Claude\n%s\n' "$(date '+%Y-%m-%d %H:%M')" "${1:?project}" "${2:?text}"; } >> "$HOME/handoff/notes.md"
echo "noted in ~/handoff/notes.md"
