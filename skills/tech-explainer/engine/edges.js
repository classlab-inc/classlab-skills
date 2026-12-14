/* 解説動画エンジンの線（engine/edges.js）。edges の組み立て（buildEdge）・形の入れ替え（setEdgeGeo）・1 コマの見た目（paintEdge）。
 * 見た目は状態ごとの表 EDGE_LOOK: idle は灰色の点線／next は点線／active は強調の色の太線が伸びる／done は実線／problem は点線＋✕／
 * plain は普通の実線（✓ の無い普通の見た目。図の型の線の既定）。
 * dotted: true の線は、どの状態でもずっと点線（BPMN の連絡・任意のつながり）。点線は dash で描くので、伸びる動きは形を途中で切って描く。
 * arrow: 'both' は両端に矢印。hidden の線を plain にした（set）ステップで grow すると、普通の見た目のまま伸びて出る（ほかの状態は今までどおり）。
 * 第 2 回で足した部品（どれも書いたときだけ効く。書かない線は今までと同じ要素・同じ見た目）:
 *   tone（L1）: 線の色をテーマの色（と ink を白に寄せた灰 muted）に固定し、状態で変えない（Git のツリーの段の色）。
 *     active は線の色のまま、外に淡い光（箱の光と同じ accent。管〈lane〉の光は芯の色: 段の色のまま光り、trace のあとも main と枝が見分けられる）
 *   weight（L2）: thin は 2px の 1 本。lane は縁 ink 12px＋芯 8px（tone の色）の管で、active では縁を 16px に（Git のツリーの段）
 *   headTone: 最初の区間（始まりから最初の via まで）の芯をその色で重ねる（Git のツリーの分かれる線の横の部分を元の段の色に。
 *     元の段の線がまだ伸びていないあいだも、枝の色が元の段を走って見えない）。tone か lane と、via と一緒に書く
 *   labelPos・labelSeg（L3）: 'on' 以外は枠の無い字（class「elabel side」。見た目は engine.css）を線の横に置き、線が札の所まで伸びてから出す
 *   fromEnd・toEnd（L4）: 端の記号（one・many）を線と同じ色・太さで。始まりの記号は伸び始めに、終わりの記号は伸びきる直前に出る
 *   font: 'mono'（L7）: 札の字をテーマの等幅に。形（curve・'c' の端・記号の形・札の場所）は lib.js の edgeGeometry・labelPlace
 *   labelSize: 札の字の大きさ px（図の大きさ size で仕組みが書く。高さ・横の札の線からの離れも同じ比。lib.js の labelDims）
 * engine.js の renderEdges が、状態の切り替えの進みを計算して paintEdge を呼ぶ。全部が時刻だけで決まる。build.mjs が shapes.js の次に読み込む。
 */
(function (global) {
  'use strict';
  const LIB = global.EP.lib;
  const { THEME, clamp, lerp, rgbStr, mixLook, el, svgEl, rich, pointAt, placeAnchored, pathD, partialPts } = LIB;
  const EDGE_LOOK = {
    idle: { col: 'gray', w: 3, dash: 1, x: 0 },
    next: { col: 'ink', w: 3, dash: 1, x: 0 },
    active: { col: 'ink', w: 3, dash: 0, x: 0 },
    done: { col: 'done', w: 3, dash: 0, x: 0 },
    problem: { col: 'ink', w: 3, dash: 1, x: 1 },
    plain: { col: 'ink', w: 3, dash: 0, x: 0 },
  };
  const DASH = '12 10';       // 点線（idle・next・problem と、dotted の線）
  const ACTIVE_DASH = '14 13'; // dotted の線が active（強調の色の太線）のときの点線
  const XG = '<circle r="19" style="fill:var(--ink);stroke:var(--white)" stroke-width="3"/><path d="M-7 -7L7 7M7 -7L-7 7" style="stroke:var(--white)" stroke-width="4.5" stroke-linecap="round"/>';
  const EDGE_TONES = ['gray', 'accent', 'ink', 'warn', 'muted'];
  const EDGE_WEIGHTS = ['thin', 'lane'];
  const THIN_W = 2;
  // 管（lane）: 縁と芯の太さ。点線は太い線の丸い端（linecap round）で埋まらないよう、すき間を縁の太さより広くする
  const LANE = { rim: 12, core: 8, rimActive: 16, dash: '16 28' };
  // active の外の光（engine/nodes.js の箱の光と同じ: accent・線の太さ＋16px・不透明度 0.45）
  const GLOW = { extra: 16, opacity: 0.45 };

  // ---------------------------------------------------------------- 組み立て
  // 線の見た目の決まり（tone・weight を書いた線だけ。書かない線は null で、今までの描き方のまま）
  function styleOf(e) {
    if (!e.tone && !e.weight) return null;
    const lane = e.weight === 'lane', tone = e.tone || (lane ? 'ink' : null);
    return { lane, tone, head: e.headTone || null, w: lane ? LANE.core : e.weight === 'thin' ? THIN_W : EDGE_LOOK.plain.w };
  }
  // tone の色の値（テーマの役は今までどおり #rrggbb、白に寄せた色〈muted〉は rgb()）と、下の線に入れる rgb()
  const toneHex = t => THEME.hex[t] || rgbStr(LIB.tintColor(t));
  const toneRgb = t => rgbStr(LIB.tintColor(t));
  function arrowPair(points, fill) {
    if (!points) return [null, null];
    return [svgEl('polygon', { points }), svgEl('polygon', { points, fill: fill || THEME.hex.accent, stroke: THEME.hex.ink, 'stroke-width': 2, 'stroke-linejoin': 'round' })];
  }
  // active で伸びる線（今までの線: 濃紺 9px＋水色 6px。tone の線: 外の光＋線の色のまま〈lane は縁 16px＋芯〉。tone の無い thin: 同じ比で細く）
  function activePaths(sty, d, dash) {
    const p = (stroke, w) => svgEl('path', { d, stroke, 'stroke-width': w, 'stroke-dasharray': dash });
    if (!sty) return { glow: null, aOut: p(THEME.hex.ink, 9), aIn: p(THEME.hex.accent, 6) };
    if (!sty.tone) return { glow: null, aOut: p(THEME.hex.ink, sty.w * 3), aIn: p(THEME.hex.accent, sty.w * 2) };
    const outer = sty.lane ? LANE.rimActive : sty.w;
    // 管の光は芯の色（accent の光だと、trace のあと灰の main も水色に見えて、どれが main か分からない）
    return { glow: p(sty.lane ? toneHex(sty.tone) : THEME.hex.accent, outer + GLOW.extra), aOut: sty.lane ? p(THEME.hex.ink, LANE.rimActive) : null,
      aIn: p(toneHex(sty.tone), sty.w) };
  }
  // 最初の区間（始まりから最初の via まで）を headTone の色で重ねる線: 下の線と active の芯。形は setEdgeGeo が入れる。
  // 光は最初の区間に付けない（その区間は元の段の線の下に重なるので、元の段の線の光と重なって濃く見えないように、線の光を区間のあとから始める）
  function buildHead(sty, geo) {
    if (!sty || !sty.head || geo.pts.length < 3) return null;
    const p = (col, w) => svgEl('path', { stroke: col, 'stroke-width': w });
    return { base: p(toneRgb(sty.head), sty.w), act: p(toneHex(sty.head), sty.w) };
  }
  // 端の記号: 下の線と同じ色の 1 本（b）と、active の線と同じ色・太さの重ね（acts）
  function buildMark(d, act) {
    const copy = q => svgEl('path', { d, stroke: q.getAttribute('stroke'), 'stroke-width': q.getAttribute('stroke-width') });
    return { b: svgEl('path', { d }), acts: [act.aOut, act.aIn].filter(Boolean).map(copy) };
  }
  function buildEdge(e, byId) {
    const geo = LIB.edgeGeometry(e, byId), sty = styleOf(e);
    const g = svgEl('g');
    const dash = `${geo.len} ${geo.len}`;
    const base = svgEl('path', { d: geo.d });
    const rim = sty && sty.lane ? svgEl('path', { d: geo.d, stroke: THEME.hex.ink, 'stroke-width': LANE.rim }) : null;
    const act = activePaths(sty, geo.d, dash);
    const fill = sty && sty.tone ? toneHex(sty.tone) : null;
    const [arB, arA] = arrowPair(geo.arrow, fill), [arB2, arA2] = arrowPair(geo.arrow2, fill);
    const head = buildHead(sty, geo) || {};
    const marks = {};
    if (geo.endFrom) marks.from = buildMark(geo.endFrom, act);
    if (geo.endTo) marks.to = buildMark(geo.endTo, act);
    const xg = svgEl('g');
    xg.innerHTML = XG;
    const mk = k => (marks[k] ? [marks[k]] : []);
    // 重ね順: 光 → 縁 → 線 → 記号 → 矢印 → active の線 → active の記号 → active の矢印 → ✕（書かない線は 線・矢印・active の線・active の矢印・✕ の今の順）。
    // headTone の線は、線と active の芯のすぐ上に最初の区間を重ねる
    [act.glow, rim, base, head.base, ...mk('from').concat(mk('to')).map(m => m.b), arB, arB2, act.aOut, act.aIn, head.act,
      ...mk('from').concat(mk('to')).flatMap(m => m.acts), arA, arA2, xg].forEach(x => { if (x) g.appendChild(x); });
    const ref = { g, base, rim, glow: act.glow, aOut: act.aOut, aIn: act.aIn, arB, arA, arB2, arA2, xg, geo, e, sty, marks, geoKey: '', ds: {},
      head: head.base ? head : null };
    ref.bases = [rim, base].filter(Boolean);
    ref.acts = [act.glow, act.aOut, act.aIn].filter(Boolean);
    if (e.label) buildLabel(ref, e);
    setEdgeGeo(ref, geo);
    return ref;
  }
  // 線の札: 'on' は今の白い丸札（class「elabel」）、ほかは枠の無い字（class「elabel side」。見た目は engine.css）。font: 'mono' は等幅の字
  // labelSize（図の大きさ size で大きくした札）は、字の大きさと高さ（丸札は角の丸みも）を style に書く。書かない札は CSS のまま
  function buildLabel(ref, e) {
    ref.side = LIB.isSideLabel(e);
    ref.lab = el('div', ref.side ? 'elabel side' : 'elabel', rich(e.label));
    if (e.font === 'mono') ref.lab.style.fontFamily = 'var(--mono)';
    if (e.labelSize == null) return;
    const d = LIB.labelDims(e), s = ref.lab.style;
    s.fontSize = `${d.size}px`;
    s.height = `${d.h}px`;
    if (!ref.side) s.borderRadius = `${d.h / 2}px`;
  }
  // 線の形を入れ替える（ノードが動いたとき）。形は端のノードの今の場所だけから決まる
  function setEdgeGeo(ref, geo) {
    ref.geo = geo;
    const dash = ref.e.dotted ? (ref.sty && ref.sty.lane ? LANE.dash : ACTIVE_DASH) : `${geo.len} ${geo.len}`;
    ref.bases.forEach(p => p.setAttribute('d', geo.d));
    ref.acts.forEach(p => { p.setAttribute('d', geo.d); p.setAttribute('stroke-dasharray', dash); });
    ref.ds = { base: geo.d, act: geo.d };
    if (ref.head) { // 最初の区間の形（active の芯は線全体と同じ点線の長さにして、同じ dashoffset で一緒に伸ばす）。光は区間のあとから
      const hd = pathD(geo.pts.slice(0, 2)), h = ref.head;
      [h.base, h.act].forEach(p => p.setAttribute('d', hd));
      h.act.setAttribute('stroke-dasharray', dash);
      h.skip = LIB.polyLen(geo.pts.slice(0, 2));
      if (ref.glow) ref.glow.setAttribute('d', pathD(geo.pts.slice(1)));
      Object.assign(ref.ds, { headBase: hd, headAct: hd, glow: '' });
    }
    if (ref.arB) { ref.arB.setAttribute('points', geo.arrow); ref.arA.setAttribute('points', geo.arrow); }
    if (ref.arB2) { ref.arB2.setAttribute('points', geo.arrow2); ref.arA2.setAttribute('points', geo.arrow2); }
    [['from', geo.endFrom], ['to', geo.endTo]].forEach(([k, d]) => { const m = ref.marks[k]; if (m && d) [m.b, ...m.acts].forEach(p => p.setAttribute('d', d)); });
    const mid = pointAt(geo.pts, 0.5);
    ref.xg.setAttribute('transform', `translate(${mid.x} ${mid.y})`);
    if (ref.lab) { // 置くのは paintEdge（大きさが分かってから px で）
      const P = LIB.labelPlace(geo, ref.e);
      ref.labAt = [P.x, P.y, P.tx, P.ty];
      ref.labF = P.at;
    }
  }
  // 途中まで描くときの形（f が 1 なら全部）。同じ値なら書き直さない（書く値は時刻だけで決まる）
  function setPartial(ref, key, paths, f) {
    const d = f >= 1 ? ref.geo.d : pathD(partialPts(ref.geo.pts, f));
    setD(ref, key, paths, d);
  }
  function setD(ref, key, paths, d) {
    if (ref.ds[key] === d) return;
    paths.forEach(p => p.setAttribute('d', d));
    ref.ds[key] = d;
  }
  // 最初の区間を、線全体の伸び f のうち最初の区間にかかる分だけ描く
  function setHeadPartial(ref, key, paths, f) {
    const hp = ref.geo.pts.slice(0, 2), k = clamp(f * ref.geo.len / (LIB.polyLen(hp) || 1), 0, 1);
    setD(ref, key, paths, pathD(k >= 1 ? hp : partialPts(hp, k)));
  }

  // ---------------------------------------------------------------- 1 コマ
  // f: { sa, sb（前と今の状態）, rdA, rdB（redraw の回数）, va（前に出ていたか）, oa, ob（前と今の不透明度）, p（切り替えの進み）,
  //      pDraw（伸びの進み）, past（delay を過ぎたか）, grown（このステップで grow したか） }
  function modeOf(ed, f) {
    const again = f.sa === 'active' && f.sb === 'active' && f.rdA !== f.rdB; // redraw
    const enter = f.sb === 'active' && (f.sa !== 'active' || again), stay = f.sb === 'active' && f.sa === 'active' && !again;
    const leave = f.sa === 'active' && f.sb !== 'active';
    // hidden から plain にして grow した線は、普通の見た目のまま伸びて出る
    const plainIn = !enter && f.grown && f.sb === 'plain' && !f.va && ed.draw !== false;
    return { again, enter, stay, leave, plainIn, fromHidden: enter && !f.va && ed.draw !== false };
  }
  // 下の線（状態の見た目）と、その不透明度
  function baseOf(m, f, draw) {
    if (m.enter) return [EDGE_LOOK[m.again ? 'done' : f.sa], m.fromHidden ? 0 : 1 - draw];
    if (m.stay) return [EDGE_LOOK.active, 0];
    if (m.leave) return [EDGE_LOOK[f.sb], f.p];
    if (m.plainIn) return [EDGE_LOOK.plain, 1];
    return [mixLook(EDGE_LOOK[f.sa], EDGE_LOOK[f.sb], f.p), 1];
  }
  function paintEdge(ref, ed, f) {
    const m = modeOf(ed, f);
    const o = m.fromHidden || m.plainIn ? (f.past ? f.ob : 0) : lerp(f.oa, f.ob, f.p);
    const draw = ed.draw === false ? 1 : m.enter || m.plainIn ? f.pDraw : 1;
    const act0 = m.enter ? (ed.draw === false ? f.p : 1) : m.stay ? 1 : m.leave ? 1 - f.p : 0;
    // 形を途中で切って描く線（dotted・plain で伸びる線）は、伸び始める前は描かない（長さ 0 の線の丸い端が点に見える）
    const unborn = draw <= 0;
    const [look, base0] = baseOf(m, f, draw);
    const baseO = m.plainIn && unborn ? 0 : base0, actO = ed.dotted && unborn ? 0 : act0;
    // tone の線は、どの状態でも線の色を変えない（点線・✕・不透明度は状態のまま）
    const col = ref.sty && ref.sty.tone ? toneRgb(ref.sty.tone) : rgbStr(look.col), w = ref.sty ? ref.sty.w : look.w;
    ref.g.setAttribute('opacity', o.toFixed(3));
    ref.g.style.display = o < 0.002 ? 'none' : '';
    paintBase(ref, ed, look, col, w, baseO, m.plainIn ? draw : 1);
    paintArrows(ref, col, baseO, actO, draw, m.plainIn);
    paintMarks(ref, col, w, baseO, actO, draw, m.plainIn);
    const acts = ref.head ? ref.acts.filter(p => p !== ref.glow) : ref.acts; // headTone の線の光は paintHead が伸ばす
    if (ed.dotted) setPartial(ref, 'act', acts, draw);
    else {
      const off = (ref.geo.len * (1 - draw)).toFixed(1);
      acts.forEach(p => p.setAttribute('stroke-dashoffset', off));
    }
    ref.acts.forEach(p => p.setAttribute('opacity', (p === ref.glow ? actO * GLOW.opacity : actO).toFixed(3)));
    paintHead(ref, ed, baseO, actO, draw, m.plainIn ? draw : 1);
    const xa = f.sa === 'problem' ? 1 : 0, xb = f.sb === 'problem' ? 1 : 0;
    ref.xg.setAttribute('opacity', lerp(xa, xb, f.p).toFixed(3));
    if (ref.lab) {
      placeAnchored(ref.lab, ...ref.labAt);
      // 横の札は、線が札の所まで伸びてから出る（伸びを待たずに出ると、線より先に字が浮く）。on の札は線の不透明度のまま
      const lin = ref.side && (m.fromHidden || m.plainIn) ? LIB.labelIn(draw, ref.labF) : 1;
      ref.lab.style.opacity = (o * lin).toFixed(3);
    }
  }
  // 下の線（lane は縁と芯。縁は ink のまま、点線と不透明度と伸びは芯と同じ）
  function paintBase(ref, ed, look, col, w, baseO, f) {
    const dash = (look.dash || ed.dotted) ? (ref.sty && ref.sty.lane ? LANE.dash : DASH) : 'none';
    ref.base.setAttribute('stroke', col);
    ref.base.setAttribute('stroke-width', w);
    ref.bases.forEach(p => {
      p.setAttribute('stroke-dasharray', dash);
      p.setAttribute('opacity', baseO.toFixed(3));
    });
    setPartial(ref, 'base', ref.bases, f);
  }
  // 最初の区間（headTone）: 下の線と同じ点線・不透明度・伸び、active の芯は線全体の active の線と同じ伸び・不透明度。
  // 線の光は最初の区間のあとから始まるので、同じ時刻に同じ所まで伸びるよう、区間の長さ skip だけずらす
  function paintHead(ref, ed, baseO, actO, draw, baseF) {
    const h = ref.head;
    if (!h) return;
    h.base.setAttribute('stroke-dasharray', ref.base.getAttribute('stroke-dasharray'));
    h.base.setAttribute('opacity', baseO.toFixed(3));
    setHeadPartial(ref, 'headBase', [h.base], baseF);
    const len = ref.geo.len;
    if (ed.dotted) setHeadPartial(ref, 'headAct', [h.act], draw);
    else h.act.setAttribute('stroke-dashoffset', (len * (1 - draw)).toFixed(1));
    h.act.setAttribute('opacity', actO.toFixed(3));
    if (!ref.glow) return;
    const rest = ref.geo.pts.slice(1), k = clamp((draw * len - h.skip) / (len - h.skip || 1), 0, 1);
    if (ed.dotted) setD(ref, 'glow', [ref.glow], pathD(k >= 1 ? rest : partialPts(rest, k)));
    else ref.glow.setAttribute('stroke-dashoffset', (len * (1 - draw) + h.skip).toFixed(1));
  }
  // 矢印の三角: 終わりの三角は伸びきる直前に出る。始まりの三角（arrow: 'both'）は伸び始めに出る
  function paintArrows(ref, col, baseO, actO, draw, plainIn) {
    const endIn = clamp((draw - 0.85) / 0.15, 0, 1), startIn = clamp(draw / 0.1, 0, 1);
    if (ref.arB) { ref.arB.setAttribute('fill', col); ref.arB.setAttribute('opacity', (baseO * (plainIn ? endIn : 1)).toFixed(3)); }
    if (ref.arA) ref.arA.setAttribute('opacity', (actO * endIn).toFixed(3));
    if (ref.arB2) { ref.arB2.setAttribute('fill', col); ref.arB2.setAttribute('opacity', (baseO * (plainIn ? startIn : 1)).toFixed(3)); }
    if (ref.arA2) ref.arA2.setAttribute('opacity', (actO * startIn).toFixed(3));
  }
  // 端の記号（矢印の三角と同じ出し方: 始まりの記号は伸び始めに、終わりの記号は伸びきる直前に）
  function paintMarks(ref, col, w, baseO, actO, draw, plainIn) {
    const inOf = { from: clamp(draw / 0.1, 0, 1), to: clamp((draw - 0.85) / 0.15, 0, 1) };
    Object.entries(ref.marks).forEach(([k, mk]) => {
      mk.b.setAttribute('stroke', col);
      mk.b.setAttribute('stroke-width', w);
      mk.b.setAttribute('opacity', (baseO * (plainIn ? inOf[k] : 1)).toFixed(3));
      mk.acts.forEach(p => p.setAttribute('opacity', (actO * inOf[k]).toFixed(3)));
    });
  }

  global.EP.edges = { EDGE_LOOK, DASH, EDGE_TONES, EDGE_WEIGHTS, LANE, THIN_W, GLOW, buildEdge, setEdgeGeo, paintEdge };
})(typeof window !== 'undefined' ? window : globalThis);
