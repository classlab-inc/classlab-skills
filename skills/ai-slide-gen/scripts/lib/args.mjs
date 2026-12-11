// コマンド引数の解析（純粋関数のみ）。
const BOOLEAN_FLAGS = new Set(['force', 'draft', 'no-retry', 'prompts', 'allow-issues']);
const VALUE_FLAGS = new Set(['only', 'out', 'concurrency', 'workers', 'via']);

export function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { pos.push(a); continue; }
    const key = a.slice(2);
    if (BOOLEAN_FLAGS.has(key)) { flags[key] = true; continue; }
    if (!VALUE_FLAGS.has(key)) throw new Error(`知らないオプション --${key}（使えるもの: ${[...BOOLEAN_FLAGS, ...VALUE_FLAGS].map((f) => `--${f}`).join(' ')}）`);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) throw new Error(`--${key} には値が要ります`);
    flags[key] = next;
    i++;
  }
  return { pos, flags };
}

export function parseOnly(spec, total) {
  if (spec === undefined) return null;
  const set = new Set();
  for (const part of String(spec).split(',')) {
    const m = part.trim().match(/^(\d+)(?:-(\d+))?$/);
    const a = m ? Number(m[1]) : NaN;
    const b = m && m[2] ? Number(m[2]) : a;
    if (!m || a < 1 || b > total || b < a) throw new Error(`--only の指定が不正です: ${spec}（1〜${total}）`);
    for (let k = a; k <= b; k++) set.add(k);
  }
  return set;
}

export function parseConcurrency(value, fallback) {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new Error(`--concurrency は 1 以上の整数で指定してください: ${value}`);
  return n;
}
