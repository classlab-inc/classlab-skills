/* 図の型 matrix（2×2 のマトリクス）。元の tech（slidegen のギャラリー 21）と同じ、十字の軸（両端に矢印）と 4 つの区画。
 * 右上の区画だけ淡い強調の色、ほかは淡い灰。軸の名前は縦の軸の上下と横の軸の左右。項目は区画の中に「灰の点＋太い名前」、
 * highlight の項目は強調の色の大きな丸（名前は丸の中）。
 * データ: xAxis: { low: '遅い', high: '速い' }・yAxis: { low: '粗い', high: '正確' }（両端の名前。どちらも要る）
 *         items: [{ label: 'rerank', quadrant: 'tr', highlight: true }, { label: 'キーワード検索', quadrant: 'br' }]
 *           （1〜8 個。quadrant は tl・tr・bl・br。1 つの区画に 3 個まで。highlight の丸の名前は短く〈改行 \n 可〉）
 *         quadrants: { tr: '目指す所' }（任意。区画の名前。区画の枠の札になる）
 * 名前: 箱 q.tl・q.tr・q.bl・q.br（区画）・axis.l・axis.r・axis.t・axis.b（軸の矢印。真ん中から 4 方向）・
 *       x.low・x.high・y.low・y.high（軸の名前）・1〜n（項目の名前。highlight は丸）・n.dot（項目の点）／線 なし
 * 決まった動き: reveal＝区画 → 軸の矢印が伸びる → 軸の名前 → 項目が 1 つずつ（highlight は波紋）
 *               trace＝項目に波紋が出て今ここ（to: '<図>.3'。省くと highlight の項目）
 */
(function (global) {
  'use strict';
  const QS = ['tl', 'tr', 'bl', 'br'];
  const MAX_ITEMS = 8, MAX_PER_Q = 3;
  const LABEL = { size: 26, h: 36, gap: 12 };      // 軸の名前（灰の太字）の大きさ・箱の高さ・矢印の先とのあいだ
  const AXIS = { ext: 12, width: 4 };             // 矢印が区画の外へ出る長さ・線の太さ
  const GUTTER = 24;                              // 区画のあいだ（軸がここの真ん中を通る。枠どうしの余白の下限 24px）
  const TILES_MAX_W = 1300;                       // 区画 2 つ分の幅の上限（広い area では真ん中に寄せる）
  const PAD = 16;                                 // 区画の枠の内側の線から項目まで（MARGIN.inset と同じ）
  const ITEM = { size: 30, h: 42, dot: 28, gap: 16 }; // 項目の名前の大きさ・字の箱の高さ・点の直径・点と名前のあいだ
  const HL = { size: 26, max: 240, latin: 0.12 };              // highlight の丸の字の大きさと直径の上限
  const LATIN_EXTRA = 0.22;                       // 英数字 1 字の幅の足し（units は英数字を狭く見積もる。「Agent RAG」の太字 30px は units＋0.12 で 172px と出て、実際は 191px だった）
  const ITEM_KEYS = ['label', 'quadrant', 'highlight'];
  const latin = s => (String(s).match(/[\x21-\x7e]/g) || []).length;
  const textW = (s, size, ctx) => Math.ceil(ctx.units(s) * size + latin(s) * size * LATIN_EXTRA + 8);

  // ---------------------------------------------------------------- データの検証
  function axisOf(fig, key, ctx) {
    const a = fig[key];
    if (!a || typeof a !== 'object') ctx.fail(`${key}（軸の両端の名前 { low, high }）が要る`);
    ['low', 'high'].forEach(k => { if (typeof a[k] !== 'string' || !a[k]) ctx.fail(`${key} の ${k}（軸の端の名前）は空でない文字`); });
    return a;
  }
  function read(fig, ctx) {
    const x = axisOf(fig, 'xAxis', ctx), y = axisOf(fig, 'yAxis', ctx);
    if (!Array.isArray(fig.items) || !fig.items.length) ctx.fail(`items（項目の配列。1〜${MAX_ITEMS} 個）が要る`);
    ctx.limit('items', fig.items, MAX_ITEMS);
    const items = fig.items.map((it, i) => {
      if (!it || typeof it !== 'object' || typeof it.label !== 'string' || !it.label) ctx.fail(`items[${i}] に label（項目の名前）が要る`);
      Object.keys(it).forEach(k => { if (!ITEM_KEYS.includes(k)) ctx.fail(`items[${i}] の知らない項目「${k}」（${ITEM_KEYS.join('・')}）`); });
      if (!QS.includes(it.quadrant)) ctx.fail(`items[${i}].quadrant は ${QS.join('・')} のどれか（「${it.quadrant}」）`);
      return { label: it.label, q: it.quadrant, hl: it.highlight === true };
    });
    QS.forEach(q => { const k = items.filter(it => it.q === q).length; if (k > MAX_PER_Q) ctx.fail(`${q} の項目は ${MAX_PER_Q} 個まで（${k} 個ある）`); });
    const names = fig.quadrants == null ? {} : fig.quadrants;
    if (typeof names !== 'object' || Object.entries(names).some(([k, v]) => !QS.includes(k) || typeof v !== 'string' || !v)) {
      ctx.fail(`quadrants は { tl・tr・bl・br: '名前' }（${JSON.stringify(fig.quadrants)}）`);
    }
    return { x, y, items, names };
  }

  // ---------------------------------------------------------------- 並べ方
  // 区画 4 つの場所（軸の名前の分を外に取り、区画 2 つ分の幅は上限まで。真ん中に寄せる）
  function tiles(d, ctx) {
    const A = ctx.area, wl = textW(d.x.low, LABEL.size, ctx), wh = textW(d.x.high, LABEL.size, ctx);
    const side = LABEL.gap + AXIS.ext, vert = LABEL.h + side;
    const roomW = A.w - wl - wh - side * 2, w2 = Math.min(roomW, TILES_MAX_W), h2 = A.h - vert * 2;
    const tw = Math.floor((w2 - GUTTER) / 2), th = Math.floor((h2 - GUTTER) / 2);
    const left = Math.round(A.x + wl + side + (roomW - w2) / 2), top = A.y + vert;
    const T = {};
    QS.forEach(q => { T[q] = { x: left + (q[1] === 'r' ? tw + GUTTER : 0), y: top + (q[0] === 'b' ? th + GUTTER : 0), w: tw, h: th }; });
    const c = [(T.tl.x + T.tl.w + T.tr.x) / 2, (T.tl.y + T.tl.h + T.bl.y) / 2];
    return { T, c, wl, wh, tw, th };
  }
  function axes(d, ctx, G) {
    const { T, c } = G, l = T.tl.x - AXIS.ext, r = T.tr.x + T.tr.w + AXIS.ext, t = T.tl.y - AXIS.ext, b = T.bl.y + T.bl.h + AXIS.ext;
    const arrow = (k, to) => ({ id: `axis.${k}`, kind: 'arrow', from: c, to, width: AXIS.width });
    const text = (id, label, x, y, w) => ({ id, kind: 'text', x, y, w, h: LABEL.h, label, size: LABEL.size, weight: 800, tone: 'muted' });
    const yw = Math.max(textW(d.y.low, LABEL.size, ctx), textW(d.y.high, LABEL.size, ctx));
    return [arrow('l', [l, c[1]]), arrow('r', [r, c[1]]), arrow('t', [c[0], t]), arrow('b', [c[0], b]),
      { ...text('x.low', d.x.low, l - LABEL.gap - G.wl, Math.round(c[1] - LABEL.h / 2), G.wl), align: 'right' },
      { ...text('x.high', d.x.high, r + LABEL.gap, Math.round(c[1] - LABEL.h / 2), G.wh), align: 'left' },
      text('y.high', d.y.high, Math.round(c[0] - yw / 2), t - LABEL.gap - LABEL.h, yw),
      text('y.low', d.y.low, Math.round(c[0] - yw / 2), b + LABEL.gap, yw)];
  }
  // highlight の丸の直径: 字（英数字の分を足す）と check の余白（左右 16・上下 10）が、丸の内側の四角（直径÷√2）に入る大きさ。
  // ctx.need は箱の余白（左右 24）と ✓ の分で見積もるので丸が大きくなりすぎる（丸は trace でも ✓ を付けない）
  function circleNeed(label, ctx) {
    const lines = String(label).split('\n'), M = ctx.margin;
    // 丸の英数字は小文字の名前（rerank など）が多いので足しを小さくする（大文字の多い名前は check の「余白が足りない」で分かる）
    const w = Math.max(...lines.map(l => ctx.units(l) * HL.size + latin(l) * HL.size * HL.latin)) + M.padX * 2, h = lines.length * HL.size * 1.3 + M.padY * 2;
    return Math.ceil(Math.max(w, h) * Math.SQRT2);
  }
  // 1 つの区画の項目: 上から等間隔の行に、点＋名前（highlight は丸）を区画の横の真ん中に置く
  function placeItems(d, ctx, q, tile) {
    const list = d.items.map((it, i) => ({ ...it, k: `${i + 1}` })).filter(it => it.q === q);
    const inW = tile.w - PAD * 2 - ctx.depth, inH = tile.h - PAD * 2 - ctx.depth, pitch = inH / Math.max(1, list.length);
    const cx = tile.x + PAD + inW / 2;
    return list.flatMap((it, j) => {
      const cy = tile.y + PAD + pitch * (j + 0.5);
      if (it.hl) {
        const need = circleNeed(it.label, ctx);
        const D = Math.floor(Math.min(HL.max, inW, pitch));
        if (D < need) ctx.fail(`置き場所に入らない（${q} の丸「${it.label}」に直径 約 ${need}px 要る / ${D}px。名前を短くするか \\n で改行するか、area を広げる）`);
        return [{ id: it.k, kind: 'box', shape: 'circle', fill: 'accent', x: Math.round(cx - D / 2), y: Math.round(cy - D / 2), w: D, h: D, label: it.label, size: HL.size }];
      }
      const w = textW(it.label, ITEM.size, ctx), gw = ITEM.dot + ITEM.gap + w;
      if (gw > inW + ctx.depth) ctx.fail(`置き場所に入らない（幅。${q} の項目「${it.label}」に約 ${gw + PAD * 2}px 要る / 区画の幅 ${tile.w}px）`);
      const x0 = Math.round(cx - gw / 2);
      return [{ id: `${it.k}.dot`, kind: 'box', shape: 'circle', fill: 'gray', tone: 'gray', x: x0, y: Math.round(cy - ITEM.dot / 2), w: ITEM.dot, h: ITEM.dot },
        { id: it.k, kind: 'text', x: x0 + ITEM.dot + ITEM.gap, y: Math.round(cy - ITEM.h / 2), w, h: ITEM.h, label: it.label, size: ITEM.size, weight: 800, align: 'left' }];
    });
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx), G = tiles(d, ctx);
    if (G.tw < ITEM.dot + PAD * 2 + 60 || G.th < ITEM.h + PAD * 2) ctx.fail(`置き場所に入らない（区画が ${G.tw}×${G.th}px しかない / area ${ctx.area.w}×${ctx.area.h}px）`);
    const quads = QS.map(q => ({ id: `q.${q}`, kind: 'frame', fill: q === 'tr' ? 'accentTint' : 'grayTint', tone: 'gray', ...G.T[q], ...(d.names[q] ? { label: d.names[q] } : {}) }));
    const items = QS.flatMap(q => placeItems(d, ctx, q, G.T[q])).sort((a, b) => parseFloat(a.id) - parseFloat(b.id));
    return { nodes: quads.concat(axes(d, ctx, G), items), edges: [] };
  }
  // 図の大きさ auto に保たせる形（README の keep）: 強調の丸の大きさ（直径 ÷ 字の大きさの小さいほう）。丸は区画の広さから決めるので、
  // 縮めた置き場所で並べ直すと字に対して小さくなった（見本 26 で 203px が 196px に、字は 26px が 27px になり、check の余白が足りなくなった）
  function keep(parts) {
    const hl = parts.nodes.filter(n => /^\d+$/.test(n.id) && n.shape === 'circle');
    return hl.length ? { hl: Math.min(...hl.map(n => n.w / (n.size || HL.size))) } : {};
  }

  // ---------------------------------------------------------------- 決まった動き
  const has = (parts, id) => parts.nodes.some(x => x.id === id);
  const itemIds = parts => parts.nodes.filter(x => /^\d+$/.test(x.id)).map(x => x.id);
  // 項目の目印（波紋を出す所）: 点のある項目は点、highlight は丸
  const markOf = (parts, k) => (has(parts, `${k}.dot`) ? `${k}.dot` : k);
  const isHl = (parts, k) => parts.nodes.some(x => x.id === k && x.shape === 'circle');
  function reveal(fig, parts) {
    const pick = (ids, item) => ids.filter(id => has(parts, id)).map(item);
    const beats = [
      { items: pick(QS.map(q => `q.${q}`), (id, i) => ({ do: 'pop', on: id, at: i * 0.1 })), gap: 0.6 },
      { items: pick(['l', 'r', 't', 'b'].map(k => `axis.${k}`), id => ({ do: 'grow', on: id, dur: 0.6 })), gap: 0.6 },
      { items: pick(['x.low', 'x.high', 'y.low', 'y.high'], id => ({ do: 'pop', on: id })), gap: 0.6 },
    ];
    itemIds(parts).forEach(k => beats.push({
      items: [{ do: 'pop', on: k }].concat(has(parts, `${k}.dot`) ? [{ do: 'pop', on: `${k}.dot` }] : [])
        .concat(isHl(parts, k) ? [{ do: 'ripple', on: k, at: 0.4 }] : []), gap: 0.5,
    }));
    return beats;
  }
  function trace(fig, parts, opt, ctx) {
    const all = itemIds(parts);
    let ks = all.filter(k => isHl(parts, k));
    if (opt.to != null) {
      const k = String(ctx.local(String(opt.to))).split('.')[0];
      if (!all.includes(k)) ctx.fail(`trace の to「${opt.to}」は項目の名前（${fig.id}.1〜${fig.id}.${all.length}）`);
      ks = [k];
    }
    if (!ks.length) ctx.fail('trace の to（項目の名前）が要る（highlight の項目が無い）');
    return [{ items: ks.flatMap(k => [{ do: 'ripple', on: markOf(parts, k) }, { do: 'set', on: markOf(parts, k), to: 'active', at: 0.2 }]) }];
  }

  global.EP.figures.register('matrix', { keys: ['xAxis', 'yAxis', 'items', 'quadrants'], traceKeys: ['to'], layout, reveal, trace, keep });
})(typeof window !== 'undefined' ? window : globalThis);
