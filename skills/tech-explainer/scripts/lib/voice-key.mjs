// ElevenLabs の鍵（ELEVENLABS_API_KEY）の探し方。classlab-skills のほかのスキルと同じ部品（keys.mjs）と同じ順で探す:
//   環境変数 → ファイル（ELEVENLABS_ENV_FILE で指したもの → スキルの .env）→ 保存済み（macOS はキーチェーン classlab-skills、
//   それ以外は ~/.config/classlab-skills/keys.env）→ どこにも無ければ OS のダイアログで受け取って保存（voice.mjs だけ。doctor は出さない）
// 鍵の値は文に出さない。
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getKeySync, parseEnvText, readStoredKey } from './keys.mjs';
import { SKILL } from './engine-files.mjs';

export const KEY_NAME = 'ELEVENLABS_API_KEY';
const KEY_URL = 'https://elevenlabs.io/app/settings/api-keys';

export const keyFiles = (env = process.env) => [env.ELEVENLABS_ENV_FILE, join(SKILL, '.env')].filter(Boolean);

// ダイアログを出さずに探す。{ value, where }（where は見つけた場所。値は入れない）か null
export function findKey(env = process.env, deps = undefined) {
  if (env[KEY_NAME]) return { value: env[KEY_NAME], where: `環境変数 ${KEY_NAME}` };
  const readFile = deps?.readFile ?? (p => (existsSync(p) ? readFileSync(p, 'utf8') : undefined));
  for (const file of keyFiles(env)) {
    const text = readFile(file);
    const value = text === undefined ? undefined : parseEnvText(text)[KEY_NAME];
    if (value) return { value, where: `ファイル ${file}` };
  }
  const stored = deps ? readStoredKey(KEY_NAME, deps) : readStoredKey(KEY_NAME);
  return stored ? { value: stored, where: '保存済み（キーチェーン classlab-skills か ~/.config/classlab-skills/keys.env）' } : null;
}

// voice.mjs が合成の直前に使う。どこにも無ければ OS のダイアログで受け取り、保存して次回から使う（keys.mjs）
export const getVoiceKey = (env = process.env) => getKeySync(KEY_NAME, { label: 'ElevenLabs', url: KEY_URL, envFiles: keyFiles(env) });
