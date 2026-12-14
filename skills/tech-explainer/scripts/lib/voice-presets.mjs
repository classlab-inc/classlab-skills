// 声の設定（voice.mjs・doctor.mjs が使う）。スキルに同梱した既定（<skill>/voices.json）に、手元の設定（~/.config/tech-explainer/voices.json）の
// 同じ名前の声だけを丸ごと重ねる。
// なぜ同梱するか: 同梱の声は ElevenLabs の Voice Library の公開の声（category professional）で、ほかの人の鍵（有料のプラン）でも同じ voiceId で
//   使える。設定を置かなくても、作った人と同じ voiceId・モデル・設定になり、同じ声で読む（声のファイルの名前〈ハッシュ〉も同じになる）。
// なぜ丸ごと置き換えるか: 項目ごとに混ぜると、手元の設定に書いていない項目が同梱の値で埋まり、どの値で声を作ったかが手元のファイルだけでは
//   分からなくなる。settings の項目の順もハッシュ（voiceHash）に入るので、手元の値はそのまま使う。
// 値（voiceId など）は文に出さない。
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SKILL } from './engine-files.mjs';

export const BUNDLED_VOICES = join(SKILL, 'voices.json');
export const userVoicesFile = (home = homedir()) => join(home, '.config', 'tech-explainer', 'voices.json');
// 声が同じになる値（voiceHash と ttsBody に入るもの）。engine とメモの項目は声を変えない
const VOICE_KEYS = ['voiceId', 'model', 'languageCode', 'settings', 'context'];

function readJsonFile(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`声の設定が JSON として読めません（${file}: ${e.name}）`);
  }
}

// 声 1 つの形を確かめる。足りない・違う項目の名前を返す（無ければ []）
function shapeProblems(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return ['声の形（{ engine, voiceId, model, settings }）'];
  const bad = [];
  if (p.engine !== 'elevenlabs') bad.push('engine（"elevenlabs"）');
  if (typeof p.voiceId !== 'string' || !p.voiceId) bad.push('voiceId');
  if (typeof p.model !== 'string' || !p.model) bad.push('model');
  if (!p.settings || typeof p.settings !== 'object' || Array.isArray(p.settings)) bad.push('settings');
  return bad;
}

function validate(presets, file) {
  if (!presets || typeof presets !== 'object' || Array.isArray(presets)) throw new Error(`声の設定は { "<声の名前>": { … } } の形で書く（${file}）`);
  for (const [name, p] of Object.entries(presets)) {
    const bad = shapeProblems(p);
    if (bad.length) throw new Error(`声 ${name} の設定に足りない・違う項目があります: ${bad.join('・')}（${file}）`);
  }
  return presets;
}

// { presets: { 名前: 設定 }, sources: { 名前: 'bundled' | 'user' } }
export function readVoices({ bundled = BUNDLED_VOICES, user = userVoicesFile() } = {}) {
  const base = existsSync(bundled) ? validate(readJsonFile(bundled), bundled) : {};
  const mine = existsSync(user) ? validate(readJsonFile(user), user) : {};
  const presets = { ...base, ...mine };
  const sources = Object.fromEntries(Object.keys(presets).map(n => [n, n in mine ? 'user' : 'bundled']));
  return { presets, sources };
}

export function pickVoice({ presets }, name) {
  if (!Object.hasOwn(presets, name)) throw new Error(`声 ${name} がありません（${Object.keys(presets).join('・')}）。スキルの voices.json か ~/.config/tech-explainer/voices.json に書く`);
  return presets[name];
}

// 2 つの設定で同じ声（同じハッシュ）になるか。settings は項目の順も比べる（voiceHash が JSON.stringify で作るため）
export const sameVoice = (a, b) => VOICE_KEYS.every(k => JSON.stringify(a?.[k]) === JSON.stringify(b?.[k]));
