// classlab-skills 共通: API キーの取り出しと Codex の有無の判定（依存なし）。
// 正本は classlab-skills/shared/keys.mjs。各スキルの scripts/lib/keys.mjs はその写し（build.sh が配る）。
//
// キーを探す順: 環境変数 → これまでの .env → 保存済み → OS のダイアログで受け取って保存。
// 保存先は macOS ならキーチェーン、それ以外は ~/.config/classlab-skills/keys.env（権限 600）。
// ダイアログは OS のもの（入力は伏せ字）を使い、キーがチャットや会話の記録に残らないようにする。キーは表示しない。
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { dirname, resolve } from 'node:path';

const SERVICE = 'classlab-skills';
const DIALOG_TIMEOUT_MS = 10 * 60 * 1000;

export const STORE_FILE = resolve(homedir(), '.config', SERVICE, 'keys.env');

export function parseEnvText(text) {
  const out = {};
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    const quoted = m[2].match(/^(["'])(.*)\1$/);
    out[m[1]] = quoted ? quoted[2] : m[2].replace(/\s+#.*$/, '');
  }
  return out;
}

const defaultDeps = {
  env: process.env,
  platform: platform(),
  run: (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', timeout: DIALOG_TIMEOUT_MS }),
  readFile: (p) => (existsSync(p) ? readFileSync(p, 'utf8') : undefined),
  writeFile: (p, text) => {
    mkdirSync(dirname(p), { recursive: true, mode: 0o700 });
    writeFileSync(p, text, { mode: 0o600 });
    chmodSync(p, 0o600);
  },
  log: (msg) => console.error(msg),
};

function readFromEnvFiles(name, envFiles, deps) {
  for (const p of envFiles) {
    const text = deps.readFile(p);
    const value = text === undefined ? undefined : parseEnvText(text)[name];
    if (value) return value;
  }
  return undefined;
}

export function readStoredKey(name, deps = defaultDeps) {
  if (deps.platform === 'darwin') {
    const r = deps.run('security', ['find-generic-password', '-s', SERVICE, '-a', name, '-w']);
    if (r.status === 0 && r.stdout.trim()) return r.stdout.trim();
  }
  return readFromEnvFiles(name, [STORE_FILE], deps);
}

export function storeKey(name, value, deps = defaultDeps) {
  if (deps.platform === 'darwin') {
    const r = deps.run('security', ['add-generic-password', '-U', '-s', SERVICE, '-a', name, '-w', value]);
    if (r.status === 0) return 'キーチェーン';
  }
  const current = parseEnvText(deps.readFile(STORE_FILE) ?? '');
  current[name] = value;
  deps.writeFile(STORE_FILE, Object.entries(current).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
  return STORE_FILE;
}

const quoteAppleScript = (s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
const quotePowerShell = (s) => `'${String(s).replace(/'/g, "''")}'`;

// キャンセルされたときの印（osascript は -128、zenity・PowerShell は値なしで終わる）
const CANCELED = /User canceled|-128/;

// OS のダイアログで受け取る。受け取れなかった（キャンセル・画面が無い）ときは undefined
export function askKeyByDialog(name, { label = name, url = '' } = {}, deps = defaultDeps) {
  const message = `${label} のキー（${name}）を入力してください。保存して次回から使います。${url ? `\n取得先: ${url}` : ''}`;
  let r;
  if (deps.platform === 'darwin') {
    // 1 行に 1 文ずつ別の -e で渡す。return を同じ行につなぐと構文エラーになり、ダイアログが出ない（2026-11-30 実機で確認）
    const dialog = `display dialog ${quoteAppleScript(message)} default answer "" with hidden answer with title ${quoteAppleScript(SERVICE)} buttons {"キャンセル", "保存して続ける"} default button "保存して続ける" cancel button "キャンセル"`;
    r = deps.run('osascript', ['-e', `set r to ${dialog}`, '-e', 'return text returned of r']);
  } else if (deps.platform === 'win32') {
    const ps = `$c = Get-Credential -UserName ${quotePowerShell(name)} -Message ${quotePowerShell(message)}; if ($c) { $c.GetNetworkCredential().Password }`;
    r = deps.run('powershell', ['-NoProfile', '-Command', ps]);
  } else {
    r = deps.run('zenity', ['--password', `--title=${SERVICE}: ${name}`]);
  }
  const value = r && r.status === 0 ? String(r.stdout || '').trim() : '';
  if (!value && r && r.status !== 0) {
    const reason = String(r.stderr || r.error?.message || '').trim();
    if (!CANCELED.test(reason)) deps.log(`ダイアログを出せませんでした: ${reason.slice(0, 200) || `終了コード ${r.status}`}`);
  }
  return value || undefined;
}

// キーを返す。見つからず、ダイアログでも受け取れなければ、設定のしかたを書いた Error を投げる
export function getKeySync(name, { label = name, url = '', envFiles = [] } = {}, deps = defaultDeps) {
  const found = deps.env[name] || readFromEnvFiles(name, envFiles, deps) || readStoredKey(name, deps);
  if (found) {
    deps.env[name] = found;
    return found;
  }
  const typed = askKeyByDialog(name, { label, url }, deps);
  if (!typed) {
    throw new Error(
      `${name} がありません。デスクトップで実行してダイアログに入力するか、環境変数 ${name} を設定するか、` +
        `${STORE_FILE} に ${name}=... を書いてください${url ? `（取得先: ${url}）` : ''}`,
    );
  }
  const where = storeKey(name, typed, deps);
  deps.log(`${name} を${where === 'キーチェーン' ? 'キーチェーン' : ` ${where} `}に保存しました。次回からはこれを使います`);
  deps.env[name] = typed;
  return typed;
}

let codexCache;

// Codex が入っていてログイン済みか。AI_CODEX_AVAILABLE=1/0 で上書きできる（テスト・強制切り替え用）
export function codexAvailable(deps = defaultDeps) {
  const forced = deps.env.AI_CODEX_AVAILABLE;
  if (forced === '1' || forced === '0') return forced === '1';
  if (codexCache !== undefined && deps === defaultDeps) return codexCache;
  const ok = deps.run('codex', ['--version']).status === 0 && deps.run('codex', ['login', 'status']).status === 0;
  if (!ok) deps.log('Codex が見つからないか未ログインのため、Vercel AI Gateway で生成します（キーが無ければダイアログで伺います）');
  if (deps === defaultDeps) codexCache = ok;
  return ok;
}
