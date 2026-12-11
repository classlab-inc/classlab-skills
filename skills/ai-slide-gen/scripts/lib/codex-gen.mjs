// Codex の内蔵画像生成（image_gen）を、別々の Codex セッションで同時に動かす。
// 1 つのセッションの中では image_gen が 1 枚ずつしか進まない（4 本並べても約 25 秒おきに 1 枚。2026-11-11 実測）が、
// `codex exec` を別プロセスで立てると同時に進む（3 本で 3 枚が約 30 秒で同時に完成）。
// ここでは 1 依頼 = 1 回の `codex exec` として起動し、生成された画像のパスを受け取る。取り込み（照合・仕上げ）は呼び出し側。
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// 1 枚の生成を待つ上限。image_gen は混んでいると 1〜2 分かかることがある
export const CODEX_TIMEOUT_MS = 5 * 60 * 1000;

// 利用枠の上限・混雑。これが出たら残りの依頼は始めない（並べるほど 429 が増えるため）
const LIMIT_RE = /usage_limit_reached|too ?many ?requests|rate.?limit|\b429\b/i;
const PNG_PATH_RE = /(?:[A-Za-z]:)?[\\/][^\s"'`<>]*?\.png/g;

// デスクトップアプリに同梱の Codex CLI。PATH に codex が無い利用者（営業）でも使えるようにする。
// Mac は ChatGPT.app の中（実物で確認、2026-11-11）。Windows は Codex アプリ（MSIX）の
// C:\Program Files\WindowsApps\OpenAI.Codex_<版>_x64__<発行元>\app\resources\codex.exe に入り、PATH も通る
// （社内の Windows で where.exe により確認、2026-11-17）。フォルダ名に版が入るので、決め打ちせず where.exe で探す。
// %LOCALAPPDATA%\OpenAI\Codex\bin は利用者の報告による候補（未確認）
export const BUNDLED_CODEX = ['/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex'];

// Windows で PATH にある codex.exe（where.exe の結果のうち .exe だけ）。cmd.exe を経由せず直接起動できる
export function whereCodexExe(platform = process.platform, spawnSyncFn = spawnSync) {
  if (platform !== 'win32') return [];
  const r = spawnSyncFn('where.exe', ['codex'], { encoding: 'utf8', windowsHide: true });
  if (r.error || r.status !== 0) return [];
  return String(r.stdout || '').split(/\r?\n/).map((s) => s.trim()).filter((s) => /\.exe$/i.test(s));
}

export function bundledCodex(env = process.env) {
  const win = env.LOCALAPPDATA ? [resolve(env.LOCALAPPDATA, 'OpenAI', 'Codex', 'bin', 'codex.exe')] : [];
  return [...BUNDLED_CODEX, ...win];
}

// 試す順: 環境変数 AI_SLIDE_CODEX → PATH の codex.exe（Windows）→ PATH の codex → CODEX_CLI_PATH → アプリ同梱の codex（存在するものだけ）
export function codexCandidates(env = process.env, exists = existsSync, pathExe = whereCodexExe()) {
  if (env.AI_SLIDE_CODEX) return [env.AI_SLIDE_CODEX];
  const extra = [env.CODEX_CLI_PATH, ...bundledCodex(env)].filter((p) => p && exists(p));
  return [...new Set([...pathExe, 'codex', ...extra])];
}

export function codexCommand(env = process.env) {
  return codexCandidates(env)[0];
}

// 子の Codex に渡す依頼。prompt は image_gen へ一字も変えずに渡させる（照合する文字・予約領域・色の指示を崩さないため）
export function childInstruction(job) {
  const refs = job.referenced_image_paths || [];
  return [
    'image_gen ツールを 1 回だけ呼んで、画像を 1 枚生成してください。ほかの道具は使わず、質問や確認もしないでください。',
    '- prompt 引数: 下の <prompt> と </prompt> の間の文字列を、一字も変えずにそのまま渡す（要約・翻訳・言い換え・追記をしない）',
    refs.length
      ? `- referenced_image_paths 引数: ${JSON.stringify(refs)}`
      : '- referenced_image_paths 引数と num_last_images_to_include 引数: 渡さない',
    '- transparent_background 引数: false',
    '生成が終わったら、生成された画像ファイルの絶対パスだけを 1 行で出力して終える。',
    '<prompt>',
    job.prompt,
    '</prompt>',
  ].join('\n');
}

// 子の最後の発言（と標準出力）から、生成された画像のパスを取り出す。存在するファイルだけを採る。
// まず行まるごとをパスとして見る（Windows のユーザー名などに空白があっても切れないように）。だめなら文中から探す
export function parseImagePath(text, exists = existsSync) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim().replace(/^[`"'<]+|[`"'>.]+$/g, '')).reverse();
  const whole = lines.find((l) => /\.png$/i.test(l) && exists(l));
  if (whole) return whole;
  const found = String(text || '').match(PNG_PATH_RE) || [];
  const ordered = [...found.filter((p) => /generated_images/.test(p)), ...found].reverse();
  return ordered.find((p) => exists(p)) || null;
}

export function isLimitError(text) {
  return LIMIT_RE.test(String(text || ''));
}

// 依頼の本文は引数でなく標準入力で渡す（末尾の `-`）。Windows で cmd.exe を経由しても、改行や < > が壊れないように
export function childArgs({ cwd, outFile }) {
  return ['exec', '--skip-git-repo-check', '-s', 'read-only', '-C', cwd, '-o', outFile, '-c', 'model_reasoning_effort=low', '-'];
}

// cmd.exe に渡す 1 引数。空白や日本語を含むパスを 1 つの引数のまま渡す（中の " は "" にする）
export function quoteForCmd(arg) {
  return /^[\w.\-\\/:=]+$/.test(arg) ? arg : `"${String(arg).replace(/"/g, '""')}"`;
}

// codex の起動のしかた。Windows で拡張子なしの codex（npm の codex.cmd など）と .cmd・.bat は cmd.exe 経由でしか起動できない
export function codexSpawn(command, args, platform = process.platform) {
  const viaShell = platform === 'win32' && (!/\.[a-z0-9]+$/i.test(command) || /\.(cmd|bat)$/i.test(command));
  if (!viaShell) return { file: command, args, shell: false };
  return { file: quoteForCmd(command), args: args.map(quoteForCmd), shell: true };
}

// 1 依頼を 1 つの `codex exec` で生成する。返すのは { path, seconds }。失敗は err.limit（利用枠・混雑）付きで投げる
export function runCodexJob({ job, cwd, workDir, command = codexCommand(), timeoutMs = CODEX_TIMEOUT_MS, spawnFn = spawn }) {
  mkdirSync(workDir, { recursive: true });
  const outFile = resolve(workDir, `${String(job.no).padStart(2, '0')}-${Date.now()}.txt`);
  const t0 = Date.now();
  return new Promise((done, fail) => {
    const run = codexSpawn(command, childArgs({ cwd, outFile }));
    const child = spawnFn(run.file, run.args, { cwd, stdio: ['pipe', 'pipe', 'pipe'], shell: run.shell, windowsHide: true });
    child.stdin?.on('error', () => {}); // 子が先に終わったときの書き込み失敗は、close で結果として扱う
    child.stdin?.end(childInstruction(job));
    let log = '';
    const keep = (d) => { log = (log + d).slice(-20000); };
    child.stdout?.on('data', keep);
    child.stderr?.on('data', keep);
    const timer = setTimeout(() => child.kill('SIGTERM'), timeoutMs);
    child.on('error', (err) => {
      clearTimeout(timer);
      fail(Object.assign(new Error(`codex を起動できません（${command}）: ${err.message}`), { fatal: true }));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const seconds = (Date.now() - t0) / 1000;
      const last = existsSync(outFile) ? readFileSync(outFile, 'utf8') : '';
      const path = parseImagePath(`${last}\n${log}`);
      if (path) return done({ path, seconds });
      const tail = log.trim().split('\n').slice(-3).join(' / ').slice(0, 300);
      const reason = seconds * 1000 >= timeoutMs ? `${Math.round(timeoutMs / 1000)} 秒で打ち切りました` : `終了コード ${code}`;
      fail(Object.assign(new Error(`画像ができませんでした（${reason}）: ${tail}`), { limit: isLimitError(log), fatal: isLimitError(log) }));
    });
  });
}
