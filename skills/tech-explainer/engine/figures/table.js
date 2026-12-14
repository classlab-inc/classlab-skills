/* 図の型 table（比較表）。左に行の名前の箱（水色の塗り）、上に列の見出し（字だけの太字）、右にセルの白い箱の格子。
 * 並べ方と見た目は解説動画のまとめの場面（video/scenes/08-summary.js）の比較表、注目の列の帯と ○ △ ✕ は元の tech（pattern-gallery 26）。
 * データ: columns: ['足すもの', '速さ', 'portal の今']（1〜5 個）
 *         rows: [{ label: 'RAG', cells: ['近さで探す', '速い', '○'] }]（1〜6 個。cells は列の数だけ。○ △ ✕ は大きな記号になる）
 *         highlight: 'portal の今' か 0 始まりの番号（任意。その列を薄い水色の帯で囲む）
 * 名前: 箱 head.1〜n（列の見出し）・1〜m（行の名前）・r.c（セル。r 行目の c 列目）・band（帯）／線 なし
 * 決まった動き: reveal＝見出し（と帯）が出る → 行が上から、名前 → セルが左から出る
 *               trace＝col: '<列名か番号>' でその列のセルを上から順に光らせる（active）。row: '<行の名前か番号>' でその行を左から
 */
(function (global) {
  'use strict';
  const SIZE = { name: 30, cell: 24, symbol: 52, head: 26 };   // 字の大きさ px（まとめの場面は名前 32・セル 24・見出し 26）
  const MIN_W = { name: 200, cell: 150 };                      // 列の幅の下限 px
  const BOX_H = { max: 96, rowExtra: 72 };                     // 箱の高さの上限・行のあいだの広げ過ぎの上限（まとめの場面は行の間 72）
  const HEAD = { h: 40 };                                       // 見出しの行の高さ。箱までは ctx.gap（字だけの箱も 24px 以上）
  const MAX = { columns: 5, rows: 6 };
  const SYMBOLS = { '○': 'good', '◯': 'good', '△': 'mid', '✕': 'bad', '×': 'bad' }; // 元の記号（✕ は灰に沈め、△ は灰の輪郭）
  const ROW_KEYS = ['label', 'cells'];
  const LATIN = 0.12;                                          // 英数字は ctx.units の見積もりより広い（1 字ごとに字の大きさ×0.12 を足す。arch・state と同じ）
  const latin = s => (String(s).match(/[\x21-\x7e]/g) || []).length;

  // ---------------------------------------------------------------- データの検証
  const str = v => typeof v === 'string' && v.length > 0;
  function read(fig, ctx) {
    if (!Array.isArray(fig.columns) || !fig.columns.length) ctx.fail(`columns（列の見出しの配列。1〜${MAX.columns} 個）が要る`);
    ctx.limit('columns', fig.columns, MAX.columns);
    fig.columns.forEach((c, i) => { if (!str(c)) ctx.fail(`columns[${i}] は空でない文字（「${c}」）`); });
    if (!Array.isArray(fig.rows) || !fig.rows.length) ctx.fail(`rows（行の配列。1〜${MAX.rows} 個）が要る`);
    ctx.limit('rows', fig.rows, MAX.rows);
    const n = fig.columns.length;
    fig.rows.forEach((r, i) => {
      if (!r || typeof r !== 'object' || !str(r.label)) ctx.fail(`rows[${i}] に label（行の名前の字）が要る`);
      Object.keys(r).forEach(k => { if (!ROW_KEYS.includes(k)) ctx.fail(`rows[${i}] の知らない項目「${k}」（${ROW_KEYS.join('・')}）`); });
      if (!Array.isArray(r.cells) || r.cells.length !== n) ctx.fail(`rows[${i}].cells は列の数（${n} 個）だけ書く（${Array.isArray(r.cells) ? r.cells.length : 0} 個ある）`);
      r.cells.forEach((c, j) => { if (!str(c)) ctx.fail(`rows[${i}].cells[${j}] は空でない文字（「${c}」）`); });
    });
    return { columns: fig.columns, rows: fig.rows, hl: fig.highlight == null ? -1 : pick(fig.columns, fig.highlight, 'highlight', ctx) };
  }
  // 列名・行の名前か 0 始まりの番号 → 番号（highlight と trace の col・row が使う）
  function pick(names, v, what, ctx) {
    const i = typeof v === 'number' ? (Number.isInteger(v) && v >= 0 && v < names.length ? v : -1) : names.indexOf(v);
    if (i < 0) ctx.fail(`${what}「${v}」は名前（${names.join('・')}）か 0 始まりの番号（0〜${names.length - 1}）`);
    return i;
  }
  const symbolOf = s => SYMBOLS[s.trim()] || null;
  const cellSize = s => (symbolOf(s) ? SIZE.symbol : SIZE.cell);

  // ---------------------------------------------------------------- 並べ方
  // 列: 名前の列は字から、セルの列は残りを等分（字から見積もった幅を下限に）。帯があるときは列のあいだに帯の余白を足す
  function columns(d, ctx, pad) {
    const A = ctx.area, n = d.columns.length;
    const nameW = Math.max(MIN_W.name, ...d.rows.map(r => ctx.need({ label: r.label, size: SIZE.name }).w + latin(r.label) * SIZE.name * LATIN));
    const cellNeed = Math.max(MIN_W.cell, ...d.columns.map(c => Math.ceil(ctx.units(c) * SIZE.head) + 2 * ctx.margin.padX),
      ...d.rows.flatMap(r => r.cells.map(c => ctx.need({ label: c, size: cellSize(c) }).w + latin(c) * cellSize(c) * LATIN)));
    // 帯の余白は帯の両隣のすき間にだけ足す（k 番目の列の左のすき間。k = n は右の端）
    const gapAt = k => (k < n ? ctx.gap : 0) + (pad && (k === d.hl || k - 1 === d.hl) ? pad : 0);
    const gaps = Array.from({ length: n + 1 }, (_, k) => gapAt(k)), sumGap = gaps.reduce((a, b) => a + b, 0);
    const free = A.w - ctx.depth - nameW - sumGap;
    if (free < cellNeed * n) ctx.fail(`置き場所に入らない（幅。字から見積もって約 ${Math.ceil(nameW + sumGap + cellNeed * n + ctx.depth)}px 要る / area の幅 ${A.w}px）`);
    const w = Math.floor(free / n);
    return { nameW, w, x: k => A.x + nameW + gaps.slice(0, k + 1).reduce((a, b) => a + b, 0) + k * w };
  }
  // 行: 見出しの下から等間隔に（箱の高さは上限まで、行のあいだは ctx.gap 以上で広げ過ぎない）
  function rows(d, ctx, pad) {
    const A = ctx.area, n = d.rows.length, top = A.y + pad + HEAD.h + ctx.gap, usable = A.y + A.h - pad - ctx.depth - top;
    const needH = Math.max(...d.rows.map(r => ctx.need({ label: r.label, size: SIZE.name }).h),
      ...d.rows.flatMap(r => r.cells.map(c => ctx.need({ label: c, size: cellSize(c) }).h)));
    const hMax = (usable - (n - 1) * ctx.gap) / n;
    if (hMax < needH) ctx.fail(`置き場所に入らない（高さ。行 ${n} 個に約 ${Math.ceil(n * needH + (n - 1) * ctx.gap + top - A.y + pad + ctx.depth)}px 要る / area の高さ ${A.h}px）`);
    const h = Math.floor(Math.min(BOX_H.max, hMax));
    const pitch = n > 1 ? Math.floor(Math.min((usable - h) / (n - 1), h + ctx.gap + BOX_H.rowExtra)) : 0;
    return { h, y: i => top + pitch * i, bottom: top + pitch * (n - 1) + h };
  }
  // セル: ○ △ ✕ は大きな記号。✕ は灰の面と輪郭で沈め、△ は灰の輪郭（元は ✕ が薄い灰・△ が灰の字）
  function cell(id, s, x, y, C, R) {
    const kind = symbolOf(s);
    const look = kind === 'bad' ? { fill: 'grayTint', tone: 'gray' } : kind === 'mid' ? { tone: 'gray' } : {};
    return { id, kind: 'box', x, y, w: C.w, h: R.h, label: s, size: cellSize(s), ...look };
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx), pad = d.hl >= 0 ? ctx.margin.inset : 0, A = ctx.area;
    const C = columns(d, ctx, pad), R = rows(d, ctx, pad), x0 = A.x;
    const nodes = [];
    if (d.hl >= 0) {
      const bx = C.x(d.hl) - pad;
      nodes.push({ id: 'band', kind: 'frame', x: bx, y: A.y, w: C.w + ctx.depth + 2 * pad, h: R.bottom + ctx.depth + pad - A.y, fill: 'accentTint', tone: 'gray' });
    }
    d.columns.forEach((c, k) => nodes.push({ id: `head.${k + 1}`, kind: 'text', x: C.x(k), y: A.y + pad, w: C.w, h: HEAD.h, label: c, size: SIZE.head, weight: 800, align: 'center' }));
    d.rows.forEach((r, i) => {
      nodes.push({ id: `${i + 1}`, kind: 'box', x: x0, y: R.y(i), w: C.nameW, h: R.h, label: r.label, size: SIZE.name, fill: 'accent' });
      r.cells.forEach((s, k) => nodes.push(cell(`${i + 1}.${k + 1}`, s, C.x(k), R.y(i), C, R)));
    });
    return { nodes, edges: [] };
  }

  // ---------------------------------------------------------------- 決まった動き
  const has = (parts, id) => parts.nodes.some(n => n.id === id);
  const count = (parts, re) => parts.nodes.filter(n => re.test(n.id)).length;
  // 見出し（と帯）→ 行が上から、名前 → セルが左から
  function reveal(fig, parts) {
    const nc = count(parts, /^head\.\d+$/), nr = count(parts, /^\d+$/);
    const heads = Array.from({ length: nc }, (_, k) => ({ do: 'pop', on: `head.${k + 1}`, at: k * 0.12 }));
    const beats = [{ items: [...(has(parts, 'band') ? [{ do: 'pop', on: 'band' }] : []), ...heads], gap: 0.3 + nc * 0.12 }];
    for (let i = 1; i <= nr; i++) {
      beats.push({ items: [{ do: 'pop', on: `${i}` }, ...Array.from({ length: nc }, (_, k) => ({ do: 'pop', on: `${i}.${k + 1}`, at: 0.2 + k * 0.1 }))], gap: 0.3 + nc * 0.1 });
    }
    return beats;
  }
  // 列（col）か行（row）を順に光らせる。通ったセルは光ったまま（次のステップで戻すときは set で plain）
  function trace(fig, parts, opt, ctx) {
    if ((opt.col == null) === (opt.row == null)) ctx.fail('trace は col（列名か 0 始まりの番号）か row（行の名前か番号）のどちらか 1 つを書く');
    const nc = count(parts, /^head\.\d+$/), nr = count(parts, /^\d+$/);
    const byCol = opt.col != null;
    const at = byCol ? pick(fig.columns, opt.col, 'trace の col', ctx) : pick(fig.rows.map(r => r.label), opt.row, 'trace の row', ctx);
    const ids = byCol ? Array.from({ length: nr }, (_, i) => `${i + 1}.${at + 1}`) : Array.from({ length: nc }, (_, k) => `${at + 1}.${k + 1}`);
    // 行は名前の箱に波紋を打ってから（列の見出しは字だけの箱なので波紋を打たず、セルから始める）
    const lead = byCol ? [] : [{ items: [{ do: 'ripple', on: `${at + 1}` }], gap: 0.4 }];
    return lead.concat(ids.map(id => ({ items: [{ do: 'ripple', on: id }, { do: 'set', on: id, to: 'active', at: 0.1 }], gap: 0.35 })));
  }

  global.EP.figures.register('table', { keys: ['columns', 'rows', 'highlight'], traceKeys: ['col', 'row'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
