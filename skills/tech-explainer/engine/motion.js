/* 解説動画エンジンの動き（engine/motion.js）。ステップの motion: [...] を「時刻の関数」にする。DOM には触らない。
 * plan(sc) が、ステップごとの始まりの姿（pose）と、そのステップの中の補間（tween）・出し方（pop）・一時の効果（ripple・packet）を作る。
 * evaluate(plan, k, e) が、ステップ k の始まりから e 秒の姿を返す。前のコマの結果を使わないので、任意の時刻へ飛べ、コマ送りで撮れる。
 * 動いた結果（場所・値・順番・伸び）は次のステップの始まりの姿に積み上がる（set の状態と同じ考え）。
 * build.mjs（検証と秒数）と engine.js（描画）の両方が使う。
 */
(function (global) {
  'use strict';
  const { clamp, lerp, easeBy, pt, decimalsOf } = global.EP.lib;
  const MOTIONS = ['move', 'pop', 'grow', 'count', 'reorder', 'ripple', 'type', 'packet'];
  const EASE_NAMES = ['inOut', 'out', 'in', 'back'];
  const DEFAULT_DUR = { move: 0.8, pop: 0.5, grow: 0.8, count: 0.8, reorder: 0.8, ripple: 1.0, packet: 1.0 };
  const DEFAULT_EASE = { pop: 'back', ripple: 'out' };
  const CPS = 16;              // type の既定の速さ（1 秒の字数）
  const RING_GAP = 0.25;       // ripple の輪と輪の間（秒）
  const GROWABLE = ['arrow', 'arc', 'bar', 'span']; // span: 帯（第 3 回）
  const KEYS = {
    common: ['do', 'on', 'at', 'dur', 'ease'],
    move: ['to', 'toId', 'dx', 'dy', 'scale', 'curve'],
    pop: ['out', 'lead'], // lead: 同じステップの delay が pop より遅くても、pop の時刻に出す（型の reveal が付ける）
    grow: ['to'],
    count: ['to'],
    reorder: ['order'],
    ripple: ['rings', 'size'],
    type: ['cps'],
    // size: 札の字の大きさ px（図の大きさ size で大きくした図の trace が付ける。lib.js の packetDims）。
    // labelFade: true で、線の丸札の手前で消えて札の先からまた出る（型の trace が付ける。自分で書いた packet は消えない）
    packet: ['text', 'icon', 'reverse', 'tone', 'size', 'labelFade'],
  };

  // type の字数（✓ ✕ ⏸ と {v} は 1 字。改行は数えない）
  const typeUnits = text => Array.from(String(text || '').replace(/\{v\}/g, '#')).filter(c => c !== '\n').length;

  // 既定を埋める（at 0・dur は種類ごと・ease は inOut。type の dur は字数 ÷ cps）。textOf(id) は type の対象の字。
  // 書いてない項目だけを埋め、書いてある値は（間違っていても）そのまま残す（build が元の値で検査できるように）
  function normalizeItems(items, textOf) {
    if (!Array.isArray(items)) return [];
    return items.map((raw, i) => {
      const m = raw && typeof raw === 'object' ? raw : {};
      const at = m.at === undefined ? 0 : m.at;
      let dur = m.dur === undefined ? DEFAULT_DUR[m.do] : m.dur;
      if (m.do === 'type' && m.dur === undefined) dur = Math.max(0.3, typeUnits(textOf(m.on)) / (m.cps || CPS));
      return { ...m, at, dur: dur === undefined ? 0.8 : dur, ease: m.ease || DEFAULT_EASE[m.do] || 'inOut', index: i };
    });
  }
  // そのステップの動きが全部終わる時刻（ripple は最後の輪が消えるまで）
  const itemEnd = m => m.at + m.dur + (m.do === 'ripple' ? RING_GAP * Math.max(0, (m.rings || 2) - 1) : 0);
  const motionEnd = items => Math.max(0, ...(items || []).map(itemEnd));

  function clonePose(P) {
    const o = {};
    Object.keys(P).forEach(id => { const v = P[id]; o[id] = v.tip ? { ...v, tip: { ...v.tip } } : { ...v }; });
    return o;
  }
  // a から b へ向かう線の上で、b から g だけ手前の点
  function shorten(a, b, g) {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (!(d > g)) return { ...a };
    return { x: b.x - (b.x - a.x) / d * g, y: b.y - (b.y - a.y) / d * g };
  }
  // 矢印の先は、起点のまわりの角度と長さで補間する（向きが振れるように動く）
  function polarLerp(o, a, b, p) {
    const ra = Math.hypot(a.x - o.x, a.y - o.y), rb = Math.hypot(b.x - o.x, b.y - o.y);
    const ta = Math.atan2(a.y - o.y, a.x - o.x);
    let dt = Math.atan2(b.y - o.y, b.x - o.x) - ta;
    while (dt > Math.PI) dt -= 2 * Math.PI;
    while (dt < -Math.PI) dt += 2 * Math.PI;
    const r = lerp(ra, rb, p), t = ta + dt * p;
    return { x: o.x + r * Math.cos(t), y: o.y + r * Math.sin(t) };
  }
  // 矢印が node を指すときに止める手前の長さ（toGap が無ければ、点の半径＋4px）
  const tipGap = (arrow, T) => (typeof arrow.toGap === 'number' ? arrow.toGap : Math.min(T.w, T.h) / 2 + 4);
  const centerNow = (n, p) => ({ x: n.x + p.x + n.w / 2, y: n.y + p.y + n.h / 2 });

  // move の行き先（ノードの左上からのずれ）
  function moveOffset(n, m, cur, nodes) {
    const p = cur[n.id];
    if (m.toId) {
      const T = nodes[m.toId], c = centerNow(T, cur[m.toId]);
      return { x: c.x - (n.x + n.w / 2) + (m.dx || 0), y: c.y - (n.y + n.h / 2) + (m.dy || 0) };
    }
    if (m.to) { const t = pt(m.to); return { x: t.x - n.x + (m.dx || 0), y: t.y - n.y + (m.dy || 0) }; }
    return { x: p.x + (m.dx || 0), y: p.y + (m.dy || 0) };
  }
  // 矢印の先の行き先。dx・dy は to・toId のときも足す（箱の move と同じ）
  function arrowTarget(n, m, cur, nodes) {
    const p = cur[n.id], d = { x: m.dx || 0, y: m.dy || 0 };
    if (m.toId) { const t = shorten(n.p0, centerNow(nodes[m.toId], cur[m.toId]), tipGap(n, nodes[m.toId])); return { x: t.x + d.x, y: t.y + d.y }; }
    if (m.to) { const t = pt(m.to); return { x: t.x + d.x, y: t.y + d.y }; }
    return { x: p.tip.x + d.x, y: p.tip.y + d.y };
  }

  // 1 つの動きを、補間（tw）・出し方（pp）・一時の効果（fx）に分け、cur（積み上げの姿）を進める
  function planItem(m, k, ctx) {
    const { cur, nodes, tw, pp, fx } = ctx;
    const base = { id: m.on, at: m.at, dur: m.dur, ease: m.ease };
    const n = nodes[m.on], p = cur[m.on];
    switch (m.do) {
      case 'move': {
        if (n.kind === 'arrow') {
          const to = arrowTarget(n, m, cur, nodes);
          tw.push({ ...base, f: 'tip', from: { ...p.tip }, to, origin: n.p0 });
          p.tip = to;
          return;
        }
        const to = moveOffset(n, m, cur, nodes);
        tw.push({ ...base, f: 'pos', from: { x: p.x, y: p.y }, to, curve: m.curve || 0 });
        p.x = to.x; p.y = to.y;
        if (typeof m.scale === 'number') { tw.push({ ...base, f: 's', from: p.s, to: m.scale }); p.s = m.scale; }
        return;
      }
      case 'pop': pp.push({ ...base, out: !!m.out, lead: !!m.lead }); return;
      case 'grow': {
        if (!n) return; // 線の grow は engine.js が状態（active・delay・伸びる長さ）にする
        const to = typeof m.to === 'number' ? m.to : 1;
        tw.push({ ...base, f: 'g', from: p.g, to });
        p.g = to;
        return;
      }
      case 'count': tw.push({ ...base, f: 'v', from: p.v, to: m.to }); p.v = m.to; return;
      case 'type': tw.push({ ...base, f: 'c', from: 0, to: 1, linear: true }); p.c = 1; return;
      case 'reorder': {
        if (m.on) { tw.push({ ...base, f: 'ord', from: p.ord.slice(), to: m.order.slice() }); p.ord = m.order.slice(); return; }
        // on が無いときは、ノードどうしの縦の場所（上から順の枠）を入れ替える
        const slots = m.order.map(id => nodes[id].y + cur[id].y).sort((a, b) => a - b);
        m.order.forEach((id, i) => {
          const q = cur[id], to = { x: q.x, y: slots[i] - nodes[id].y };
          tw.push({ id, at: m.at, dur: m.dur, ease: m.ease, f: 'pos', from: { x: q.x, y: q.y }, to, curve: 0 });
          q.y = to.y;
        });
        return;
      }
      default: fx.push({ ...m, uid: `${k}-${m.index}` }); // ripple・packet
    }
  }

  // 最初に pop で出すもの（それより前の set・motion で触っていないもの）は、最初は出さない（hidden: false と書けば出す）
  function initiallyHidden(sc, nodes, lines) {
    const seen = new Set(), out = new Set();
    sc.steps.forEach(s => {
      (s.motion || []).forEach(m => {
        if (m.do !== 'pop' || m.out || seen.has(m.on)) return;
        const def = nodes[m.on] || (lines[m.on] && lines[m.on].l);
        if (def && def.hidden !== false) out.add(m.on);
      });
      Object.keys(s.set || {}).forEach(id => seen.add(id));
      (s.motion || []).forEach(m => { if (m.on) seen.add(m.on); (m.order || []).forEach(id => seen.add(id)); });
    });
    return out;
  }

  function plan(sc) {
    const nodes = {}, lines = {};
    sc.nodes.forEach(n => { nodes[n.id] = n; global.EP.lib.subLines(n).forEach(l => { lines[l.id] = { l, parent: n.id }; }); }); // aside も行として（lib.js の subLines）
    const all = sc.steps.flatMap(s => s.motion || []);
    const growOn = new Set(all.filter(m => m.do === 'grow').map(m => m.on));
    const typeOn = new Set(all.filter(m => m.do === 'type').map(m => m.on));
    // 数の桁: digits の指定か、value と count の to の小数の桁のいちばん多いもの
    const digits = {};
    const digitsOf = (id, def) => {
      if (typeof def.digits === 'number') return def.digits;
      return Math.max(decimalsOf(def.value == null ? 0 : def.value), ...all.filter(m => m.do === 'count' && m.on === id).map(m => decimalsOf(m.to)));
    };
    const cur = {};
    sc.nodes.forEach(n => {
      const p = { x: 0, y: 0, s: 1, v: typeof n.value === 'number' ? n.value : 0 };
      if (n.kind === 'arrow') p.tip = { ...n.p1 };
      if (GROWABLE.includes(n.kind)) p.g = growOn.has(n.id) ? 0 : 1;
      if (typeOn.has(n.id)) p.c = 0;
      if (n.lines && n.lines.length) p.ord = n.lines.map(l => l.id);
      cur[n.id] = p;
      digits[n.id] = digitsOf(n.id, n);
    });
    Object.entries(lines).forEach(([id, { l }]) => {
      cur[id] = { v: typeof l.value === 'number' ? l.value : 0 };
      if (typeOn.has(id)) cur[id].c = 0;
      digits[id] = digitsOf(id, l);
    });
    const start = [], tweens = [], pops = [], fx = [];
    sc.steps.forEach((s, k) => {
      start.push(clonePose(cur));
      const ctx = { cur, nodes, tw: [], pp: [], fx: [] };
      (s.motion || []).slice().sort((a, b) => a.at - b.at || a.index - b.index).forEach(m => planItem(m, k, ctx));
      tweens.push(ctx.tw); pops.push(ctx.pp); fx.push(ctx.fx);
    });
    return { start, end: clonePose(cur), tweens, pops, fx, digits, initHidden: initiallyHidden(sc, nodes, lines), growOn, typeOn };
  }

  // ステップ k の始まりから e 秒の姿。pose: id → { x, y, s, v, g, c, tip, ord, ordA, op }、pops: id → { q, out }、fx: [{ it, q }]
  function evaluate(P, k, e) {
    const pose = clonePose(P.start[k]);
    P.tweens[k].forEach(tw => {
      if (e < tw.at) return;
      const q = clamp((e - tw.at) / tw.dur, 0, 1), p = tw.linear ? q : easeBy(tw.ease, q);
      const t = pose[tw.id];
      if (q >= 1) { // 終わった動きは行き先そのものにする（次のステップの始まりの姿と 1 桁もずれないように）
        if (tw.f === 'pos') { t.x = tw.to.x; t.y = tw.to.y; } else if (tw.f === 'tip') t.tip = { ...tw.to };
        else if (tw.f === 'ord') { t.ordA = tw.from; t.ord = tw.to; t.op = 1; } else t[tw.f] = tw.to;
        return;
      }
      if (tw.f === 'pos') {
        let x = lerp(tw.from.x, tw.to.x, p), y = lerp(tw.from.y, tw.to.y, p);
        if (tw.curve) {
          // 進む向きの左手へふくらませる（curve px。負なら右手）
          const dx = tw.to.x - tw.from.x, dy = tw.to.y - tw.from.y, d = Math.hypot(dx, dy) || 1, b = tw.curve * 4 * p * (1 - p);
          x += dy / d * b; y -= dx / d * b;
        }
        t.x = x; t.y = y;
      } else if (tw.f === 'tip') t.tip = polarLerp(tw.origin, tw.from, tw.to, p);
      else if (tw.f === 'ord') { t.ordA = tw.from; t.ord = tw.to; t.op = p; } else t[tw.f] = lerp(tw.from, tw.to, p);
    });
    const pops = {};
    P.pops[k].forEach(pp => { pops[pp.id] = { q: clamp((e - pp.at) / pp.dur, 0, 1), out: pp.out, ease: pp.ease, at: pp.at, lead: pp.lead }; });
    const fx = P.fx[k].map(it => ({ it, t: e - it.at }));
    return { pose, pops, fx };
  }

  // 見える・見えないの切り替えの始まり（秒）。ふつうは delay と同じ。同じステップで pop（出す）した名前に pop より遅い delay があると、
  // 状態は delay で切り替わるので pop が効かず delay の時刻に出ていた（型の reveal と trace の delay つきの set を 1 つのステップに書いたとき）。
  // lead の pop（型の reveal が付ける）だけ、見える側への切り替えを pop の時刻から始める（見た目〈塗り・光〉の切り替えは delay のまま）。
  // lead の無い pop は今のまま（書き終えた作品の途中のコマを変えない）
  function visStart(pp, d) { return pp && pp.lead && !pp.out && pp.at < d ? pp.at : d; }

  // その動きが変える姿の項目（[id, 項目] の組）。同じ組の動きが時刻で重なると位置が飛ぶので、build が重なりを止める
  function fieldsOf(m, kindOf) {
    switch (m.do) {
      case 'move': return kindOf(m.on) === 'arrow' ? [[m.on, 'tip']] : [[m.on, 'pos']].concat(typeof m.scale === 'number' ? [[m.on, 's']] : []);
      case 'grow': return [[m.on, 'g']];
      case 'count': return [[m.on, 'v']];
      case 'type': return [[m.on, 'c']];
      case 'pop': return [[m.on, 'pop']];
      case 'reorder': return m.on ? [[m.on, 'ord']] : (m.order || []).map(id => [id, 'pos']);
      default: return []; // ripple・packet は一時の効果なので重なってよい
    }
  }
  global.EP.motion = { fieldsOf, visStart, MOTIONS, EASE_NAMES, DEFAULT_DUR, KEYS, GROWABLE, CPS, RING_GAP, typeUnits, normalizeItems, motionEnd, itemEnd, plan, evaluate, shorten };
})(typeof window !== 'undefined' ? window : globalThis);
