/* 図の型 cycle（循環図）。段階を楕円の上に、いちばん上から時計回りに等間隔に並べ、円周に沿った弧の矢印（時計回り）でつなぐ。真ん中に名前
 * （元の tech の 18 cycle。slidegen の patterns.mjs の cycle）。
 * データ: steps: ['考える', { label: '道具を使う', sub: '…', icon: 'gear' }, …]（3〜6 個。文字か { label, sub, icon }）
 *         center: 'Agent'（任意。輪の真ん中の太字）
 * 名前: 箱 1〜n（段階。1 がいちばん上）・center（真ん中の字）／線 1-2・2-3・…・n-1（弧の矢印。最後の線は振り出しへ戻る）
 * 決まった動き: reveal＝真ん中の字 → 1 の箱 → 弧が伸びて次の箱、と時計回りに → 最後の弧（振り出しへ戻る）
 *               trace＝from（既定 1）から時計回りに札が進む。to で止める（省くか from と同じなら 1 周して from に戻る）。
 *                     通った線は active（札と一緒に光って伸び、残る）、通った箱は done（✓）、着いた箱は active。
 *                     text・icon で札の字・アイコン（既定はアイコン arrow）。札の字が弧に収まらないときはエラー
 */
(function (global) {
  'use strict';
  const SIZE = { step: 30, center: 44 };          // 字の大きさ px
  const MIN_BOX = { w: 240, h: 120 };            // 段階の箱の下限（元の絵は大きなカード。字が短くても小さくしない）
  const ICON_SIZE = 60;                          // アイコンの大きさ px（既定は箱の高さで変わり、字から見積もった高さとずれるので決める）
  const RX_RATIO = 1.3;                          // 楕円の横の半径（縦の半径の倍。横に広げすぎると輪に見えない）
  const RX_STEP = 8;                             // 隣の箱が重なるときに横の半径を広げる刻み px
  const CENTER_H = 60;                           // 真ん中の字の箱の高さ
  const HALF_EXTRA = 0.2, CENTER_PAD = 24;       // 真ん中の字の幅の見積もりに足す分（半角 1 字ごとの字の大きさの割合・左右の余白 px）
  const STROKE = 4;                              // 弧の頂点を area の内に収めるときの線の太さの分
  const MIN_STEPS = 3, MAX_STEPS = 6;
  const STEP_KEYS = ['label', 'sub', 'icon'];

  // ---------------------------------------------------------------- データの検証
  function readStep(s, i, ctx) {
    const t = typeof s === 'string' ? { label: s } : s;
    if (!t || typeof t !== 'object' || typeof t.label !== 'string' || !t.label) ctx.fail(`steps[${i}] に label（段階の字）が要る`);
    Object.keys(t).forEach(k => { if (!STEP_KEYS.includes(k)) ctx.fail(`steps[${i}] の知らない項目「${k}」（${STEP_KEYS.join('・')}）`); });
    ['sub', 'icon'].forEach(k => { if (t[k] != null && (typeof t[k] !== 'string' || !t[k])) ctx.fail(`steps[${i}].${k} は文字（「${t[k]}」）`); });
    return t;
  }
  function read(fig, ctx) {
    if (!Array.isArray(fig.steps) || fig.steps.length < MIN_STEPS) ctx.fail(`steps（段階の配列）は ${MIN_STEPS}〜${MAX_STEPS} 個（${Array.isArray(fig.steps) ? fig.steps.length : 0} 個）`);
    ctx.limit('steps', fig.steps, MAX_STEPS);
    if (fig.center != null && (typeof fig.center !== 'string' || !fig.center)) ctx.fail(`center（真ん中の字）は文字（「${fig.center}」）`);
    return { steps: fig.steps.map((s, i) => readStep(s, i, ctx)), center: fig.center || null };
  }

  // ---------------------------------------------------------------- 並べ方
  // 楕円: 縦の半径は箱がちょうど上下の端に着く大きさ、横の半径は縦の RX_RATIO 倍。段階が多くて隣の箱が重なるときだけ、
  // area の幅に収まる範囲で横へ広げる（5・6 個は斜めの箱が上の箱に寄る）
  function ellipse(d, ctx) {
    const A = ctx.area, need = d.steps.map(s => ctx.need({ label: s.label, sub: s.sub, icon: s.icon, iconSize: s.icon ? ICON_SIZE : undefined, size: SIZE.step }));
    const w = Math.ceil(Math.max(MIN_BOX.w, ...need.map(n => n.w))), h = Math.ceil(Math.max(MIN_BOX.h, ...need.map(n => n.h)));
    const ry = (A.h - ctx.depth - h) / 2, maxRx = (A.w - ctx.depth - w) / 2;
    if (ry <= 0 || maxRx <= 0) ctx.fail(`置き場所に入らない（段階の箱 ${w}×${h}px が area ${A.w}×${A.h}px に入らない）`);
    const L = { w, h, ry, rx: Math.min(maxRx, ry * RX_RATIO), cx: A.x + (A.w - ctx.depth) / 2, cy: A.y + (A.h - ctx.depth) / 2, cw: centerW(d.center, ctx) };
    while (L.rx < maxRx && crowded(L, d.steps.length, ctx)) L.rx = Math.min(maxRx, L.rx + RX_STEP);
    return L;
  }
  // 真ん中の字の幅（英数字は units の見積もりより広いので、半角 1 字ごとに字の大きさ×HALF_EXTRA を足す）
  function centerW(s, ctx) {
    if (!s) return 0;
    const half = Array.from(s).filter(ch => ch.charCodeAt(0) < 0x100).length;
    return Math.ceil(ctx.units(s) * SIZE.center + half * SIZE.center * HALF_EXTRA + CENTER_PAD);
  }
  // 隣り合う箱（厚みを含む）・真ん中の字と箱が gap より近いか（横か縦のどちらかで gap 以上空いていれば離れている）
  function crowded(L, n, ctx) {
    const c = Array.from({ length: n }, (_, i) => ({ x: L.rx * Math.cos(angleOf(i, n)), y: L.ry * Math.sin(angleOf(i, n)) }));
    const need = { x: L.w + ctx.depth + ctx.margin.gap, y: L.h + ctx.depth + ctx.margin.gap };
    const near = (a, b, nx, ny) => Math.abs(a.x - b.x) < nx && Math.abs(a.y - b.y) < ny;
    const hitCenter = L.cw > 0 && c.some(a => near(a, { x: 0, y: 0 }, (L.w + L.cw) / 2 + ctx.depth + ctx.margin.gap, (L.h + CENTER_H) / 2 + ctx.depth + ctx.margin.gap));
    return hitCenter || c.some((a, i) => c.slice(i + 1).some(b => near(a, b, need.x, need.y)));
  }
  const angleOf = (i, n) => -Math.PI / 2 + (2 * Math.PI * i) / n;
  // 時計回りの接線（画面は y が下向き）の向きの強いほうの辺。出る辺は接線の向き、入る辺はその逆
  function tangentSide(t, L) {
    const tx = -L.rx * Math.sin(t), ty = L.ry * Math.cos(t);
    return Math.abs(tx) >= Math.abs(ty) ? (tx > 0 ? 'r' : 'l') : (ty > 0 ? 'b' : 't');
  }
  const OPP = { l: 'r', r: 'l', t: 'b', b: 't' };
  // 箱の辺の真ん中から 10px 外（engine の線の端の既定のすき間。弧のふくらみを見積もるのに使う）
  function sideMid(b, side) {
    const g = 10;
    if (side === 'l') return { x: b.x - g, y: b.y + b.h / 2 };
    if (side === 'r') return { x: b.x + b.w + g, y: b.y + b.h / 2 };
    if (side === 't') return { x: b.x + b.w / 2, y: b.y - g };
    return { x: b.x + b.w / 2, y: b.y + b.h + g };
  }
  // 弧のふくらみ: 両端を楕円の中心から見た角の真ん中で、両端と同じ「楕円の大きさ」の点を頂点にする（元の絵の円周に沿った矢印）
  function curveOf(pa, pb, L) {
    const na = { x: (pa.x - L.cx) / L.rx, y: (pa.y - L.cy) / L.ry }, nb = { x: (pb.x - L.cx) / L.rx, y: (pb.y - L.cy) / L.ry };
    const ta = Math.atan2(na.y, na.x);
    let span = Math.atan2(nb.y, nb.x) - ta;
    while (span <= 0) span += 2 * Math.PI;
    const r = (Math.hypot(na.x, na.y) + Math.hypot(nb.x, nb.y)) / 2, tm = ta + span / 2;
    const apex = { x: L.cx + L.rx * r * Math.cos(tm), y: L.cy + L.ry * r * Math.sin(tm) };
    const len = Math.hypot(pb.x - pa.x, pb.y - pa.y) || 1, nx = (pb.y - pa.y) / len, ny = -(pb.x - pa.x) / len;
    const curve = (apex.x - (pa.x + pb.x) / 2) * nx + (apex.y - (pa.y + pb.y) / 2) * ny;
    return { curve: Math.round(curve * 10) / 10, apex };
  }
  function overlapCheck(boxes, center, ctx) {
    const out = (a, b, d) => Math.max(b.x - (a.x + a.w + d), a.x - (b.x + b.w + d)) < ctx.margin.gap && Math.max(b.y - (a.y + a.h + d), a.y - (b.y + b.h + d)) < ctx.margin.gap;
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => {
      if (out(a, b, ctx.depth)) ctx.fail(`置き場所に入らない（段階 ${a.id} と ${b.id} の箱が重なる。area を広げるか、字を短くする）`);
    }));
    if (center) boxes.forEach(b => { if (out(b, center, ctx.depth)) ctx.fail(`置き場所に入らない（真ん中の字「${center.label}」が段階 ${b.id} の箱に重なる）`); });
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx), L = ellipse(d, ctx), n = d.steps.length, A = ctx.area;
    const boxes = d.steps.map((s, i) => {
      const t = angleOf(i, n), x = L.cx + L.rx * Math.cos(t), y = L.cy + L.ry * Math.sin(t);
      return { id: `${i + 1}`, kind: 'box', x: Math.round(x - L.w / 2), y: Math.round(y - L.h / 2), w: L.w, h: L.h,
        label: s.label, sub: s.sub, icon: s.icon, ...(s.icon ? { iconSize: ICON_SIZE } : {}), size: SIZE.step };
    });
    const center = d.center ? { id: 'center', kind: 'text', x: Math.round(L.cx - L.cw / 2), y: Math.round(L.cy - CENTER_H / 2), w: L.cw, h: CENTER_H,
      label: d.center, size: SIZE.center, weight: 800, align: 'center' } : null;
    overlapCheck(boxes, center, ctx);
    const edges = boxes.map((b, i) => {
      const next = boxes[(i + 1) % n], fs = tangentSide(angleOf(i, n), L), ts = OPP[tangentSide(angleOf((i + 1) % n, n), L)];
      const { curve, apex } = curveOf(sideMid(b, fs), sideMid(next, ts), L);
      if (apex.x < A.x + STROKE || apex.x > A.x + A.w - STROKE || apex.y < A.y + STROKE || apex.y > A.y + A.h - STROKE) {
        ctx.fail(`置き場所に入らない（弧 ${b.id}-${next.id} が area の外に出る。area を広げる）`);
      }
      return { id: `${b.id}-${next.id}`, from: b.id, to: next.id, fromSide: fs, toSide: ts, curve };
    });
    return { nodes: (center ? [center] : []).concat(boxes), edges };
  }

  // ---------------------------------------------------------------- 決まった動き
  const stepIds = parts => parts.nodes.filter(x => /^\d+$/.test(x.id)).map(x => x.id);
  const has = (parts, id) => parts.nodes.some(x => x.id === id);
  // 真ん中の字 → 1 → 弧が伸びて次の箱 → … → 最後の弧
  function reveal(fig, parts) {
    const ids = stepIds(parts), n = ids.length;
    const beats = has(parts, 'center') ? [{ items: [{ do: 'pop', on: 'center' }], gap: 0.45 }] : [];
    beats.push({ items: [{ do: 'pop', on: '1' }], gap: 0.4 });
    for (let i = 1; i < n; i++) beats.push({ items: [{ do: 'grow', on: `${i}-${i + 1}`, dur: 0.5 }, { do: 'pop', on: `${i + 1}`, at: 0.35 }], gap: 0.55 });
    beats.push({ items: [{ do: 'grow', on: `${n}-1`, dur: 0.5 }] });
    return beats;
  }
  function token(opt, ctx) {
    ['text', 'icon'].forEach(k => { if (opt[k] != null && (typeof opt[k] !== 'string' || !opt[k])) ctx.fail(`trace の ${k}（札の${k === 'text' ? '字' : 'アイコンの名前'}）は文字（「${opt[k]}」）`); });
    return { tone: 'lime', ...(opt.text ? { text: opt.text } : {}), ...(opt.icon || !opt.text ? { icon: opt.icon || 'arrow' } : {}) };
  }
  function stepOf(v, key, fig, ids, ctx) {
    const k = String(ctx.local(String(v)));
    if (!ids.includes(k)) ctx.fail(`trace の ${key}「${v}」は段階の名前（${fig.id}.1〜${fig.id}.${ids.length}）`);
    return Number(k);
  }
  // from から時計回りに: 札が弧を進む → 着いた箱が光る（途中は ✓、最後は今ここ）
  function trace(fig, parts, opt, ctx) {
    const ids = stepIds(parts), n = ids.length, tok = token(opt, ctx);
    const from = opt.from != null ? stepOf(opt.from, 'from', fig, ids, ctx) : 1;
    const to = opt.to != null ? stepOf(opt.to, 'to', fig, ids, ctx) : from;
    const hops = ((to - from + n) % n) || n, path = [];
    for (let k = 0; k < hops; k++) { const a = ((from - 1 + k) % n) + 1, b = (a % n) + 1; path.push({ e: `${a}-${b}`, to: `${b}` }); }
    ctx.fitPacket(parts, path.map(p => p.e), tok);
    const run = id => [{ do: 'packet', on: id, dur: 0.8, ...tok }, { do: 'grow', on: id, dur: 0.8 }, { do: 'set', on: id, to: 'active' }];
    const beats = [{ items: [{ do: 'ripple', on: `${from}` }, ...(to === from ? [] : [{ do: 'set', on: `${from}`, to: 'done', at: 0.3 }])], gap: 0.5 }];
    path.forEach((p, k) => {
      beats.push({ items: run(p.e), gap: 0.8 });
      beats.push({ items: [{ do: 'ripple', on: p.to }, { do: 'set', on: p.to, to: k === path.length - 1 ? 'active' : 'done', at: 0.2 }], gap: 0.35 });
    });
    return beats;
  }

  global.EP.figures.register('cycle', { keys: ['steps', 'center'], traceKeys: ['from', 'to', 'text', 'icon'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
