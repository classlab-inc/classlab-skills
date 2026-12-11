// 生成画像の品質確認: 文字認識による照合と、予約領域が空いているかの測定。
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { ocrImage } from './ocr.mjs';
import { scaleImage, zoneStats } from './post.mjs';
import { combineMatches, findChineseGlyphs, matchSlide, placeholderReplaced } from './text-match.mjs';

// 予約領域の判定基準: 均一な地か（明るさのばらつき 0〜1）。地の色はテーマで違うので明るさの平均は見ない。
const ZONE_STD_MAX = { light: 0.06, dark: 0.1 };

function inside(item, zone) {
  const cx = item.x + item.w / 2;
  const cy = item.y + item.h / 2;
  return cx >= zone.x && cx <= zone.x + zone.w && cy >= zone.y && cy <= zone.y + zone.h;
}

// 仕上げで写しを重ねる範囲（capture 型の frame。%）で読めた文字は、合成で隠れるので照合に入れない
export function visibleItems(items, built) {
  const f = built?.compose?.frame;
  if (!f) return items;
  const frame = { x: f.x / 100, y: f.y / 100, w: f.w / 100, h: f.h / 100 };
  return items.filter((o) => !inside(o, frame));
}

const RANK = { ok: 0, warn: 1, fail: 2 };

export function worse(a, b) {
  return RANK[a] >= RANK[b] ? a : b;
}

// 文字が合わなかったときだけ、拡大・縮小した画像でも読み直す（読み取り側の誤りの対策）
const RESCALES = [150, 75];

async function rescaledOcr(ocr, raw, percent) {
  const dir = mkdtempSync(resolve(tmpdir(), 'ai-slide-ocr-'));
  try {
    return await ocrImage(ocr, await scaleImage(raw, resolve(dir, 'scaled.png'), percent));
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {
      // 一時フォルダが消せなくても、読み取りの結果は使う
    }
  }
}

async function readText(ocr, raw, built) {
  const optional = built.optional || [];
  const items = visibleItems(await ocrImage(ocr, raw), built);
  const first = matchSlide(built.expect, items, optional);
  if (first.status === 'ok') return { items, text: first };
  const more = [];
  for (const p of RESCALES) {
    try {
      more.push(matchSlide(built.expect, visibleItems(await rescaledOcr(ocr, raw, p), built), optional));
    } catch {
      // 読み直しに失敗しても、最初の照合で判定する
    }
  }
  return { items, text: combineMatches([first, ...more]) };
}

export async function qaSlide({ ocr, raw, built, theme }) {
  const { items, text } = await readText(ocr, raw, built);
  const issues = [];
  let status = text.status;
  let zone = null;
  if (built.zone !== 'none') {
    const z = theme.zones[built.zone];
    const stats = await zoneStats(raw, z);
    const ok = stats.std < ZONE_STD_MAX[built.tone || 'light'];
    const textInZone = items.filter((o) => inside(o, z)).map((o) => o.text);
    zone = { ...stats, ok, textInZone };
    if (!ok) issues.push(`予約領域（${built.zone}）が空いていない可能性（明るさ ${stats.mean.toFixed(2)}、ばらつき ${stats.std.toFixed(2)}）`);
    if (textInZone.length) issues.push(`予約領域に文字: ${textInZone.join(' / ')}`);
    if (!ok || textInZone.length) status = worse(status, 'warn');
  }
  for (const line of placeholderReplaced(text)) {
    issues.push(`伏せ字が数字に置き換わっている（数値の捏造）: 指定「${line}」。この枚は使わず、作り直すか fix（Codex では edit-job）で「〇〇」に戻す`);
  }
  for (const l of text.lines.filter((x) => x.status !== 'ok')) {
    issues.push(l.note ? `文字の不一致（${l.score}）: 指定「${l.text}」${l.note}` : `文字の不一致（${l.score}）: 指定「${l.text}」→ 読み取り「${l.found}」`);
  }
  if (text.extras.length) issues.push(`指定に無い文字: ${text.extras.join(' / ')}`);
  const zh = findChineseGlyphs(items, built.expect, built.optional || []);
  if (zh.length) {
    status = 'fail';
    issues.push(`中国語の字体が混ざっている: ${zh.map((z) => `「${z.char}」（読み取り「${z.text}」）`).join(' / ')}。日本の字体で作り直す`);
  }
  return { status, score: text.score, extras: text.extras.length, issues, zone, ocr: items.map((o) => o.text), engine: ocr.label };
}

// 2 つの候補のうち良い方（状態 → 点数 → 余計な文字の少なさ）
export function better(a, b) {
  if (RANK[a.qa.status] !== RANK[b.qa.status]) return RANK[a.qa.status] < RANK[b.qa.status] ? a : b;
  if (a.qa.score !== b.qa.score) return a.qa.score > b.qa.score ? a : b;
  return a.qa.extras <= b.qa.extras ? a : b;
}
