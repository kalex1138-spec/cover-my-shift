#!/usr/bin/env node
// Claude Code SessionStart hook. Prints Codex log entries Claude hasn't seen yet;
// Claude Code adds this output to the new session's context. Prints nothing otherwise.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const DIR = path.join(os.homedir(), 'handoff');
const LOG = path.join(DIR, 'codex-log.md');
const SEEN = path.join(DIR, '.claude-seen-offset');

try {
  const size = fs.existsSync(LOG) ? fs.statSync(LOG).size : 0;
  let seen = 0; try { seen = parseInt(fs.readFileSync(SEEN, 'utf8'), 10) || 0; } catch {}
  if (seen > size) seen = 0; // log was rotated
  if (size > seen) {
    let text = fs.readFileSync(LOG, 'utf8').slice(seen).trim();
    if (text.length > 3000) text = '…' + text.slice(-3000);
    if (text) {
      console.log(`Codex worked while Claude was away (from ~/handoff/codex-log.md). Check its work before building on it, and mention it to the user if relevant:\n\n${text}`);
    }
    fs.writeFileSync(SEEN, String(size));
  }
} catch {}
process.exit(0);
