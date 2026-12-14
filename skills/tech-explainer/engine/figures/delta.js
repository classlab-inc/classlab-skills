/* 図の型 delta（いま → 変えた後）。元の tech（pattern-gallery 42・slidegen engineering.mjs の delta）の表し方:
 * 上に列の見出しの丸い札（いま＝灰の塗り・変えた後＝水色の塗り）、行ごとに横長の灰の枠の中に 名前 → いまの箱 → 矢印 → 変えた後の箱。
 * 変える行は太い輪郭と「変える」の札、warn の行は赤の輪郭と字、変えない行は灰の輪郭（変えないものも行にすると変える範囲が伝わる）。
 * compare（Before / After）もこれで書く: 行に label を書かなければ名前の列を作らず、beforeLabel・afterLabel を「これまで」「導入後」に。
 * データ: rows: [{ label: 'しきい値', before: '90％で送る', after: '80％で送る', change: true }]（1〜5 個。change は true・false・'warn'。省くと false。
 *               label は全部の行に書くか、全部の行で省く）
 *         beforeLabel・afterLabel（既定「いま」「変えた後」）・changeTag（変える行の札。既定「変える」）
 * 名前: 箱 head.before・head.after（見出し）・k（行の枠）・k.label（行の名前）・k.before・k.after（k は 1 始まり）／線 k.before-after
 * 決まった動き: reveal＝見出し → 行が上から（枠・名前・いま）→ 行ごとに矢印が伸びて変えた後が出る（変える行は光る active）
 *               trace＝to: '<図>.2' でその行を、いま（済み）→ 矢印に札 → 変えた後（今ここ。warn は problem）。省くと変える行（true・warn）全部
 */
(function (global) {
  'use strict';
  const SIZE = { label: 32, box: 30, head: 30 };     // 字の大きさ px（元は見出しの札と箱の字が大きい）
  const MIN_W = { label: 160, box: 260, head: 280 };  // 幅の下限 px
  const BOX_H = { min: 64, max: 88 };                 // いま・変えた後の箱の高さ
  const HEAD = { h: 60, padX: 28 };                   // 見出しの丸い札の高さと、字の左右に足す余白
  const ARROW = 150;                                  // いまと変えた後のあいだ（矢印と、trace の札が通る長さ）
  const PAD = { x: 32, tag: 39, y: 20, bottom: 16 };  // 行の枠の内側: 左右・札のある行の上（札の出っ張り 23＋16）・札の無い行の上・下（＋厚み）
  const TAG = { up: 23, size: 24, pad: 42, right: 24 }; // 枠の札（engine.css の .nd .tag。高さ 46・字 24px・左右の余白と縁 42・右から 24px）
  const MAX_ROWS = 5;
  const ROW_KEYS = ['label', 'before', 'after', 'change'];
  const CHANGES = [true, false, 'warn'];
  const LATIN = 0.12;                                  // 英数字は ctx.units の見積もりより広い（1 字ごとに字の大きさ×0.12 を足す。arch・state と同じ）
  const latin = s => (String(s).match(/[\x21-\x7e]/g) || []).length;

  // ---------------------------------------------------------------- データの検証
  const str = v => typeof v === 'string' && v.length > 0;
  function read(fig, ctx) {
    if (!Array.isArray(fig.rows) || !fig.rows.length) ctx.fail(`rows（行の配列。1〜${MAX_ROWS} 個）が要る`);
    ctx.limit('rows', fig.rows, MAX_ROWS);
    const rows = fig.rows.map((r, i) => {
      if (!r || typeof r !== 'object') ctx.fail(`rows[${i}] は { label, before, after, change }`);
      Object.keys(r).forEach(k => { if (!ROW_KEYS.includes(k)) ctx.fail(`rows[${i}] の知らない項目「${k}」（${ROW_KEYS.join('・')}）`); });
      ['before', 'after'].forEach(k => { if (!str(r[k])) ctx.fail(`rows[${i}] に ${k}（${k === 'before' ? 'いま' : '変えた後'}の字）が要る`); });
      if (r.label != null && !str(r.label)) ctx.fail(`rows[${i}].label は空でない文字（「${r.label}」）`);
      if (r.change != null && !CHANGES.includes(r.change)) ctx.fail(`rows[${i}].change は true・false・'warn'（「${r.change}」）`);
      return { label: r.label, before: r.before, after: r.after, change: r.change == null ? false : r.change };
    });
    const named = rows.filter(r => r.label).length;
    if (named && named < rows.length) ctx.fail('label（行の名前）は全部の行に書くか、全部の行で省く（compare の形）');
    ['beforeLabel', 'afterLabel', 'changeTag'].forEach(k => { if (fig[k] != null && !str(fig[k])) ctx.fail(`${k} は空でない文字（「${fig[k]}」）`); });
    return { rows, named: named > 0, heads: [fig.beforeLabel || 'いま', fig.afterLabel || '変えた後'], tag: fig.changeTag || '変える' };
  }

  // ---------------------------------------------------------------- 並べ方
  // 列: 名前（字から）→ いま → 矢印 → 変えた後（いまと変えた後は同じ幅。余りは 2 つの箱に分ける）
  function columns(d, ctx) {
    const A = ctx.area;
    const labelW = d.named ? Math.max(MIN_W.label, ...d.rows.map(r => Math.ceil(ctx.units(r.label) * SIZE.label) + 8)) : 0;
    const boxNeed = Math.max(MIN_W.box, ...d.rows.flatMap(r => [r.before, r.after].map(s => ctx.need({ label: s, size: SIZE.box }).w + latin(s) * SIZE.box * LATIN)),
      ...d.heads.map(h => headW(h, ctx)), ...d.rows.filter(r => r.change === true).map(() => Math.ceil(ctx.units(d.tag) * TAG.size) + TAG.pad + 2 * TAG.right));
    const fixed = 2 * PAD.x + (d.named ? labelW + ctx.gap : 0) + ARROW + ctx.depth;
    const w = Math.floor((A.w - fixed) / 2);
    if (w < boxNeed) ctx.fail(`置き場所に入らない（幅。字から見積もって約 ${Math.ceil(fixed + 2 * boxNeed)}px 要る / area の幅 ${A.w}px）`);
    const xb = A.x + PAD.x + (d.named ? labelW + ctx.gap : 0);
    return { labelW, w, x: { label: A.x + PAD.x, before: xb, after: xb + w + ARROW } };
  }
  const headW = (s, ctx) => Math.max(MIN_W.head, ctx.need({ label: s, size: SIZE.head }).w + 2 * HEAD.padX);
  // 行: 見出しの下から。札のある行（change: true）は枠の上を札の分だけ空ける。余りは行のあいだに（広げ過ぎない）
  function rows(d, ctx) {
    const A = ctx.area, n = d.rows.length, top = A.y + HEAD.h + ctx.gap;
    const needH = Math.max(BOX_H.min, ...d.rows.flatMap(r => [r.before, r.after].map(s => ctx.need({ label: s, size: SIZE.box }).h)));
    const padTop = r => (r.change === true ? PAD.tag : PAD.y), rowH = (r, h) => padTop(r) + h + ctx.depth + PAD.bottom;
    const fixed = d.rows.reduce((a, r) => a + rowH(r, 0), 0) + (n - 1) * ctx.gap, usable = A.y + A.h - top;
    if (usable < fixed + n * needH) ctx.fail(`置き場所に入らない（高さ。行 ${n} 個に約 ${Math.ceil(fixed + n * needH + top - A.y)}px 要る / area の高さ ${A.h}px）`);
    const h = Math.floor(Math.min(BOX_H.max, (usable - fixed) / n));
    const space = Math.min(usable - fixed - n * h, (n - 1) * ctx.gap) / Math.max(1, n - 1);
    let y = top;
    return { h, rows: d.rows.map(r => { const o = { y, h: rowH(r, h), boxY: y + padTop(r) }; y += o.h + ctx.gap + space; return o; }) };
  }
  // 変えた後の箱: 変える＝太い輪郭と札、warn＝赤の輪郭と字（太い）、変えない＝灰の輪郭
  function afterLook(r, d) {
    if (r.change === true) return { thick: true, tag: d.tag, tagPos: 'right', tagTone: 'lime' };
    if (r.change === 'warn') return { tone: 'warn', thick: true };
    return { tone: 'muted' };
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx), A = ctx.area, C = columns(d, ctx), R = rows(d, ctx);
    const nodes = ['before', 'after'].map((s, i) => {
      const w = Math.min(C.w, headW(d.heads[i], ctx));
      return { id: `head.${s}`, kind: 'box', x: Math.round(C.x[s] + (C.w - w) / 2), y: A.y, w, h: HEAD.h, radius: HEAD.h / 2,
        label: d.heads[i], size: SIZE.head, fill: i ? 'accent' : 'gray' };
    });
    const edges = [];
    d.rows.forEach((r, i) => {
      const k = `${i + 1}`, o = R.rows[i], by = o.boxY;
      nodes.push({ id: k, kind: 'frame', x: A.x, y: o.y, w: A.w, h: o.h, tone: 'gray' });
      if (d.named) nodes.push({ id: `${k}.label`, kind: 'text', x: C.x.label, y: Math.round(by + R.h / 2 - 22), w: C.labelW, h: 44, label: r.label, size: SIZE.label, weight: 800, align: 'left' });
      nodes.push({ id: `${k}.before`, kind: 'box', x: C.x.before, y: by, w: C.w, h: R.h, label: r.before, size: SIZE.box });
      nodes.push({ id: `${k}.after`, kind: 'box', x: C.x.after, y: by, w: C.w, h: R.h, label: r.after, size: SIZE.box, ...afterLook(r, d) });
      edges.push({ id: `${k}.before-after`, from: `${k}.before`, to: `${k}.after`, fromSide: 'r', toSide: 'l' });
    });
    return { nodes, edges };
  }

  // ---------------------------------------------------------------- 決まった動き
  const has = (parts, id) => parts.nodes.some(n => n.id === id);
  const rowIds = parts => parts.nodes.filter(n => /^\d+$/.test(n.id)).map(n => n.id);
  const changeOf = (fig, k) => { const r = fig.rows[Number(k) - 1]; return r.change == null ? false : r.change; };
  // 見出し → 行が上から（枠・名前・いま）→ 行ごとに矢印が伸びて変えた後（変える行は光る）
  function reveal(fig, parts) {
    const beats = [{ items: [{ do: 'pop', on: 'head.before' }, { do: 'pop', on: 'head.after', at: 0.15 }], gap: 0.45 }];
    rowIds(parts).forEach(k => beats.push({
      items: [{ do: 'pop', on: k }, ...(has(parts, `${k}.label`) ? [{ do: 'pop', on: `${k}.label`, at: 0.1 }] : []), { do: 'pop', on: `${k}.before`, at: 0.2 }], gap: 0.35,
    }));
    rowIds(parts).forEach(k => beats.push({
      items: [{ do: 'grow', on: `${k}.before-after`, dur: 0.45 }, { do: 'pop', on: `${k}.after`, at: 0.35 },
        ...(changeOf(fig, k) === true ? [{ do: 'set', on: `${k}.after`, to: 'active', at: 0.6 }] : [])], gap: 0.55,
    }));
    return beats;
  }
  // いま（済み）→ 矢印に札（線は札と一緒に光って伸びる）→ 変えた後（今ここ。warn は problem）
  function trace(fig, parts, opt, ctx) {
    const all = rowIds(parts);
    let ks = all.filter(k => changeOf(fig, k) !== false);
    if (opt.to != null) {
      const k = String(ctx.local(String(opt.to))).split('.')[0];
      if (!all.includes(k)) ctx.fail(`trace の to「${opt.to}」は行の名前（${fig.id}.1〜${fig.id}.${all.length}）`);
      ks = [k];
    }
    const tok = { tone: 'lime', icon: 'arrow' };
    ctx.fitPacket(parts, ks.map(k => `${k}.before-after`), tok, { fix: '矢印の長さは決まっているので、edit の dx で変えた後の箱を離す' });
    const run = id => [{ do: 'packet', on: id, dur: 0.8, ...tok }, { do: 'grow', on: id, dur: 0.8 }, { do: 'set', on: id, to: 'active' }];
    return [
      { items: ks.flatMap(k => [{ do: 'ripple', on: `${k}.before` }, { do: 'set', on: `${k}.before`, to: 'done', at: 0.3 }]), gap: 0.5 },
      { items: ks.flatMap(k => run(`${k}.before-after`)), gap: 0.8 },
      { items: ks.flatMap(k => [{ do: 'ripple', on: `${k}.after` }, { do: 'set', on: `${k}.after`, to: changeOf(fig, k) === 'warn' ? 'problem' : 'active', at: 0.2 }]) },
    ];
  }

  global.EP.figures.register('delta', { keys: ['rows', 'beforeLabel', 'afterLabel', 'changeTag'], traceKeys: ['to'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
