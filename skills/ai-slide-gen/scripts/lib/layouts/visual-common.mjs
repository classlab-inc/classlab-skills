// 図の型（visual-*.mjs）で使う共通部品（純粋関数のみ）。書き方は engineering.mjs に合わせる。
// 色と言い回しはテーマの辞書 v（lib/vocabulary.mjs）だけから取る。
import { fail } from './helpers.mjs';

export const GUARD = '人物のイラストは描かない。指定した矢印のほかに矢印を描かない。縦や横に並べた箱どうしは、指定が無ければ矢印でつながない。';
export const NUMBER_NOTE = '番号は説明のためで、図には描かない。';
export const r = Math.round;
export const CIRCLED = Array.from('①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳');
export const TONES = ['plain', 'sol', 'hi', 'before', 'warn', 'muted'];

export function count(layout, name, list, min, max) {
  if (list != null && !Array.isArray(list)) fail(layout, `${name} は配列にしてください`);
  const n = Array.isArray(list) ? list.length : 0;
  if (n < min || n > max) fail(layout, `${name} は ${min}〜${max} 個にしてください（${n} 個）`);
}

// 文字の値（文字列）が空でないか
export function text(layout, path, value) {
  if (typeof value !== 'string' || value.trim() === '') fail(layout, `${path} に文字がありません`);
}

// 任意の文字（矢印のラベルなど）。あれば空でない文字列
export function optText(layout, path, value) {
  if (value != null) text(layout, path, value);
}

// id は文字列か数値。空は例外にし、文字列にそろえる
export function idOf(layout, path, value) {
  if (value == null || String(value).trim() === '') fail(layout, `${path} に id がありません`);
  return String(value);
}

// 図の要素を取り出す。文字列は { [key]: 文字列 } にし、null や名前の欠けは例外にする
export function item(layout, path, it, key = 'label') {
  const obj = typeof it === 'string' ? { [key]: it } : it;
  if (obj == null || typeof obj !== 'object' || Array.isArray(obj)) fail(layout, `${path} が空か、形が違います`);
  text(layout, `${path}.${key}`, obj[key]);
  return obj;
}

export function unique(layout, names, what = '名前') {
  const seen = new Set();
  for (const n of names) {
    if (seen.has(n)) fail(layout, `${what}「${n}」が重複しています（1 つずつ違えてください）`);
    seen.add(n);
  }
}

export function oneOf(layout, path, value, list) {
  if (!list.includes(value)) fail(layout, `${path} は ${list.join('・')} のどれかです（${value}）`);
  return value;
}

// 矢印の一覧を検証する（from・to が有る・同じでない・重複しない）。find は名前から要素を返す
export function checkLinks(layout, name, list, find, { min, max }) {
  count(layout, name, list, min, max);
  const seen = new Set();
  return list.map((e, i) => {
    if (e == null || typeof e !== 'object') fail(layout, `${name}[${i}] が空か、形が違います`);
    const from = idOf(layout, `${name}[${i}].from`, e.from);
    const to = idOf(layout, `${name}[${i}].to`, e.to);
    optText(layout, `${name}[${i}].label`, e.label);
    if (from === to) fail(layout, `${name}[${i}] は from と to が同じです（${from}）`);
    const key = `${from}\u0000${to}`;
    if (seen.has(key)) fail(layout, `${name}[${i}]（${from} → ${to}）が重複しています`);
    seen.add(key);
    const a = find(from) ?? fail(layout, `${name}[${i}] の「${from}」がありません`);
    const b = find(to) ?? fail(layout, `${name}[${i}] の「${to}」がありません`);
    const reverse = list.some((o) => String(o?.from) === to && String(o?.to) === from);
    return { ...e, from, to, a, b, reverse };
  });
}

// 1 文字の id（数字など）は文字認識で読みにくいので任意の照合にする
export const sayId = (id, say, sayOptional) => (Array.from(String(id)).length <= 1 ? sayOptional(String(id)) : say(String(id)));

// リンクの URL（http・https だけ）
export function checkUrl(layout, path, url) {
  if (typeof url !== 'string' || !/^https?:\/\/\S+$/u.test(url)) fail(layout, `${path} の url は http:// か https:// で始めてください（${url}）`);
  return url;
}

export const linkMark = (v) => `小さなリンクの印（${v.n.sol}の鎖の形の線のアイコン。URL の文字は描かない）`;

// n 個を from〜to の間に等間隔に置いたときの中心
export const centers = (n, from, to) => Array.from({ length: n }, (_, i) => from + ((to - from) * (i + 0.5)) / n);

// 箱の描き方（形と文字の色）。色はテーマの役割から取る
export function box(layout, v, tone = 'plain') {
  oneOf(layout, 'tone', tone, TONES);
  const outline = (c, w = '細めの') => `白地に${c}の${w}輪郭線の角丸の四角`;
  return {
    plain: { shape: outline(v.n.text), text: `${v.n.text}の太字` },
    sol: { shape: `${v.p.solFill}の角丸の四角`, text: `${v.n.onSol}の太字` },
    hi: { shape: `${v.hi}の塗りの角丸の四角`, text: `${v.n.text}の太字` },
    before: { shape: outline(v.before, '太い'), text: `${v.n.text}の太字` },
    warn: { shape: outline(v.warn, '太い'), text: `${v.n.warn}の太字` },
    muted: { shape: `白地に${v.muted}の点線の輪郭の角丸の四角`, text: `${v.n.muted}の文字` },
  }[tone];
}

// データ（DFD のデータストアと同じ形）。円柱にしない
export const openRect = (v) => `左右が開いた横長の長方形（上下 2 本の${v.n.text}の横線だけで、左右の縦線は描かない）`;

// 変わる・追加などの小さな札
export const pill = (v, say, label) => `右上に${v.hi}の小さなピル形ラベル、${v.n.text}の太字${say(label)}`;

// 線の色（ブランチなど）
export function lineColor(layout, v, tone) {
  const colors = { plain: v.text, sol: v.sol, hi: v.hi, before: v.before, warn: v.warn, muted: v.muted };
  return colors[oneOf(layout, 'tone', tone, Object.keys(colors))];
}

// 2 点の向き（画面の % の中心から）
export function direction(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  if (Math.abs(dy) < 4) return dx > 0 ? '右向き' : '左向き';
  if (Math.abs(dx) < 4) return dy > 0 ? '下向き' : '上向き';
  return `${dx > 0 ? '右' : '左'}${dy > 0 ? '下' : '上'}へ向かう`;
}
