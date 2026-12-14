// 図の型のテストで使う共通の確かめ（型を足す人も tests/figures/<型>.test.mjs から使う）。
//   expandOne(META, figure, extra)     図 1 つの場面を置き換えて、{ nodes, edges, steps } を返す。型のテストは並べ方（基準の大きさ）を見るので、
//                                      size を書かない図は size: 'fixed' で置き換える（大きくする仕組みは tests/engine/fig-size*.test.mjs が見る）
//   byId(list)                         id → 要素
//   assertInArea(nodes, area, depth)   箱（厚みを含む）が area [x, y, w, h] に収まる
//   assertNoOverlap(nodes, gap, depth) 箱どうしのすき間が gap px 以上（厚みを含む。text は字の矩形で見る）
//   gapOf(a, b)                        2 つの四角のすき間 px（重なると負）
//   assertFigureError(fn, words)       FigureError で止まり、文に words（場面のファイル名・図の id など）が全部入る
// 線と札と packet（check の DOM の検査と同じ見方を、座標で）。E は engine() が返す { META, EP }:
//   edgeGeometries(E, out, { labelW })      線ごとの { e, geo, label }（label は札の四角。既定は線の真ん中の丸札、labelPos・labelSeg を書いた札は線の横。札の無い線は null）
//   lineCrossings(E, out, { skip, labelW, clear })
//                                           線がほかの箱・ほかの線の札を横切るところ（'<線> が <箱> を横切る' の配列）。skip(箱) で外す箱（プールの枠など）。
//                                           clear（px）を書くと、線がほかの箱の外形（厚みを含む）から clear px 以上離れて通るかも見る（'<線> が <箱> に近い（…）'。
//                                           札〈packet〉が進んでも箱にかからない広さ・厚みの所を通らない、など型ごとの決まりに使う）
//   assertLinesClear(E, out, opt)           横切りが無く（opt は lineCrossings と同じ）、札はほかの箱（厚みを含む）と札から 8px（MARGIN.badge）以上
//   assertPacketClear(E, out, ids, pw)      線 ids の packet（幅 pw）が、動きの 1/3・2/3 で箱にも札にも重ならない
//   EDGE_LABEL・EDGE_LABEL_SIDE              札の大きさ（engine.css の .elabel・engine/figures.js の ELABEL と同じ。helpers.test が突き合わせる）。
//                                           横の札（.elabel.side・lib.js の SIDE_LABEL と同じ。engine/lines.test が突き合わせる）
//   wideLabelW(META)                        英大文字の分の余裕（slack）を足した札の幅（flowchart・swimlane の型が線の長さを取るときの見積もり）
// trace の約束（README「trace で通った線」）:
//   assertTracedEdges(step, ids, opt)       通った線 ids は active（光って残る）。packet を流す線は、packet と同じ時刻・長さ・ease で grow する
//                                           （光る線が印と一緒に伸びる）。opt.packet: false は印を流さない型（erd）
import assert from 'node:assert/strict';
import { SCENE_FILE, scene, plain } from './engine.mjs';

export function expandOne(META, figure, extra) {
  const fig = figure && typeof figure === 'object' && !('size' in figure) ? { ...figure, size: 'fixed' } : figure;
  return plain(META.expandFigures(scene({ figures: [fig], ...extra }), SCENE_FILE));
}

export const byId = list => Object.fromEntries(list.map(x => [x.id, x]));

const FRAMELESS = ['text', 'icon', 'logo'];
// 箱の外形（疑似 3D の厚みは右下に出る。text などの枠の無いものは厚みを付けない）
export function outline(n, depth) {
  const d = FRAMELESS.includes(n.kind) || n.kind === 'frame' ? 0 : Math.min(depth, Math.min(n.w, n.h) * 0.15);
  return { x: n.x, y: n.y, w: n.w + d, h: n.h + d };
}

export function assertInArea(nodes, area, depth) {
  const [x, y, w, h] = area;
  nodes.forEach(n => {
    const o = outline(n, depth);
    assert.ok(o.x >= x - 1e-6 && o.y >= y - 1e-6 && o.x + o.w <= x + w + 1e-6 && o.y + o.h <= y + h + 1e-6,
      `${n.id}（${o.x},${o.y} ${o.w}×${o.h}）が置き場所 ${area.join(',')} に収まらない`);
  });
}

export function gapOf(a, b) {
  const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)), dy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
  return dx >= 0 && dy >= 0 ? Math.hypot(dx, dy) : Math.max(dx, dy);
}

export function assertNoOverlap(nodes, gap, depth) {
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j];
      const g = gapOf(outline(a, depth), outline(b, depth));
      assert.ok(g >= gap - 1e-6, `${a.id} と ${b.id} のすき間が ${g.toFixed(1)}px（${gap}px 以上）`);
    }
  }
}

export function assertFigureError(fn, words) {
  let caught = null;
  try { fn(); } catch (e) { caught = e; }
  assert.ok(caught, 'エラーにならなかった');
  assert.equal(caught.name, 'FigureError', `FigureError ではない: ${caught.message}`);
  assert.ok(Array.isArray(caught.errors) && caught.errors.length > 0, 'errors（文の配列）が無い');
  words.forEach(w => assert.ok(caught.message.includes(w), `エラーの文に「${w}」が無い: ${caught.message}`));
  return caught;
}

// ---------------------------------------------------------------- 線と札と packet の場所
// engine.css の .elabel（字 21px・左右の余白と縁 32px・高さ 38px）。slack は英大文字の分の余裕 px（flowchart・swimlane の型の LABEL.pad 34 との差）
export const EDGE_LABEL = { size: 21, pad: 32, h: 38, slack: 2 };
// 線の横の札（labelPos が above・below・left・right。engine.css の .elabel.side: 枠の無い字 24px・縁取りの分 左右 4px ずつ・高さ 32px。engine/lib.js の SIDE_LABEL と同じ）
export const EDGE_LABEL_SIDE = { size: 24, pad: 8, h: 32 };
export const PACKET_BOX = { h: 44, icon: 44, at: [0.148, 0.852] }; // engine.css の .pkt（高さ 44px・アイコンだけで 44px 四方）。check は動きの 1/3・2/3 を撮る（inOut の進みは 0.148・0.852）
export const wideLabelW = META => s => Math.ceil(META.textUnits(s) * EDGE_LABEL.size + EDGE_LABEL.pad + EDGE_LABEL.slack);
const SAMPLE = 4;                                                // 線の上をなぞる間隔 px
const NEAR_SAMPLE = 1;                                           // clear（線と箱のへだたり）を測るときの間隔 px（細かく測る）
const inter = (a, b, tol) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > tol && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > tol;
const shrink = (r, d) => ({ x: r.x + d, y: r.y + d, w: r.w - 2 * d, h: r.h - 2 * d });
const depthOf = META => (META.DEPTH && META.DEPTH.on ? META.DEPTH.size : 0);

// 札の場所は engine と同じ lib.js の labelBox（labelPos・labelSeg を書いた札は線の横）。幅は既定で見積もり（opt.labelW(字, 線) で変えられる）。
// labelSize を書いた札（図の大きさ size で大きくした図）は、字・高さを engine と同じ lib.js の labelDims の大きさで
export function edgeGeometries({ EP }, out, opt = {}) {
  const by = byId(out.nodes);
  const kind = e => (e.labelSize != null ? EP.lib.labelDims(e) : EP.lib.isSideLabel(e) ? EDGE_LABEL_SIDE : EDGE_LABEL);
  const labelW = opt.labelW || ((s, e) => EP.lib.labelUnits(e) * kind(e).size + kind(e).pad);
  return out.edges.map(e => {
    const geo = EP.lib.edgeGeometry(e, by);
    if (!e.label) return { e, geo, label: null };
    return { e, geo, label: EP.lib.labelBox(geo, e, { w: labelW(e.label, e), h: kind(e).h }) };
  });
}

export function lineCrossings(E, out, opt = {}) {
  const G = edgeGeometries(E, out, opt), skip = opt.skip || (() => false), bad = [];
  G.forEach(({ e, geo }) => {
    const obs = out.nodes.filter(n => n.id !== e.from && n.id !== e.to && !skip(n)).map(n => ({ name: n.id, r: shrink(n, 3), shape: n.shape }))
      .concat(G.filter(g => g.label && g.e.id !== e.id).map(g => ({ name: `札 ${g.e.id}`, r: shrink(g.label, 2) })));
    const hits = (x, y) => obs.filter(o => (o.shape ? E.EP.lib.insideShape({ ...o.r, shape: o.shape }, x, y) : x > o.r.x && x < o.r.x + o.r.w && y > o.r.y && y < o.r.y + o.r.h));
    for (let i = 1; i < geo.pts.length; i++) {
      const a = geo.pts[i - 1], b = geo.pts[i], k = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / SAMPLE));
      for (let j = 0; j <= k; j++) hits(a.x + (b.x - a.x) * j / k, a.y + (b.y - a.y) * j / k).forEach(o => bad.push(`${e.id} が ${o.name} を横切る`));
    }
    if (opt.clear > 0) bad.push(...nearBoxes(E.META, out, e, geo.pts, opt.clear, skip));
  });
  return Array.from(new Set(bad));
}
// 線（両端の箱のほかの箱）が、箱の外形（厚みを含む）から clear px より近づくところ。外形の中は負のへだたりなので、横切りも出る
function nearBoxes(META, out, e, pts, clear, skip) {
  const others = out.nodes.filter(n => n.id !== e.from && n.id !== e.to && !skip(n)).map(n => ({ id: n.id, r: outline(n, depthOf(META)) }));
  const bad = new Set();
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], k = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / NEAR_SAMPLE));
    for (let j = 0; j <= k; j++) {
      const p = { x: a.x + (b.x - a.x) * j / k, y: a.y + (b.y - a.y) * j / k, w: 0, h: 0 };
      others.forEach(o => { if (gapOf(p, o.r) < clear - 1e-6) bad.add(`${e.id} が ${o.id} に近い（${clear}px 以上離す）`); });
    }
  }
  return Array.from(bad);
}

export function assertLinesClear(E, out, opt = {}) {
  const crossings = lineCrossings(E, out, opt);
  assert.deepEqual(crossings, [], `線が横切る: ${crossings.join('・')}`);
  const labels = edgeGeometries(E, out, opt).filter(g => g.label), min = E.META.MARGIN.badge - 0.5, depth = depthOf(E.META);
  labels.forEach((g, i) => {
    out.nodes.forEach(n => assert.ok(gapOf(g.label, outline(n, depth)) >= min, `札 ${g.e.id} と ${n.id} が近い`));
    labels.slice(i + 1).forEach(h => assert.ok(gapOf(g.label, h.label) >= min, `札 ${g.e.id} と ${h.e.id} が近い`));
  });
}

export function assertPacketClear(E, out, ids, pw) {
  const G = edgeGeometries(E, out);
  G.filter(g => ids.includes(g.e.id)).forEach(({ e, geo }) => PACKET_BOX.at.forEach(f => {
    const p = E.EP.lib.pointAt(geo.pts, f), r = { x: p.x - pw / 2, y: p.y - PACKET_BOX.h / 2, w: pw, h: PACKET_BOX.h };
    out.nodes.forEach(n => assert.ok(!inter(r, n, 2), `packet（線 ${e.id}・${f}）が ${n.id} に重なる`));
    G.filter(g => g.label).forEach(g => assert.ok(!inter(r, g.label, 2), `packet（線 ${e.id}・${f}）が札 ${g.e.id} に重なる`));
  }));
}

// ---------------------------------------------------------------- trace で通った線
export function assertTracedEdges(step, ids, opt = {}) {
  assert.ok(ids.length > 0, '通った線が無い');
  ids.forEach(id => {
    assert.equal(step.set && step.set[id], 'active', `${id} が active（光って残る）にならない`);
    if (opt.packet === false) return;
    const pk = step.motion.find(m => m.do === 'packet' && m.on === id);
    assert.ok(pk, `${id} に packet が流れない`);
    if (pk.reverse) return;
    const g = step.motion.find(m => m.do === 'grow' && m.on === id);
    assert.ok(g, `${id} が packet と一緒に伸びない（grow が無い）`);
    assert.deepEqual([g.at, g.dur, g.ease], [pk.at, pk.dur, pk.ease], `${id} の grow が packet と同じ時刻・長さ・ease でない`);
    assert.equal(step.delay[id], pk.at, `${id} の切り替えが packet の出る時刻でない`);
  });
}
