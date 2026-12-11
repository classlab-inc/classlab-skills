// Codex のルートと、スキルの入れ先（Mac・Windows 共通。OS ごとのパスは書かない）。
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export const SKILL_NAME = 'ai-slide-gen';

// Codex のルート。Codex 自身と同じく、環境変数 CODEX_HOME を優先し、無ければホームの .codex
export function codexRoot({ env = process.env, home = homedir() } = {}) {
  return env.CODEX_HOME ? resolve(env.CODEX_HOME) : join(home, '.codex');
}

// 入れ先は skills の中、前の版の退避先は skills の外（2 つ読み込まれないように）
const pad2 = (n) => String(n).padStart(2, '0');

// 退避先のフォルダ名。利用者のパソコンの時刻で「YYYYMMDD-hhmmss」
export function stampOf(d) {
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
}

export function installPaths(root, now = new Date()) {
  const stamp = stampOf(now);
  return { skills: join(root, 'skills'), target: join(root, 'skills', SKILL_NAME), backup: join(root, `${SKILL_NAME}-backups`, stamp) };
}
