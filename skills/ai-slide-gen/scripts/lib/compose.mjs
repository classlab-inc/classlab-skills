// 仕上げで重ねるもの: 実際の画面の写し（capture 型）と、出典の脚注（sources）。post.mjs の finalize から呼ぶ。
// 生成した画像（raw）は変えず、仕上げのたびに raw から重ね直すので、build のやり直し・qa・pdf を流しても合成は消えない。
import { existsSync } from 'node:fs';
import { loadModule } from './deps.mjs';
import { renderText } from './post.mjs';

// 字体は OS の日本語の字体を順に探す（Mac・Windows・Linux）
export const FONT_FAMILY = "'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Yu Gothic', 'Noto Sans JP', sans-serif";
const CORNER = 14; // 枠の角の丸み（px）
const SHOT_BORDER = 2; // 写しの縁の線の太さ
const RING = { width: 8, edge: 3, radius: 12 }; // 番号の枠: 強調の色の太線の内外に、濃い色の細い縁
const BADGE = { r: 24, edge: 3, digit: 30 }; // 番号の丸（半径）と数字の大きさ
// 出典の帯（下から 9%〜13%）。文字は帯の下寄り（上から 88〜91%）に置き、図の下端（88%）と重ねない
const SOURCES = { centerY: 0.895, size: 20, minSize: 13, side: 0.04, prefix: '出典: ', sep: ' ／ ' };

const sharp = () => loadModule('sharp');
// SVG の文字。XML で使えない制御文字を除いてから、記号を符号化する（deck.json の文字をそのまま入れない）
// eslint-disable-next-line no-control-regex
const XML_INVALID = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
export const xmlText = (s) => String(s).replace(XML_INVALID, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// 写しを枠に収まるよう縮めて中央に置く位置（px）。拡大はしない（ぼけるため）
export function placeCapture(frame, size) {
  const scale = Math.min(frame.w / size.w, frame.h / size.h, 1);
  const w = size.w * scale;
  const h = size.h * scale;
  return { x: frame.x + (frame.w - w) / 2, y: frame.y + (frame.h - h) / 2, w, h };
}

// 番号の枠の位置（px）。box は写しの画像に対する %
export function calloutRect(place, box) {
  return { x: place.x + (place.w * box.x) / 100, y: place.y + (place.h * box.y) / 100, w: (place.w * box.w) / 100, h: (place.h * box.h) / 100 };
}

const pxRect = (r, final) => ({ x: (final.w * r.x) / 100, y: (final.h * r.y) / 100, w: (final.w * r.w) / 100, h: (final.h * r.h) / 100 });
const fmt = (n) => Math.round(n * 10) / 10;

function svgLayer(final, body) {
  return { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${final.w}" height="${final.h}">${body}</svg>`), left: 0, top: 0 };
}

function ringSvg(r, c) {
  const at = `x="${fmt(r.x)}" y="${fmt(r.y)}" width="${fmt(r.w)}" height="${fmt(r.h)}" rx="${RING.radius}" fill="none"`;
  return `<rect ${at} stroke="${c.text}" stroke-width="${RING.width + RING.edge * 2}"/><rect ${at} stroke="${c.hi}" stroke-width="${RING.width}"/>`;
}

const badgeSvg = (r, c) => `<circle cx="${fmt(r.x)}" cy="${fmt(r.y)}" r="${BADGE.r}" fill="${c.hi}" stroke="${c.text}" stroke-width="${BADGE.edge}"/>`;

// compose: { image（絶対パス）, frame（%）, callouts: [{ n, box }] }
export async function captureInputs(compose, { theme, final }) {
  if (!existsSync(compose.image)) throw new Error(`画面の写しの画像が見つかりません: ${compose.image}（deck.json からの相対パスか絶対パスで image に指定）`);
  const s = await sharp();
  const c = theme.v.c;
  const frame = pxRect(compose.frame, final);
  const meta = await s(compose.image).metadata();
  // スマホの写真などの向き（EXIF の 5〜8 は縦横が入れ替わる）を直してから置く
  const turned = (meta.orientation ?? 1) >= 5;
  const fit = placeCapture(frame, turned ? { w: meta.height, h: meta.width } : { w: meta.width, h: meta.height });
  const place = { x: Math.round(fit.x), y: Math.round(fit.y), w: Math.max(1, Math.round(fit.w)), h: Math.max(1, Math.round(fit.h)) };
  const { w, h } = place;
  const shot = await s(compose.image).rotate().flatten({ background: '#ffffff' }).resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).png().toBuffer();
  const ground = `<rect x="${fmt(frame.x)}" y="${fmt(frame.y)}" width="${fmt(frame.w)}" height="${fmt(frame.h)}" rx="${CORNER}" fill="${c.ghost}"/>`;
  const rings = compose.callouts.map((co) => calloutRect(place, co.box));
  const edge = `<rect x="${fmt(place.x)}" y="${fmt(place.y)}" width="${w}" height="${h}" fill="none" stroke="${c.muted}" stroke-width="${SHOT_BORDER}"/>`;
  const marks = rings.map((r) => ringSvg(r, c)).join('') + rings.map((r) => badgeSvg(r, c)).join('');
  const inputs = [svgLayer(final, ground), { input: shot, left: place.x, top: place.y }, svgLayer(final, edge + marks)];
  for (const [i, co] of compose.callouts.entries()) {
    const digit = await renderText({ text: String(co.n), size: BADGE.digit, color: c.text });
    inputs.push({ input: digit.input, left: Math.round(rings[i].x - digit.w / 2), top: Math.round(rings[i].y - digit.h / 2) });
  }
  return inputs;
}

// 出典の脚注。表紙（左下にロゴ）は右寄せ、ほかは左寄せ。長いときは字を小さくして 1 行に収める
export function sourcesInputs(sources, { theme, final, overlay }) {
  if (!sources?.length) return [];
  const text = SOURCES.prefix + sources.join(SOURCES.sep);
  const room = final.w * (1 - SOURCES.side * 2);
  const size = Math.max(SOURCES.minSize, Math.min(SOURCES.size, Math.floor(room / Array.from(text).length)));
  const right = overlay === 'cover';
  const x = right ? final.w * (1 - SOURCES.side) : final.w * SOURCES.side;
  const y = final.h * SOURCES.centerY + size * 0.35;
  const body = `<text x="${fmt(x)}" y="${fmt(y)}" text-anchor="${right ? 'end' : 'start'}" font-family="${FONT_FAMILY}" font-size="${size}" fill="${theme.v.c.muted}">${xmlText(text)}</text>`;
  return [svgLayer(final, body)];
}
