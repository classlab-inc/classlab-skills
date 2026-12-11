// 型の雛形で使う共通部品（純粋関数のみ）。色と言い回しはテーマの辞書 v から取る（lib/vocabulary.mjs）。

export const asLines = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]).map(String).filter((s) => s.trim().length > 0);
export const lineCount = (v) => asLines(v).length;
export const toItem = (it) => (typeof it === 'string' ? { label: it } : it);

// say: 照合する文字（expect）として「」で囲む。sayOptional: 描かれなくてもよい文字（大きく薄い飾りの英字など）。
export function collector() {
  const expect = [];
  const optional = [];
  const quote = (lines) => lines.map((l) => `「${l}」`).join('');
  const say = (v) => {
    const lines = asLines(v);
    expect.push(...lines);
    return quote(lines);
  };
  const sayOptional = (v) => {
    const lines = asLines(v);
    optional.push(...lines);
    return quote(lines);
  };
  return { expect, optional, say, sayOptional };
}

export class LayoutError extends Error {}

export function fail(layout, message) {
  throw new LayoutError(`${layout}: ${message}`);
}

// 見出しの型: 英字ラベル（テーマが使う場合だけ）＋見出し（＋マーカー強調・添え字・飾り）＋リード
export function header(s, v, say, defaultLabel, { area = '左上' } = {}) {
  const out = [];
  const label = v.labels ? s.label ?? defaultLabel : null;
  if (label) out.push(`${area}に、${v.p.label}: ${say(label)}`);
  const mark = s.mark ? `。見出しのうち「${s.mark}」の部分だけ、文字の下に${v.p.marker}を引く` : '';
  const tag = s.tag ? `。見出しの最後の行と同じ行で、見出しの右に全角 2 文字ぶん空けて、${v.muted}の文字（見出しの 1/3 ほどの大きさ。下端を見出しの下端にそろえる。句読点の下に入れない）: ${say(s.tag)}` : '';
  const deco = v.p.headingDeco ? `。${v.p.headingDeco}` : '';
  out.push(`${label ? 'その下に' : `${area}に`}${v.text}の太字の見出し（大きく ${lineCount(s.heading)} 行）: ${say(s.heading)}${mark}${tag}${deco}`);
  if (s.lead) out.push(`見出しの下に${v.muted}の中くらいの文字: ${say(s.lead)}`);
  return out;
}

export const pad2 = (n) => String(n).padStart(2, '0');

// 値の比率（最大を 100 とした整数）
export function ratios(values) {
  const max = Math.max(...values);
  return values.map((v) => Math.round((v / max) * 100));
}

// 1 文字の記号（○ △ ✕ ◎ ▲ など）は文字認識で読めないので照合しない
export const isSymbol = (v) => typeof v === 'string' && Array.from(v).length === 1 && !/[\p{L}\p{N}]/u.test(v);

// 図の要素に必須の値があるか
export function requireFields(layout, list, name, fields) {
  list.forEach((it, i) => {
    for (const f of fields) {
      if (it?.[f] == null || String(it[f]).trim() === '') fail(layout, `${name}[${i}] に ${f} がありません`);
    }
  });
}

export const isIndex = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;

// 大きな数字＋小さな単位（例: 84時間）は文字認識が読み誤りやすい。数字の部分だけを必ず照合し、
// 単位を含めた全体は任意の照合にする。
const NUMBER_WITH_UNIT = /^([0-9０-９〇,.，．]+)\s*(\S.*)$/u;
export function sayNumber(value, say, sayOptional) {
  const m = String(value).match(NUMBER_WITH_UNIT);
  if (!m) return say(value);
  return `${say(m[1])}と単位「${m[2]}」（続けて ${sayOptional(value)} と書く。単位は数字の 1/3 の大きさ）`;
}

// カード（2〜4 枚）の 1 枚ずつの行
export function cardLines(cards, say, iconColor, v) {
  return cards.map((cd, i) => {
    const desc = cd.desc ? `、説明${say(cd.desc)}` : '';
    return `カード ${i + 1}: アイコン=${cd.icon || cd.title}（${iconColor}の${v.p.icon}）、小見出し${say(cd.title)}${desc}`;
  });
}
