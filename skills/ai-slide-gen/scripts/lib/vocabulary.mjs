// テーマの色と言い回しから、型の雛形が使う辞書（v）を作る（純粋関数のみ）。
// 型の雛形はテーマ固有の色名を書かず、役割（text・muted・before・sol・hi など）と部品の言い回し（p.card など）だけを使う。

export const COLOR_ROLES = ['text', 'muted', 'before', 'sol', 'sol2', 'solTint', 'hi', 'hi2', 'onSol', 'surface', 'ghost', 'subOnDark'];
// テーマが持たなくてよい色の役割と、その既定（警告・障害の色。図の型が使う）
export const OPTIONAL_COLOR_ROLES = { warn: { name: '赤', hex: '#E6245A' } };
export const PHRASES = [
  'label', 'marker', 'headingDeco', 'card', 'shadow', 'icon', 'arrow', 'dashedLine', 'picture', 'pictureInCard', 'pictureBackdrop',
  'glow', 'solFill', 'hiRange', 'kpiNumber', 'kpiColor', 'banner', 'beforeTag', 'afterTag', 'future', 'quoteMark', 'checkMark',
];

// colors: { role: { name, hex } }、phrases: { key: 文字列 }、steps: [hex, ...]（段階の色。薄い → 濃い）
export function makeVocabulary({ colors, phrases = {}, steps = [] }) {
  for (const r of COLOR_ROLES) {
    if (!colors?.[r]?.name || !colors?.[r]?.hex) throw new Error(`テーマの colors.${r} に name と hex が要ります`);
  }
  if (!Array.isArray(steps) || steps.length < 5) throw new Error('テーマの steps に段階の色を 5 つ並べてください');
  const v = { c: {}, n: {}, p: {}, steps: [...steps] };
  const roles = { ...OPTIONAL_COLOR_ROLES, ...colors };
  for (const r of [...COLOR_ROLES, ...Object.keys(OPTIONAL_COLOR_ROLES)]) {
    v.c[r] = roles[r].hex; // 例: #F0A040
    v.n[r] = roles[r].name; // 例: アンバー
    v[r] = `${roles[r].name}（${roles[r].hex}）`; // 例: アンバー（#F0A040）
  }
  for (const k of PHRASES) v.p[k] = phrases[k] ?? '';
  v.labels = Boolean(phrases.label);
  return v;
}

// 段階の色（i 番目、全 n 段）。最後の段は最も濃い色。
export function stepColor(v, i, n) {
  if (i === n - 1) return v.steps[4];
  return v.steps[Math.min(i, 3)];
}

// n 段のときに薄い → 濃いへ均等に選んだ色
export function shades(v, n) {
  if (n >= v.steps.length) return [...v.steps];
  return Array.from({ length: n }, (_, i) => v.steps[Math.round((i * (v.steps.length - 1)) / Math.max(1, n - 1))]);
}
