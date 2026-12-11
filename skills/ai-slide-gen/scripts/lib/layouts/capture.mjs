// 実際の画面を合成する型（純粋関数のみ）。AI には見出し・説明・番号付きの説明だけを描かせ、画面の範囲は無地の四角で空けさせる。
// 画面の写し・番号の枠・番号の丸は、仕上げ（lib/compose.mjs）で重ねる。AI に画面を描かせると、実在しない画面になるため（2026-12）。
// 位置はすべて %: frame は画面に対する %、callouts の box は写しの画像に対する %。
import { safeUrl } from '../url.mjs';
import { asLines, fail, header } from './helpers.mjs';

const LAYOUT = 'capture';
const GUARD = '人物のイラストは描かない。指定した矢印のほかに矢印を描かない。縦や横に並べた箱どうしは、指定が無ければ矢印でつながない。';
const DEFAULT_FRAME = { x: 4, y: 22, w: 62, h: 66 };
// 図は上から 22%〜88% に置く（上は見出し、下はロゴとページ番号）。見出しの下端の 20% までは許す
const FRAME_TOP = 20;
const FRAME_BOTTOM = 88;
const MAX_CALLOUTS = 6;
const SIDE_GAP = 3; // 枠と説明の列の間
const SIDE_EDGE = 4; // 画面の端からの余白
const SIDE_MIN = 20; // 説明の列に要る幅
const IMAGE_EXT = /\.(png|jpe?g)$/i;

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);

function rect(path, r, { top = 0, bottom = 100 } = {}) {
  if (r == null || typeof r !== 'object' || !['x', 'y', 'w', 'h'].every((k) => isNum(r[k]))) fail(LAYOUT, `${path} は { x, y, w, h }（数）で指定してください`);
  const ok = r.x >= 0 && r.w > 0 && r.x + r.w <= 100 && r.y >= top && r.h > 0 && r.y + r.h <= bottom;
  if (!ok) fail(LAYOUT, `${path} が範囲の外です（横 0〜100%、縦 ${top}〜${bottom}% に収める）: ${JSON.stringify(r)}`);
  return { x: r.x, y: r.y, w: r.w, h: r.h };
}

function frameOf(s) {
  return rect('frame', s.frame ?? DEFAULT_FRAME, { top: FRAME_TOP, bottom: FRAME_BOTTOM });
}

function callouts(s) {
  const list = s.callouts ?? [];
  if (!Array.isArray(list) || list.length > MAX_CALLOUTS) fail(LAYOUT, `callouts は 0〜${MAX_CALLOUTS} 個にしてください（${Array.isArray(list) ? list.length : '配列でない'}）`);
  const seen = new Set();
  return list.map((c, i) => {
    if (c == null || typeof c !== 'object') fail(LAYOUT, `callouts[${i}] が空か、形が違います`);
    const n = c.n ?? i + 1;
    if (!Number.isInteger(n) || n < 1 || n > 9) fail(LAYOUT, `callouts[${i}].n は 1〜9 の整数です（${n}）`);
    if (seen.has(n)) fail(LAYOUT, `callouts の番号 ${n} が重複しています`);
    seen.add(n);
    if (typeof c.text !== 'string' || c.text.trim() === '') fail(LAYOUT, `callouts[${i}].text に文字がありません`);
    return { n, text: c.text, box: rect(`callouts[${i}].box`, c.box) };
  });
}

// 説明の列: 枠の右に置ければ右、だめなら左
function sideColumn(frame) {
  const right = frame.x + frame.w + SIDE_GAP;
  if (100 - SIDE_EDGE - right >= SIDE_MIN) return { x0: right, x1: 100 - SIDE_EDGE };
  const left = frame.x - SIDE_GAP;
  if (left - SIDE_EDGE >= SIDE_MIN) return { x0: SIDE_EDGE, x1: left };
  return null;
}

function linkOf(s, frame) {
  if (s.link == null) return [];
  const l = typeof s.link === 'string' ? { url: s.link } : s.link;
  let url;
  try {
    url = safeUrl(l?.url);
  } catch (err) {
    fail(LAYOUT, `link の url を使えません（${err.message}）`);
  }
  const label = l.label || asLines(s.heading).join('');
  const pct = (v) => Math.round(v * 10) / 1000;
  return [{ label, url, rect: { x: pct(frame.x), y: pct(frame.y), w: pct(frame.w), h: pct(frame.h) } }];
}

// 合成と照合で使う値（buildSlide が built.compose・built.links に入れる）
function parse(s) {
  if (typeof s.image !== 'string' || !IMAGE_EXT.test(s.image)) fail(LAYOUT, `image は png か jpg の画像のパスです（${s.image}）`);
  const frame = frameOf(s);
  return { frame, callouts: callouts(s) };
}

const capture = {
  title: '実際の画面', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'image'],
  body(s, v, say) {
    const { frame, callouts: list } = parse(s);
    const side = asLines(s.side);
    const x1 = frame.x + frame.w;
    const y1 = frame.y + frame.h;
    const out = [
      ...header(s, v, say, 'CAPTURE'),
      `画面の横幅の ${frame.x}〜${x1}%、上から ${frame.y}〜${y1}% に、${v.ghost}の無地の四角（角は少し丸く、影なし）を 1 つ置き、中に何も描かない（文字・線・アイコン・画面の絵・番号を描かない）。後から実際の画面の写しを重ねる。`,
    ];
    if (side.length || list.length) {
      const col = sideColumn(frame);
      if (!col) fail(LAYOUT, `frame の左右に説明を置く場所がありません（幅 ${SIDE_MIN}% 以上が要る）。frame を狭くするか、side と callouts を外してください`);
      out.push(`説明は四角の${col.x0 > frame.x ? '右' : '左'}（横幅の ${col.x0}〜${col.x1}%、上から ${frame.y}〜${y1}%）に、上から順に左寄せで置く。四角とは重ねない。`);
      if (side.length) out.push(`まず${v.text}の中くらいの文字（1 行ずつ）: ${say(side)}。`);
      if (list.length) {
        out.push(`${side.length ? 'その下に' : 'まず'}番号付きの説明を ${list.length} 行。各行は、${v.hi}の塗りの小さな丸に${v.n.text}の太字の番号、その右に${v.n.text}の文字。`);
        list.forEach((c, i) => out.push(`説明 ${i + 1}: 番号${say(String(c.n))}、文字${say(c.text)}。`));
      }
    }
    out.push(`${GUARD}四角の中と縁に、番号・枠・矢印を描かない（後から重ねる）。`);
    return out;
  },
  compose(s) {
    const { frame, callouts: list } = parse(s);
    return { image: s.image, frame, callouts: list.map(({ n, box }) => ({ n, box })) };
  },
  links(s) {
    return linkOf(s, frameOf(s));
  },
  review: (s) => [
    '四角の中が無地か（AI が画面の絵や文字を描いていないか）',
    `写しの画像（${s.image}）が最新の画面か。個人情報が写っていないか`,
    '番号の枠が、説明の指す場所を囲んでいるか（仕上がりの画像で確かめる）',
  ],
};

export const CAPTURE = { capture };
