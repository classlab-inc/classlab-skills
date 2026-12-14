/* 図の大きさ（engine/figsize.js）。図（figures）の size で、型が基準の大きさで並べた箱と線を一律に大きくする。
 *   'auto'（既定）: area を 1/k に縮めた置き場所に型が基準の大きさで並べられる最大の k で、並べた結果を k 倍にする（下の「倍率」）。
 *                   上限は LIMIT.max 倍で、いちばん大きい字が LIMIT.font px を超えない倍率まで（中身が少ない図は元の tech のように箱も字も大きく、
 *                   多い図は今の大きさのまま）。倍率は 1 より小さくしない（図全体は縮めない）。入るかは型の「入らない」の止め方と、外形（箱と厚み・
 *                   線の折れ点・線の札・枠の札の出っ張り）、figures.js の札の見張り・自分の箱との離れで見る。さらに型が area に合わせて決めた形を崩す k は
 *                   使わない（下の「形を保つ」: 字のある箱の字の入る広さを、基準か LIMIT.room の小さいほうより下げない・型の keep の比を基準より下げない）。
 *                   型が area に合わせて広げていた箱は、大きくした字に合わせて並べ直すので、ここまでは少し狭くなることがある
 *   'fixed': 型の並べたまま。数（1 以上）: その倍率（area に入らなければ止める。形の見張りはしない）
 * 大きくするのは位置・箱の大きさ・字（label・sub・行・右の字・枠の札・線の札・アイコン）と、形の長さ（角の丸み・線の via・shift・curve）、表の中の余白（padScale）。
 * 線の太さ・厚み（depth）・束（stack）のずれ・余白の決まり（MARGIN・fromGap・toGap・表のほかの箱の中の余白）は大きくしない。縮めた置き場所で型の決まりどおりに並べたものを
 * 大きくするだけなので、「area に収まる・箱どうしが離れる・字が箱に収まる」は守れる（すき間は倍率の分だけ広がり、余白は変わらない）。
 * 型の area の中の寄せ方（左寄せ・真ん中）は、縮めた置き場所で並べたものを area の左上から広げるので保たれる。時刻（reveal・trace）は変えない。
 * trace の札の字は figures.js が同じ倍率で付ける。
 * engine/figures.js が型の layout のすぐあとに呼ぶ（edit・omit は大きくしたあとに当たる）。figures を使わない場面には効かない。
 */
(function (global) {
  'use strict';
  const LIB = global.EP.lib, ND = global.EP.nodes;
  // auto の倍率の上限と、大きくしたときのいちばん大きい字の上限 px（見出しの 64px より小さく。箱の字 30px は 1.6 倍で 48px）、
  // 字の入る広さの下限 room（下の「形を保つ」。基準でこれより広い箱は、ここまでは狭くなってよい）
  const LIMIT = { max: 1.6, font: 56, room: 1.3 };
  // 型の keep の比と字の入る広さは、丸めの分（座標と余白は整数の px・字は切り捨て。直径 100px で 1px）まで下がってよい
  const SHAPE_TOL = { keep: 0.01, room: 0.01 };
  const NO_ROOM = ['frame', 'bar', 'span', 'arrow', 'arc']; // 字の入る広さを見ない箱（build の「箱が小さいかもしれない」も見ない。枠の無い箱も）
  // 書いていない字の大きさ px（engine.css の既定: 箱の label 30・帯 span 26・sub と行と枠の札 24）
  const FONT = { label: 30, span: 26, sub: 24, line: 24, tag: 24 };
  const TAG_UP = 23;      // 枠の札が箱の上の辺から上に出る px（engine.css の .tag の top: -23px。高さ 46px の半分）
  const ARROW_PAD = 16;   // 矢印（kind arrow）の端のまわり（先の三角の分。shapes.js の resolveGeom と同じ）
  const DEPTH_RATIO = 0.15; // 小さい箱の厚みは短辺のこの割合まで（nodes.js の DEPTH_RATIO と同じ）
  const FLAT = ['text', 'icon', 'logo', 'frame']; // 外形に厚みを見込まない箱（nodes.js の FRAMELESS と FLAT）
  const STEP = 100;       // 倍率は 0.01 刻みに切り捨てる（大きくし過ぎない側）
  const num = v => typeof v === 'number' && Number.isFinite(v);
  const isPt = v => (Array.isArray(v) && v.length === 2 && v.every(num)) || (!!v && !Array.isArray(v) && typeof v === 'object' && num(v.x) && num(v.y));
  const ptOf = v => (Array.isArray(v) ? { x: v[0], y: v[1] } : { x: v.x, y: v.y });
  const hasText = v => v != null && v !== '';
  // 座標は整数の px に丸める。0.01px の端数のある箱は、pop の拡大縮小の途中のコマの描き方が撮るたびに変わった（same-frame の
  // 「一致しない」。matrix・screen の見本で 19〜38/255）。箱は左上と右下の角を丸めて幅と高さを出す（基準の座標が整数なら、
  // 箱どうしのすき間は「基準のすき間×倍率」の切り捨て以上で、基準のすき間を下回らない）
  const round = v => Math.round(v);

  // size の値を読む（{ mode: 'auto' | 'fixed' | 'num', k }）。間違いは null（figures.js が図の id つきの文にする）
  function read(v) {
    if (v == null || v === 'auto') return { mode: 'auto' };
    if (v === 'fixed') return { mode: 'fixed' };
    if (num(v) && v >= 1) return { mode: 'num', k: v };
    return null;
  }

  // ---------------------------------------------------------------- 外形
  // 枠の札の字（frame は label が札・panel は既定の札がある）
  const tagText = n => (n.kind === 'frame' ? n.tag || n.label : n.kind === 'panel' ? n.tag || 'たとえるなら' : n.tag);
  function nodeRects(n, depth) {
    if (n.kind === 'arrow') return [n.from, n.to].filter(isPt).map(ptOf).map(p => ({ x: p.x - ARROW_PAD, y: p.y - ARROW_PAD, w: ARROW_PAD * 2, h: ARROW_PAD * 2 }));
    if (n.kind === 'arc') return isPt(n.center) && num(n.r) ? [{ x: ptOf(n.center).x - n.r, y: ptOf(n.center).y - n.r, w: n.r * 2, h: n.r * 2 }] : [];
    if (![n.x, n.y, n.w, n.h].every(num)) return [];
    // 厚みは、枠の無い箱（字・アイコン・ロゴ）と枠（frame）のほかは全部に見込む（開いた長方形・半透明の円・帯など厚みを描かない箱にも。
    // 型のテストの area の確かめ〈tests/helpers の outline〉と同じ見方にして、基準で収まっていた図が大きくしても同じ見方で収まるように）
    const d = depth > 0 && !FLAT.includes(n.kind) ? Math.min(depth, Math.min(n.w, n.h) * DEPTH_RATIO) : 0;
    const up = hasText(tagText(n)) ? TAG_UP * (num(n.tagSize) ? n.tagSize / FONT.tag : 1) : 0;
    return [{ x: n.x, y: n.y - up, w: n.w + d, h: n.h + d + up }];
  }
  // 線の形が作れない線（型の返した via の形が違うなど）は外形に数えない。止めるのは figures.js の線の札の見張り
  // （図の id と「線の札の見張りで止まった」を含む文。ここで投げると、場所の分からない TypeError になる）
  function edgeRects(e, by) {
    if (!by[e.from] || !by[e.to]) return [];
    let geo;
    try { geo = LIB.edgeGeometry(e, by); } catch (err) { return []; }
    const out = geo.pts.map(p => ({ x: p.x, y: p.y, w: 0, h: 0 }));
    if (!hasText(e.label)) return out;
    const d = LIB.labelDims(e);
    return out.concat(LIB.labelBox(geo, e, { w: LIB.labelUnits(e) * d.size + d.pad, h: d.h }));
  }
  // 並べた結果の外形 { x, y, w, h }（中身が無ければ null）
  function bounds(parts, depth) {
    const by = Object.create(null);
    parts.nodes.forEach(n => { by[n.id] = n; });
    const rs = parts.nodes.flatMap(n => nodeRects(n, depth)).concat((parts.edges || []).flatMap(e => edgeRects(e, by)));
    if (!rs.length) return null;
    const x0 = Math.min(...rs.map(r => r.x)), y0 = Math.min(...rs.map(r => r.y));
    const x1 = Math.max(...rs.map(r => r.x + r.w)), y1 = Math.max(...rs.map(r => r.y + r.h));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  // 図の中のいちばん大きい字 px（書いていない字は engine.css の既定）
  function maxFont(parts) {
    const ns = parts.nodes.flatMap(n => [hasText(n.label) ? n.size || (n.kind === 'span' ? FONT.span : FONT.label) : 0,
      hasText(n.sub) ? n.subSize || FONT.sub : 0, n.lines && n.lines.length ? n.lineSize || FONT.line : 0,
      n.aside ? ND.asideSize(n.aside) : 0, hasText(tagText(n)) ? n.tagSize || FONT.tag : 0]);
    const es = (parts.edges || []).map(e => (hasText(e.label) ? LIB.labelDims(e).size : 0));
    return Math.max(0, ...ns, ...es);
  }

  // ---------------------------------------------------------------- 倍率
  // 倍率 k は「型が area を 1/k に縮めた置き場所に、基準の大きさで並べられる」最大の値。型は置き場所に合わせて箱を広げたり
  // あいだを空けたりするので、並べた結果の外形だけを見ると、ほとんどの図が area いっぱいで大きくできない。縮めた置き場所で
  // 並べ直して入るなら、それを k 倍にすると area いっぱいに広がり、字も箱も k 倍になる（型の並べ方の決まりは縮めた置き場所で守られている）。
  // 入るかは figures.js が見る（縮めた置き場所で型が止めない・外形がはみ出さない〈fitsIn〉・trace の札と線の札の見張りが止めない）
  const TOL = 0.5;
  const shrink = (A, k) => ({ x: A.x, y: A.y, w: A.w / k, h: A.h / k });
  function overflow(B, A) {
    if (!B) return [0, 0, 0, 0];
    return [A.x - B.x, A.y - B.y, B.x + B.w - (A.x + A.w), B.y + B.h - (A.y + A.h)].map(v => Math.max(0, v));
  }
  // 縮めた置き場所で並べたもの（parts）の外形が、その置き場所からはみ出さない（基準 base が area からはみ出す量〈型の約束では 0〉までは許す）
  function fitsIn(base, parts, area, k, depth) {
    const over = overflow(bounds(base, depth), area), o = overflow(bounds(parts, depth), shrink(area, k));
    return o.every((v, i) => v * k <= over[i] + TOL);
  }
  // auto の倍率の上限（LIMIT.max と、いちばん大きい字が LIMIT.font を超えない倍率の小さいほう。0.01 刻みに切り捨て）
  function capOf(parts) {
    const font = maxFont(parts);
    return Math.floor(Math.min(LIMIT.max, font > 0 ? LIMIT.font / font : LIMIT.max) * STEP + 1e-9) / STEP;
  }
  // 1 より大きく cap までで fits(k) が値を返す最大の k（0.01 刻み）。まず cap を試し、だめなら二分で探す（1 倍は入る前提）。
  // 返すもの: { k, r（fits の値）}。1 より大きい k が無ければ null
  function search(fits, cap) {
    const top = fits(cap);
    if (top) return { k: cap, r: top };
    let lo = STEP, hi = Math.round(cap * STEP), found = null;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2), r = fits(mid / STEP);
      if (r) { lo = mid; found = { k: mid / STEP, r }; } else hi = mid;
    }
    return found;
  }

  // ---------------------------------------------------------------- 形を保つ（auto の倍率の見張り。figures.js の chooseSizes が使う）
  // 縮めた置き場所で並べ直すと、型が area に合わせて広げていた箱は、大きくした字に対して狭くなる（見本 26 の強調の丸が 203px から 196px に
  // なり、字は 26px から 27px になって、check の「余白が足りない」が出た）。英数字は見積もり（units）より 3 割ほど広いことがあるので、
  // 基準で広さに余裕のある箱でも LIMIT.room までしか狭くしない。字の入る広さ: 字のある箱の「箱の大きさ ÷ 字に要る大きさ」
  // （ND.contentNeed。build の「箱が小さいかもしれない」と同じ見積もりで、✓ の分は除く）の、幅と高さの小さいほう
  function roomOf(n, M) {
    if (ND.FRAMELESS.includes(n.kind) || NO_ROOM.includes(n.kind) || !(hasText(n.label) || hasText(n.sub) || (n.lines && n.lines.length))) return null;
    if (!num(n.w) || !num(n.h)) return null;
    const need = ND.contentNeed(n, [{ text: n.label, size: n.size }], false, M, LIB.textUnits);
    return Math.min(need.w > 0 ? n.w / need.w : Infinity, need.h > 0 ? n.h / need.h : Infinity);
  }
  // 大きくした図（out）の字のある箱ごとに、字の入る広さが、基準（base。同じ名前の箱）か LIMIT.room の小さいほうを下回らない
  function keepsRoom(base, out, M) {
    const was = Object.create(null);
    base.nodes.forEach(n => { was[n.id] = n; });
    return out.nodes.every(n => {
      const r0 = was[n.id] ? roomOf(was[n.id], M) : null, r1 = r0 == null ? null : roomOf(n, M);
      return r1 == null || r1 >= Math.min(r0, LIMIT.room) * (1 - SHAPE_TOL.room);
    });
  }
  // 型の keep（register の keep(parts) が返す { 名前: 比 }。型が area に合わせて決めた形〈ロードマップの段差・表の幅のそろい〉）を、
  // 基準より下げない。parts は型の中の名前（接頭辞なし）。比は大きさに関わらないので、大きくした形のまま比べる
  function keepsRatios(def, base, out) {
    if (!def || typeof def.keep !== 'function') return true;
    const a = def.keep(base) || {}, b = def.keep(out) || {};
    return Object.keys(a).every(key => !num(a[key]) || !num(b[key]) || b[key] >= a[key] - SHAPE_TOL.keep);
  }

  // ---------------------------------------------------------------- 大きくする
  // M: 写し方 { X, Y（座標）, L（長さ）, F（字の大きさ）, S（表の中の余白の倍率）, R（丸め）}。大きくするときは座標を整数に丸め、字は切り捨て。
  // 戻すとき（unapply）は丸めない（型に渡す基準の大きさの見積もり用）
  // 束（stack）の後ろの 2 枚のずれ px。厚みと同じく大きくしない（nodes.js は w・h からこのずれを引いて手前の箱を描くので、w・h ごと
  // 大きくすると、手前の箱が 28×(k−1) px 余分に大きくなって面の真ん中が隣の箱とずれた）。手前の箱の右下の角を写して、ずれを足し戻す
  const stackOff = n => (n.stack ? ND.STACK.step * ND.STACK.count : 0);
  function scaleNode(n, M) {
    const { X, Y, L, F, R } = M, out = { ...n }, off = stackOff(n);
    if (num(n.x)) out.x = R(X(n.x));
    if (num(n.y)) out.y = R(Y(n.y));
    if (num(n.x) && num(n.w)) out.w = R(X(n.x + n.w - off)) - out.x + off;
    if (num(n.y) && num(n.h)) out.h = R(Y(n.y + n.h - off)) - out.y + off;
    ['radius', 'tagDx', 'r'].forEach(key => { if (num(n[key])) out[key] = R(L(n[key])); });
    const mapPt = p => (Array.isArray(p) ? [R(X(p[0])), R(Y(p[1]))] : { ...p, x: R(X(p.x)), y: R(Y(p.y)) });
    ['from', 'to', 'center'].forEach(key => { if (isPt(n[key])) out[key] = mapPt(n[key]); });
    if (hasText(n.label) || hasText(n.head) || num(n.size)) out.size = F(n.size || (n.kind === 'span' ? FONT.span : FONT.label));
    if (hasText(n.sub) || num(n.subSize)) out.subSize = F(n.subSize || FONT.sub);
    if ((n.lines && n.lines.length) || num(n.lineSize)) out.lineSize = F(n.lineSize || FONT.line);
    if (ND.defaultIcon(n) || num(n.iconSize)) out.iconSize = F(n.iconSize || ND.defaultIconSize(n));
    if (n.aside && typeof n.aside === 'object') out.aside = { ...n.aside, size: F(ND.asideSize(n.aside)) };
    if (hasText(tagText(n)) || num(n.tagSize)) out.tagSize = F(n.tagSize || FONT.tag);
    return n.kind === 'table' ? scalePad(out, M.S) : out;
  }
  // 表の中の余白の倍率 padScale（nodes.js の tableStyle。字だけ大きくすると行の高さの合計が箱に足りず、表の下に空きができた）。
  // 1 に戻れば書かない（CSS のまま）
  function scalePad(n, S) {
    const s = Math.round(S(num(n.padScale) ? n.padScale : 1) * 1000) / 1000;
    return s !== 1 ? { ...n, padScale: s } : Object.fromEntries(Object.entries(n).filter(([key]) => key !== 'padScale'));
  }
  function scaleEdge(e, M) {
    const { X, Y, L, F, R } = M, out = { ...e };
    if (Array.isArray(e.via)) out.via = e.via.map(p => (Array.isArray(p) && p.length === 2 && p.every(num) ? [R(X(p[0])), R(Y(p[1]))] : p));
    ['fromShift', 'toShift', 'curve'].forEach(key => { if (num(e[key])) out[key] = R(L(e[key])); });
    if (hasText(e.label)) out.labelSize = F(LIB.labelDims(e).size);
    return out;
  }
  function mapParts(parts, M) {
    return { nodes: parts.nodes.map(n => scaleNode(n, M)), edges: (parts.edges || []).map(e => scaleEdge(e, M)) };
  }
  // 箱と線を k 倍にする（k が 1 なら同じものを返す）。縮めた置き場所の左上（area の左上と同じ）を中心に広げる
  function apply(parts, k, area) {
    if (!(k > 1)) return parts;
    return mapParts(parts, { X: v => area.x + (v - area.x) * k, Y: v => area.y + (v - area.y) * k, L: v => v * k, F: v => Math.floor(v * k), S: v => v * k, R: round });
  }
  // 大きくしたもの（edit・omit のあと）を基準の大きさに戻す（型の trace・reveal に渡す ctx.final。型は札や線の長さを基準の大きさの
  // 定数で見積もるので、渡す形も基準の大きさにそろえる。本当の札の見張りは figures.js が大きくした形と大きくした札で見る）
  function unapply(parts, k, area) {
    if (!(k > 1)) return parts;
    return mapParts(parts, { X: v => area.x + (v - area.x) / k, Y: v => area.y + (v - area.y) / k, L: v => v / k, F: v => v / k, S: v => v / k, R: v => v });
  }

  global.EP.figsize = { LIMIT, FONT, read, bounds, maxFont, shrink, fitsIn, capOf, search, apply, unapply, roomOf, keepsRoom, keepsRatios, SHAPE_TOL };
})(typeof window !== 'undefined' ? window : globalThis);
