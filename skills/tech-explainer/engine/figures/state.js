/* 図の型 state（状態遷移図）。開始の黒丸（start。平らな塗りつぶしの小さな丸）→ 状態を左から右へ 1 列。元の tech（slidegen）の 39.png の表し方:
 * 行って戻る 2 本は上下の弧（行きは上の辺どうしを上へ、帰りは下の辺どうしを下へふくらむ）、先へ飛ぶ線は上の弧、戻る線は下の弧、
 * 往復の無い右隣への線はまっすぐ。線の札は線の横の字（線を切らない）。止まる状態は最初から warn の輪郭。状態の箱の角は 24px。
 * データ: states: [{ name: 'queued', sub: '待ち' }, { name: 'stopped', label: '止めた', stop: true, pos: 'bottom' }]（1〜6 個）
 *           name は状態の名前（点・空白・+ を含まない。label を省くと箱の字も name）。stop: true は止まる状態（最初から warn の輪郭。trace で着くと problem）
 *           pos: 'bottom' は、すぐ前の状態の真下（下の段）に置く。下の段の状態は、真上の状態とは縦の線、ほかの列の上の段の状態とは
 *           斜めのまっすぐな線でつなぐ（間の箱を横切るならエラー。下の段どうしは場面の edges に via を書いて足す）
 *         transitions: [{ from: 'queued', to: 'running', label: '取る', dotted: true }]（任意。10 本まで。自分へ戻る線は描けない。dotted で点線）
 *         start: 'queued' か { to: 'queued', label: '受付' }（任意。左端の状態だけ。開始の黒丸〈UML〉と矢印を左に足す。label は丸の上の字）
 * 名前: 箱 <name>・start（開始の丸）・start.label（丸の上の字。label を書いたときだけ）／線 <from>-<to>（開始の線は start-<to>。
 *       name に - があって、線の名前がほかの線・状態の名前と同じになるときはエラー）
 * 札の側: 右隣・上の弧は上（above）、下の弧は下（below）、縦の線は右（下りと上りの 2 本あれば、下りは左・上りは右）、斜めの線は外側の横（left・right）
 * 決まった動き: reveal＝開始の丸と札 → 矢印が伸びて状態が左から順に出る（下の段は真上の次）→ 帰りの弧・戻る線・斜めの線は最後に伸びる
 *               trace＝from（省くと開始の丸か左端）から to（省くと右端の状態）へ、線をたどって札が進む（いちばん短い道。弧・斜めの線も通る）。
 *                     通った線は active（札と一緒に光って伸び、光ったまま残る）、通った状態は done（✓）、着いた状態は active。
 *                     stop の状態は、通っても着いても problem（✓ を付けない。warn の輪郭は残る）。text・icon で札の字・アイコン（既定はアイコン arrow）
 *                     同じ状態を 2 回通る道（行って戻る）は、trace を 2 回に分ける。札が線に収まらないときはエラーにする。
 *                     縦・斜めの線の横の札（線から 26px）には字の札が重なるので、札のある縦・斜めの線を通る trace はアイコンだけにする
 */
(function (global) {
  'use strict';
  const SIZE = { state: 30, sub: 24, start: 24 };             // 字の大きさ px（sub は engine の既定。start は開始の丸の上の字）
  const LATIN = 0.12;                                         // 英数字は見積もり（半角 0.5 字）より広い。1 字ごとに字の大きさのこの割合を幅に足す
  const COL_W = { min: 180, max: 340 };                       // 状態の箱の幅の下限と、余りを箱に分けるときの上限
  const GAP_X = { min: 120, max: 300 };                       // 状態と状態のあいだ（矢印・札・packet を通す）
  const BOX_H = 100;                                          // 状態の箱の高さの下限
  const RADIUS = 24;                                          // 状態の箱の角の丸み（元の 39.png の丸い角。構成図の 16px より丸く、状態の箱と読める）
  const DOT = 32;                                             // 開始の丸の直径（小さな塗りつぶしの丸。UML の開始の黒丸。白い太い輪は BPMN の「終わり」なので使わない）
  const START_GAP = 96;                                       // 開始の丸と左端の状態のあいだの下限
  const START_LABEL = { gap: 12, h: 30 };                     // 開始の丸の上の字: 丸とのあいだ・字の行の高さ（24px の字）
  // 弧: end＝弧の端と、相手の側の箱の角とのへだたり（外の段ほど step ずつ箱の真ん中へ寄せて入れ子にする）。first＝いちばん内の弧のふくらみ。
  // margin＝内の弧・札との縦のすき間。minT＝ふくらみの見積もりで、弧の端の近く（t(1−t) が小さい所）の障害を見る下限
  const ARC = { end: 40, step: 44, first: 48, margin: 10, minT: 0.03 };
  const V_SHIFT = 30;                                         // 下の段と行き来する 2 本の縦の線を、左右にずらす量（packet 44px が隣の線にかからない）
  // 斜めの線の札: 傾き（横/縦）が steep 以下なら外側の横（left・right）、寝ていれば下（below）。下の札は、札の上の角が線から margin 離れる傾きから使う。
  // そのあいだの傾きはどちらの札も線にかかるので、上の段と下の段のあいだを広げて steep まで立てる
  const DIAG = { steep: 1.5, margin: 4 };
  const PACKET_DUR = 0.9;                                     // trace の札が 1 本の線を進む秒
  const MAX = { states: 6, trans: 10 };
  const KEYS = { state: ['name', 'label', 'sub', 'stop', 'pos'], trans: ['from', 'to', 'label', 'dotted'], start: ['to', 'label'] };
  const NAME = /^[^\s.+]+$/;
  // 線の横の札（engine/lib.js の SIDE_LABEL: 字 24px・縁取りの分 8px・高さ 32px・線から 26px）
  const SIDE = global.EP.lib.SIDE_LABEL;
  // trace の札（.pkt: 字 24px・余白と縁 36px・アイコン 32px・高さ 44px）。check は動きの 1/3・2/3 を撮る（inOut の進みは線の端から 14.8%）。
  // 線の端は箱から 10px（end）、矢印の分 14px 短い
  const PACKET = { at: 0.148, h: 44, icon: 44, size: 24, pad: 36, iconW: 32, end: 10, arrow: 14, margin: 4 };
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const sum = a => a.reduce((x, y) => x + y, 0);

  // ---------------------------------------------------------------- データの検証
  function unknown(obj, keys, where, ctx) {
    Object.keys(obj).forEach(k => { if (!keys.includes(k)) ctx.fail(`${where} の知らない項目「${k}」（${keys.join('・')}）`); });
  }
  function readState(s, i, seen, ctx) {
    const where = `states[${i}]`;
    if (!isObj(s) || typeof s.name !== 'string' || !NAME.test(s.name)) ctx.fail(`${where} に name（状態の名前。点・空白・+ を含まない文字。例 'queued'）が要る（「${isObj(s) ? s.name : s}」）`);
    unknown(s, KEYS.state, where, ctx);
    if (s.name === 'start') ctx.fail(`${where}: name「start」は使えない（開始の丸の名前）`);
    if (seen.has(s.name)) ctx.fail(`name「${s.name}」が重なる（状態の名前は図の中で 1 つずつ）`);
    if (s.pos != null && s.pos !== 'bottom') ctx.fail(`${where}.pos は 'bottom'（下の段）だけ（「${s.pos}」）`);
    if (s.label != null && (typeof s.label !== 'string' || !s.label)) ctx.fail(`${where}.label（箱の字）は文字`);
    if (s.sub != null && typeof s.sub !== 'string') ctx.fail(`${where}.sub（箱の小さい字）は文字（「${s.sub}」）`);
    return { name: s.name, label: s.label || s.name, sub: s.sub, stop: s.stop === true, bottom: s.pos === 'bottom' };
  }
  // 上の段は左から 0, 1, 2…の列。下の段は、すぐ前の上の段の状態と同じ列（1 列に 1 つ）
  function readStates(list, ctx) {
    const seen = new Set(), under = new Set();
    let col = -1;
    return list.map((s, i) => {
      const st = readState(s, i, seen, ctx);
      seen.add(st.name);
      if (!st.bottom) { col += 1; return { ...st, col }; }
      if (col < 0) ctx.fail(`states[${i}]: 下の段（pos: 'bottom'）の状態は、すぐ前に上の段の状態が要る（その真下に置く）`);
      if (under.has(col)) ctx.fail(`states[${i}]: 1 つの状態の下の段には 1 つだけ置ける（${st.name}）`);
      under.add(col);
      return { ...st, col };
    });
  }
  function findState(states, v, where, ctx) {
    const s = typeof v === 'string' ? ctx.local(v) : v;
    const hit = states.find(x => x.name === s);
    if (!hit) ctx.fail(`${where}: 「${v}」という状態は無い（${states.map(x => x.name).join('・')}）`);
    return hit;
  }
  function readStart(v, states, ctx) {
    if (v == null) return null;
    if (isObj(v)) unknown(v, KEYS.start, 'start', ctx);
    const to = typeof v === 'string' ? v : isObj(v) ? v.to : undefined;
    const st = findState(states, to, 'start の to', ctx);
    const left = states.find(s => !s.bottom);
    if (st !== left) ctx.fail(`start の to は左端の状態（${left.name}）。開始の丸は左端に置くので、始まりの状態を states の先頭に書く（「${to}」）`);
    const label = isObj(v) ? v.label : undefined;
    if (label != null && (typeof label !== 'string' || !label)) ctx.fail(`start.label（開始の丸の上の字）は文字（「${label}」）`);
    return { state: st, label: label || null };
  }
  // 線の種類: next（往復の無い右隣へ。まっすぐ）・over（右へ。上の弧）・under（左へ。下の弧）・down・up（真下の状態と行き来）・diag（下の段と、ほかの列の上の段）
  function kindOf(a, b, hasReverse) {
    if (!a.bottom && !b.bottom) return b.col === a.col + 1 && !hasReverse ? 'next' : b.col > a.col ? 'over' : 'under';
    return a.col === b.col ? (a.bottom ? 'up' : 'down') : 'diag';
  }
  function readTransition(t, i, states, seen, ctx) {
    const where = `transitions[${i}]`;
    if (!isObj(t)) ctx.fail(`${where} は { from, to, label } と書く`);
    unknown(t, KEYS.trans, where, ctx);
    const a = findState(states, t.from, where, ctx), b = findState(states, t.to, where, ctx);
    if (a === b) ctx.fail(`${where}: from と to が同じ（${a.name}。自分へ戻る線は描けない。場面の edges に via を書いて足す）`);
    const id = `${a.name}-${b.name}`, pair = `${a.name}\n${b.name}`; // 重なりは from・to の組で見る（名前の - で別の組が同じ id になるのは checkNames）
    if (seen.has(pair)) ctx.fail(`${where}: ${a.name} から ${b.name} への線が重なる`);
    seen.add(pair);
    if (t.label != null && typeof t.label !== 'string') ctx.fail(`${where}.label（線の札）は文字`);
    if (t.dotted != null && typeof t.dotted !== 'boolean') ctx.fail(`${where}.dotted（点線）は true か false（「${t.dotted}」）`);
    if (a.bottom && b.bottom) ctx.fail(`${where}: 下の段どうし（${a.name} と ${b.name}）はつながない（場面の edges に via を書いて足す）`);
    return { id, a, b, label: t.label || null, dotted: t.dotted === true, where };
  }
  function read(fig, ctx) {
    if (!Array.isArray(fig.states) || !fig.states.length) ctx.fail(`states（状態の配列。1〜${MAX.states} 個）が要る`);
    ctx.limit('states', fig.states, MAX.states);
    const states = readStates(fig.states, ctx);
    const start = readStart(fig.start, states, ctx);
    if (fig.transitions != null && !Array.isArray(fig.transitions)) ctx.fail('transitions は線の配列（[{ from, to, label }]）');
    const list = fig.transitions || [];
    if (list.length > MAX.trans) ctx.fail(`transitions は ${MAX.trans} 本まで（${list.length} 本ある）`);
    const seen = new Set();
    const raw = list.map((t, i) => readTransition(t, i, states, seen, ctx));
    // 往復（a→b と b→a）は、行きを上の弧・帰りを下の弧にする（右隣でもまっすぐにしない）
    const trans = raw.map(t => ({ ...t, kind: kindOf(t.a, t.b, seen.has(`${t.b.name}\n${t.a.name}`)) }));
    const d = { states, main: states.filter(s => !s.bottom), start: start && start.state, startLabel: start && start.label, trans };
    checkNames(d, ctx);
    return d;
  }
  // 線の名前（<from>-<to>）が、ほかの線・状態の名前と同じにならないか（name に - があると a→b-c と a-b→c が同じ「a-b-c」になる）
  function checkNames(d, ctx) {
    const owner = new Map(d.states.map(s => [s.name, `状態 ${s.name}`]));
    if (d.start) owner.set('start', '開始の丸');
    const lines = (d.start ? [{ id: `start-${d.start.name}`, where: 'start', what: `開始の線（start → ${d.start.name}）` }] : [])
      .concat(d.trans.map((t, i) => ({ id: t.id, where: `transitions[${i}]`, what: `${t.a.name} から ${t.b.name} への線` })));
    lines.forEach(l => {
      if (owner.has(l.id)) ctx.fail(`${l.where}: ${l.what}の名前「${l.id}」が、${owner.get(l.id)}の名前と同じになる（線の名前は <from>-<to>。状態の名前に - を使わない）`);
      owner.set(l.id, l.what);
    });
  }

  // ---------------------------------------------------------------- 大きさの見積もり（札と packet）
  const latin = (s, size) => (String(s || '').match(/[\x21-\x7e]/g) || []).length * LATIN * size;
  // 横の札の幅（英字の分を足して少し広めに見る。札どうし・札と箱のすき間の見積もりに使う）
  const sideW = (s, ctx) => (s ? Math.ceil(ctx.units(s) * SIDE.size + SIDE.pad + latin(s, SIDE.size)) : 0);
  const packetW = (tok, ctx) => (tok.text ? ctx.units(tok.text) * PACKET.size + PACKET.pad + (tok.icon ? PACKET.iconW : 0) : PACKET.icon);
  // まっすぐな線（矢印の分を引いた長さ）に要る下限: 動きの 1/3・2/3 で packet が端の箱から離れる（横の札は線から 26px なので packet は重ならない）
  const lineNeed = half => Math.ceil((half + PACKET.margin - PACKET.end) / PACKET.at);
  const ends = 2 * PACKET.end + PACKET.arrow; // 線の端で短くなる分: 両端の箱から 10px ずつ・先の矢印の三角の分 14px

  // ---------------------------------------------------------------- 弧の段
  // 重なる区間（端の列を共有するだけなら重ならない）は別の段へ。短い線ほど内（箱の近く）
  function assignLanes(arcs) {
    const lanes = [], lane = Object.create(null); // 線の名前で引く辞書（元〈prototype〉を持たない）
    arcs.slice().sort((p, q) => (p.hi - p.lo) - (q.hi - q.lo) || p.lo - q.lo).forEach(l => {
      let k = 0;
      while (lanes[k] && lanes[k].some(([lo, hi]) => Math.max(lo, l.lo) < Math.min(hi, l.hi))) k += 1;
      lanes[k] = (lanes[k] || []).concat([[l.lo, l.hi]]);
      lane[l.id] = k;
    });
    return { lane, count: lanes.length };
  }
  function lanesOf(d) {
    const span = t => ({ id: t.id, lo: Math.min(t.a.col, t.b.col), hi: Math.max(t.a.col, t.b.col) });
    return { over: assignLanes(d.trans.filter(t => t.kind === 'over').map(span)), under: assignLanes(d.trans.filter(t => t.kind === 'under').map(span)) };
  }
  // 下の段と行き来する縦の線: 両向きあれば左右にずらす（下りは左、上りは右）
  function vShift(col, d) {
    return d.trans.filter(t => (t.kind === 'down' || t.kind === 'up') && t.a.col === col).length > 1 ? V_SHIFT : 0;
  }
  const arcOff = k => ARC.end + k * ARC.step;

  // ---------------------------------------------------------------- 並べ方（横）
  const spec = s => ({ label: s.label, sub: s.sub, size: SIZE.state });
  // 箱に要る幅: 字の見積もり＋英数字の分（状態の名前は queued・running のような英字が多い）
  const boxW = (s, ctx) => Math.ceil(ctx.need(spec(s)).w + Math.max(latin(s.label, SIZE.state), latin(s.sub, SIZE.sub)));
  // あいだを goals まで広げる（budget が足りなければ、足りない分の割合で分ける）。新しいあいだと、残りの幅を返す
  function widen(gaps, goals, budget) {
    const lack = gaps.map((g, i) => Math.max(0, goals[i] - g)), total = sum(lack);
    const k = total > 0 ? Math.min(1, budget / total) : 0;
    const out = gaps.map((g, i) => Math.floor(g + lack[i] * k));
    return { gaps: out, left: budget - (sum(out) - sum(gaps)) };
  }
  // 列 c の幅: 字（上と下の段）と、この列に着く弧の端（外の段ほど真ん中へ寄る）・縦の線のずれが、箱の上下の辺の半分に収まる分
  function colWidth(m, d, L, ctx) {
    const b = d.states.find(s => s.bottom && s.col === m.col);
    const text = Math.max(COL_W.min, boxW(m, ctx), b ? boxW(b, ctx) : 0);
    const arcs = d.trans.filter(t => (t.kind === 'over' || t.kind === 'under') && (t.a.col === m.col || t.b.col === m.col));
    if (!arcs.length) return text;
    const off = Math.max(...arcs.map(t => arcOff((t.kind === 'over' ? L.over : L.under).lane[t.id])));
    return Math.max(text, 2 * (vShift(m.col, d) + off + 16));
  }
  // 列のあいだ g（列 g と g+1）: must＝右隣への線の札（線の上の横の字）が両側の箱（厚みを含む）から 8px（札は矢印の分 7px 左の箱へ寄る）。
  // want＝アイコンの packet が端の箱に重ならない
  function gapNeed(g, d, ctx) {
    const next = d.trans.find(t => t.kind === 'next' && t.a.col === g), lw = sideW(next && next.label, ctx);
    const must = Math.max(GAP_X.min, lw ? lw + 2 * (ctx.depth + ctx.margin.badge + PACKET.arrow / 2) + 2 : 0);
    return { must, want: Math.max(must, lineNeed(PACKET.icon / 2) + ends) };
  }
  // 開始の丸の上の字の幅と、丸から左右にはみ出す分
  const startLabelW = d => (d.startLabel ? Math.ceil(global.EP.lib.textUnits(d.startLabel) * SIZE.start + latin(d.startLabel, SIZE.start)) : 0);
  const startOver = d => Math.max(0, Math.ceil((startLabelW(d) - DOT) / 2));
  // 横: [開始の丸（上の字のはみ出しを含む）・あいだ] 列 0・あいだ・列 1 … を、あいだ（must → want → 上限）・箱（上限まで）の順に広げ、
  // 残りは左右に空けて真ん中へ。開始の丸と左端の状態のあいだは、上の字の右のはみ出しが状態の箱から 24px 空く分も取る
  function columns(d, L, ctx) {
    const A = ctx.area, n = d.main.length, over = startOver(d);
    const w0 = d.main.map(m => colWidth(m, d, L, ctx));
    const need = d.main.slice(1).map((_, g) => gapNeed(g, d, ctx));
    const s0 = Math.max(START_GAP, over + ctx.gap);
    const st = d.start ? [{ must: s0, want: Math.max(s0, lineNeed(PACKET.icon / 2) + ends) }] : [];
    const all = st.concat(need), dot = d.start ? DOT + over : 0;
    const must = all.map(g => g.must), free = A.w - ctx.depth - dot - sum(w0) - sum(must);
    if (free < 0) ctx.fail(`置き場所に入らない（幅。字と線の札から見積もって約 ${Math.ceil(dot + sum(w0) + sum(must) + ctx.depth)}px 要る / area の幅 ${A.w}px）`);
    const s1 = widen(must, all.map(g => g.want), free);
    const s2 = widen(s1.gaps, s1.gaps.map((g, i) => (i < st.length ? g : Math.max(g, GAP_X.max))), s1.left);
    const w = w0.map(x => Math.floor(Math.min(Math.max(x, COL_W.max), x + s2.left / n)));
    const gaps = s2.gaps.slice(st.length), sg = st.length ? s2.gaps[0] : 0;
    const x0 = A.x + Math.floor((A.w - ctx.depth - dot - sg - sum(w) - sum(gaps)) / 2) + dot + sg;
    return { w, x: w.map((_, i) => x0 + sum(w.slice(0, i)) + sum(gaps.slice(0, i))), dotX: x0 - sg - DOT };
  }

  // ---------------------------------------------------------------- 弧のふくらみ
  // 弧の弦（両端の x）。上の弧（左→右）は出る箱の右寄り → 入る箱の左寄り、下の弧（右→左）は出る箱の左寄り → 入る箱の右寄り
  function arcChord(t, k, C) {
    const off = arcOff(k), ax = C.x[t.a.col], aw = C.w[t.a.col], bx = C.x[t.b.col], bw = C.w[t.b.col];
    return t.kind === 'over' ? { x0: ax + aw - off, x1: bx + off } : { x0: ax + off, x1: bx + bw - off };
  }
  // 弦が横の 2 次ベジェは、弦の上の x の割合 t で弦からの高さが 4·c·t(1−t)。障害（{ x, h }: x と弦からの高さ）の上を margin 空けて通る、
  // いちばん小さいふくらみ（ARC.first より小さくしない）
  function curveOver(lo, hi, obstacles) {
    const need = obstacles.filter(p => p.x > lo && p.x < hi).map(p => {
      const t = (p.x - lo) / (hi - lo);
      return (p.h + ARC.margin) / (4 * Math.max(t * (1 - t), ARC.minT));
    });
    return Math.ceil(Math.max(ARC.first, ...need));
  }
  // 置いた弧と札を、次の（外の）弧の障害の点にする（弧は 24 区間・札は上の辺を 8px ごと）
  function obstaclesOf(lo, hi, c, labelW) {
    const pts = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return { x: lo + (hi - lo) * t, h: 4 * c * t * (1 - t) }; });
    if (!labelW) return pts;
    const mid = (lo + hi) / 2, top = c + SIDE.off + SIDE.h, n = Math.ceil(labelW / 8);
    return pts.concat(Array.from({ length: n + 1 }, (_, i) => ({ x: mid - labelW / 2 + labelW * i / n, h: top })));
  }
  // 上と下の弧のふくらみ（内の段から順に決める）と、弧と札が箱の辺から出る高さ（弦は辺から 10px）。base は最初からある障害（右隣の線の札）
  function arcCurves(d, L, C, ctx, base) {
    const curve = Object.create(null), reach = { over: 0, under: 0 };
    ['over', 'under'].forEach(side => {
      const lanes = (side === 'over' ? L.over : L.under).lane;
      let obs = side === 'over' ? base : [];
      d.trans.filter(t => t.kind === side).sort((p, q) => lanes[p.id] - lanes[q.id]).forEach(t => {
        const ch = arcChord(t, lanes[t.id], C), lo = Math.min(ch.x0, ch.x1), hi = Math.max(ch.x0, ch.x1), lw = sideW(t.label, ctx);
        const c = curveOver(lo, hi, obs);
        curve[t.id] = { c, chord: ch, lw };
        obs = obs.concat(obstaclesOf(lo, hi, c, lw));
        reach[side] = Math.max(reach[side], PACKET.end + c + (lw ? SIDE.off + SIDE.h : 2));
      });
    });
    return { curve, reach };
  }

  // ---------------------------------------------------------------- 並べ方（縦）
  // 斜めの線の両端（下の段の箱の相手の側の辺の真ん中 → 上の段の箱の下の辺の真ん中）の横のへだたり
  function diagDx(t, C) {
    const low = t.a.bottom ? t.a : t.b, up = t.a.bottom ? t.b : t.a, left = up.col < low.col;
    const sx = left ? C.x[low.col] - PACKET.end : C.x[low.col] + C.w[low.col] + PACKET.end;
    return Math.abs(sx - (C.x[up.col] + C.w[up.col] / 2));
  }
  // 斜めの線の縦のへだたり（上の段の箱の下の辺から 10px → 下の段の箱の縦の真ん中）と、札の置き場所（傾きで決める）
  const diagDy = (band, H) => band + H / 2 - PACKET.end;
  const belowFrom = (t, ctx) => (sideW(t.label, ctx) / 2 + DIAG.margin) / SIDE.off;
  function diagPos(t, slope, ctx) {
    const low = t.a.bottom ? t.a : t.b, up = t.a.bottom ? t.b : t.a;
    if (slope > DIAG.steep) return 'below';
    return up.col < low.col ? 'left' : 'right';
  }
  // 横の区間 [x0, x1] で、下の弧と札がいちばん下へ出る深さ（上の段の箱の下の辺から。弦は辺から 10px）。その区間に下の弧が無ければ 0
  function underDepth(arcs, d, x0, x1) {
    return Math.max(0, ...d.trans.filter(t => t.kind === 'under').map(t => {
      const { c, chord, lw } = arcs.curve[t.id], lo = Math.min(chord.x0, chord.x1), hi = Math.max(chord.x0, chord.x1), mid = (lo + hi) / 2;
      const a = Math.max(lo, x0), b = Math.min(hi, x1);
      const tt = x => (x - lo) / (hi - lo), h = x => 4 * c * tt(x) * (1 - tt(x));
      const arc = a < b ? PACKET.end + (a <= mid && b >= mid ? c : Math.max(h(a), h(b))) : 0;
      const label = lw && mid + lw / 2 > x0 && mid - lw / 2 < x1 ? PACKET.end + c + SIDE.off + SIDE.h : 0;
      return Math.max(arc, label);
    }));
  }
  // 縦の線の札の横の区間（線は箱の真ん中から shift。札は線から 26px の外側）
  function vLabelSpan(t, d, C, ctx) {
    const S = vShift(t.a.col, d) * (t.kind === 'down' ? -1 : 1), x = C.x[t.a.col] + C.w[t.a.col] / 2 + S, w = sideW(t.label, ctx);
    return S < 0 ? [x - SIDE.off - w, x - SIDE.off] : [x + SIDE.off, x + SIDE.off + w];
  }
  // 上の段と下の段のあいだ: 下の弧と札（その下に下の段の箱）・縦の線の札（あいだの真ん中。上に下の弧の札があれば、その下）・縦の線の packet。
  // 斜めの線は、横の札も下の札も線にかかる傾きなら立てる
  function bandOf(d, A, C, H, ctx) {
    const hasBottom = d.states.some(s => s.bottom);
    if (!hasBottom) return { band: Math.max(ctx.depth, A.reach.under ? A.reach.under + 2 : 0), hasBottom };
    const v = d.trans.filter(t => t.kind === 'down' || t.kind === 'up');
    const boxes = d.states.filter(s => s.bottom).map(s => underDepth(A, d, C.x[s.col], C.x[s.col] + C.w[s.col] + ctx.depth));
    const labels = v.filter(t => t.label).map(t => underDepth(A, d, ...vLabelSpan(t, d, C, ctx)));
    const band0 = Math.max(ctx.depth + ctx.gap,
      ...boxes.map(u => (u ? u + ctx.margin.badge + 2 : 0)),                                             // 下の弧と札が下の段の箱から 8px
      ...labels.map(u => (u ? 2 * (u + ctx.margin.badge + SIDE.h / 2 + PACKET.arrow / 2) + 2 : 0)),      // 縦の線の札（矢印の分ずれる）は下の弧と札より下
      v.length ? lineNeed(PACKET.h / 2) + ends + ctx.depth : 0);                                        // 縦の線を packet が通れる
    const stand = d.trans.filter(t => t.kind === 'diag' && t.label).map(t => {
      const dx = diagDx(t, C), slope = dx / diagDy(band0, H);
      return slope > DIAG.steep && slope < belowFrom(t, ctx) ? dx / DIAG.steep - H / 2 + PACKET.end : 0;
    });
    return { band: Math.ceil(Math.max(band0, ...stand)), hasBottom };
  }
  // 右隣の線の札（線の上の横の字）は、箱の真ん中の高さから 26＋28px 上に出る（上の弧の障害・上の余白）
  function nextLabels(d, C, H, ctx) {
    return d.trans.filter(t => t.kind === 'next' && t.label).flatMap(t => {
      const mid = (C.x[t.a.col] + C.w[t.a.col] + C.x[t.b.col]) / 2, w = sideW(t.label, ctx), top = SIDE.off + SIDE.h - H / 2 - PACKET.end;
      return [-0.5, -0.25, 0, 0.25, 0.5].map(k => ({ x: mid + w * k, h: top }));
    });
  }
  // 上から: 上の弧と札（と開始の丸の上の字・右隣の線の札）・上の段・あいだ（下の弧・縦の線・斜めの線）・下の段。全体を area の縦の真ん中へ
  function rowsY(d, L, C, ctx) {
    const Ar = ctx.area;
    const H = Math.max(BOX_H, ...d.states.map(s => ctx.need(spec(s)).h));
    const base = nextLabels(d, C, H, ctx), arcs = arcCurves(d, L, C, ctx, base);
    const startTop = d.startLabel ? DOT / 2 + START_LABEL.gap + START_LABEL.h - H / 2 : 0;
    const over = Math.ceil(Math.max(0, arcs.reach.over, startTop, ...base.map(p => p.h + PACKET.end + 2)));
    const B = bandOf(d, arcs, C, H, ctx);
    const total = Math.ceil(over + H + B.band + (B.hasBottom ? H + ctx.depth : 0));
    if (total > Ar.h) ctx.fail(`置き場所に入らない（高さ。上の段・下の段と弧〈上 ${L.over.count} 段・下 ${L.under.count} 段〉に約 ${total}px 要る / area の高さ ${Ar.h}px）`);
    const mainY = Ar.y + Math.floor((Ar.h - total) / 2 + over);
    return { H, mainY, bottomY: mainY + H + B.band, band: B.band, curve: arcs.curve };
  }

  // ---------------------------------------------------------------- 箱と線
  function stateBox(s, C, R) {
    return { id: s.name, kind: 'box', x: C.x[s.col], y: s.bottom ? R.bottomY : R.mainY, w: C.w[s.col], h: R.H, label: s.label, sub: s.sub, size: SIZE.state,
      radius: RADIUS, ...(s.stop ? { tone: 'warn' } : {}) };
  }
  // 弧: 弦の端を箱の辺の真ん中からのずれ（shift）にする。ふくらみは正（進む向きの左: 左→右は上、右→左は下）
  function arcEdge(t, base, R, C) {
    const { c, chord } = R.curve[t.id], over = t.kind === 'over';
    const cx = col => C.x[col] + C.w[col] / 2;
    return { ...base, fromSide: over ? 't' : 'b', toSide: over ? 't' : 'b', fromShift: Math.round(chord.x0 - cx(t.a.col)), toShift: Math.round(chord.x1 - cx(t.b.col)),
      curve: c, ...(t.label ? { labelPos: over ? 'above' : 'below' } : {}) };
  }
  // 斜めの線: 下の段の箱は相手の側の辺の真ん中、上の段の箱は下の辺の真ん中（札は線の外側。立った線は横、寝た線は下）
  function diagEdge(t, base, C, R, ctx) {
    const low = t.a.bottom ? t.a : t.b, up = t.a.bottom ? t.b : t.a, side = up.col < low.col ? 'l' : 'r';
    const sides = t.a.bottom ? { fromSide: side, toSide: 'b' } : { fromSide: 'b', toSide: side };
    return { ...base, ...sides, ...(t.label ? { labelPos: diagPos(t, diagDx(t, C) / diagDy(R.band, R.H), ctx) } : {}) };
  }
  function transEdge(t, d, R, C, ctx) {
    const base = { id: t.id, from: t.a.name, to: t.b.name, ...(t.label ? { label: t.label } : {}), ...(t.dotted ? { dotted: true } : {}) };
    if (t.kind === 'next') return { ...base, fromSide: 'r', toSide: 'l', ...(t.label ? { labelPos: 'above' } : {}) };
    if (t.kind === 'over' || t.kind === 'under') return arcEdge(t, base, R, C);
    if (t.kind === 'diag') return diagEdge(t, base, C, R, ctx);
    const S = vShift(t.a.col, d) * (t.kind === 'down' ? -1 : 1), down = t.kind === 'down';
    // 2 本並ぶときは、札を外側へ（下りは左・上りは右）。1 本なら右
    const pos = S < 0 ? 'left' : 'right';
    return { ...base, fromSide: down ? 'b' : 't', toSide: down ? 't' : 'b', ...(S ? { fromShift: S, toShift: S } : {}), ...(t.label ? { labelPos: pos } : {}) };
  }
  // 斜めの線が、両端のほかの箱（厚みを含む）を横切らないか（線の上を 4px ごとに見る）
  function checkDiag(t, edge, nodes, ctx) {
    const by = Object.create(null);
    nodes.forEach(n => { by[n.id] = n; });
    const pts = global.EP.lib.edgeGeometry(edge, by).pts, a = pts[0], b = pts[pts.length - 1];
    const k = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4);
    nodes.filter(n => n.id !== t.a.name && n.id !== t.b.name).forEach(n => {
      const r = { x: n.x, y: n.y, w: n.w + ctx.depth, h: n.h + ctx.depth };
      for (let j = 0; j <= k; j++) {
        const x = a.x + (b.x - a.x) * j / k, y = a.y + (b.y - a.y) * j / k;
        if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) ctx.fail(`${t.where}: ${t.a.name} から ${t.b.name} への斜めの線が ${n.id} を横切る（下の段の状態の場所を変えるか、場面の edges に via を書いて足す）`);
      }
    });
  }
  function startParts(d, C, R) {
    const dot = { id: 'start', kind: 'box', shape: 'circle', solid: true, x: C.dotX, y: Math.round(R.mainY + R.H / 2 - DOT / 2), w: DOT, h: DOT };
    const nodes = [dot];
    if (d.startLabel) {
      const w = startLabelW(d);
      nodes.push({ id: 'start.label', kind: 'text', x: Math.round(dot.x + DOT / 2 - w / 2), y: dot.y - START_LABEL.gap - START_LABEL.h, w, h: START_LABEL.h,
        label: d.startLabel, size: SIZE.start, weight: 800, align: 'center' });
    }
    return { nodes, edge: { id: `start-${d.start.name}`, from: 'start', to: d.start.name, fromSide: 'r', toSide: 'l' } };
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx), L = lanesOf(d);
    const C = columns(d, L, ctx), R = rowsY(d, L, C, ctx);
    const boxes = d.states.map(s => stateBox(s, C, R)), edges = d.trans.map(t => transEdge(t, d, R, C, ctx));
    const st = d.start ? startParts(d, C, R) : null;
    const nodes = (st ? st.nodes : []).concat(boxes);
    d.trans.forEach((t, i) => { if (t.kind === 'diag') checkDiag(t, edges[i], nodes, ctx); });
    return { nodes, edges: (st ? [st.edge] : []).concat(edges) };
  }

  // ---------------------------------------------------------------- 決まった動き
  const linksOf = d => (d.start ? [{ id: `start-${d.start.name}`, from: 'start', to: d.start.name, kind: 'next', label: null }] : [])
    .concat(d.trans.map(t => ({ id: t.id, from: t.a.name, to: t.b.name, kind: t.kind, label: t.label })));
  // 開始の丸と札 → 入る線が伸びて状態が左から順に出る（下の段は真上の次）→ 残りの線（帰りの弧・戻る線・斜めの線・下から上がる線）
  function reveal(fig, parts, opt, ctx) {
    const d = read(fig, ctx), links = linksOf(d), shown = new Set(), grown = new Set(), beats = [];
    if (d.start) {
      beats.push({ items: [{ do: 'pop', on: 'start' }].concat(d.startLabel ? [{ do: 'pop', on: 'start.label' }] : []), gap: 0.4 });
      shown.add('start');
    }
    d.main.flatMap(m => [m].concat(d.states.filter(s => s.bottom && s.col === m.col))).forEach(s => {
      const into = links.filter(l => l.to === s.name && shown.has(l.from));
      into.forEach(l => grown.add(l.id));
      const t0 = into.length ? 0.35 : 0;
      beats.push({ items: into.map(l => ({ do: 'grow', on: l.id, dur: 0.5 })).concat([{ do: 'pop', on: s.name, at: t0 }]), gap: t0 + 0.3 });
      shown.add(s.name);
    });
    const rest = links.filter(l => !grown.has(l.id));
    if (rest.length) beats.push({ items: rest.map((l, i) => ({ do: 'grow', on: l.id, dur: 0.6, at: i * 0.2 })) });
    return beats;
  }
  // いちばん短い道（線の向きにたどる。同じ長さなら transitions に書いた順）。prev は状態の名前で引くので Map
  // （普通の {} だと、名前が toString・constructor の状態を、元〈prototype〉の値で「もう通った」と取り違える）
  function shortest(links, from, to) {
    const prev = new Map([[from, null]]), queue = [from];
    while (queue.length) {
      const cur = queue.shift();
      if (cur === to) break;
      links.filter(l => l.from === cur && !prev.has(l.to)).forEach(l => { prev.set(l.to, l); queue.push(l.to); });
    }
    if (!prev.has(to)) return null;
    const path = [];
    for (let l = prev.get(to); l; l = prev.get(l.from)) path.unshift(l);
    return path;
  }
  // 札が線に収まるか: 端の箱に重ならない（check と同じ見方の ctx.fitPacket。edit・omit のあとの場所で見る）。
  // 縦・斜めの線の横の札（線から 26px）は、幅の半分が 26px を超える字の札が通ると重なるので止める
  function checkPackets(path, parts, tok, ctx) {
    const P = ctx.final || parts, pw = packetW(tok, ctx);
    path.forEach(l => {
      const e = P.edges.find(x => x.id === l.id);
      if (!e || !e.label || (e.labelPos !== 'left' && e.labelPos !== 'right')) return;
      if (pw / 2 > SIDE.off - PACKET.margin) ctx.fail(`trace の札「${tok.text}」（幅 約 ${Math.ceil(pw)}px）が、線 ${l.id} の横の札「${e.label}」に重なる（縦・斜めの線の札は線から ${SIDE.off}px）。この線を通る trace は text を省いてアイコンだけにする`);
    });
    ctx.fitPacket(parts, path.map(l => l.id), tok);
  }
  // trace の札（既定はアイコン arrow）。text・icon は空でない文字（数などを黙って札にしない）
  function token(opt, ctx) {
    ['text', 'icon'].forEach(k => { if (opt[k] != null && (typeof opt[k] !== 'string' || !opt[k])) ctx.fail(`trace の ${k}（札の${k === 'text' ? '字' : 'アイコンの名前'}）は文字（「${opt[k]}」）`); });
    return { tone: 'lime', ...(opt.text ? { text: opt.text } : {}), ...(opt.icon || !opt.text ? { icon: opt.icon || 'arrow' } : {}) };
  }
  function trace(fig, parts, opt, ctx) {
    const tok = token(opt, ctx), d = read(fig, ctx), links = linksOf(d);
    const pick = (v, where) => (d.start && ctx.local(String(v)) === 'start' ? 'start' : findState(d.states, v, where, ctx).name);
    const from = opt.from != null ? pick(opt.from, 'trace の from') : d.start ? 'start' : d.main[0].name;
    const to = opt.to != null ? pick(opt.to, 'trace の to') : d.main[d.main.length - 1].name;
    if (from === to) ctx.fail(`trace の from と to が同じ（${from}）`);
    const path = shortest(links, from, to);
    if (!path) ctx.fail(`trace: ${from} から ${to} へ、線の向きにたどれない（transitions の from・to を見る）`);
    checkPackets(path, parts, tok, ctx);
    const stop = new Set(d.states.filter(s => s.stop).map(s => s.name));
    const look = (name, last) => (stop.has(name) ? 'problem' : last ? 'active' : 'done'); // 止まった状態は通っても ✓ にしない
    const beats = [{ items: [{ do: 'ripple', on: from }].concat(from === 'start' ? [] : [{ do: 'set', on: from, to: look(from, false), at: 0.4 }]), gap: 0.5 }];
    path.forEach((l, i) => {
      // 札が進み、線は札と一緒に光って伸びる（active のまま残る）
      beats.push({ items: [{ do: 'packet', on: l.id, dur: PACKET_DUR, ...tok }, { do: 'grow', on: l.id, dur: PACKET_DUR }, { do: 'set', on: l.id, to: 'active' }], gap: PACKET_DUR });
      beats.push({ items: [{ do: 'ripple', on: l.to }, { do: 'set', on: l.to, to: look(l.to, i === path.length - 1), at: 0.2 }], gap: 0.35 });
    });
    return beats;
  }

  global.EP.figures.register('state', { keys: ['states', 'transitions', 'start'], traceKeys: ['from', 'to', 'text', 'icon'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
