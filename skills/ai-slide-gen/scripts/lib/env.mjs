// API キーの読み込み。スキル直下の .env を優先し、無ければ ai-image-gen の .env を共用する。
// どちらにも無ければ、保存済みのものを探し、それも無ければ OS のダイアログで受け取って保存する（keys.mjs）。キーは表示しない。
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { getKeySync } from './keys.mjs';

export function parseEnv(text) {
  const out = {};
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    const quoted = m[2].match(/^(["'])(.*)\1$/);
    out[m[1]] = quoted ? quoted[2] : m[2].replace(/\s+#.*$/, '');
  }
  return out;
}

export function loadApiKey(skillDir) {
  if (process.env.AI_GATEWAY_API_KEY) return process.env.AI_GATEWAY_API_KEY;
  const candidates = [resolve(skillDir, '.env'), resolve(homedir(), '.claude/skills/ai-image-gen/.env')];
  for (const p of candidates) {
    const key = existsSync(p) ? parseEnv(readFileSync(p, 'utf8')).AI_GATEWAY_API_KEY : undefined;
    if (key) return key;
  }
  return getKeySync('AI_GATEWAY_API_KEY', { label: 'Vercel AI Gateway', url: 'https://vercel.com/docs/ai-gateway/authentication' });
}
