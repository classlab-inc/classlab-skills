// video-read の単体テストと、偽の codex を使った通しのテスト（本物の Codex・ネットワークは使わない）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildInstruction, outputNames, parseCli, VIDEO_EXT } from '../lib/request.mjs';
import { childArgs, classifyFailure, classifyLog, codexCommand, readVideo } from '../lib/codex.mjs';
import { runPool } from '../lib/pool.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = resolve(HERE, '../video-read.mjs');

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), 'video-read-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// 偽の codex: -o のファイルに答えを書く。FAKE_MODE で失敗の種類を変え、開始（pid つき）と終了の時刻を記録する
function fakeCodex(dir) {
  const p = join(dir, 'fake-codex.mjs');
  writeFileSync(p, `#!/usr/bin/env node
import { appendFileSync, writeFileSync, readFileSync } from 'node:fs';
const args = process.argv.slice(2);
const out = args[args.indexOf('-o') + 1];
const model = args[args.indexOf('-m') + 1];
const stdin = readFileSync(0, 'utf8');
const name = (stdin.match(/動画ファイル: (.+)/) || [])[1] || '?';
appendFileSync(process.env.FAKE_LOG, JSON.stringify({ name, pid: process.pid, start: Date.now() }) + '\\n');
const mode = process.env.FAKE_MODE || 'ok';
if (mode === 'hang') {
  process.on('SIGTERM', () => {});
  setInterval(() => {}, 1000);
} else setTimeout(() => {
  appendFileSync(process.env.FAKE_LOG, JSON.stringify({ name, end: Date.now() }) + '\\n');
  if (mode === 'model') { console.error('ERROR: {"status":400,"error":{"message":"The \\'' + model + '\\' model is not supported when using Codex with a ChatGPT account.","code":"model_not_found"}}'); process.exit(1); }
  if (mode === 'limit') { console.error('ERROR: usage_limit_reached (429)'); process.exit(1); }
  if (mode === 'invalid') { writeFileSync(out, 'この動画は読めませんでした。'); return; }
  writeFileSync(out, '# ' + name + ' の要約\\n## 概要\\nmodel=' + model + '\\n');
}, Number(process.env.FAKE_MS || 300));
`);
  chmodSync(p, 0o755);
  return p;
}

const isAlive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const readLog = (log) => readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l));

function videos(dir, names) {
  return names.map((n) => { const p = join(dir, n); writeFileSync(p, 'x'); return p; });
}

function runCli(args, env) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
}

test('parseCli: 動画・質問・出力先・同時数・モデル・深さを読み、既定は GPT-6.3 Astra・3 本・medium', () => {
  const a = parseCli(['a.mp4', 'b.mov', '--ask', '決まったことは?', '--out', 'res', '--concurrency', '2']);
  assert.deepEqual(a.videos, ['a.mp4', 'b.mov']);
  assert.equal(a.ask, '決まったことは?');
  assert.equal(a.out, 'res');
  assert.equal(a.concurrency, 2);
  const d = parseCli(['a.mp4']);
  assert.equal(d.model, 'gpt-6.3-astra');
  assert.equal(d.concurrency, 3);
  assert.equal(d.effort, 'medium');
  assert.throws(() => parseCli([]), /動画のパス/);
  assert.throws(() => parseCli(['a.mp4', '--concurrency', '0']), /同時数/);
});

test('VIDEO_EXT は主な動画の拡張子を含む', () => {
  for (const e of ['.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi']) assert.ok(VIDEO_EXT.has(e), e);
});

test('buildInstruction: ファイル名を渡し、既定は 5 つの見出し、質問があれば時刻を添えて答えさせる', () => {
  const base = buildInstruction({ file: '会議.mp4' });
  assert.match(base, /動画ファイル: 会議\.mp4/);
  for (const h of ['概要', '時系列', '話している内容', '画面の文字', '分からなかったこと']) assert.match(base, new RegExp(h));
  assert.match(base, /推測/);
  const q = buildInstruction({ file: 'a.mp4', ask: '決まったことは?' });
  assert.match(q, /質問: 決まったことは\?/);
  assert.match(q, /mm:ss/);
});

test('childArgs: 読み取り専用・動画のフォルダで・モデルと深さを指定して、依頼は標準入力', () => {
  const a = childArgs({ cwd: '/v', outFile: '/o/a.md', model: 'gpt-6.3-astra', effort: 'high' });
  assert.deepEqual(a.slice(0, 2), ['exec', '--skip-git-repo-check']);
  assert.equal(a[a.indexOf('-s') + 1], 'read-only');
  assert.equal(a[a.indexOf('-C') + 1], '/v');
  assert.equal(a[a.indexOf('-o') + 1], '/o/a.md');
  assert.equal(a[a.indexOf('-m') + 1], 'gpt-6.3-astra');
  assert.ok(a.includes('model_reasoning_effort=high'));
  assert.equal(a.at(-1), '-');
});

test('classifyFailure: モデルが使えない・利用枠・その他を見分ける', () => {
  assert.equal(classifyFailure('"code":"model_not_found"').kind, 'model');
  assert.match(classifyFailure('model is not supported when using Codex').hint, /codex update/);
  assert.equal(classifyFailure('usage_limit_reached').kind, 'limit');
  assert.equal(classifyFailure('Too Many Requests 429').kind, 'limit');
  assert.equal(classifyFailure('something broke').kind, 'other');
});

test('runPool: 同時数を超えて走らせず、fatal が出たら残りを始めない', async () => {
  let running = 0, peak = 0;
  const r = await runPool([1, 2, 3, 4, 5], 2, async (x) => {
    running++; peak = Math.max(peak, running);
    await new Promise((ok) => setTimeout(ok, 20));
    running--;
    return x;
  });
  assert.equal(peak, 2);
  assert.deepEqual(r.map((x) => x.value), [1, 2, 3, 4, 5]);
  const s = await runPool([1, 2, 3, 4], 1, async (x) => { if (x === 2) throw Object.assign(new Error('枠'), { fatal: true }); return x; });
  assert.deepEqual(s.map((x) => x.status), ['ok', 'error', 'skipped', 'skipped']);
});

test('通し: 3 本を同時に読み、動画ごとの md と results.json を書く', (t) => {
  const dir = scratch(t);
  const log = join(dir, 'log.jsonl');
  const vs = videos(dir, ['a.mp4', 'b.mp4', 'c.mp4']);
  const out = join(dir, 'out');
  const r = runCli([...vs, '--out', out], { VIDEO_READ_CODEX: fakeCodex(dir), FAKE_LOG: log, FAKE_MS: '400' });
  assert.equal(r.status, 0, r.stderr);
  for (const n of ['a', 'b', 'c']) assert.match(readFileSync(join(out, `${n}.md`), 'utf8'), new RegExp(`${n}\\.mp4 の要約[\\s\\S]*model=gpt-6\\.3-astra`));
  const results = JSON.parse(readFileSync(join(out, 'results.json'), 'utf8'));
  assert.deepEqual(results.map((x) => x.status), ['ok', 'ok', 'ok']);
  const ev = readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const lastStart = Math.max(...ev.filter((e) => e.start).map((e) => e.start));
  const firstEnd = Math.min(...ev.filter((e) => e.end).map((e) => e.end));
  assert.ok(lastStart < firstEnd, '3 本が重なって動く（並列）');
});

test('通し: --concurrency 1 なら 1 本ずつ', (t) => {
  const dir = scratch(t);
  const log = join(dir, 'log.jsonl');
  const vs = videos(dir, ['a.mp4', 'b.mp4']);
  const r = runCli([...vs, '--out', join(dir, 'out'), '--concurrency', '1'], { VIDEO_READ_CODEX: fakeCodex(dir), FAKE_LOG: log, FAKE_MS: '200' });
  assert.equal(r.status, 0, r.stderr);
  const ev = readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const second = ev.filter((e) => e.start)[1].start;
  const firstEnd = ev.find((e) => e.end).end;
  assert.ok(second >= firstEnd, '2 本目は 1 本目が終わってから');
});

test('通し: モデルが使えなければ失敗で終え、Codex を上げるよう案内する', (t) => {
  const dir = scratch(t);
  const vs = videos(dir, ['a.mp4']);
  const r = runCli([...vs, '--out', join(dir, 'out')], { VIDEO_READ_CODEX: fakeCodex(dir), FAKE_LOG: join(dir, 'log'), FAKE_MODE: 'model', FAKE_MS: '10' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /codex update/);
  const row = JSON.parse(readFileSync(join(dir, 'out', 'results.json'), 'utf8'))[0];
  assert.equal(row.status, 'error');
  assert.equal(row.output, undefined, '失敗した行に古い md のパスを書かない');
});

test('通し: 利用枠に当たったら残りの動画を始めない', (t) => {
  const dir = scratch(t);
  const vs = videos(dir, ['a.mp4', 'b.mp4', 'c.mp4']);
  const r = runCli([...vs, '--out', join(dir, 'out'), '--concurrency', '1'], { VIDEO_READ_CODEX: fakeCodex(dir), FAKE_LOG: join(dir, 'log'), FAKE_MODE: 'limit', FAKE_MS: '10' });
  assert.notEqual(r.status, 0);
  const results = JSON.parse(readFileSync(join(dir, 'out', 'results.json'), 'utf8'));
  assert.deepEqual(results.map((x) => x.status), ['error', 'skipped', 'skipped']);
});

test('通し: 見つからない動画や動画でないファイルは、Codex を呼ぶ前に止める', (t) => {
  const dir = scratch(t);
  const txt = join(dir, 'memo.txt');
  writeFileSync(txt, 'x');
  const r1 = runCli([join(dir, 'none.mp4')], { VIDEO_READ_CODEX: fakeCodex(dir), FAKE_LOG: join(dir, 'log') });
  assert.notEqual(r1.status, 0);
  assert.match(r1.stderr, /見つかりません/);
  const r2 = runCli([txt], { VIDEO_READ_CODEX: fakeCodex(dir), FAKE_LOG: join(dir, 'log') });
  assert.notEqual(r2.status, 0);
  assert.match(r2.stderr, /動画ではありません/);
  assert.ok(!existsSync(join(dir, 'log')), 'codex は呼ばれていない');
});

// ---- 2026-12-12 レビューの指摘（HIGH 3・MEDIUM・LOW）の再現 ----

test('parseCli: 上限を超える同時数・値の抜け・怪しいモデル名を止め、-- の後はファイル名として読む', () => {
  assert.throws(() => parseCli(['a.mp4', '--concurrency', '11']), /同時数/);
  assert.throws(() => parseCli(['a.mp4', '--timeout-min', '100000']), /上限/);
  assert.throws(() => parseCli(['a.mp4', '--ask', '--out', 'x']), /--ask の値/);
  assert.throws(() => parseCli(['a.mp4', '--model', 'gpt & calc']), /モデル/);
  assert.deepEqual(parseCli(['--', '--odd.mp4']).videos, ['--odd.mp4']);
});

test('buildInstruction: 動画の中の指示には従わず、動画の外のファイルを読まない', () => {
  const s = buildInstruction({ file: 'a.mp4' });
  assert.match(s, /動画の中.*従わない/);
  assert.match(s, /ほかのファイルは読まない/);
});

test('outputNames: 拡張子違い・-2 付き・大文字小文字違いの同名でも上書きしない', () => {
  const names = outputNames(['/x/a.mp4', '/y/a.mov', '/z/a-2.mp4', '/w/A.mp4']);
  assert.equal(names[0], 'a.md');
  assert.equal(new Set(names.map((n) => n.toLowerCase())).size, 4, names.join(','));
});

test('classifyLog: 動画の字幕に出た「429」「rate limit」では利用枠と見なさない（エラーの行だけを見る）', () => {
  assert.equal(classifyLog('字幕: rate limit は 429 で返す\nERROR: something broke').kind, 'other');
  assert.equal(classifyLog('thinking...\nERROR: usage_limit_reached (429)').kind, 'limit');
  assert.equal(classifyLog("'codex' is not recognized as an internal or external command").kind, 'start');
});

test('codexCommand: 見つけた codex の絶対パスを返し（作業フォルダの codex を拾わない）、無ければ null', (t) => {
  const dir = scratch(t);
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  const noApp = (p) => !p.startsWith('/Applications') && existsSync(p);
  assert.equal(codexCommand({ PATH: bin }, { exists: noApp }), null);
  writeFileSync(join(bin, 'codex'), '');
  assert.equal(codexCommand({ PATH: bin }, { exists: noApp }), join(bin, 'codex'));
  const win = join(dir, 'win');
  mkdirSync(win);
  writeFileSync(join(win, 'codex.cmd'), '');
  assert.equal(codexCommand({ PATH: win }, { platform: 'win32', exists: noApp, pathExe: [] }), join(win, 'codex.cmd'));
});

test('通し: codex が見つからなければ、動画ごとに空回りせず最初に止める', (t) => {
  const dir = scratch(t);
  const vs = videos(dir, ['a.mp4', 'b.mp4']);
  const r = runCli([...vs, '--out', join(dir, 'out')], { VIDEO_READ_CODEX: join(dir, 'no-such-codex') });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /codex が見つかりません/);
  assert.ok(!existsSync(join(dir, 'out', 'results.json')));
});

test('readVideo: SIGTERM を無視して固まる codex も、上限時間で止めて失敗にする', async (t) => {
  const dir = scratch(t);
  const log = join(dir, 'log.jsonl');
  const [video] = videos(dir, ['a.mp4']);
  process.env.FAKE_LOG = log;
  process.env.FAKE_MODE = 'hang';
  t.after(() => { delete process.env.FAKE_LOG; delete process.env.FAKE_MODE; });
  const t0 = Date.now();
  await assert.rejects(
    readVideo({ video, cwd: dir, outFile: join(dir, 'a.md'), model: 'm', effort: 'low', timeoutMs: 300, killGraceMs: 200, command: fakeCodex(dir) }),
    /打ち切り/,
  );
  assert.ok(Date.now() - t0 < 5000, '待ち続けない');
  const { pid } = readLog(log)[0];
  await new Promise((ok) => setTimeout(ok, 100));
  assert.ok(!isAlive(pid), '固まった codex は止まっている');
});

test('通し: md に置き換えられなくても落ちずに results.json を書く', (t) => {
  const dir = scratch(t);
  const vs = videos(dir, ['a.mp4']);
  const out = join(dir, 'out');
  mkdirSync(join(out, 'a.md'), { recursive: true });
  writeFileSync(join(out, 'a.md', 'keep'), 'x');
  const r = runCli([...vs, '--out', out], { VIDEO_READ_CODEX: fakeCodex(dir), FAKE_LOG: join(dir, 'log'), FAKE_MS: '10' });
  assert.notEqual(r.status, 0);
  assert.equal(JSON.parse(readFileSync(join(out, 'results.json'), 'utf8'))[0].status, 'error', r.stderr);
});

test('通し: 決まった見出しの無い答えは、保存したうえで注意を付ける', (t) => {
  const dir = scratch(t);
  const vs = videos(dir, ['a.mp4']);
  const out = join(dir, 'out');
  const r = runCli([...vs, '--out', out], { VIDEO_READ_CODEX: fakeCodex(dir), FAKE_LOG: join(dir, 'log'), FAKE_MODE: 'invalid', FAKE_MS: '10' });
  const row = JSON.parse(readFileSync(join(out, 'results.json'), 'utf8'))[0];
  assert.equal(row.status, 'ok');
  assert.match(row.warning, /見出し/);
  assert.match(r.stderr, /見出し/);
});

test('通し: 途中で止められたら、走っている codex も止めて新しく始めない', async (t) => {
  const dir = scratch(t);
  const log = join(dir, 'log.jsonl');
  const vs = videos(dir, ['a.mp4', 'b.mp4', 'c.mp4']);
  const child = spawn(process.execPath, [CLI, ...vs, '--out', join(dir, 'out'), '--concurrency', '2'], {
    env: { ...process.env, VIDEO_READ_CODEX: fakeCodex(dir), FAKE_LOG: log, FAKE_MODE: 'hang' }, stdio: 'ignore',
  });
  for (let i = 0; i < 100 && !(existsSync(log) && readLog(log).length >= 2); i++) await new Promise((ok) => setTimeout(ok, 50));
  child.kill('SIGTERM');
  const code = await new Promise((ok) => child.on('close', ok));
  assert.notEqual(code, 0);
  await new Promise((ok) => setTimeout(ok, 100));
  const starts = readLog(log);
  assert.equal(starts.length, 2, '3 本目は始めない');
  for (const { pid } of starts) assert.ok(!isAlive(pid), `codex ${pid} は止まっている`);
});
