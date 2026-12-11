#!/usr/bin/env node
// 同梱する画像を作る（開発用。Mac で実行する。@napi-rs/canvas は Codex に同梱のものを使う）。
//   node scripts/dev/make-assets.mjs
// 1. lib/glyphs/: ページ番号と一覧画像の数字の字形（Avenir Next Bold、白の透過 PNG）と字送り。
//    実行時に字体を使わない（Windows の sharp は字体の扱いが確かでないため）。Mac と Windows で同じ見た目になる。
// 2. lib/ocr-self-test.png: 文字認識の自己診断の画像（「日本語」と数字）。読めるかまで確かめるのに使う。
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadModule } from '../lib/deps.mjs';

const LIB = resolve(dirname(fileURLToPath(import.meta.url)), '../lib');
const GLYPH_FONT = { family: 'Avenir Next', weight: 'bold', size: 128 };
const GLYPH_CHARS = '0123456789/ ';
// スライドと同じ大きさ・見出しくらいの字（小さな画像だと、検出のために拡大したとき字が大きすぎて見つからない）
const SELF_TEST = { text: '日本語 123', family: 'Hiragino Sans', weight: 'bold', size: 64, w: 1672, h: 941 };

const { createCanvas, GlobalFonts } = await loadModule('@napi-rs/canvas');
for (const f of [GLYPH_FONT.family, SELF_TEST.family]) {
  if (!GlobalFonts.families.some((x) => x.family === f)) throw new Error(`字体 ${f} がありません（Mac で実行してください）`);
}

const font = (f) => `${f.weight} ${f.size}px "${f.family}"`;
const probe = createCanvas(10, 10).getContext('2d');
probe.font = font(GLYPH_FONT);
const metrics = probe.measureText('0');
const ascent = Math.ceil(metrics.fontBoundingBoxAscent);
const height = ascent + Math.ceil(metrics.fontBoundingBoxDescent);

const dir = join(LIB, 'glyphs');
mkdirSync(dir, { recursive: true });
const glyphs = {};
for (const [i, ch] of [...GLYPH_CHARS].entries()) {
  probe.font = font(GLYPH_FONT);
  const advance = probe.measureText(ch).width;
  if (ch === ' ') {
    glyphs[ch] = { advance };
    continue;
  }
  const c = createCanvas(Math.ceil(advance), height);
  const ctx = c.getContext('2d');
  ctx.font = font(GLYPH_FONT);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(ch, 0, ascent);
  const file = `g${i}.png`;
  writeFileSync(join(dir, file), await c.encode('png'));
  glyphs[ch] = { advance, file };
}
writeFileSync(join(dir, 'glyphs.json'), `${JSON.stringify({ font: `${GLYPH_FONT.family} ${GLYPH_FONT.weight}`, size: GLYPH_FONT.size, height, glyphs }, null, 2)}\n`);

const t = createCanvas(SELF_TEST.w, SELF_TEST.h);
const tc = t.getContext('2d');
tc.fillStyle = '#FFFFFF';
tc.fillRect(0, 0, SELF_TEST.w, SELF_TEST.h);
tc.font = font(SELF_TEST);
tc.fillStyle = '#15181E';
tc.fillText(SELF_TEST.text, 120, 200);
writeFileSync(join(LIB, 'ocr-self-test.png'), await t.encode('png'));
console.error(`字形 ${Object.keys(glyphs).length} 字（高さ ${height}px）と自己診断の画像を書き出しました`);
