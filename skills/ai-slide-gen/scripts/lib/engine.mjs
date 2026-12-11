// 生成の手段を決める。OpenAI のモデル（openai/*）は、Codex が入っていてログイン済みなら
// Codex の内蔵画像生成 image_gen を別々の codex exec で同時に回す（ユーザー指示 2026-11-26。ai-image-gen の codex-route.mjs と同じ決め方）。
// Codex が無ければ API（Vercel AI Gateway）で作る（ユーザー指示 2026-11-29）。--via gateway か AI_SLIDE_VIA=gateway なら常に API。
import { codexAvailable } from './keys.mjs';

const VIAS = ['codex', 'gateway'];

export function viaCodex(model, flags = {}, env = process.env) {
  const raw = flags.via ?? env.AI_SLIDE_VIA ?? '';
  const via = String(raw === true ? '' : raw).trim().toLowerCase();
  if (via && !VIAS.includes(via)) throw new Error(`--via は ${VIAS.join(' か ')} で指定してください: ${raw}`);
  if (via === 'gateway') return false;
  if (via === 'codex') return true;
  if (!/^openai\//.test(String(model || ''))) return false;
  if (env.AI_CODEX_AVAILABLE === '1' || env.AI_CODEX_AVAILABLE === '0') return env.AI_CODEX_AVAILABLE === '1';
  return codexAvailable();
}

// 前の版をそのまま使ってよいか。内容の印（hash）は生成の手段ごとに違うので、
// API で作った枚も Codex で作った枚も、内容が同じなら作り直さない（手段を切り替えても全枚の作り直しにならないように）
export function isCurrent(prevHash, hashes) {
  return Boolean(prevHash) && hashes.includes(prevHash);
}
