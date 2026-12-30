#!/usr/bin/env node
// Removes the bridge's hooks, skill, scripts and CLAUDE.md rule.
// Keeps ~/handoff (your notes and Codex's log) and ~/.codex/AGENTS.md; delete those yourself if you want.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const HOME = os.homedir();
const SETTINGS = path.join(HOME, '.claude/settings.json');
const CLAUDE_MD = path.join(HOME, '.claude/CLAUDE.md');

if (fs.existsSync(SETTINGS)) {
  const s = JSON.parse(fs.readFileSync(SETTINGS, 'utf8'));
  for (const [event, groups] of Object.entries(s.hooks || {})) {
    s.hooks[event] = groups
      .map((g) => ({ ...g, hooks: (g.hooks || []).filter((h) => !String(h.command || '').includes('agent-bridge/')) }))
      .filter((g) => g.hooks.length);
    if (!s.hooks[event].length) delete s.hooks[event];
  }
  const tmp = `${SETTINGS}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2) + '\n');
  fs.renameSync(tmp, SETTINGS);
}
if (fs.existsSync(CLAUDE_MD)) {
  const md = fs.readFileSync(CLAUDE_MD, 'utf8');
  fs.writeFileSync(CLAUDE_MD, md.replace(/\n<!-- codex-bridge -->\n# Codex bridge\n[\s\S]*?"pick up"\. `~\/handoff\/now\.md` is kept current by hooks\.\n/, ''));
}
fs.rmSync(path.join(HOME, '.claude/skills/codex-delegate'), { recursive: true, force: true });
fs.rmSync(path.join(HOME, 'agent-bridge'), { recursive: true, force: true });
console.log('Removed the Codex bridge. ~/handoff and ~/.codex/AGENTS.md were kept.');
