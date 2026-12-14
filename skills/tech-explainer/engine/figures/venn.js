/* 図の型 venn（ベン図）。元の tech の venn（2〜3 個の半透明の淡い色の円を重ね、各円の重ならない所に太字の名前、
 * すべてが重なる真ん中に濃い色の小さな丸と、その中の字）。円は半透明の円（translucent。重なってよいので重なりの検査から外す）。
 * データ: circles: ['一貫性', '可用性', '分断への強さ']（2〜3 個。1 つ目が上〈2 つなら左〉、続けて左下・右下）・center: '全部は\n無理'（任意）
 * 名前: 箱 N（円。塗りは 1 つ目から muted・gray・accent〈2 つなら gray・accent〉）・N.name（円の名前の字）・center（真ん中の丸。ink の塗りに白い字）
 * 決まった動き: reveal＝円が 1 つずつ名前と一緒に出る → 真ん中の丸が出て波紋。circles: [番号]（その円だけ）・part: 'circles' | 'center'（円だけ・真ん中だけ）
 */
(function (global) {
  'use strict';
  const SIZE = { name: 30, center: 28 };          // 字の大きさ px
  const SPREAD = { 3: 0.66, 2: 1.25 };            // 円の中心の離れ方（R に対する割合）。3 つは全体の真ん中から、2 つは中心どうし
  const R_LIMIT = { max: 240, min: 110 };         // 円の半径の上限と下限 px
  // 名前の場所（円の中心から R に対する割合でずらす。元の絵の、ほかの円から遠い側）と、名前の幅の上限・真ん中の丸とのすき間
  const NAME = { h: 44, at3: [[0, -0.42], [-0.46, 0.14], [0.46, 0.14]], at2: [[-0.40, 0], [0.40, 0]], maxW: 1.0, clear: 8 };
  const CENTER = { min: 0.6, max: 1.0 };          // 真ん中の丸の直径（R に対する割合）
  const HALF_EXTRA = 0.24;                        // 半角 1 字に足す幅（字の大きさに対する割合。英字の太字は units の見積もりより広い）
  const FILL = { 3: ['muted', 'gray', 'accent'], 2: ['gray', 'accent'] };

  // ---------------------------------------------------------------- データの検証
  function read(fig, ctx) {
    if (!Array.isArray(fig.circles) || fig.circles.length < 2) ctx.fail('circles（円の名前の配列）は 2〜3 個');
    ctx.limit('circles', fig.circles, 3);
    fig.circles.forEach((c, i) => { if (typeof c !== 'string' || !c) ctx.fail(`circles[${i}] は空でない文字（「${c}」）`); });
    if (fig.center != null && (typeof fig.center !== 'string' || !fig.center)) ctx.fail(`center（真ん中の字）は空でない文字（「${fig.center}」）`);
    return { circles: fig.circles, center: fig.center || null };
  }

  // ---------------------------------------------------------------- 並べ方
  const halfW = (s, size, ctx) => Array.from(s).filter(c => ctx.units(c) === 0.5).length * size * HALF_EXTRA;
  const textW = (s, size, ctx) => Math.ceil(Math.max(...s.split('\n').map(l => ctx.units(l) * size + halfW(l, size, ctx))) + 8);
  // 円の半径と、円の中心（全体を area の真ん中に置く）
  function circlesOf(d, ctx) {
    const A = ctx.area, n = d.circles.length, k = SPREAD[n];
    const wf = n === 3 ? 2 + Math.sqrt(3) * k : 2 + k, hf = n === 3 ? 2 + 1.5 * k : 2;
    // 半透明の円に厚みは付かないが、真ん中の丸と、型の外の確かめ（厚みを含めて見る）のために厚みの分を空けておく
    const R = Math.floor(Math.min(R_LIMIT.max, (A.w - ctx.depth) / wf, (A.h - ctx.depth) / hf));
    if (R < R_LIMIT.min) ctx.fail(`置き場所に入らない（円の半径が ${R}px。${R_LIMIT.min}px 以上要る。幅 約 ${Math.ceil(R_LIMIT.min * wf)}px・高さ 約 ${Math.ceil(R_LIMIT.min * hf)}px / area ${A.w}×${A.h}px）`);
    const gx = A.x + A.w / 2;
    if (n === 2) { const s = k * R, gy = A.y + A.h / 2; return { R, g: { x: gx, y: gy }, cs: [{ x: gx - s / 2, y: gy }, { x: gx + s / 2, y: gy }] }; }
    const dd = k * R, gy = A.y + (A.h - ctx.depth - hf * R) / 2 + dd + R, cx = dd * Math.cos(Math.PI / 6);
    return { R, g: { x: gx, y: gy }, cs: [{ x: gx, y: gy - dd }, { x: gx - cx, y: gy + dd / 2 }, { x: gx + cx, y: gy + dd / 2 }] };
  }
  function nameNode(label, i, C, at, ctx) {
    const w = textW(label, SIZE.name, ctx), c = C.cs[i];
    if (w > C.R * NAME.maxW) ctx.fail(`circles[${i}]「${label}」が円に入らない（約 ${w}px / 円の半径 ${C.R}px まで。字を短くするか、area を広げる）`);
    const x = c.x + at[0] * C.R, y = c.y + at[1] * C.R;
    return { id: `${i + 1}.name`, kind: 'text', x: Math.round(x - w / 2), y: Math.round(y - NAME.h / 2), w, h: NAME.h, label, size: SIZE.name, weight: 800, align: 'center' };
  }
  function centerNode(d, C, ctx) {
    const x = ctx.need({ label: d.center, size: SIZE.center, shape: 'circle', check: false });
    const need = Math.ceil(Math.max(x.w + halfW(d.center, SIZE.center, ctx) * Math.SQRT2, x.h)), max = Math.floor(C.R * CENTER.max);
    if (need > max) ctx.fail(`center「${d.center}」が真ん中の丸に入らない（約 ${need}px 要る / ${max}px まで。字を短くするか、\\n で改行する）`);
    const D = Math.min(max, Math.max(need, Math.ceil(C.R * CENTER.min)));
    return { id: 'center', kind: 'box', shape: 'circle', fill: 'ink', x: Math.round(C.g.x - D / 2), y: Math.round(C.g.y - D / 2), w: D, h: D, label: d.center, size: SIZE.center };
  }
  // 名前が真ん中の丸（厚みを含む）にかからないか
  function checkClear(names, center, ctx) {
    if (!center) return;
    const o = { x: center.x - NAME.clear, y: center.y - NAME.clear, w: center.w + ctx.depth + NAME.clear * 2, h: center.h + ctx.depth + NAME.clear * 2 };
    names.forEach((t, i) => {
      const hit = Math.min(t.x + t.w, o.x + o.w) > Math.max(t.x, o.x) && Math.min(t.y + t.h, o.y + o.h) > Math.max(t.y, o.y);
      if (hit) ctx.fail(`circles[${i}]「${t.label}」の名前が真ん中の丸にかかる（名前か center の字を短くする）`);
    });
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx), C = circlesOf(d, ctx), n = d.circles.length, at = n === 3 ? NAME.at3 : NAME.at2;
    const circles = C.cs.map((c, i) => ({ id: `${i + 1}`, kind: 'box', shape: 'circle', translucent: true, fill: FILL[n][i],
      x: Math.round(c.x - C.R), y: Math.round(c.y - C.R), w: 2 * C.R, h: 2 * C.R }));
    const names = d.circles.map((label, i) => nameNode(label, i, C, at[i], ctx));
    const center = d.center ? centerNode(d, C, ctx) : null;
    checkClear(names, center, ctx);
    return { nodes: circles.concat(names, center ? [center] : []), edges: [] };
  }

  // ---------------------------------------------------------------- 決まった動き
  const has = (parts, id) => parts.nodes.some(x => x.id === id);
  function reveal(fig, parts, opt, ctx) {
    const n = parts.nodes.filter(x => /^\d+$/.test(x.id)).length;
    if (opt.part != null && !['circles', 'center'].includes(opt.part)) ctx.fail(`reveal の part は 'circles'（円だけ）か 'center'（真ん中だけ）（「${opt.part}」）`);
    if (opt.circles != null && !(Array.isArray(opt.circles) && opt.circles.length && opt.circles.every(x => Number.isInteger(x) && x >= 1 && x <= n))) {
      ctx.fail(`reveal の circles は円の番号 1〜${n} の配列（${JSON.stringify(opt.circles)}）`);
    }
    const ks = opt.circles || (opt.part === 'center' ? [] : Array.from({ length: n }, (_, i) => i + 1));
    const beats = ks.map(k => ({ items: [{ do: 'pop', on: `${k}` }, { do: 'pop', on: `${k}.name`, at: 0.2 }], gap: 0.6 }));
    const withCenter = opt.circles == null && opt.part !== 'circles' && has(parts, 'center');
    return withCenter ? beats.concat([{ items: [{ do: 'pop', on: 'center' }, { do: 'ripple', on: 'center', at: 0.35 }] }]) : beats;
  }

  global.EP.figures.register('venn', { keys: ['circles', 'center'], revealKeys: ['part', 'circles'], layout, reveal });
})(typeof window !== 'undefined' ? window : globalThis);
