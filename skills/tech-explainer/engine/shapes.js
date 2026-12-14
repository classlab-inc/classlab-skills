/* 解説動画エンジンの図形のノードと一時の効果（engine/shapes.js）。
 * kind: 'arrow'（起点から伸びる矢印）・'arc'（2 つの向きのあいだの弧）・'bar'（一覧の 1 行の棒。正は右へ強調の色、負は左へ警告の色）・
 *   'span'（帯。始まりと終わりがある棒。横長は左から右へ、縦長は上から下へ伸びる。第 3 回）と、
 * motion の ripple（同心円が広がって消える）・packet（線の上を札が進む。線の札の所では消える）を描く。形は全部、渡された時刻の姿（pose）だけから決まる。
 * resolveGeom は build（検証）と engine（描画）の両方が使う（矢印の端点と弧の中心を座標にし、はみ出しの検査のための x・y・w・h を決める）。
 */
(function (global) {
  'use strict';
  const LIB = global.EP.lib;
  const { W, H, THEME, clamp, lerp, easeBy, rgbStr, rgbaStr, mixColor, rich, el, svgEl, place, placeAnchored, pt, fmtNum, pointAt, svgIcon, ICONS } = LIB;
  const GEOM = ['arrow', 'arc'];          // 箱を持たない図形（重なりと線の横切りの検査から外す）
  const ARROW_W = 6, HEAD_L = 24, HEAD_W = 14;
  const BAR = { valueW: 130, gap: 18, pad: 14, thick: 0.5, maxThick: 30 }; // pad: 行の左右の余白（字が行の枠に付かないように）

  // 状態 → 図形の色。col: 線・棒の色、neg: 負の棒の色、out: 縁（ink）の濃さ、fg: 字の色、idl: idle らしさ（帯 span だけが使う）
  const GEOM_LOOK = {
    idle: { col: 'gray', neg: 'gray', out: 0, fg: 'gray', fill: 0, idl: 1 },
    next: { col: 'ink', neg: 'warn', out: 0, fg: 'ink', fill: 0, idl: 0 },
    active: { col: 'accent', neg: 'warn', out: 1, fg: 'ink', fill: 1, idl: 0 },
    done: { col: 'done', neg: 'warn', out: 0, fg: 'ink', fill: 0.6, idl: 0 },
    back: { col: 'done', neg: 'warn', out: 0, fg: 'ink', fill: 0, idl: 0 },
    problem: { col: 'warn', neg: 'warn', out: 0, fg: 'ink', fill: 0, idl: 0 },
    plain: { col: 'ink', neg: 'warn', out: 0, fg: 'ink', fill: 0, idl: 0 },
  };

  // ---------------------------------------------------------------- 端点と枠（build と engine の両方）
  const centerOf = n => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 });
  function toward(a, b, g) {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    return d > g ? { x: a.x + (b.x - a.x) / d * g, y: a.y + (b.y - a.y) / d * g } : { ...a };
  }
  // 矢印の起点・先と、弧の中心を座標にする。ノードの id を指したら、その真ん中（先は点の半径＋4px 手前で止める）
  function resolveGeom(nodes) {
    const byId = {};
    nodes.forEach(n => { byId[n.id] = n; });
    const point = v => (typeof v === 'string' ? (byId[v] && byId[v].w != null ? centerOf(byId[v]) : null) : v == null ? null : pt(v));
    const arrows = {};
    const out = nodes.map(n => {
      if (n.kind !== 'arrow') return n;
      const a = point(n.from), b = point(n.to);
      if (!a || !b) return { ...n, p0: a || { x: 0, y: 0 }, p1: b || { x: 0, y: 0 }, x: 0, y: 0, w: 0, h: 0, geomError: true };
      const T = typeof n.to === 'string' ? byId[n.to] : null;
      const toGap = typeof n.toGap === 'number' ? n.toGap : T ? Math.min(T.w, T.h) / 2 + 4 : 0;
      const p0 = typeof n.fromGap === 'number' ? toward(a, b, n.fromGap) : a;
      const p1 = toward(b, a, toGap);
      const pad = 16;
      const r = { ...n, p0, p1, x: Math.min(p0.x, p1.x) - pad, y: Math.min(p0.y, p1.y) - pad, w: Math.abs(p1.x - p0.x) + pad * 2, h: Math.abs(p1.y - p0.y) + pad * 2 };
      arrows[n.id] = r;
      return r;
    });
    return out.map(n => {
      if (n.kind !== 'arc') return n;
      const between = Array.isArray(n.between) ? n.between.map(id => arrows[id]) : null;
      const c = between && between[0] ? between[0].p0 : point(n.center);
      if (!c) return { ...n, c: { x: 0, y: 0 }, x: 0, y: 0, w: 0, h: 0, geomError: true };
      const r = typeof n.r === 'number' ? n.r : 90;
      return { ...n, c, r, x: c.x - r, y: c.y - r, w: r * 2, h: r * 2 };
    });
  }

  // ---------------------------------------------------------------- 矢印
  function buildArrow(n) {
    const box = el('div', 'nd k-arrow');
    place(box, 0, 0, 0, 0);
    const svg = svgEl('svg', { class: 'geo', width: W, height: H, viewBox: `0 0 ${W} ${H}` });
    const out = svgEl('path', { fill: 'none', 'stroke-linecap': 'round' });
    const line = svgEl('path', { fill: 'none', 'stroke-linecap': 'round' });
    const head = svgEl('polygon', { 'stroke-linejoin': 'round' });
    [out, line, head].forEach(x => svg.appendChild(x));
    box.appendChild(svg);
    return { el: box, n, kind: 'arrow', out, line, head, lines: {}, lbv: [], cvs: [] };
  }
  function clearArrow(ref) {
    [ref.out, ref.line].forEach(p => p.setAttribute('d', ''));
    ref.head.setAttribute('points', '');
  }
  // 矢印の今の向き（度。右が 0、反時計回り）
  const angleOf = (a, b) => Math.atan2(-(b.y - a.y), b.x - a.x) * 180 / Math.PI;
  function applyArrow(ref, v, o, pose) {
    const n = ref.n, S = n.p0, T = pose.tip, g = clamp(pose.g, 0, 1);
    const w = n.width || ARROW_W, hl = HEAD_L * w / ARROW_W, hw = HEAD_W * w / ARROW_W;
    ref.el.style.opacity = o.toFixed(3);
    ref.el.style.display = o < 0.002 || g < 0.01 ? 'none' : '';
    // 色と太さは毎コマ入れる（形の有無に関わらず、DOM が時刻だけで決まるように）
    ref.line.setAttribute('stroke', rgbStr(v.col));
    ref.line.setAttribute('stroke-width', w);
    ref.out.setAttribute('stroke', rgbStr('ink'));
    ref.out.setAttribute('stroke-width', w + 4);
    ref.out.setAttribute('opacity', v.out.toFixed(3));
    ref.head.setAttribute('fill', rgbStr(v.col));
    ref.head.setAttribute('stroke', rgbStr(mixColor(v.col, 'ink', v.out)));
    ref.head.setAttribute('stroke-width', 2);
    const E = { x: lerp(S.x, T.x, g), y: lerp(S.y, T.y, g) };
    const len = Math.hypot(E.x - S.x, E.y - S.y);
    if (len < 1) { clearArrow(ref); return; } // 描かないときは形を消す（前のコマの形を残さない）
    const dx = (E.x - S.x) / len, dy = (E.y - S.y) / len, k = Math.min(1, len / (hl * 1.6));
    const back = { x: E.x - dx * hl * k, y: E.y - dy * hl * k };
    const d = `M${S.x.toFixed(1)} ${S.y.toFixed(1)}L${(back.x + dx * 3).toFixed(1)} ${(back.y + dy * 3).toFixed(1)}`;
    const nx = -dy, ny = dx;
    const pts = `${E.x.toFixed(1)},${E.y.toFixed(1)} ${(back.x + nx * hw * k).toFixed(1)},${(back.y + ny * hw * k).toFixed(1)} ${(back.x - nx * hw * k).toFixed(1)},${(back.y - ny * hw * k).toFixed(1)}`;
    ref.line.setAttribute('d', d);
    ref.out.setAttribute('d', d);
    ref.head.setAttribute('points', pts);
  }

  // ---------------------------------------------------------------- 弧（2 本の矢印の角度の差など）
  function buildArc(n) {
    const box = el('div', 'nd k-arc');
    place(box, 0, 0, 0, 0);
    const svg = svgEl('svg', { class: 'geo', width: W, height: H, viewBox: `0 0 ${W} ${H}` });
    const wedge = svgEl('path', { stroke: 'none' });
    const arc = svgEl('path', { fill: 'none', 'stroke-linecap': 'round' });
    svg.appendChild(wedge);
    svg.appendChild(arc);
    box.appendChild(svg);
    const ref = { el: box, n, kind: 'arc', wedge, arc, lines: {}, lbv: [], cvs: [] };
    if (n.label) { ref.lab = el('div', 'arclabel', rich(n.label)); box.appendChild(ref.lab); }
    return ref;
  }
  const polar = (c, r, deg) => ({ x: c.x + r * Math.cos(deg * Math.PI / 180), y: c.y - r * Math.sin(deg * Math.PI / 180) });
  // angles: [a0, a1]（度）。g の割合だけ a0 から a1 へ開く（短いほうの向き）
  function applyArc(ref, v, o, g, angles) {
    const n = ref.n, c = n.c, r = n.r;
    let [a0, a1] = angles;
    let da = a1 - a0;
    while (da > 180) da -= 360;
    while (da < -180) da += 360;
    const a = a0 + da * clamp(g, 0, 1);
    ref.el.style.opacity = o.toFixed(3);
    ref.el.style.display = o < 0.002 || g < 0.01 || Math.abs(da) < 0.5 ? 'none' : '';
    const p0 = polar(c, r, a0), p1 = polar(c, r, a);
    const sweep = da > 0 ? 0 : 1;
    const arcD = `M${p0.x.toFixed(1)} ${p0.y.toFixed(1)}A${r} ${r} 0 0 ${sweep} ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    ref.arc.setAttribute('d', arcD);
    ref.arc.setAttribute('stroke', rgbStr(v.col));
    ref.arc.setAttribute('stroke-width', n.width || 5);
    ref.wedge.setAttribute('d', `M${c.x} ${c.y}L${p0.x.toFixed(1)} ${p0.y.toFixed(1)}A${r} ${r} 0 0 ${sweep} ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}Z`);
    ref.wedge.setAttribute('fill', rgbaStr(v.col, 0.18 * v.fill));
    if (ref.lab) {
      const m = polar(c, r + 30, a0 + (a - a0) / 2);
      placeAnchored(ref.lab, m.x, m.y, -50, -50);
      ref.lab.style.color = rgbStr(v.fg);
      ref.lab.style.opacity = clamp((g - 0.5) * 2, 0, 1).toFixed(3);
    }
  }

  // ---------------------------------------------------------------- 棒（一覧の 1 行: 字・棒・数）
  function barGeom(n) {
    const size = n.size || 28;
    const labelW = typeof n.labelW === 'number' ? n.labelW : Math.round(n.w * 0.36);
    const x0 = BAR.pad + labelW + BAR.gap, x1 = n.w - BAR.pad - BAR.valueW - BAR.gap;
    const min = typeof n.min === 'number' ? n.min : -1, max = typeof n.max === 'number' ? n.max : 1;
    const z = x0 + (0 - min) / (max - min || 1) * (x1 - x0);
    const th = Math.min(BAR.maxThick, n.h * BAR.thick), y = (n.h - th) / 2;
    return { size, labelW, x0, x1, min, max, z, th, y };
  }
  function buildBar(n) {
    const G = barGeom(n);
    const box = el('div', 'nd k-bar');
    place(box, n.x, n.y, n.w, n.h);
    const svg = svgEl('svg', { class: 'skin', width: n.w, height: n.h, viewBox: `0 0 ${n.w} ${n.h}` });
    const hole = svgEl('rect', { x: G.x0, y: G.y, width: G.x1 - G.x0, height: G.th, rx: 6, fill: 'none', 'stroke-width': 2.5, 'stroke-dasharray': '9 7' });
    const base = svgEl('path', { d: `M${G.x0} ${n.h / 2}H${G.x1}`, 'stroke-width': 2, fill: 'none' });
    const zero = svgEl('path', { d: `M${G.z} ${G.y - 8}V${G.y + G.th + 8}`, 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' });
    [hole, base, zero].forEach(x => svg.appendChild(x));
    const sides = [];
    if (THEME.depth.on && THEME.depth.size > 0) for (let i = 0; i < 4; i++) { const s = svgEl('rect', { rx: 4 }); svg.appendChild(s); sides.push(s); }
    const bar = svgEl('rect', { rx: 4, 'stroke-width': 2 });
    svg.appendChild(bar);
    box.appendChild(svg);
    const lab = el('div', 'bl', rich(n.label || ''));
    lab.style.left = `${BAR.pad}px`;
    lab.style.width = `${G.labelW}px`;
    lab.style.fontSize = `${G.size}px`;
    const val = el('div', 'bv');
    val.style.right = `${BAR.pad}px`;
    val.style.width = `${BAR.valueW}px`;
    val.style.fontSize = `${G.size}px`;
    box.appendChild(lab);
    box.appendChild(val);
    return { el: box, n, kind: 'bar', G, svg, hole, base, zero, sides: sides.reverse(), bar, lab, val, texts: [lab, val], lines: {}, lbv: [], cvs: [] };
  }
  // pose.v: 値、pose.g: 伸び（0〜1）。表の数は v×g（伸びながら数える）
  function applyBar(ref, v, o, pose, digits, hasGrow) {
    const n = ref.n, G = ref.G, g = clamp(pose.g, 0, 1), cur = clamp(pose.v * g, G.min, G.max); // 行き過ぎ（ease back）でも棒は枠の外へ出さない
    ref.el.style.opacity = o.toFixed(3);
    ref.el.style.display = o < 0.002 ? 'none' : '';
    ref.el.style.color = rgbStr(v.fg);
    const neg = cur < 0;
    const span = neg ? (G.z - G.x0) * (cur / (G.min || -1)) : (G.x1 - G.z) * (cur / (G.max || 1));
    const x = neg ? G.z - span : G.z, w = Math.max(0, span);
    const col = neg ? v.neg : v.col;
    ref.bar.setAttribute('x', x.toFixed(1));
    ref.bar.setAttribute('y', G.y.toFixed(1));
    ref.bar.setAttribute('width', w.toFixed(1));
    ref.bar.setAttribute('height', G.th.toFixed(1));
    ref.bar.setAttribute('fill', rgbStr(col));
    ref.bar.setAttribute('stroke', rgbaStr('ink', v.out * 0.9));
    ref.bar.setAttribute('opacity', w > 0.5 ? '1' : '0');
    const D = THEME.depth, side = rgbStr(mixColor(col, 'shade', D.side));
    ref.sides.forEach((s, i) => {
      const off = (D.size * 0.6 * (i + 1) / ref.sides.length).toFixed(2);
      s.setAttribute('x', x.toFixed(1)); s.setAttribute('y', G.y.toFixed(1));
      s.setAttribute('width', w.toFixed(1)); s.setAttribute('height', G.th.toFixed(1));
      s.setAttribute('transform', `translate(${off} ${off})`);
      s.setAttribute('fill', side);
      s.setAttribute('opacity', w > 0.5 ? '1' : '0');
    });
    // まだ測っていない行は、点線の空き枠（伸びるにつれて消える）
    ref.hole.setAttribute('stroke', rgbStr('gray'));
    ref.hole.setAttribute('opacity', (hasGrow ? 1 - g : 0).toFixed(3));
    ref.base.setAttribute('stroke', rgbStr('gray'));
    ref.base.setAttribute('opacity', (hasGrow ? g : 1).toFixed(3));
    ref.zero.setAttribute('stroke', rgbStr(mixColor('gray', 'ink', 0.5)));
    const text = fmtNum(cur, digits);
    if (ref.val.textContent !== text) ref.val.textContent = text;
    ref.val.style.opacity = (hasGrow ? clamp(g * 4, 0, 1) : 1).toFixed(3);
  }

  // ---------------------------------------------------------------- 帯（span。第 3 回）
  // 始まりと終わりがある棒（時間軸の帯・目盛りの線・区切りの点線）。今の棒（bar）は 0 から伸びる一覧の 1 行なので、別の kind にした。
  // 横長（w ≥ h）は左から右へ、縦長は上から下へ伸びる（grow の g）。塗りは書いた色のまま状態で変えない（idle だけ白に寄せて点線の縁）。
  // 厚みは付けない（元の tech の時間軸・日程表の棒は平ら）。字（label）は帯の中の真ん中に、伸びきる直前に出る
  const SPAN = { maxR: 16, sw: 3, glowW: 16, idleFade: 0.8, labelFrom: 0.8, size: 26, dash: '9 7', lineDash: [14, 10] };
  const paintColor = LIB.tintColor;
  function spanGeom(n, g) {
    const k = clamp(g == null ? 1 : g, 0, 1), across = n.w >= n.h, short = Math.min(n.w, n.h);
    const r = typeof n.radius === 'number' ? Math.min(n.radius, short / 2) : Math.min(short / 2, SPAN.maxR);
    return across ? { x: 0, y: 0, w: n.w * k, h: n.h, r } : { x: 0, y: 0, w: n.w, h: n.h * k, r };
  }
  // v は GEOM_LOOK を混ぜたもの（idl: idle らしさ・out: active らしさ）。fill 面・stroke と edge 縁の色と不透明度・glow 光・dash・fg 字。
  // dotted は塗らずに真ん中の点線（line・lineColor。太さは短い辺）
  function spanPaint(n, v) {
    const idl = clamp(v.idl || 0, 0, 1), act = clamp(v.out || 0, 0, 1), base = paintColor(n.fill || 'accent');
    const fg = mixColor(n.fill === 'ink' ? 'white' : 'ink', 'gray', idl);
    if (n.dotted) return { line: true, lineColor: mixColor(base, 'gray', idl), fill: base, edge: 0, glow: act, stroke: 'ink', dash: null, fg };
    return { line: false, fill: mixColor(base, 'white', idl * SPAN.idleFade), stroke: mixColor('ink', 'gray', idl), edge: clamp(idl + act, 0, 1),
      glow: act, dash: idl > 0.5 ? SPAN.dash : null, fg };
  }
  function buildSpan(n) {
    const box = el('div', 'nd k-span');
    place(box, n.x, n.y, n.w, n.h);
    const svg = svgEl('svg', { class: 'skin', width: n.w, height: n.h, viewBox: `0 0 ${n.w} ${n.h}` });
    const glow = svgEl('rect', { fill: 'none', stroke: THEME.hex.accent });
    const main = svgEl('rect', { 'stroke-width': SPAN.sw });
    const line = svgEl('path', { fill: 'none', 'stroke-linecap': 'butt' });
    [glow, main, line].forEach(x => svg.appendChild(x));
    box.appendChild(svg);
    const lab = n.label ? el('div', 'spl', rich(n.label)) : null;
    if (lab) { lab.style.fontSize = `${n.size || SPAN.size}px`; box.appendChild(lab); }
    return { el: box, n, kind: 'span', svg, glow, main, line, lab, texts: lab ? [lab] : [], lines: {}, lbv: [], cvs: [] };
  }
  function applySpan(ref, v, o, pose) {
    const n = ref.n, g = pose && pose.g != null ? pose.g : 1, G = spanGeom(n, g), P = spanPaint(n, v), on = G.w > 0.5 && G.h > 0.5;
    ref.el.style.opacity = o.toFixed(3);
    ref.el.style.display = o < 0.002 ? 'none' : '';
    const rect = (x, pad) => ['x', 'y', 'width', 'height', 'rx'].forEach((a, i) => x.setAttribute(a, [G.x - pad, G.y - pad, G.w + pad * 2, G.h + pad * 2, G.r + pad][i].toFixed(1)));
    rect(ref.main, 0);
    rect(ref.glow, 0);
    ref.main.setAttribute('fill', rgbStr(P.fill));
    ref.main.setAttribute('stroke', rgbStr(P.stroke));
    ref.main.setAttribute('stroke-opacity', P.edge.toFixed(3));
    ref.main.setAttribute('stroke-dasharray', P.dash || 'none');
    ref.main.setAttribute('opacity', on && !P.line ? '1' : '0');
    ref.glow.setAttribute('stroke-width', String(SPAN.sw + SPAN.glowW));
    ref.glow.setAttribute('opacity', on ? (P.glow * 0.45).toFixed(3) : '0');
    // 点線: 横長は真ん中の横線、縦長は真ん中の縦線（線の太さは短い辺）
    const across = n.w >= n.h, t = Math.min(n.w, n.h);
    ref.line.setAttribute('d', across ? `M0 ${n.h / 2}H${G.w.toFixed(1)}` : `M${n.w / 2} 0V${G.h.toFixed(1)}`);
    ref.line.setAttribute('stroke', rgbStr(P.lineColor || P.fill));
    ref.line.setAttribute('stroke-width', String(t));
    ref.line.setAttribute('stroke-dasharray', SPAN.lineDash.map(x => Math.max(x, t)).join(' '));
    ref.line.setAttribute('opacity', on && P.line ? '1' : '0');
    if (ref.lab) {
      ref.lab.style.color = rgbStr(P.fg);
      ref.lab.style.opacity = clamp((g - SPAN.labelFrom) / (1 - SPAN.labelFrom), 0, 1).toFixed(3);
    }
  }

  // ---------------------------------------------------------------- 一時の効果（ripple・packet）
  // packet の size（図の大きさ size で大きくした図の trace の札）: 字の大きさと高さ（アイコンだけの札は幅も）を style に書く。
  // 書かない札は engine.css の .pkt のまま（RAG の動画の札は変わらない）。大きさは lib.js の packetDims（figures.js の札の見張りと同じ）
  function sizePacket(p, m) {
    if (m.size == null) return;
    const d = LIB.packetDims(m.size);
    p.style.fontSize = `${d.size}px`;
    p.style.height = `${d.h}px`;
    p.style.borderRadius = `${d.h / 2}px`;
    if (!m.text) p.style.width = `${d.h}px`;
  }
  function buildFx(sc, fxSvg, topLayer) {
    const out = {};
    sc.steps.forEach((s, k) => (s.motion || []).forEach(m => {
      const uid = `${k}-${m.index}`;
      if (m.do === 'ripple') {
        const rings = [];
        for (let i = 0; i < (m.rings || 2); i++) { const r = svgEl('rect', { fill: 'none', stroke: THEME.hex.accent }); r.style.display = 'none'; fxSvg.appendChild(r); rings.push(r); }
        out[uid] = { kind: 'ripple', rings };
      } else if (m.do === 'packet') {
        const tone = ['dark', 'lime', 'light'].includes(m.tone) ? m.tone : 'lime';
        const ic = m.icon && ICONS[m.icon] ? svgIcon(ICONS[m.icon]) : '';
        const p = el('div', `pkt tone-${tone}${m.text ? '' : ' icon-only'}`, `${ic}${m.text ? `<span>${rich(m.text)}</span>` : ''}`);
        p.style.display = 'none';
        sizePacket(p, m);
        topLayer.appendChild(p);
        out[uid] = { kind: 'packet', el: p, on: m.on, text: m.text || m.icon || '' }; // on・text は check の検査（動きの途中の重なり）が使う
      }
    }));
    return out;
  }
  // packet が自分の線の札（線の真ん中）に近づくと消え、札を過ぎるとまた出る（札の字を隠さない）。札とのすき間 px で不透明度を決める。
  // 消えるのは印 labelFade のある packet（型の trace が付ける）だけ。自分で書いた packet は消さない（札に重なれば check が知らせる）
  const LABEL_FADE = 20;
  function labelFade(el, p, lab) {
    if (!lab) return 1;
    const gx = Math.abs(p.x - lab.x) - (el.offsetWidth + lab.w) / 2, gy = Math.abs(p.y - lab.y) - (el.offsetHeight + lab.h) / 2;
    return clamp(Math.max(gx, gy) / LABEL_FADE, 0, 1);
  }
  // list: その時刻の効果（{ it, t }。t は動きの始まりからの秒）。rectOf(id) は今の矩形、geoOf(edgeId) は今の線の形、
  // labelOf(edgeId) は線の札の真ん中と大きさ（{ x, y, w, h }。札が無い・出ていなければ null）
  function applyFx(fxEls, list, rectOf, geoOf, labelOf) {
    // まず全部を決まった「出ていない」姿に戻す（前のコマの場所を残さない）
    Object.values(fxEls).forEach(f => {
      if (f.kind === 'ripple') f.rings.forEach(r => { r.style.display = 'none'; ['x', 'y', 'width', 'height', 'rx', 'stroke-width', 'opacity'].forEach(a => r.setAttribute(a, '0')); });
      else { f.el.style.display = 'none'; place(f.el, 0, 0); f.el.style.opacity = '0'; }
    });
    list.forEach(({ it, t }) => {
      const f = fxEls[it.uid];
      if (!f) return;
      if (f.kind === 'ripple') {
        const r = rectOf(it.on);
        if (!r) return;
        const big = Math.max(r.w, r.h) > 90, size = it.size || 70;
        f.rings.forEach((ring, i) => {
          const q = (t - i * global.EP.motion.RING_GAP) / it.dur;
          if (q <= 0 || q >= 1) return;
          const d = size * easeBy(it.ease || 'out', q);
          const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
          const hw = big ? r.w / 2 + 6 + d : Math.max(r.w, r.h) / 2 + 4 + d, hh = big ? r.h / 2 + 6 + d : hw;
          ring.setAttribute('x', (c.x - hw).toFixed(1)); ring.setAttribute('y', (c.y - hh).toFixed(1));
          ring.setAttribute('width', (hw * 2).toFixed(1)); ring.setAttribute('height', (hh * 2).toFixed(1));
          ring.setAttribute('rx', (big ? 16 + d : hw).toFixed(1));
          ring.setAttribute('stroke-width', (6 - 4 * q).toFixed(2));
          ring.setAttribute('opacity', ((1 - q) * 0.9).toFixed(3));
          ring.style.display = '';
        });
        return;
      }
      const q = t / it.dur;
      const geo = geoOf(it.on);
      if (!geo || q <= 0 || q >= 1) return;
      const fpos = easeBy(it.ease, q), p = pointAt(geo.pts, it.reverse ? 1 - fpos : fpos);
      f.el.style.display = '';
      placeAnchored(f.el, p.x, p.y, -50, -50);
      const near = it.labelFade && labelOf ? labelFade(f.el, p, labelOf(it.on)) : 1;
      f.el.style.opacity = Math.min(1, q / 0.12, (1 - q) / 0.12, near).toFixed(3);
    });
  }

  global.EP.shapes = { GEOM, GEOM_LOOK, resolveGeom, buildArrow, applyArrow, angleOf, buildArc, applyArc, buildBar, applyBar, SPAN, spanGeom, spanPaint, buildSpan, applySpan, buildFx, applyFx };
})(typeof window !== 'undefined' ? window : globalThis);
