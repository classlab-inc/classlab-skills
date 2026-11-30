// AI Gateway の API キー解決。ai-image-gen スキルの .env を共有して二重管理を避ける

import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';

const KEY_NAME = 'AI_GATEWAY_API_KEY';

export function defaultEnvFiles(skillDir) {
  return [
    resolve(skillDir, '.env'),
    resolve(homedir(), '.claude/skills/ai-image-gen/.env'),
  ];
}

function readIfExists(path) {
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
}

// 引用符付きはそのまま中身を、引用符なしは行末の " # コメント" を落とす
function normalizeValue(value) {
  const isQuoted = /^(["']).*\1$/.test(value);
  return isQuoted ? value.slice(1, -1) : value.replace(/\s+#.*$/, '');
}

export function parseEnvText(text) {
  return Object.fromEntries(
    text
      .split(/\r?\n/)
      .map((line) => line.match(/^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/))
      .filter(Boolean)
      .map(([, key, value]) => [key, normalizeValue(value)]),
  );
}

// 優先順位: 環境変数 → envFiles を先頭から。見つからなければ null
export function resolveApiKey({ env = process.env, envFiles, readFile = readIfExists }) {
  if (env[KEY_NAME]) return { apiKey: env[KEY_NAME], source: 'process.env' };
  for (const path of envFiles) {
    const text = readFile(path);
    const apiKey = text === undefined ? undefined : parseEnvText(text)[KEY_NAME];
    if (apiKey) return { apiKey, source: path };
  }
  return null;
}
