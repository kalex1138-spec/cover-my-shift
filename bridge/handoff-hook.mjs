#!/usr/bin/env node
// Claude Code hook (Stop, PreCompact, SessionEnd). Zero tokens: reads the session
// transcript tail and keeps ~/handoff/now.md current, so Codex can pick up any session.
// Also refreshes ~/.codex/AGENTS.md when Claude's memory changed.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const HOME = os.homedir();
const DIR = path.join(HOME, 'handoff');
const SESS = path.join(DIR, 'sessions');
const TAIL = 3 * 1024 * 1024;
const KEEP = 10;

const writeAtomic = (p, s) => { const t = `${p}.tmp-${process.pid}`; fs.writeFileSync(t, s); fs.renameSync(t, p); };
const clip = (s, n) => { s = (s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

function readSlice(file, start, len) {
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.alloc(len);
    const n = fs.readSync(fd, buf, 0, len, start);
    return buf.subarray(0, n).toString('utf8');
  } finally { fs.closeSync(fd); }
}

function userText(o) {
  if (o.type !== 'user' || o.isMeta || o.isSidechain) return '';
  const c = o.message?.content;
  let t = typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b.type === 'text').map((b) => b.text).join('\n') : '';
  t = t.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
       .replace(/<(command-[a-z]+|local-command-[a-z]+)>[\s\S]*?<\/\1>/g, '').trim();
  if (!t || t.startsWith('<') || /^(Caveat:|This session is being continued|Something went wrong while you were working|\[Request interrupted)/.test(t)) return '';
  return t;
}

function parse(text) {
  const out = { asks: [], reply: '', files: [], title: '', cwd: '' };
  for (const line of text.split('\n')) {
    if (!line.startsWith('{')) continue;
    let o; try { o = JSON.parse(line); } catch { continue; }
    if (o.cwd) out.cwd = o.cwd;
    if (o.type === 'custom-title' && o.customTitle) out.title = o.customTitle;
    const u = userText(o);
    if (u) out.asks.push(u);
    if (o.type === 'assistant' && !o.isSidechain && Array.isArray(o.message?.content)) {
      for (const b of o.message.content) {
        if (b.type === 'text' && b.text?.trim()) out.reply = b.text;
        if (b.type === 'tool_use' && /^(Edit|Write|MultiEdit|NotebookEdit)$/.test(b.name)) {
          const f = b.input?.file_path || b.input?.notebook_path;
          if (f) out.files.push(f);
        }
      }
    }
  }
  return out;
}

function main(input) {
  const { session_id: id, transcript_path: tp, cwd, hook_event_name: ev } = input;
  if (!id || !tp || !fs.existsSync(tp)) return;
  fs.mkdirSync(SESS, { recursive: true });

  const size = fs.statSync(tp).size;
  const tail = parse(readSlice(tp, Math.max(0, size - TAIL), Math.min(size, TAIL)));
  const sp = path.join(SESS, `${id}.json`);
  let st = {}; try { st = JSON.parse(fs.readFileSync(sp, 'utf8')); } catch {}

  if (!st.firstAsk) {
    const head = parse(readSlice(tp, 0, Math.min(size, 400 * 1024)));
    st.firstAsk = head.asks[0] || tail.asks[0] || '';
  }
  if (!tail.asks.length && !tail.reply && !st.lastReply) return; // nothing worth listing

  st.id = id;
  st.transcript = tp;
  st.cwd = tail.cwd || cwd || st.cwd;
  st.title = tail.title || st.title || '';
  if (tail.asks.length) st.lastAsks = tail.asks.slice(-3);
  if (tail.reply) st.lastReply = tail.reply;
  st.files = [...new Set([...(st.files || []), ...tail.files])].slice(-25);
  st.updated = new Date().toISOString();
  st.event = ev;
  writeAtomic(sp, JSON.stringify(st, null, 1));

  // Rebuild now.md from the most recent sessions; prune state older than 14 days.
  const all = fs.readdirSync(SESS).filter((f) => f.endsWith('.json')).map((f) => {
    const p = path.join(SESS, f);
    try { return { p, s: JSON.parse(fs.readFileSync(p, 'utf8')) }; } catch { return null; }
  }).filter(Boolean);
  const cutoff = Date.now() - 14 * 864e5;
  for (const x of all) if (Date.parse(x.s.updated) < cutoff) fs.rmSync(x.p, { force: true });
  const recent = all.filter((x) => Date.parse(x.s.updated) >= cutoff)
    .sort((a, b) => b.s.updated.localeCompare(a.s.updated)).slice(0, KEEP).map((x) => x.s);

  const local = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const md = [
    '# Handoff: recent Claude Code sessions',
    '',
    'Auto-written by ~/agent-bridge/handoff-hook.mjs after every Claude turn. Newest first.',
    'Codex: pick the session the user names (else #1), read ~/handoff/notes.md, then the transcript tail if needed.',
    '',
    ...recent.flatMap((s, i) => [
      `## ${i + 1}. ${s.title || clip(s.firstAsk, 70) || s.id}`,
      `- Updated: ${local(s.updated)} | Folder: \`${s.cwd}\``,
      `- Started with: ${clip(s.firstAsk, 300)}`,
      ...(s.lastAsks || []).map((a) => `- User recently: ${clip(a, 300)}`),
      `- Claude's last reply: ${clip(s.lastReply, 700)}`,
      `- Files touched: ${s.files?.length ? s.files.map((f) => `\`${f}\``).join(', ') : 'none'}`,
      `- Transcript: \`${s.transcript}\``,
      '',
    ]),
  ].join('\n');
  writeAtomic(path.join(DIR, 'now.md'), md);

  try {
    execFileSync(process.execPath, [path.join(HOME, 'agent-bridge/build-agents-md.mjs'), '--if-stale', '--quiet'], { timeout: 5000 });
  } catch {}
}

let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  try { main(JSON.parse(raw || '{}')); } catch (e) {
    try { fs.appendFileSync(path.join(DIR, 'hook-errors.log'), `${new Date().toISOString()} ${e.stack}\n`); } catch {}
  }
  process.exit(0); // never block Claude
});
