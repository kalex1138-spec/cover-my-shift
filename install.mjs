#!/usr/bin/env node
// Installs the Claude Code + Codex bridge for the current user (macOS or Linux).
// Safe to run again: it updates files in place and never adds a hook or rule twice.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

if (process.platform === 'win32') {
  console.error('This bridge uses bash scripts and supports macOS and Linux only.');
  process.exit(1);
}

const HOME = os.homedir();
const HERE = path.dirname(new URL(import.meta.url).pathname);
const BRIDGE = path.join(HOME, 'agent-bridge');
const HANDOFF = path.join(HOME, 'handoff');
const SKILL = path.join(HOME, '.claude/skills/codex-delegate');
const SETTINGS = path.join(HOME, '.claude/settings.json');
const CLAUDE_MD = path.join(HOME, '.claude/CLAUDE.md');
const NODE = process.execPath;

// 1. Scripts, notes folder and skill.
fs.mkdirSync(BRIDGE, { recursive: true });
fs.mkdirSync(path.join(HANDOFF, 'delegations'), { recursive: true });
for (const f of fs.readdirSync(path.join(HERE, 'bridge'))) {
  const dst = path.join(BRIDGE, f);
  fs.copyFileSync(path.join(HERE, 'bridge', f), dst);
  fs.chmodSync(dst, 0o755);
}
for (const f of ['notes.md', 'codex-log.md']) {
  const p = path.join(HANDOFF, f);
  if (!fs.existsSync(p)) fs.writeFileSync(p, '');
}
fs.mkdirSync(SKILL, { recursive: true });
fs.copyFileSync(path.join(HERE, 'skill/codex-delegate/SKILL.md'), path.join(SKILL, 'SKILL.md'));
console.log(`Copied scripts to ${BRIDGE} and the codex-delegate skill to ${SKILL}`);

// 2. Hooks in ~/.claude/settings.json (backed up first).
let settings = {};
if (fs.existsSync(SETTINGS)) {
  const raw = fs.readFileSync(SETTINGS, 'utf8');
  try { settings = JSON.parse(raw); } catch {
    console.error(`${SETTINGS} isn't valid JSON. Fix it and run this again.`);
    process.exit(1);
  }
  const bak = `${SETTINGS}.bak-codex-bridge`;
  if (!fs.existsSync(bak)) fs.writeFileSync(bak, raw);
}
settings.hooks ??= {};
const want = {
  Stop: 'handoff-hook.mjs', PreCompact: 'handoff-hook.mjs', SessionEnd: 'handoff-hook.mjs',
  SessionStart: 'session-start.mjs',
};
for (const [event, script] of Object.entries(want)) {
  const groups = (settings.hooks[event] ??= []);
  const has = groups.some((g) => (g.hooks || []).some((h) => String(h.command || '').includes(`agent-bridge/${script}`)));
  if (!has) groups.push({ hooks: [{ type: 'command', command: `${NODE} ${path.join(BRIDGE, script)}`, timeout: 10 }] });
}
fs.mkdirSync(path.dirname(SETTINGS), { recursive: true });
const tmp = `${SETTINGS}.tmp-${process.pid}`;
fs.writeFileSync(tmp, JSON.stringify(settings, null, 2) + '\n');
fs.renameSync(tmp, SETTINGS);
console.log('Added the Stop, PreCompact, SessionEnd and SessionStart hooks (settings backed up once).');

// 3. Standing rule in ~/.claude/CLAUDE.md.
const MARK = '<!-- codex-bridge -->';
const rule = `
${MARK}
# Codex bridge

- Codex (on my ChatGPT plan) is your partner. Hand it bulk mechanical work with the
  \`codex-delegate\` skill (\`~/agent-bridge/codex-delegate.sh\`) to save Claude usage; keep taste,
  writing, creative review and connector work yourself. Check Codex's work before reporting it done.
- When a session nears its usage limit mid-task, leave next steps with \`~/agent-bridge/note.sh\`
  and tell me to open Codex and say "pick up". \`~/handoff/now.md\` is kept current by hooks.
`;
const md = fs.existsSync(CLAUDE_MD) ? fs.readFileSync(CLAUDE_MD, 'utf8') : '';
if (!md.includes(MARK)) {
  fs.writeFileSync(CLAUDE_MD, md + rule);
  console.log(`Added the Codex bridge rule to ${CLAUDE_MD}`);
}

// 4. Codex's instructions, built from Claude's.
execFileSync(NODE, [path.join(BRIDGE, 'build-agents-md.mjs')], { stdio: 'inherit' });

// 5. Is Codex there?
const candidates = [
  path.join(HOME, '.local/bin/codex'), '/usr/local/bin/codex', '/opt/homebrew/bin/codex',
  '/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex',
];
let found = '';
try { found = execFileSync('/bin/sh', ['-c', 'command -v codex'], { encoding: 'utf8' }).trim(); } catch {}
found ||= candidates.find((p) => fs.existsSync(p)) || '';
console.log(found
  ? `\nFound Codex at ${found}. Make sure it's signed in to your ChatGPT account (run: codex login).`
  : '\nCodex isn\'t installed yet. Install the Codex CLI or the ChatGPT desktop app, then sign in.');
console.log('Done. Start a new Claude Code session (or run /reload-plugins) so the hooks load.');
