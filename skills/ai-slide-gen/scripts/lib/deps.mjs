// 画像の加工（sharp）と PDF（pdf-lib）の読み込み。Codex に同梱の Node のモジュールを使うので、
// Mac・Windows とも追加の導入が要らない。Codex の外で動かすなら scripts フォルダで npm install sharp pdf-lib。
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPTS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CODEX_RUNTIME = join('.cache', 'codex-runtimes', 'codex-primary-runtime', 'dependencies', 'node');

// 実行中の Node から上へたどる段数（Codex の Node の置き場所は OS で違うので、近くの node_modules を広めに探す）
const PARENT_LEVELS = 4;

// node_modules を探す順: 環境変数 → スキル内 → 実行中の Node の近く（Codex の RUNTIME_NODE で動かしたとき）→ Codex の既定の置き場所
export function moduleDirs({ env = process.env, execPath = process.execPath, home = homedir() } = {}) {
  const near = [];
  let dir = dirname(execPath);
  for (let i = 0; i < PARENT_LEVELS; i++) {
    near.push(join(dir, 'node_modules'), join(dir, 'lib', 'node_modules'));
    dir = dirname(dir);
  }
  return [...new Set([
    env.AI_SLIDE_NODE_MODULES,
    env.RUNTIME_NODE_MODULES,
    join(SCRIPTS_DIR, 'node_modules'),
    ...near,
    join(home, CODEX_RUNTIME, 'node_modules'),
  ].filter(Boolean))];
}

const cache = new Map();

export async function loadModule(name) {
  if (cache.has(name)) return cache.get(name);
  const dirs = moduleDirs();
  const dir = dirs.find((d) => existsSync(join(d, name, 'package.json')));
  if (!dir) {
    throw new Error(`${name} が見つかりません。Codex では load_workspace_dependencies が返す Node（RUNTIME_NODE）で実行し、それでも見つからなければ RUNTIME_NODE_MODULES を環境変数 AI_SLIDE_NODE_MODULES に入れて実行してください。Codex の外なら ${SCRIPTS_DIR} で npm install sharp pdf-lib を実行してください（探した場所: ${dirs.join(' / ')}）`);
  }
  let mod;
  try {
    mod = await import(pathToFileURL(createRequire(join(dir, 'noop.js')).resolve(name)).href);
  } catch (err) {
    throw new Error(`${name} を読み込めません（${dir}）。この Node と ${name} の組み合わせ（OS・CPU の種類）が合っていない可能性があります: ${err.message.split('\n')[0]}`);
  }
  const value = mod.default ?? mod;
  // Windows では sharp が読んだファイルを開いたままにして、上書き・削除が失敗することがあるので、ファイルの使い回しをやめる
  if (name === 'sharp') value.cache(false);
  cache.set(name, value);
  return value;
}
