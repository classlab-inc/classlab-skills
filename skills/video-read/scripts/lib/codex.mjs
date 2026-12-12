// 動画 1 本を 1 つの `codex exec` で読ませる。別プロセスなので、何本でも同時に動く。
// Windows での起動のしかたは ai-slide-gen の scripts/lib/codex-gen.mjs と同じ（実機で確かめたもの）
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { delimiter, isAbsolute, join, resolve } from 'node:path';
import { buildInstruction } from './request.mjs';

const MODEL_RE = /model_not_found|model_not_in_accessible_catalog|model is not supported|does not exist or you do not have access/i;
const LIMIT_RE = /usage_limit_reached|usage limit|too ?many ?requests|rate.?limit|\b429\b/i;
const START_RE = /is not recognized as an internal or external command|command not found|ENOENT/i;
// 失敗の種類は、エラーの行だけで見分ける（モデルの発言や動画の字幕に「429」が出ても誤らない）
const ERROR_LINE_RE = /error|not recognized|command not found/i;
// 答えが依頼どおりの形か（読めなかったと返したときに気づけるように）
const HEADING_RE = /^## (概要|質問への答え)/m;
const LOG_KEEP_CHARS = 20000;
// 上限時間で止めるとき、SIGTERM の後に SIGKILL するまでの猶予。利用者が止めたときは短く
export const KILL_GRACE_MS = 5000;
export const ABORT_GRACE_MS = 1000;

export const BUNDLED_CODEX = ['/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex'];

export function whereCodexExe(platform = process.platform, spawnSyncFn = spawnSync) {
  if (platform !== 'win32') return [];
  const r = spawnSyncFn('where.exe', ['codex'], { encoding: 'utf8', windowsHide: true });
  if (r.error || r.status !== 0) return [];
  return String(r.stdout || '').split(/\r?\n/).map((s) => s.trim()).filter((s) => /\.exe$/i.test(s));
}

// 試す順: 環境変数 VIDEO_READ_CODEX → PATH の codex.exe（Windows）→ PATH の codex → CODEX_CLI_PATH → アプリ同梱の codex
export function codexCandidates(env = process.env, pathExe = []) {
  if (env.VIDEO_READ_CODEX) return [env.VIDEO_READ_CODEX];
  const win = env.LOCALAPPDATA ? [resolve(env.LOCALAPPDATA, 'OpenAI', 'Codex', 'bin', 'codex.exe')] : [];
  return [...new Set([...pathExe, 'codex', env.CODEX_CLI_PATH, ...BUNDLED_CODEX, ...win].filter(Boolean))];
}

// 候補を絶対パスにする。PATH だけを探す（Windows でも作業フォルダ＝動画のフォルダの codex は拾わない）
function resolveCommand(name, env, platform, exists) {
  if (isAbsolute(name) || /[\\/]/.test(name)) {
    const p = resolve(name);
    return exists(p) ? p : null;
  }
  const exts = platform === 'win32' ? ['.exe', '.cmd', '.bat'] : [''];
  const dirs = String(env.PATH ?? env.Path ?? '').split(platform === 'win32' ? ';' : delimiter).filter(Boolean);
  for (const dir of dirs) {
    const hit = exts.map((ext) => join(dir, name + ext)).find((p) => exists(p));
    if (hit) return hit;
  }
  return null;
}

// 実際に見つかる最初の codex の絶対パス。無ければ null
export function codexCommand(env = process.env, { platform = process.platform, exists = existsSync, pathExe } = {}) {
  for (const c of codexCandidates(env, pathExe ?? whereCodexExe(platform))) {
    const p = resolveCommand(c, env, platform, exists);
    if (p) return p;
  }
  return null;
}

// 依頼の本文は標準入力で渡す（末尾の `-`）。読み取り専用で、動画のあるフォルダを作業フォルダにする
export function childArgs({ cwd, outFile, model, effort }) {
  return ['exec', '--skip-git-repo-check', '-s', 'read-only', '-C', cwd, '-o', outFile, '-m', model, '-c', `model_reasoning_effort=${effort}`, '-'];
}

export function quoteForCmd(arg) {
  return /^[\w.\-\\/:=]+$/.test(arg) ? arg : `"${String(arg).replace(/"/g, '""')}"`;
}

export function codexSpawn(command, args, platform = process.platform) {
  const viaShell = platform === 'win32' && (!/\.[a-z0-9]+$/i.test(command) || /\.(cmd|bat)$/i.test(command));
  if (!viaShell) return { file: command, args, shell: false };
  return { file: quoteForCmd(command), args: args.map(quoteForCmd), shell: true };
}

// 失敗の種類。other 以外は、どの動画でも同じなので残りを始めない（fatal）
export function classifyFailure(text) {
  const s = String(text || '');
  if (MODEL_RE.test(s)) {
    return { kind: 'model', hint: 'このモデルが使えません。Codex を新しい版にしてください（codex update）。--model で別のモデルも指定できます。' };
  }
  if (LIMIT_RE.test(s)) {
    return { kind: 'limit', hint: '利用枠の上限か混雑です。しばらく待ってから、--concurrency を下げてやり直してください。' };
  }
  if (START_RE.test(s)) {
    return { kind: 'start', hint: 'codex を起動できません。Codex CLI を入れるか、VIDEO_READ_CODEX に codex の場所を指定してください。' };
  }
  return { kind: 'other', hint: '' };
}

export function classifyLog(log) {
  return classifyFailure(String(log || '').split('\n').filter((l) => ERROR_LINE_RE.test(l)).join('\n'));
}

function failure(message, kind, hint = '') {
  return Object.assign(new Error(message), { kind, hint, fatal: kind !== 'other' });
}

// codex と、codex が立てた子をまとめて止める。SIGTERM で止まらなければ猶予の後に SIGKILL
function stopChild(child, graceMs) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true });
    return;
  }
  const send = (sig) => {
    try { process.kill(-child.pid, sig); } catch { /* もう終わっている */ }
  };
  send('SIGTERM');
  setTimeout(() => send('SIGKILL'), graceMs).unref();
}

// 走っている codex。利用者が止めたとき（stopAll）に全部止め、新しくは始めない
const running = new Set();
let isAborting = false;

export function stopAll(graceMs = ABORT_GRACE_MS) {
  isAborting = true;
  running.forEach((entry) => entry.stop('abort', graceMs));
}

function limitText(ms) {
  return ms >= 60000 ? `${Math.round(ms / 60000)} 分` : `${Math.round(ms / 1000)} 秒`;
}

// 終わった codex の結果を見て、答えを md に置き換える。返すのは注意（warning）。失敗は failure を投げる
function judge({ code, log, partFile, outFile, stopReason, timeoutMs }) {
  const answer = existsSync(partFile) ? readFileSync(partFile, 'utf8').trim() : '';
  if (!stopReason && code === 0 && answer) {
    renameSync(partFile, outFile);
    return HEADING_RE.test(answer) ? {} : { warning: '決まった見出しがありません。動画を読めなかったかもしれないので、中身を確かめてください。' };
  }
  rmSync(partFile, { force: true });
  if (stopReason === 'abort') throw failure('止めました', 'abort');
  const { kind, hint } = classifyLog(log);
  const tail = log.trim().split('\n').slice(-3).join(' / ').slice(0, 400);
  const reason = stopReason === 'timeout' ? `${limitText(timeoutMs)}で打ち切りました` : `終了コード ${code}`;
  throw failure(`読めませんでした（${reason}）: ${tail}`, kind, hint);
}

// 動画 1 本を読む。答えは outFile に書き、{ seconds, warning? } を返す。失敗は kind・hint・fatal 付きで投げる。
// Codex の答えは一時ファイルに受け、できてから outFile に置き換える（失敗しても前回の結果を消さない）
export function readVideo({ video, cwd, outFile, model, effort, ask, timeoutMs, killGraceMs = KILL_GRACE_MS, command, spawnFn = spawn }) {
  if (isAborting) return Promise.reject(failure('止めたので始めません', 'abort'));
  const partFile = `${outFile}.part`;
  rmSync(partFile, { force: true });
  const t0 = Date.now();
  return new Promise((done, fail) => {
    const run = codexSpawn(command, childArgs({ cwd, outFile: partFile, model, effort }));
    const child = spawnFn(run.file, run.args, {
      cwd, stdio: ['pipe', 'pipe', 'pipe'], shell: run.shell, windowsHide: true,
      detached: process.platform !== 'win32', // 止めるとき、codex が立てた子もまとめて止めるため
      env: { ...process.env, NoDefaultCurrentDirectoryInExePath: '1' },
    });
    let log = '';
    let stopReason = null;
    let isSettled = false;
    let forceTimer;
    const entry = {
      stop(reason, graceMs) {
        stopReason ??= reason;
        stopChild(child, graceMs);
        forceTimer ??= setTimeout(() => finish(null), graceMs * 2); // 孫が出力を握って close が来ないとき
      },
    };
    const timer = setTimeout(() => entry.stop('timeout', killGraceMs), timeoutMs);
    running.add(entry);
    function finish(code) {
      if (isSettled) return;
      isSettled = true;
      clearTimeout(timer);
      clearTimeout(forceTimer);
      running.delete(entry);
      try {
        done({ seconds: Math.round((Date.now() - t0) / 1000), ...judge({ code, log, partFile, outFile, stopReason, timeoutMs }) });
      } catch (err) {
        fail(err.kind ? err : failure(`答えを保存できませんでした: ${err.message}`, 'other'));
      }
    }
    const keep = (d) => { log = (log + d).slice(-LOG_KEEP_CHARS); };
    for (const stream of [child.stdout, child.stderr]) {
      stream?.setEncoding('utf8'); // 日本語がチャンクの境目で化けないように
      stream?.on('data', keep);
    }
    child.stdin?.on('error', () => {}); // 子が先に終わったときの書き込み失敗は、close で結果として扱う
    child.stdin?.end(buildInstruction({ file: video, ask }));
    child.on('error', (err) => {
      keep(`\nERROR: ${err.message}`);
      if (!child.pid) finish(null); // 起動できなかった。起動後の error（止め損ねなど）は close を待つ
    });
    child.on('close', finish);
  });
}
