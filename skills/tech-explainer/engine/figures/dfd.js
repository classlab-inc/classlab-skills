/* 図の型 dfd（データフロー図）。処理は丸（水色の塗り。上に id）、外の人・仕組みは角の無い四角、保管所は既定で左右が開いた長方形
 *（上下 2 本の線と左の縦の仕切り。仕切りの左に id、右に名前。元の slidegen は「円柱にしない」と決めている〈visual-common.mjs の openRect〉）。
 * 保管所は円柱（データベースの形。仕切りが無いので id は名前の前に「D1 索引」と 1 行で）にもできる（storeShape・shape。資料に合わせて選ぶ）。
 * 元の tech の試し 02 dfd と slidegen の visual-flow.mjs の dfd に合わせる:
 *   level 0（文脈図。既定）: 処理を真ん中に大きな丸で 1 つ、外を四隅（1〜3 個なら左右）に。線は横の字の札、往復の 2 本は上下に離して平行に。
 *            斜めの線の札が線にかかる（傾き×札の幅の半分が線からの離れ 26px を超える）ときは、四隅の外を丸の側へ寄せて線を寝かせる
 *   level 1: 外を上の段、処理を真ん中の段に左から右へ、保管所を下の段に。外と保管所は、つながる処理の上・下に寄せる。
 *            離れた処理どうしは丸の上を越える弧。往復の 2 本は離して平行に（縦の線は左右に、横の線は上下に）
 * データ: level: 0 | 1
 *   processes: [{ id: '1', label: '切る' }]（level 0 は 1 個〈id を省くと '0'〉、level 1 は 2〜6 個〈id が要る〉）
 *   externals: ['エンジニア', '資料']（1〜4 個）
 *   stores: [{ id: 'D1', label: '索引', shape: 'cylinder' }]（level 1 だけ。0〜4 個。shape は任意で、その保管所の形〈下の storeShape に勝つ〉）
 *   storeShape: 'open'（既定。左右が開いた長方形）| 'cylinder'（円柱）。図の保管所の形をまとめて決める
 *   flows: [{ from: '資料', to: '1', label: '本文' }]（1〜12 本。from・to は処理の id・保管所の id・外の名前。どちらかの端は処理）
 * 名前: 箱 p.<id>（処理）・x.<番号>（外。1 始まり）・s.<id>（保管所）／線 <from>-<to>（例 x.1-p.1。同じ向きの 2 本目は .2）
 * 決まった動き: reveal＝外 → 処理 → 保管所 → 流れが 1 本ずつ伸びる（札は伸びきる前に出る）
 *               trace＝from（既定は最初の流れの元）から to（既定は最後の流れの先）へ、流れの向きにたどる。通った線は active、通った四角・保管所は
 *                     done（✓）、通った丸は波紋だけ（丸には ✓ を付けない。丸の大きさも ✓ の分を取らない）、着いた箱は active。text・icon で札（既定はアイコン doc）。段をまたぐ縦の短い線は、札が ease 'out' で進む
 */
(function (global) {
  'use strict';
  const SIZE = { proc: 44, proc1: 26, ext: 30, store: 28 }; // 字の大きさ px（level 0 の丸は元の絵と同じく大きな字。level 1 の丸は 3 段に入るよう小さく）
  const EXT = { minW: 260, minH: 104, minH1: 84 };  // 外の四角の下限（minH1 は level 1）
  const STORE = { minW: 240, minH: 90 };           // 保管所（左右が開いた長方形）の下限
  const L0 = { ratio: 0.72, angle: Math.PI / 6, room: 170 }; // level 0: 丸の直径（area の高さの割合）・隅の外への線が丸に着く角・外と丸のあいだの下限
  const L1 = { minD: 170, maxD: 220, rowMin: 76, rowMax: 150, procGap: 140, arc: 60, arcShift: 0.5, lineShift: 0.3 }; // level 1: 丸の直径・段のあいだ・丸どうし・弧（端を寄せる割合）・段をまたぐ線の端を寄せる割合（丸の外の四角の角に札がかからない所まで）
  const PAR = 20;                                  // 往復の 2 本を離す px（1 本ずつ ±）
  // 横の札の大きさは lib.js の SIDE_LABEL（字の大きさ・縁取り・線からの離れ）を実行のときに読む（札の字を大きくしても見積もりがずれない）。
  // slack: 線の傾きで札の端に線がかからないかを見るときの余裕 px
  const side = () => global.EP.lib.SIDE_LABEL;
  const SLACK = 1;
  const STORE_SHAPES = ['open', 'cylinder'];       // 保管所の形（既定は DFD の開いた長方形）
  const GAP_LINE = 10;                             // 線の端と箱のすき間（engine の既定）
  const LIMIT = { ext: 4, store: 4, flow: 12, proc1: 6 };

  // ---------------------------------------------------------------- データの検証
  const str = v => (typeof v === 'number' ? String(v) : v);
  function readProcs(fig, level, ctx) {
    if (!Array.isArray(fig.processes) || !fig.processes.length) ctx.fail('processes（処理の配列）が要る');
    if (level === 0 && fig.processes.length !== 1) ctx.fail(`level 0 の processes は 1 個（${fig.processes.length} 個）`);
    if (level === 1 && fig.processes.length < 2) ctx.fail(`level 1 の processes は 2〜${LIMIT.proc1} 個（${fig.processes.length} 個）`);
    if (level === 1) ctx.limit('processes', fig.processes, LIMIT.proc1);
    return fig.processes.map((p, i) => {
      const id = level === 0 && (p || {}).id == null ? '0' : str((p || {}).id);
      if (typeof id !== 'string' || !id || /[\s+]/.test(id)) ctx.fail(`processes[${i}] に id（空白の無い文字）が要る`);
      if (typeof p.label !== 'string' || !p.label) ctx.fail(`processes[${i}] に label（処理の字）が要る`);
      return { key: id, name: `p.${id}`, kind: 'proc', label: p.label, id };
    });
  }
  function readOthers(fig, level, ctx) {
    if (!Array.isArray(fig.externals) || !fig.externals.length) ctx.fail(`externals（外の名前の配列。1〜${LIMIT.ext} 個）が要る`);
    ctx.limit('externals', fig.externals, LIMIT.ext);
    const externals = fig.externals.map((x, i) => {
      const t = ctx.text(x);
      if (!t || !t.label) ctx.fail(`externals[${i}] は外の名前（文字か { label, sub }）`);
      return { key: t.label, name: `x.${i + 1}`, kind: 'ext', label: t.label, sub: t.sub };
    });
    const raw = fig.stores || [];
    if (level === 0 && raw.length) ctx.fail('stores（保管所）は level 1 で使う（level 0 の文脈図には描かない）');
    ctx.limit('stores', raw, LIMIT.store);
    const figShape = readShape(fig.storeShape, 'storeShape（保管所の形）', 'open', ctx);
    const stores = raw.map((s, i) => {
      const id = str((s || {}).id);
      if (typeof id !== 'string' || !id || /[\s+]/.test(id) || typeof s.label !== 'string' || !s.label) ctx.fail(`stores[${i}] に id（空白の無い文字）と label が要る`);
      return { key: id, name: `s.${id}`, kind: 'store', label: s.label, id, shape: readShape(s.shape, `stores[${i}].shape`, figShape, ctx) };
    });
    return { externals, stores };
  }
  // 保管所の形（箱の shape → 図の storeShape → 既定 open）。値は open（DFD の開いた長方形）か cylinder（円柱）
  function readShape(v, where, dflt, ctx) {
    if (v == null) return dflt;
    if (!STORE_SHAPES.includes(v)) ctx.fail(`${where} は ${STORE_SHAPES.join('・')}（「${v}」。open は左右が開いた長方形、cylinder は円柱）`);
    return v;
  }
  function readFlows(fig, byKey, ctx) {
    if (!Array.isArray(fig.flows) || !fig.flows.length) ctx.fail(`flows（流れの配列。1〜${LIMIT.flow} 本）が要る`);
    ctx.limit('flows', fig.flows, LIMIT.flow);
    const ids = {};
    return fig.flows.map((f, i) => {
      const a = byKey[str((f || {}).from)], b = byKey[str((f || {}).to)];
      if (!a || !b) ctx.fail(`flows[${i}] の from・to（「${(f || {}).from}」→「${(f || {}).to}」）は処理の id・保管所の id・外の名前`);
      if (a.kind !== 'proc' && b.kind !== 'proc') ctx.fail(`flows[${i}]（${a.key} → ${b.key}）は、どちらかの端を処理（丸）にする`);
      if (f.label != null && (typeof f.label !== 'string' || !f.label)) ctx.fail(`flows[${i}].label は文字（「${f.label}」）`);
      const base = `${a.name}-${b.name}`;
      ids[base] = (ids[base] || 0) + 1;
      return { a, b, label: f.label, id: ids[base] > 1 ? `${base}.${ids[base]}` : base };
    });
  }
  function read(fig, ctx) {
    const level = fig.level == null ? 0 : fig.level;
    if (level !== 0 && level !== 1) ctx.fail(`level は 0（文脈図）か 1（${fig.level}）`);
    // 名前の辞書は元（prototype）を持たない（外の名前・流れの端が constructor・toString でも、元の値と取り違えない）
    const procs = readProcs(fig, level, ctx), { externals, stores } = readOthers(fig, level, ctx), byKey = Object.create(null);
    procs.concat(stores, externals).forEach(x => {
      if (byKey[x.key]) ctx.fail(`「${x.key}」が重なる（処理の id・保管所の id・外の名前は、まとめて重ならないようにする）`);
      byKey[x.key] = x;
    });
    const flows = readFlows(fig, byKey, ctx);
    // 同じ 2 つの箱のあいだの流れ（往復）は、1 本ずつ ±PAR 離す（off: −1・+1。3 本なら −2・0・+2）
    flows.forEach(f => {
      const same = flows.filter(g => (g.a === f.a && g.b === f.b) || (g.a === f.b && g.b === f.a));
      f.off = same.indexOf(f) * 2 - (same.length - 1);
    });
    return { level, procs, externals, stores, flows };
  }

  // ---------------------------------------------------------------- 大きさ
  const procText = p => `${p.id}\n${p.label}`;
  const procSize = d => (d.level === 0 ? SIZE.proc : SIZE.proc1);
  function sizes(d, ctx) {
    const ext = d.externals.map(x => ctx.need({ label: x.label, sub: x.sub, size: SIZE.ext }));
    const st = d.stores.map(s => storeNeed(s, ctx)); // 開いた長方形は仕切りの左の id の分を含む、円柱はふたと底の分を含む
    const pr = d.procs.map(p => ctx.need({ label: procText(p), size: procSize(d), shape: 'circle', check: false })); // 丸には ✓ を付けない（trace の約束）
    return {
      ext: { w: Math.max(EXT.minW, ...ext.map(n => n.w)), h: Math.max(d.level === 0 ? EXT.minH : EXT.minH1, ...ext.map(n => n.h)) },
      store: { w: Math.max(STORE.minW, ...st.map(n => n.w)), h: Math.max(STORE.minH, ...st.map(n => n.h)) },
      d: Math.max(...pr.map(n => Math.max(n.w, n.h))),
    };
  }
  // 保管所の字と形: 開いた長方形は仕切りの左に id、円柱は仕切りが無いので id を名前の前に 1 行で（2 行にすると、ふたと底の分と合わせて
  // 円柱が約 140px と開いた長方形〈90px〉より高くなり、保管所の段が上がって、処理から下りる線の札が円柱に近づく）
  const storeSpec = s => (s.shape === 'cylinder' ? { label: `${s.id} ${s.label}`, shape: 'cylinder' } : { label: s.label, head: s.id, shape: 'open' });
  // 円柱のふたの大きさは高さで変わる（高さの 12%）ので、見積もりを 3 回くり返して詰める（arch の cylNeed と同じ）
  function storeNeed(s, ctx) {
    const spec = { ...storeSpec(s), size: SIZE.store };
    let n = ctx.need(spec);
    if (s.shape === 'cylinder') for (let i = 0; i < 3; i++) n = ctx.need({ ...spec, h: Math.max(STORE.minH, n.h) });
    return n;
  }
  const procNode = (p, cx, cy, D, size) => ({ id: p.name, kind: 'box', shape: 'circle', fill: 'accentTint', x: Math.round(cx - D / 2), y: Math.round(cy - D / 2),
    w: D, h: D, label: procText(p), size });
  const extNode = (x, px, py, S) => ({ id: x.name, kind: 'box', radius: 0, x: Math.round(px), y: Math.round(py), w: S.w, h: S.h, label: x.label, sub: x.sub, size: SIZE.ext });
  const storeNode = (s, px, py, S) => ({ id: s.name, kind: 'box', ...storeSpec(s), x: Math.round(px), y: Math.round(py), w: S.w, h: S.h, size: SIZE.store });

  // ---------------------------------------------------------------- 横の札の置き方
  // 横の札は線の真ん中から 26px 離れる。寝た線は上・下（往復の 2 本目は下）、立った線は左・右（往復の 1 本目は左）。
  // 斜めの線は札の端で線に近づくので、傾き×札の幅（立った線は高さ）の半分が 26px を超えるなら線の上の札（on）にする
  const halfW = (label, ctx) => (ctx.units(label) * side().size + side().pad) / 2;   // 横の札の幅の半分
  function labelPosOf(f, p, q, ctx) {
    if (!f.label) return {};
    const S = side(), dx = Math.abs(q.x - p.x), dy = Math.abs(q.y - p.y), flat = dx >= dy, hw = halfW(f.label, ctx);
    const slope = flat ? dy / (dx || 1) : dx / (dy || 1), half = flat ? hw : S.size / 2 + S.pad;
    const pos = flat ? (f.off > 0 ? 'below' : 'above') : (f.off < 0 ? 'left' : 'right');
    if (slope * half <= S.off - SLACK) return { label: f.label, labelPos: pos };
    // 往復の 2 本は 40px しか離れていないので、線の上の札（on）にすると 2 つの札が重なる。直し方を出して止める
    if (f.off) ctx.fail(`札「${f.label}」が斜めの線 ${f.id} にかかる（往復の線の札は線の横に置く。字を短くするか、area を広げて線を寝かせる）`);
    return { label: f.label };
  }
  const flowEdge = (f, side, extra) => ({ id: f.id, from: f.a.name, to: f.b.name, fromSide: side[0], toSide: side[1], ...extra });

  // ---------------------------------------------------------------- level 0（文脈図）
  const SLOTS = { 1: ['lm'], 2: ['lm', 'rm'], 3: ['lt', 'lb', 'rm'], 4: ['lt', 'rt', 'lb', 'rb'] };
  function frame0(d, ctx) {
    const A = ctx.area, S = sizes(d, ctx), avail = A.h - ctx.depth;
    if (S.d > avail) ctx.fail(`置き場所に入らない（高さ。処理の丸に約 ${S.d}px 要る / area の高さ ${A.h}px）`);
    if (d.externals.length > 2 && 2 * S.ext.h + ctx.gap > avail) ctx.fail(`置き場所に入らない（高さ。外の四角 2 段に約 ${2 * S.ext.h + ctx.gap + ctx.depth}px 要る / area の高さ ${A.h}px）`);
    const D = Math.min(avail, Math.max(S.d, Math.round(avail * L0.ratio))), cx = A.x + (A.w - ctx.depth) / 2, cy = A.y + avail / 2;
    const room = cx - D / 2 - (A.x + S.ext.w + ctx.depth);
    if (room < L0.room) ctx.fail(`置き場所に入らない（幅。外の四角と丸のあいだに ${L0.room}px 要る。約 ${Math.ceil(A.w + 2 * (L0.room - room))}px / area の幅 ${A.w}px）`);
    return { A, S: S.ext, D, R: D / 2, cx, cy, avail };
  }
  // 線 f の両端: 外の四角（左上 bx, by）の辺の点 e と、丸の縁の点 p（隅の外は丸の ±30° に着く）。往復の 2 本は ±PAR ずらす
  function ends0(f, slot, bx, by, F) {
    const left = slot[0] === 'l', ang = slot[1] === 't' ? -L0.angle : slot[1] === 'b' ? L0.angle : 0;
    const extShift = f.off * PAR, procShift = Math.round(F.R * Math.sin(ang) + f.off * PAR);
    return {
      left, extShift, procShift, ex: left ? bx + F.S.w + GAP_LINE : bx - GAP_LINE, ey: by + F.S.h / 2 + extShift,
      px: F.cx + (left ? -1 : 1) * (Math.sqrt(F.R * F.R - procShift * procShift) + GAP_LINE), py: F.cy + procShift,
    };
  }
  function edge0(f, F, slotOf, ctx) {
    const ext = f.a.kind === 'ext' ? f.a : f.b, at = F.ext[ext.name], e = ends0(f, slotOf[ext.name], at.x, at.y, F);
    const extSide = e.left ? 'r' : 'l', procSide = e.left ? 'l' : 'r', fromExt = f.a === ext;
    const lab = labelPosOf(f, { x: e.ex, y: e.ey }, { x: e.px, y: e.py }, ctx);
    return flowEdge(f, fromExt ? [extSide, procSide] : [procSide, extSide],
      { ...(e.extShift ? (fromExt ? { fromShift: e.extShift } : { toShift: e.extShift }) : {}), ...(fromExt ? { toShift: e.procShift } : { fromShift: e.procShift }), ...lab });
  }
  // 外の四角の上の端。隅の外は、札のある線の傾きが「傾き×札の幅の半分 ≤ 線からの離れ」になる所まで丸の側へ寄せる（札が入るなら四隅のまま。
  // 元の試し 02 の形）。線の横の札を 24px にしたら、隅から丸への斜めの線の札が線にかかるようになった（2026-12-09）。上の段と下の段は gap 以上離す
  // （ctx.gap は厚みを含むので、上の段の上限から厚みを重ねて引かない。重ねて引くと、frame0 が通す最小の高さ〈2 段＋gap〉で上の段が area の上に出た）
  function extY(x, slot, bx, F, d, ctx) {
    if (slot[1] === 'm') return Math.round(F.cy - F.S.h / 2);
    const top = slot[1] === 't', corner = top ? F.A.y : F.A.y + F.avail - F.S.h, S = side();
    // by = 0 で測った線の縦の差（丸の縁の点 − 外の辺の点）から、許せる傾きで by の範囲を出す（上の段は by ≥ 値、下の段は by ≤ 値）
    const bounds = d.flows.filter(f => f.label && (f.a === x || f.b === x)).map(f => {
      const e = ends0(f, slot, bx, 0, F), lim = (S.off - SLACK) / halfW(f.label, ctx) * Math.abs(e.px - e.ex);
      return e.py - e.ey + (top ? -lim : lim);
    });
    if (!bounds.length) return corner;
    if (top) return Math.min(Math.max(corner, Math.ceil(Math.max(...bounds) + 0.5)), Math.floor(F.cy - ctx.gap / 2 - F.S.h));
    return Math.max(Math.min(corner, Math.floor(Math.min(...bounds) - 0.5)), Math.ceil(F.cy + ctx.gap / 2));
  }
  function layout0(d, ctx) {
    const F = frame0(d, ctx), slots = SLOTS[d.externals.length], slotOf = Object.create(null), nodes = [procNode(d.procs[0], F.cx, F.cy, F.D, SIZE.proc)];
    F.ext = {};
    d.externals.forEach((x, i) => {
      const s = slots[i], bx = Math.round(s[0] === 'l' ? F.A.x : F.A.x + F.A.w - ctx.depth - F.S.w), by = extY(x, s, bx, F, d, ctx);
      slotOf[x.name] = s;
      F.ext[x.name] = { x: bx, y: by };
      nodes.push(extNode(x, bx, by, F.S));
    });
    return { nodes, edges: d.flows.map(f => edge0(f, F, slotOf, ctx)) };
  }

  // ---------------------------------------------------------------- level 1
  function frame1(d, ctx) {
    const A = ctx.area, S = sizes(d, ctx), avail = A.h - ctx.depth, n = d.procs.length, hasStore = d.stores.length > 0;
    const pitch = (A.w - ctx.depth) / n, gaps = hasStore ? 2 : 1;
    const D = Math.max(S.d, Math.min(L1.maxD, Math.max(L1.minD, Math.floor(avail - S.ext.h - (hasStore ? S.store.h : 0) - gaps * L1.rowMax))));
    const fixed = S.ext.h + D + (hasStore ? S.store.h : 0), g = Math.min(L1.rowMax, (avail - fixed) / gaps);
    if (g < L1.rowMin) ctx.fail(`置き場所に入らない（高さ。外・処理${hasStore ? '・保管所' : ''}の段に約 ${Math.ceil(fixed + gaps * L1.rowMin + ctx.depth)}px 要る / area の高さ ${A.h}px）`);
    if (pitch - D < L1.procGap) ctx.fail(`置き場所に入らない（幅。処理 ${n} 個に約 ${Math.ceil(n * (D + L1.procGap) + ctx.depth)}px 要る / area の幅 ${A.w}px）`);
    const top = A.y + (avail - fixed - gaps * g) / 2;
    return { A, S, D, R: D / 2, g, pitch, ys: { ext: top, proc: top + S.ext.h + g, store: top + S.ext.h + g + D + g } };
  }
  // 外・保管所を、つながる処理の真ん中（いくつもなら平均）の上・下へ。ぶつかる所は左から順に押して、area の中へ戻す
  function spread(items, want, w, ctx) {
    const A = ctx.area, step = w + ctx.gap, lo = A.x, hi = A.x + A.w - ctx.depth - w;
    if (items.length * step - ctx.gap > hi - lo + w) ctx.fail(`置き場所に入らない（幅。四角 ${items.length} 個が 1 段に入らない）`);
    const order = items.map((it, i) => ({ it, x: Math.min(hi, Math.max(lo, want[i] - w / 2)) })).sort((a, b) => a.x - b.x);
    order.forEach((o, i) => { if (i) o.x = Math.max(o.x, order[i - 1].x + step); });
    for (let i = order.length - 1; i >= 0; i--) order[i].x = Math.min(order[i].x, i === order.length - 1 ? hi : order[i + 1].x - step);
    return Object.fromEntries(order.map(o => [o.it.name, Math.round(o.x)]));
  }
  function wantX(d, items, cxOf) {
    return items.map(it => {
      const xs = d.flows.filter(f => f.a === it || f.b === it).map(f => cxOf[(f.a === it ? f.b : f.a).name]).filter(v => v != null);
      return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
    });
  }
  function layout1(d, ctx) {
    const F = frame1(d, ctx), cxOf = Object.create(null), nodes = []; // 名前で引く（元〈prototype〉を持たない）
    d.procs.forEach((p, i) => { cxOf[p.name] = F.A.x + F.pitch * (i + 0.5); nodes.push(procNode(p, cxOf[p.name], F.ys.proc + F.D / 2, F.D, SIZE.proc1)); });
    const place = (items, S, y, make) => {
      const want = wantX(d, items, cxOf).map((v, i) => (v == null ? F.A.x + (F.A.w - ctx.depth) * (i + 0.5) / items.length : v));
      const xs = spread(items, want, S.w, ctx);
      items.forEach(it => { cxOf[it.name] = xs[it.name] + S.w / 2; nodes.push(make(it, xs[it.name], y, S)); });
    };
    place(d.externals, F.S.ext, F.ys.ext, extNode);
    place(d.stores, F.S.store, F.ys.store, storeNode);
    const idx = Object.fromEntries(d.procs.map((p, i) => [p.name, i]));
    return { nodes, edges: d.flows.map(f => edge1(f, F, cxOf, idx, ctx)) };
  }
  // 段をまたぐ線（外・保管所 ↔ 処理）: 丸の側は相手のいる向きへ半径の半分まで寄せる。相手が真上・真下に近ければ縦の線（相手の下・上の辺）、
  // 横へ離れていれば相手の丸に向いた辺（左・右）につなぐ（寝た線が四角の上の辺に浅く入ると、札が着く手前で四角に重なる）。往復は ±PAR 離す
  function vertical(f, F, cxOf, ctx) {
    const proc = f.a.kind === 'proc' ? f.a : f.b, other = proc === f.a ? f.b : f.a, up = other.kind === 'ext', S = up ? F.S.ext : F.S.store;
    const dxAll = cxOf[other.name] - cxOf[proc.name], dx = Math.max(-F.R * L1.lineShift, Math.min(F.R * L1.lineShift, dxAll));
    const side = Math.abs(dxAll) > S.w / 2 + F.R * L1.lineShift ? (dxAll > 0 ? 'l' : 'r') : (up ? 'b' : 't');
    const pShift = Math.round(dx + f.off * PAR), oShift = Math.round(f.off * PAR), pSide = up ? 't' : 'b';
    const oy = up ? F.ys.ext : F.ys.store, ox = cxOf[other.name] - S.w / 2;
    const oPt = side === 'l' ? { x: ox, y: oy + S.h / 2 } : side === 'r' ? { x: ox + S.w, y: oy + S.h / 2 } : { x: ox + S.w / 2 + oShift, y: up ? oy + S.h : oy };
    const lab = labelPosOf(f, { x: cxOf[proc.name] + pShift, y: up ? F.ys.proc : F.ys.proc + F.D }, oPt, ctx);
    const fromProc = f.a === proc;
    return flowEdge(f, fromProc ? [pSide, side] : [side, pSide],
      { ...(fromProc ? { fromShift: pShift, toShift: oShift } : { fromShift: oShift, toShift: pShift }), ...lab });
  }
  function edge1(f, F, cxOf, idx, ctx) {
    if (f.a.kind !== 'proc' || f.b.kind !== 'proc') return vertical(f, F, cxOf, ctx);
    const right = idx[f.b.name] > idx[f.a.name], sh = Math.round(F.R * L1.arcShift) * (right ? 1 : -1);
    if (Math.abs(idx[f.b.name] - idx[f.a.name]) === 1) {
      const y = F.ys.proc + F.D / 2 + f.off * PAR, lab = labelPosOf(f, { x: 0, y }, { x: F.pitch, y }, ctx);
      return flowEdge(f, right ? ['r', 'l'] : ['l', 'r'], { ...(f.off ? { fromShift: f.off * PAR, toShift: f.off * PAR } : {}), ...lab });
    }
    // 離れた処理: 丸の上を越える弧（左→右は正の curve で上へ、右→左は負で上へ）。両端は丸の上を相手の向きへ寄せる（縦の線と端を分ける）
    return flowEdge(f, ['t', 't'], { fromShift: sh, toShift: -sh, curve: (right ? 1 : -1) * L1.arc, ...(f.label ? { label: f.label, labelPos: 'above' } : {}) });
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx);
    return d.level === 0 ? layout0(d, ctx) : layout1(d, ctx);
  }

  // ---------------------------------------------------------------- 決まった動き
  // 段をまたぐ縦の線（上下の辺どうし）は短い（段のあいだ 76〜150px）。札は ease 'out' で進めると、check の撮る時刻に箱から離れている
  const VERT = ['t', 'b'];
  const kindOf = id => (id.startsWith('x.') ? 0 : id.startsWith('p.') ? 1 : 2);
  // 外 → 処理 → 保管所 → 流れ（flows の順）
  function reveal(fig, parts) {
    const boxes = parts.nodes.slice().sort((a, b) => kindOf(a.id) - kindOf(b.id));
    const beats = boxes.map((n, i) => ({ items: [{ do: 'pop', on: n.id }], gap: i + 1 < boxes.length && kindOf(boxes[i + 1].id) !== kindOf(n.id) ? 0.35 : 0.15 }));
    beats[beats.length - 1].gap = 0.45;
    parts.edges.forEach(e => beats.push({ items: [{ do: 'grow', on: e.id, dur: 0.45 }], gap: 0.35 }));
    return beats;
  }
  function token(opt, ctx) {
    ['text', 'icon'].forEach(k => { if (opt[k] != null && (typeof opt[k] !== 'string' || !opt[k])) ctx.fail(`trace の ${k}（札の${k === 'text' ? '字' : 'アイコンの名前'}）は文字（「${opt[k]}」）`); });
    return { tone: 'lime', ...(opt.text ? { text: opt.text } : {}), ...(opt.icon || !opt.text ? { icon: opt.icon || 'doc' } : {}) };
  }
  // 流れの向きに from から to への最も短い道（線の配列）
  function pathOf(parts, from, to) {
    const prev = { [from]: null }, queue = [from];
    while (queue.length) {
      const at = queue.shift();
      if (at === to) break;
      parts.edges.filter(e => e.from === at && !(e.to in prev)).forEach(e => { prev[e.to] = e; queue.push(e.to); });
    }
    if (!(to in prev) || from === to) return null;
    const path = [];
    for (let e = prev[to]; e; e = prev[e.from]) path.unshift(e);
    return path;
  }
  function trace(fig, parts, opt, ctx) {
    const names = parts.nodes.map(n => n.id), pick = (v, key, dflt) => {
      if (v == null) return dflt;
      const k = String(ctx.local(String(v)));
      if (!names.includes(k)) ctx.fail(`trace の ${key}「${v}」は箱の名前（${fig.id}.x.1・${fig.id}.p.<id>・${fig.id}.s.<id>）`);
      return k;
    };
    const from = pick(opt.from, 'from', parts.edges[0].from), to = pick(opt.to, 'to', parts.edges[parts.edges.length - 1].to);
    const path = pathOf(parts, from, to);
    if (!path) ctx.fail(`trace の道が無い（${fig.id}.${from} から ${fig.id}.${to} へ流れの向きにたどれない）`);
    const tok = token(opt, ctx), easeOf = e => (VERT.includes(e.fromSide) && VERT.includes(e.toSide) && !e.curve ? 'out' : 'inOut');
    ['out', 'inOut'].forEach(ease => {
      const ids = path.filter(e => easeOf(e) === ease).map(e => e.id);
      if (ids.length) ctx.fitPacket(parts, ids, tok, { ease });
    });
    const run = e => [{ do: 'packet', on: e.id, dur: 0.8, ease: easeOf(e), ...tok }, { do: 'grow', on: e.id, dur: 0.8, ease: easeOf(e) }, { do: 'set', on: e.id, to: 'active' }];
    // 通った丸（処理）は波紋だけ（✓ を付けない。丸の中の ✓ の分を取ると丸が大きくなり 3 段に入らない）。四角と保管所は ✓
    const pass = (id, at) => (id.startsWith('p.') ? [] : [{ do: 'set', on: id, to: 'done', at }]);
    const beats = [{ items: [{ do: 'ripple', on: from }].concat(pass(from, 0.3)), gap: 0.5 }];
    path.forEach((e, k) => {
      const last = k === path.length - 1;
      beats.push({ items: run(e), gap: 0.8 });
      beats.push({ items: [{ do: 'ripple', on: e.to }].concat(last ? [{ do: 'set', on: e.to, to: 'active', at: 0.2 }] : pass(e.to, 0.2)), gap: 0.35 });
    });
    return beats;
  }

  global.EP.figures.register('dfd', { keys: ['level', 'processes', 'externals', 'stores', 'storeShape', 'flows'], traceKeys: ['from', 'to', 'text', 'icon'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
