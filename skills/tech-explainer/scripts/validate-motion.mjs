// build.mjs の検証のうち、v2 の部品（motion・矢印・弧・棒・move の行き先）の分。
// どの動きがどの種類の id に使えるか（pop はノードと行、grow は矢印・弧・棒・線 など）と、時刻がステップに収まるかを見る。

// 動き → 使える対象（node: 箱のノード・geom: 矢印と弧・bar: 棒・line: 行・edge: 線）
const TARGETS = {
  move: ['node', 'bar', 'arrow', 'span'],
  pop: ['node', 'bar', 'line', 'span'],
  grow: ['arrow', 'arc', 'bar', 'edge', 'span'],
  count: ['node', 'bar', 'line'],
  ripple: ['node', 'bar', 'line', 'span'],
  type: ['node', 'line'],
  packet: ['edge'],
};
const TARGET_NAME = { node: '箱のノード', bar: '棒（bar）', arrow: '矢印（arrow）', arc: '弧（arc）', line: '行', edge: '線', span: '帯（span）' };

function kindOf(id, ctx) {
  const { nodeIds, lineIds, edgeIds } = ctx;
  if (nodeIds.has(id)) { const k = nodeIds.get(id).kind; return k === 'arrow' || k === 'arc' || k === 'bar' || k === 'span' ? k : 'node'; }
  if (lineIds.has(id)) return 'line';
  if (edgeIds.has(id)) return 'edge';
  return null;
}
const isPoint = (v, num) => (Array.isArray(v) && v.length === 2 && v.every(num)) || (v && typeof v === 'object' && num(v.x) && num(v.y));
// count の入れ物があるか（label・sub・行の text と、ステップの label で差し替える字のどれかに {v}）
const hasCountSlot = (id, ctx) => {
  const n = ctx.nodeIds.get(id), l = ctx.lineIds.get(id), has = v => /\{v\}/.test(String(v == null ? '' : v));
  if (n) {
    if (n.kind === 'bar') return true;
    const relabels = (ctx.sc ? ctx.sc.steps : []).map(st => (st.label || {})[id]).filter(v => v != null).map(v => (typeof v === 'object' ? v.text : v));
    return [n.label, n.sub].concat(relabels).some(has);
  }
  return !!l && has(l.text);
};
const NO_TEXT_KINDS = ['frame', 'logo']; // 字を描かない（type・count が効かない）kind

function validateItem(m, j, s, where, ctx) {
  const { META, err, num, nodeIds } = ctx;
  const mw = `${where}: motion[${j}]（${m.do || '?'}）`;
  if (!META.MOTIONS.includes(m.do)) { err(`${mw}: do は ${META.MOTIONS.join('・')}`); return; }
  const keys = META.MOTION_KEYS.common.concat(META.MOTION_KEYS[m.do]).concat(['index']);
  Object.keys(m).forEach(k => { if (!keys.includes(k)) err(`${mw}: 知らない項目「${k}」（使えるのは ${keys.filter(x => x !== 'index').join('・')}）`); });
  if (m.ease === 'linear') err(`${mw}: 等速（linear）は使わない（${META.EASE_NAMES.join('・')}）`);
  else if (m.ease && !META.EASE_NAMES.includes(m.ease)) err(`${mw}: ease は ${META.EASE_NAMES.join('・')}`);
  if (!(num(m.at) && m.at >= 0)) err(`${mw}: at は 0 以上の秒（数で書く）`);
  if (!(num(m.dur) && m.dur > 0)) err(`${mw}: dur は正の秒（数で書く）`);
  if (m.do === 'reorder' && !m.on) {
    if (!Array.isArray(m.order) || m.order.length < 2) { err(`${mw}: on を書かないときは order にノードの id を 2 つ以上`); return; }
    m.order.forEach(id => { if (!nodeIds.has(id) || META.GEOM.includes(nodeIds.get(id).kind)) err(`${mw}: order の「${id}」は箱のノードか棒の id`); });
    if (new Set(m.order).size !== m.order.length) err(`${mw}: order に同じ id が 2 回ある`);
  } else {
    const kind = kindOf(m.on, ctx);
    if (!kind) { err(`${mw}: on「${m.on}」というノード・線・行が無い`); return; }
    const ok = m.do === 'reorder' ? ['node'] : TARGETS[m.do];
    if (!ok.includes(kind)) err(`${mw}: ${m.do} は ${ok.map(k => TARGET_NAME[k]).join('・')}に使う（「${m.on}」は${TARGET_NAME[kind]}）`);
  }
  validateFields(m, mw, ctx);
  if (num(m.at) && num(m.dur) && META.itemEnd(m) > s.dur + 1e-6) {
    err(`${mw}: 終わり（${META.itemEnd(m).toFixed(2)} 秒）がステップの長さ ${s.dur} 秒を超える（次のステップの頭で場所や値が飛ぶ。ステップの dur を延ばすか省く）`);
  }
}
function validateFields(m, mw, ctx) {
  const { err, num, nodeIds } = ctx;
  if (m.do === 'move') {
    if (m.toId != null && !nodeIds.has(m.toId)) err(`${mw}: toId「${m.toId}」というノードが無い`);
    if (m.to != null && !isPoint(m.to, num)) err(`${mw}: to は { x, y } か [x, y]`);
    if (m.toId == null && m.to == null && !num(m.dx) && !num(m.dy)) err(`${mw}: to・toId・dx/dy のどれかが要る`);
    ['dx', 'dy', 'curve'].forEach(k => { if (m[k] != null && !num(m[k])) err(`${mw}: ${k} は数（px）`); });
    if (m.scale != null && !(num(m.scale) && m.scale > 0)) err(`${mw}: scale は正の数`);
    if (m.scale != null && nodeIds.has(m.on) && nodeIds.get(m.on).kind === 'arrow') err(`${mw}: 矢印に scale は使えない`);
  }
  if (m.do === 'grow' && m.to != null && !(num(m.to) && m.to >= 0 && m.to <= 1)) err(`${mw}: to は 0〜1`);
  if ((m.do === 'count' || m.do === 'type') && nodeIds.has(m.on) && NO_TEXT_KINDS.includes(nodeIds.get(m.on).kind)) {
    err(`${mw}: ${nodeIds.get(m.on).kind} は字を描かないので ${m.do} は効かない`);
  }
  if (m.do === 'count') {
    if (!num(m.to)) err(`${mw}: to（行き先の数）が要る`);
    if (m.on && !hasCountSlot(m.on, ctx)) err(`${mw}: 「${m.on}」に数の入れ物が無い（label・sub・行の text に {v} と書くか、bar に使う）`);
    const n = nodeIds.get(m.on);
    if (n && n.kind === 'bar' && num(m.to)) {
      const min = num(n.min) ? n.min : -1, max = num(n.max) ? n.max : 1;
      if (m.to < min || m.to > max) err(`${mw}: 棒 ${m.on} の to ${m.to} が ${min}〜${max} の外`);
    }
  }
  if (m.do === 'reorder' && m.on) {
    const n = nodeIds.get(m.on), ids = n && (n.lines || []).map(l => l.id);
    if (!ids || !ids.length) err(`${mw}: 「${m.on}」に行（lines）が無い`);
    else if (!Array.isArray(m.order) || m.order.length !== ids.length || !ids.every(id => m.order.includes(id))) {
      err(`${mw}: order は ${m.on} の行の id を全部（${ids.join('・')}）新しい順に並べる`);
    }
  }
  if (m.do === 'ripple') {
    if (m.rings != null && !(Number.isInteger(m.rings) && m.rings >= 1 && m.rings <= 5)) err(`${mw}: rings は 1〜5 の整数`);
    if (m.size != null && !(num(m.size) && m.size > 0)) err(`${mw}: size は正の数（px）`);
  }
  if (m.do === 'type' && m.cps != null && !(num(m.cps) && m.cps > 0)) err(`${mw}: cps は正の数（1 秒の字数）`);
  if (m.do === 'packet') {
    if (!m.text && !m.icon) err(`${mw}: text か icon が要る`);
    if (m.icon && !ctx.META.ICON_NAMES.includes(m.icon)) err(`${mw}: icon「${m.icon}」は無い`);
    if (m.tone && !ctx.META.TONES.includes(m.tone)) err(`${mw}: tone は ${ctx.META.TONES.join('・')}`);
    if (m.size != null && !(num(m.size) && m.size > 0)) err(`${mw}: size は正の数（札の字の大きさ px）`);
  }
}

// 同じ対象の同じ項目（場所・値・伸び…）を変える動きが時刻で重なっていないか（重なると、後の動きの始まりで場所や値が飛ぶ）
function checkOverlap(s, where, ctx) {
  const kindOf = id => kindOf2(id, ctx);
  const spans = {};
  s.motion.forEach((m, j) => {
    if (!ctx.num(m.at) || !ctx.num(m.dur) || !ctx.META.MOTIONS.includes(m.do)) return;
    ctx.META.motionFields(m, kindOf).forEach(([id, f]) => {
      const key = `${id}|${f}`;
      (spans[key] = spans[key] || []).forEach(o => {
        if (m.at < o.at + o.dur - 1e-6 && o.at < m.at + m.dur - 1e-6) {
          ctx.err(`${where}: motion[${o.j}]（${o.do}）と motion[${j}]（${m.do}）が ${id} の同じ動きで時刻が重なる（${o.at}〜${(o.at + o.dur).toFixed(2)} 秒と ${m.at}〜${(m.at + m.dur).toFixed(2)} 秒。後の at を前の終わり以降にする）`);
        }
      });
      spans[key].push({ at: m.at, dur: m.dur, j, do: m.do });
    });
  });
}
const kindOf2 = (id, ctx) => (ctx.nodeIds.has(id) ? ctx.nodeIds.get(id).kind : null);

export function validateMotion(s, where, ctx) {
  if (s.motionBad) { ctx.err(`${where}: motion は配列（[{ do, on, ... }, ...]）`); return; }
  if (!s.motion || !s.motion.length) return;
  s.motion.forEach((m, j) => validateItem(m, j, s, where, ctx));
  checkOverlap(s, where, ctx);
}

export function validateGeomNode(n, where, nodeIds, err, num) {
  const pointOrId = v => (typeof v === 'string' ? nodeIds.has(v) : Array.isArray(v) && v.length === 2 && v.every(num));
  if (n.kind === 'arrow') {
    if (!pointOrId(n.from)) err(`${where}: from はノードの id か [x, y]（「${JSON.stringify(n.from)}」）`);
    if (!pointOrId(n.to)) err(`${where}: to はノードの id か [x, y]（「${JSON.stringify(n.to)}」）`);
    ['fromGap', 'toGap', 'width'].forEach(k => { if (n[k] != null && !(num(n[k]) && n[k] >= 0)) err(`${where}: ${k} は 0 以上の数（px）`); });
  }
  if (n.kind === 'arc') {
    if (n.between != null) {
      if (!Array.isArray(n.between) || n.between.length !== 2) err(`${where}: between は矢印の id 2 つ`);
    } else {
      if (!pointOrId(n.center)) err(`${where}: center はノードの id か [x, y]（または between: [矢印, 矢印]）`);
      if (!num(n.a0) || !num(n.a1)) err(`${where}: a0・a1（度）を数で書く（または between: [矢印, 矢印]）`);
    }
    if (n.r != null && !(num(n.r) && n.r > 0)) err(`${where}: r は正の数（px）`);
  }
  if (n.geomError) err(`${where}: 端点か中心を決められない（from・to・center・between の id を確かめる）`);
}

export function validateBar(n, where, err, warn, num, META) {
  const min = num(n.min) ? n.min : -1, max = num(n.max) ? n.max : 1;
  if (!(max > min)) err(`${where}: max は min より大きく`);
  if (num(n.value) && (n.value < min || n.value > max)) err(`${where}: value ${n.value} が ${min}〜${max} の外`);
  const labelW = num(n.labelW) ? n.labelW : Math.round(n.w * 0.36), size = n.size || 28;
  if (labelW >= n.w - 230) err(`${where}: labelW が大きすぎる（棒と数の場所が無い。w − 230 px まで）`);
  const widest = Math.max(0, ...String(n.label || '').split('\n').map(s => META.textUnits(s)));
  if (widest * size > labelW) warn(`${where}: label が labelW（${labelW}px）に入らないかもしれない（約 ${Math.round(widest * size)}px）`);
  if (n.h < 36) warn(`${where}: h が ${n.h}px（棒の行は 40px 以上）`);
}

// move で動いたあとの場所が、各ステップの終わりにステージに収まるか（engine の motion の計画をそのまま使う）
export function checkMovedBounds(sc, META, area, err, isCard) {
  let P;
  try { P = META.planMotion(sc); } catch (e) { err(`motion の計画が作れない: ${e.message}`); return; }
  const seen = new Set();
  const poses = P.start.slice(1).concat([P.end]);
  const out = (x, y, w, h) => x < area.x0 - 0.5 || y < area.y0 - 0.5 || x + w > area.x1 + 0.5 || y + h > area.y1 + 0.5;
  poses.forEach((pose, k) => sc.nodes.forEach(n => {
    const p = pose[n.id];
    if (!p || seen.has(n.id) || n.kind === 'arc') return;
    if (n.kind === 'arrow') {
      const t = p.tip;
      if (t && out(t.x, t.y, 0, 0)) { seen.add(n.id); err(`ステップ ${k + 1} の終わり: 矢印 ${n.id} の先が${isCard ? '画面' : 'ステージ'}の外（${Math.round(t.x)},${Math.round(t.y)}）`); }
      return;
    }
    const x = n.x + p.x + (1 - p.s) * n.w / 2, y = n.y + p.y + (1 - p.s) * n.h / 2, w = n.w * p.s, h = n.h * p.s;
    if (out(x, y, w, h)) { seen.add(n.id); err(`ステップ ${k + 1} の終わり: move のあとの ${n.id} が${isCard ? '画面' : 'ステージ'}からはみ出す（${Math.round(x)},${Math.round(y)} ${Math.round(w)}×${Math.round(h)}）`); }
  }));
}
