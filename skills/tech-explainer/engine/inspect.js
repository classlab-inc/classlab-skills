/* 解説動画エンジンの DOM の検査（engine/inspect.js）。check.mjs が window.__inspect(opt) で呼ぶ。
 * 今の時刻の姿を調べ、見つけたものを日本語の文の配列で返す。再生には使わない（撮影と確かめのためだけ）。
 *   重なり: ノードの重なり・文字が箱からはみ出す・バッジ／線の札／枠の札の重なりとステージ外・線がノードやバッジを横切る・字幕のはみ出し
 *   余白（文は「余白が足りない: 」で始まる。目安は engine.js の MARGIN。疑似 3D の厚みは箱の外形に含める）:
 *     箱の字（label・sub・行・アイコン・出ている ✓）と枠（左右 padX・上下 padY。書類と付箋の折れ角には字を置かない）／
 *     箱と箱（gap）／箱と、それを囲む panel・frame の内側の線（inset）／箱がステージの端を越える（厚みと ✕ の丸を含む）／
 *     箱と見出し・小見出し・状態バッジ・字幕・下の帯（chrome）／バッジ・線の札・枠の札と、ほかの箱・バッジ・見出しなど（badge）
 *   opt.mid（動きの途中。check が move・pop・packet・reorder の途中と、ステップの切り替えの途中で呼ぶ）: 重なりだけを見る
 *     （余白・字のはみ出し・字幕・線の横切りは見ない）。ノードは pop の拡大縮小も含めた今の DOM の矩形。packet の札がノード・札に
 *     重なるのもここで見る。文は「動きの途中: 」で始まる
 * ノードの場所は今の場所（move で動いたあと）。矢印と弧（GEOM）は箱を持たないので外す。棒（bar）と帯（span）は一覧の行・時間軸の帯なので余白の検査から外す。
 * 重なってよい印（半透明の円 translucent・overlap: true）の箱は、重なり・余白・線の横切りの検査から外す（free）。
 * 形のある箱（shape: 丸・ひし形・円柱）は、字と枠の余白を形の内側の四角（lib.js の innerRect）で測り、線の横切りは形の中に入ったかで見る。
 * 重なり（止まった姿・動きの途中）は、形でも外の四角で見る（形どうしが近いと多めに数える側に倒す）。
 * 章の扉は、題・bridge の横のはみ出しと、部品どうしの余白を見る。build.mjs が engine.js の後に読み込む。
 */
(function (global) {
  'use strict';
  const DEF_MARGIN = { padX: 16, padY: 10, gap: 24, inset: 16, chrome: 24, badge: 8 };
  const LIB = global.EP && global.EP.lib;
  const FOLD = 34; // 書類（右上）・付箋（右下）の折れ角の大きさ（nodes.js の shapeOf と同じ）
  const inter = (a, b, tol) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > tol && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > tol;
  const contains = (a, b) => b.x >= a.x - 1 && b.y >= a.y - 1 && b.x + b.w <= a.x + a.w + 1 && b.y + b.h <= a.y + a.h + 1;
  const shrink = (r, d) => ({ x: r.x + d, y: r.y + d, w: r.w - 2 * d, h: r.h - 2 * d });
  function union(rs) {
    const v = rs.filter(r => r && r.w > 0 && r.h > 0);
    if (!v.length) return null;
    const x0 = Math.min(...v.map(r => r.x)), y0 = Math.min(...v.map(r => r.y));
    const x1 = Math.max(...v.map(r => r.x + r.w)), y1 = Math.max(...v.map(r => r.y + r.h));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  // 2 つの矩形のすき間 px（重なっていれば負。横に並ぶなら横の、縦に並ぶなら縦のすき間、斜めなら角どうしの距離）
  function gapOf(a, b) {
    const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)), dy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
    return dx >= 0 && dy >= 0 ? Math.hypot(dx, dy) : Math.max(dx, dy);
  }
  const px = v => `${Math.round(v)}px`;
  // 重なってよい印（第 3 回）: 半透明の円（translucent）と overlap: true の箱（目盛りの区切りの点線など）。重なり・余白・線の横切りの検査から外す
  const free = n => !!(n && (n.overlap === true || n.translucent === true));
  const opa = e => { const v = parseFloat(e && e.style.opacity); return Number.isNaN(v) ? 1 : v; };

  function inspect(L, frame, M, opt) {
    const o = opt || {};
    const { W, STAGE, CARD_AREA, CAPTION, CONTAINERS, FRAMELESS, GEOM } = M;
    const MG = M.MARGIN || DEF_MARGIN;
    if (!L) return [];
    const fr = frame.getBoundingClientRect(), s = fr.width / W;
    const toL = r => ({ x: (r.left - fr.left) / s, y: (r.top - fr.top) / s, w: r.width / s, h: r.height / s });
    const shown = x => { let v = 1; for (let e = x; e && e !== L.el; e = e.parentElement) { if (e.style.display === 'none') return 0; v *= opa(e); } return v; };
    const textRect = x => { const rg = document.createRange(); rg.selectNodeContents(x); return toL(rg.getBoundingClientRect()); };
    if (L.door) return o.mid ? [] : inspectDoor(L, toL, textRect, MG);
    const out = [];
    const midTag = o.mid ? '動きの途中: ' : '';
    const rectOf = n => (o.mid ? toL(L.N[n.id].el.getBoundingClientRect()) : L.rectOf ? L.rectOf(n.id) : { x: n.x, y: n.y, w: n.w, h: n.h });
    const minShown = o.mid ? 0.3 : 0.05;
    const nodes = L.sc.nodes.filter(n => !(GEOM || []).includes(n.kind) && !free(n) && shown(L.N[n.id].el) > minShown)
      .map(n => { const q = rectOf(n); return { id: n.id, n, r: { x: q.x, y: q.y, w: q.w, h: q.h }, box: CONTAINERS.includes(n.kind) }; });
    // 動きの途中: 動いている（move・pop の途中の）ノードが、止まっているノードの「下」を通るとき（陰から出る・陰へ入る）は、
    // 上のノードに隠れるだけなので数えない。上を通るとき（字や枠の線に乗る）と、動いているものどうしは数える
    const moving = o.mid ? movingIds(L) : null;
    const below = (a, b) => paintOrder(L, a.n) < paintOrder(L, b.n);
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        if (!inter(a.r, b.r, 2)) continue;
        if ((a.box && contains(a.r, b.r)) || (b.box && contains(b.r, a.r))) continue;
        if (moving) {
          const ma = moving.has(a.id), mb = moving.has(b.id);
          if (ma !== mb && ((ma && below(a, b)) || (mb && below(b, a)))) continue;
        }
        out.push(`${midTag}ノードの重なり: ${a.id} と ${b.id}`);
      }
    }
    const overflowIds = new Set();
    if (!o.mid) {
      nodes.forEach(({ id, n, r }) => {
        const ref = L.N[id];
        const lim = FRAMELESS.includes(n.kind) ? shrink(r, -2) : shrink(r, 2);
        // label は差し替えの候補のうち、いま見えているものだけを見る（✓ のぶら下げも含めて箱に入っているか）
        const labels = (ref.lbv || []).filter(x => shown(x.el) > 0.05).map(x => x.lb);
        const texts = labels.concat(ref.sb ? [ref.sb] : []).concat(Object.values(ref.lines).filter(l => shown(l.el) > 0.05).map(l => l.el))
          .concat((ref.texts || []).filter(t => shown(t) > 0.05 && t.textContent));
        texts.forEach(t => {
          const tr = t.classList.contains('ln') ? toL(t.getBoundingClientRect()) : textRect(t);
          if (tr.w > 0 && !contains(lim, tr)) {
            overflowIds.add(id);
            out.push(`文字が箱からはみ出す: ${id}「${t.textContent.trim().slice(0, 20)}」（${Math.round(tr.x)},${Math.round(tr.y)} ${Math.round(tr.w)}×${Math.round(tr.h)} / 箱 ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.w)}×${Math.round(r.h)}）`);
          }
        });
      });
    }
    const fixed = [];
    if (L.ttl) fixed.push({ name: '見出し', r: textRect(L.ttl) });
    if (L.subttl) fixed.push({ name: '小見出し', r: textRect(L.subttl) });
    Object.values(L.status).forEach(x => { if (shown(x) > 0.5) fixed.push({ name: '状態バッジ', r: toL(x.getBoundingClientRect()) }); });
    Object.values(L.band).forEach(x => { if (shown(x) > 0.5) fixed.push({ name: '下の帯', r: toL(x.getBoundingClientRect()) }); });
    const caps = [];
    Object.values(L.caps).forEach(x => {
      if (shown(x) < 0.5) return;
      const tr = textRect(x);
      if (tr.w > 0) caps.push({ name: '字幕', r: tr });
      if (o.mid) return;
      if (tr.w > 1760) out.push(`字幕が横にはみ出す（${Math.round(tr.w)}px）`);
      if (x.textContent && x.innerHTML.split('\n').length > CAPTION.maxLines) out.push('字幕が 3 行以上');
    });
    for (let i = 0; i < fixed.length; i++) for (let j = i + 1; j < fixed.length; j++) if (inter(fixed[i].r, fixed[j].r, 2)) out.push(`${midTag}重なり: ${fixed[i].name} と ${fixed[j].name}`);
    nodes.forEach(nd => fixed.forEach(f => { if (inter(nd.r, f.r, 2)) out.push(`${midTag}重なり: ${nd.id} と ${f.name}`); }));
    // バッジ・線の札・枠の札（panel・frame などの tag。持ち主のノードは外して見る）
    const tags = [];
    Object.values(L.badges).forEach(bd => { if (shown(bd.el) > 0.5) tags.push({ name: `バッジ「${bd.b.text || bd.b.icon}」`, on: bd.b.on, r: toL(bd.el.getBoundingClientRect()) }); });
    // 線の札は、札が出ているときだけ数える（横の札〈labelPos〉は線が札の所まで伸びてから出るので、線より遅れて出る）
    Object.values(L.E).forEach(ref => { if (ref.lab && shown(ref.g) > 0.05 && parseFloat(ref.g.getAttribute('opacity')) > 0.05 && opa(ref.lab) > 0.05) tags.push({ name: `線の札「${ref.e.label}」`, on: ref.e.id, r: toL(ref.lab.getBoundingClientRect()) }); });
    nodes.forEach(nd => { const t = L.N[nd.id].tag; if (t && shown(t) > 0.5) tags.push({ name: `${nd.id} の枠の札「${t.textContent.trim().slice(0, 16)}」`, on: nd.id, r: toL(t.getBoundingClientRect()), nodeTag: true }); });
    const area = L.sc.layout === 'card' ? CARD_AREA : { x0: STAGE.x0 - 10, x1: STAGE.x1 + 10, y0: STAGE.y0 - 14, y1: STAGE.y1 + 6 };
    const ownerOf = t => L.lineOwner[t.on] || t.on;
    tags.forEach((t, i) => {
      const owner = ownerOf(t);
      if (!o.mid && !t.nodeTag && (t.r.x < area.x0 || t.r.x + t.r.w > area.x1 || t.r.y < area.y0 || t.r.y + t.r.h > area.y1)) out.push(`${t.name} がステージの外に出る`);
      nodes.forEach(nd => {
        if (nd.id === owner) return;
        if (nd.box && contains(nd.r, t.r)) return;
        if (inter(nd.r, t.r, 2)) out.push(`${midTag}${t.name} が ${nd.id} に重なる`);
      });
      fixed.forEach(f => { if (inter(f.r, t.r, 2)) out.push(`${midTag}${t.name} が ${f.name} に重なる`); });
      for (let j = i + 1; j < tags.length; j++) if (inter(t.r, tags[j].r, 2)) out.push(`${midTag}${t.name} と ${tags[j].name} が重なる`);
    });
    if (o.mid) {
      packetOverlaps(L, toL, nodes, tags, out);
      return Array.from(new Set(out));
    }
    Object.values(L.E).forEach(ref => {
      const op = parseFloat(ref.g.getAttribute('opacity'));
      if (!(op > 0.05) || ref.g.style.display === 'none') return;
      const hit = new Set();
      const obstacles = nodes.filter(nd => !nd.box && nd.id !== ref.e.from && nd.id !== ref.e.to).map(nd => ({ name: nd.id, r: shrink(nd.r, 3), shape: nd.n.shape }))
        .concat(tags.filter(t => t.on !== ref.e.id && !t.nodeTag).map(t => ({ name: t.name, r: shrink(t.r, 2) })))
        .concat(fixed.map(f => ({ name: f.name, r: f.r })));
      const pts = ref.geo.pts;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.y - a.y), steps = Math.max(1, Math.ceil(len / 4));
        for (let j = 0; j <= steps; j++) {
          const x = a.x + (b.x - a.x) * j / steps, y = a.y + (b.y - a.y) * j / steps;
          obstacles.forEach(ob => { if (hits(ob, x, y)) hit.add(ob.name); });
        }
      }
      hit.forEach(name => out.push(`線 ${ref.e.id} が ${name} を横切る`));
    });
    margins({ L, M, MG, toL, shown, nodes, tags, fixed: fixed.concat(caps), overflowIds, ownerOf, out });
    return Array.from(new Set(out));
  }

  // 線の上の点が障害物（箱・札・見出しなど）に入るか。形のある箱は形の中だけを数える（丸・ひし形の角の外を通る線は横切らない）
  function hits(ob, x, y) {
    if (ob.shape && LIB) return LIB.insideShape({ ...ob.r, shape: ob.shape }, x, y);
    return x > ob.r.x && x < ob.r.x + ob.r.w && y > ob.r.y && y < ob.r.y + ob.r.h;
  }
  // 字と枠の余白を測る四角: 形のある箱は内側の四角（丸 1/√2・ひし形 1/2・円柱はふたと底を除く）。縮んだ箱は同じ割合で縮める
  function innerOf(nd) {
    const n = nd.n;
    if (!n.shape || !LIB) return nd.r;
    const k = nd.r.h / (n.h || nd.r.h || 1);
    return LIB.innerRect({ ...nd.r, shape: n.shape, head: n.head, size: n.size }, n.shape === 'cylinder' ? LIB.cylRy(n.h) * k : undefined); // open は仕切りの右
  }

  // ---------------------------------------------------------------- 余白（止まった姿だけ）
  // 字の矩形（見えている字だけ）。skip に当たる要素の中の字は外す。type でまだ打っていない字（.ch の不透明度 0）も外す
  function inkRects(root, toL, skip) {
    const rs = [];
    if (!root) return rs;
    const wk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let t = wk.nextNode(); t; t = wk.nextNode()) {
      if (!t.nodeValue.trim()) continue;
      const p = t.parentElement;
      if (p && skip && p.closest(skip)) continue;
      if (p && p.classList.contains('ch') && p.style.opacity === '0') continue;
      const rg = document.createRange();
      rg.selectNodeContents(t);
      Array.from(rg.getClientRects()).forEach(r => { if (r.width > 0.5) rs.push(toL(r)); });
    }
    root.querySelectorAll('.gl').forEach(g => { if (!(skip && g.closest(skip)) && !(g.classList.contains('ch') && g.style.opacity === '0')) rs.push(toL(g.getBoundingClientRect())); });
    return rs;
  }
  // 箱の中身（label・sub・行・アイコン・出ている ✓ と ✕）の矩形の一覧と、文に添える字
  function contentOf(ref, toL, shown) {
    const parts = [], base = Math.max(1e-6, shown(ref.el));
    const vis = e => shown(e) / base > 0.5;
    let name = '';
    (ref.lbv || []).forEach(x => {
      if (!vis(x.el)) return;
      parts.push(...inkRects(x.lb, toL, '.chk, .lmk'));
      if (x.chk && opa(x.chk) > 0.5) parts.push(toL(x.chk.getBoundingClientRect()));
      if (!name) name = x.lb.textContent.trim();
    });
    if (ref.sb) { parts.push(...inkRects(ref.sb, toL)); if (!name) name = ref.sb.textContent.trim(); }
    Object.values(ref.lines || {}).forEach(lr => {
      if (!vis(lr.el)) return;
      parts.push(...inkRects(lr.text, toL));
      if (lr.lt) parts.push(toL(lr.lt.getBoundingClientRect()));
      if (lr.chk && opa(lr.chk) > 0.5) parts.push(toL(lr.chk.getBoundingClientRect()));
      if (lr.x && lr.x.style.display !== 'none' && opa(lr.x) > 0.5) parts.push(toL(lr.x.getBoundingClientRect()));
      if (!name) name = lr.text.textContent.trim();
    });
    if (ref.body) ref.body.querySelectorAll('.ic > svg').forEach(svg => parts.push(toL(svg.getBoundingClientRect())));
    return { parts, name: name.replace(/\s+/g, ' ').slice(0, 16) };
  }
  // 疑似 3D の厚み（いちばん奥の面のずれ px。出ていなければ 0）
  function depthOf(ref) {
    if (!ref.sides || !ref.sides.length) return 0;
    const last = ref.sides[ref.sides.length - 1];
    if (last.getAttribute('opacity') !== '1') return 0;
    const m = /translate\(([-\d.]+)/.exec(last.getAttribute('transform') || '');
    return m ? Math.max(0, parseFloat(m[1])) : 0;
  }
  function margins(c) {
    const { L, M, MG, toL, shown, nodes, tags, fixed, overflowIds, ownerOf, out } = c;
    const { STAGE, CARD_AREA, FRAMELESS } = M;
    const scaleOf = nd => nd.r.w / (nd.n.w || nd.r.w || 1);
    // 箱の字と枠
    nodes.forEach(nd => {
      const n = nd.n, ref = L.N[nd.id];
      if (FRAMELESS.includes(n.kind) || n.kind === 'frame' || n.kind === 'bar' || n.kind === 'span' || overflowIds.has(nd.id) || shown(ref.el) < 0.3) return;
      const { parts, name } = contentOf(ref, toL, shown);
      const u = union(parts);
      if (!u) return;
      const r = innerOf(nd), k = scaleOf(nd);
      const side = [['左', u.x - r.x, MG.padX], ['右', r.x + r.w - (u.x + u.w), MG.padX], ['上', u.y - r.y, MG.padY], ['下', r.y + r.h - (u.y + u.h), MG.padY]];
      if (n.kind === 'doc' || n.kind === 'note') {
        // 書類は右上、付箋は右下が折れている。折れ角の高さにかかる字は、折れ角の左の辺から測る
        const f = FOLD * k;
        parts.forEach(p => {
          const near = n.kind === 'doc' ? p.y < r.y + f + MG.padY * k : p.y + p.h > r.y + r.h - f - MG.padY * k;
          const g = r.x + r.w - f - (p.x + p.w);
          if (near && g < side[1][1]) side[1] = ['右（折れ角）', g, MG.padX];
        });
      }
      const bad = side.filter(([, v, need]) => v < need * k - 0.5);
      const what = n.shape ? `${nd.id} の字と形の内側の四角` : `${nd.id} の字と枠`;
      if (bad.length) out.push(`余白が足りない: ${what}（${bad.map(([nm, v]) => `${nm} ${px(v / k)}`).join('・')}。左右 ${MG.padX}px・上下 ${MG.padY}px 以上）「${name}」`);
    });
    // 箱の外形（厚みを含む）
    // 帯（span）は棒と同じく外す（同じ行で前後の帯が接する。時間軸の帯は字の余白ではなく時刻で場所が決まる）
    const boxes = nodes.filter(nd => !FRAMELESS.includes(nd.n.kind) && nd.n.kind !== 'bar' && nd.n.kind !== 'span' && shown(L.N[nd.id].el) > 0.3).map(nd => {
      const d = depthOf(L.N[nd.id]) * scaleOf(nd);
      return { ...nd, o: { x: nd.r.x, y: nd.r.y, w: nd.r.w + d, h: nd.r.h + d } };
    });
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        if (inter(a.r, b.r, 2)) {
          // 枠（panel・frame）の中の箱は、枠の内側の線とのすき間を見る（重なりは上の検査が出す）
          const C = a.box && contains(a.r, b.r) ? a : b.box && contains(b.r, a.r) ? b : null;
          if (!C) continue;
          const ch = C === a ? b : a;
          const ins = [['左', ch.o.x - C.r.x], ['右', C.r.x + C.r.w - (ch.o.x + ch.o.w)], ['上', ch.o.y - C.r.y], ['下', C.r.y + C.r.h - (ch.o.y + ch.o.h)]];
          const bad = ins.filter(([, v]) => v < MG.inset - 0.5);
          if (bad.length) out.push(`余白が足りない: ${ch.id} と、囲む枠 ${C.id} の内側の線（${bad.map(([nm, v]) => `${nm} ${px(v)}`).join('・')}。厚みを含めて ${MG.inset}px 以上）`);
          continue;
        }
        const g = gapOf(a.o, b.o);
        if (g < MG.gap - 0.5) out.push(`余白が足りない: ${a.id} と ${b.id} の間 ${px(g)}（厚みを含めて ${MG.gap}px 以上）`);
      }
    }
    // ステージの端（厚みと ✕ の丸を含めて収める）と、見出し・字幕・帯など
    const A = L.sc.layout === 'card' ? CARD_AREA : STAGE;
    boxes.forEach(b => {
      const ref = L.N[b.id], ps = [b.o];
      if (ref.xm && opa(ref.xm) > 0.5 && ref.xm.parentElement === ref.el) ps.push(toL(ref.xm.getBoundingClientRect()));
      const u = union(ps);
      const over = [['左', A.x0 - u.x], ['右', u.x + u.w - A.x1], ['上', A.y0 - u.y], ['下', u.y + u.h - A.y1]].filter(([, v]) => v > 0.5);
      if (over.length) out.push(`余白が足りない: ${b.id} がステージの端を越える（${over.map(([nm, v]) => `${nm} ${px(v)}`).join('・')}。厚み・✕ を含めて x ${A.x0}〜${A.x1}・y ${A.y0}〜${A.y1} に収める）`);
      fixed.forEach(f => {
        if (inter(b.r, f.r, 2)) return;
        const g = gapOf(b.o, f.r);
        if (g < MG.chrome - 0.5) out.push(`余白が足りない: ${b.id} と${f.name}の間 ${px(g)}（厚みを含めて ${MG.chrome}px 以上）`);
      });
    });
    // バッジ・線の札・枠の札と、ほかの箱・札・見出しなど
    tags.forEach((t, i) => {
      const owner = ownerOf(t);
      boxes.forEach(b => {
        if (b.id === owner || (b.box && contains(b.r, t.r)) || inter(b.r, t.r, 2)) return;
        const g = gapOf(t.r, b.o);
        if (g < MG.badge - 0.5) out.push(`余白が足りない: ${t.name} と ${b.id} の間 ${px(g)}（${MG.badge}px 以上）`);
      });
      for (let j = i + 1; j < tags.length; j++) {
        if (inter(t.r, tags[j].r, 2)) continue;
        const g = gapOf(t.r, tags[j].r);
        if (g < MG.badge - 0.5) out.push(`余白が足りない: ${t.name} と ${tags[j].name} の間 ${px(g)}（${MG.badge}px 以上）`);
      }
      fixed.forEach(f => {
        if (inter(f.r, t.r, 2)) return;
        const g = gapOf(t.r, f.r);
        if (g < MG.badge - 0.5) out.push(`余白が足りない: ${t.name} と${f.name}の間 ${px(g)}（${MG.badge}px 以上）`);
      });
    });
  }

  // ---------------------------------------------------------------- 動きの途中: いま動いているノードと、描く順
  // いま move（場所）か pop の途中のノード（engine.js の renderScene が L.k・L.e にステップと時刻を入れる）
  function movingIds(L) {
    const ids = new Set(), P = L.P, k = L.k, e = L.e;
    if (!P || k == null) return ids;
    (P.tweens[k] || []).forEach(tw => { if (tw.f === 'pos' && e > tw.at && e < tw.at + tw.dur) ids.add(tw.id); });
    (P.pops[k] || []).forEach(pp => { if (e > pp.at && e < pp.at + pp.dur) ids.add(pp.id); });
    return ids;
  }
  // 描く順（大きいほど上）: 枠（panel・frame）の層 → 矢印・弧の層 → ほかの箱の層。同じ層の中は nodes に書いた順
  function paintOrder(L, n) {
    const layer = n && ['panel', 'frame'].includes(n.kind) ? 0 : ['arrow', 'arc'].includes(n.kind) ? 1 : 2;
    return layer * 100000 + L.sc.nodes.indexOf(n);
  }

  // ---------------------------------------------------------------- 動きの途中: packet の札
  function packetOverlaps(L, toL, nodes, tags, out) {
    Object.values(L.fx || {}).forEach(f => {
      if (f.kind !== 'packet' || f.el.style.display === 'none' || opa(f.el) < 0.3) return;
      const r = toL(f.el.getBoundingClientRect()), name = `packet「${f.text}」（線 ${f.on}）`;
      nodes.forEach(nd => {
        if (nd.box && contains(nd.r, r)) return;
        if (inter(nd.r, r, 2)) out.push(`動きの途中: ${name} が ${nd.id} に重なる`);
      });
      tags.forEach(t => { if (inter(t.r, r, 2)) out.push(`動きの途中: ${name} が ${t.name} に重なる`); });
    });
  }

  // ---------------------------------------------------------------- 章の扉
  function inspectDoor(L, toL, textRect, MG) {
    const out = [];
    const t = textRect(L.ttl), b = textRect(L.br), n = toL(L.num.firstChild.getBoundingClientRect()), st = toL(L.strip.getBoundingClientRect());
    if (t.w > 1760) out.push(`扉の題が横にはみ出す（${px(t.w)}。1760px まで）`);
    if (b.w > 1600) out.push(`扉の bridge が横にはみ出す（${px(b.w)}。1600px まで）`);
    const parts = [['章の番号', n], ['題', t], ['bridge', b], ['章の帯', st]].filter(([, r]) => r.w > 0);
    for (let i = 0; i < parts.length; i++) {
      for (let j = i + 1; j < parts.length; j++) {
        const g = gapOf(parts[i][1], parts[j][1]);
        if (g < MG.chrome - 0.5) out.push(`余白が足りない: 扉の${parts[i][0]}と${parts[j][0]}の間 ${px(g)}（${MG.chrome}px 以上）`);
      }
    }
    return out;
  }

  inspect.free = free;       // build.mjs の静的な重なりの注意と、テストが使う
  inspect.hits = hits;       // テストから呼ぶ（線の横切りの見方と、字の余白を測る四角）
  inspect.innerOf = innerOf;
  global.EP_INSPECT = inspect;
})(typeof window !== 'undefined' ? window : globalThis);
