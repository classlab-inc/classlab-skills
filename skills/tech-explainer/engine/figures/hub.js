/* 図の型 hub（ハブ。バラバラの入口を 1 つにまとめて、先へつなぐ構成図）。左に入口のカード、真ん中に大きな丸、右に出口のカード。
 * 元の tech（slidegen の hub）の表し方: 列の上に灰の小さな見出し、カードはアイコンを左・太字を右にした横長、真ん中は強調の塗りの円、
 * 左のカードの右の辺 → 折れ線 → 丸の左の縁（入る高さは縦に散らばる）、丸の右の縁 → 折れ線 → 右のカードの左の辺（矢印は左から右）。
 * データ: inputs: ['Claude Code', { label: 'Cursor', sub: 'エディタ', icon: 'pencil' }]（1〜5 個）
 *         center: 'MCP サーバー' か { title: 'MCP サーバー', sub: '探す・読む・書く' }
 *         outputs: ['portal API', { label: 'DB', icon: 'database' }]（1〜5 個）
 *         inputsLabel・outputsLabel（任意。列の上の見出し）
 * 名前: 箱 center（丸）・in.1〜n（入口）・out.1〜n（出口）・head.in・head.out（見出し）／線 in.n-center・center-out.n
 * 決まった動き: reveal＝入口が順に出る → 線が真ん中に集まる → 丸が出る → 右へ線が広がって出口が出る
 *               trace＝入口から丸へ札が集まり（入口は done）、丸に波紋（done）、丸から出口へ札が広がる（出口は active）。
 *                     from: '<図>.in.2'・to: '<図>.out.3' で 1 本だけ。text・icon で札の字・アイコン（既定はアイコン arrow）
 */
(function (global) {
  'use strict';
  const SIZE = { card: 30, center: 36, centerSub: 26, head: 26 }; // 字の大きさ px
  const ICON = 48;                                  // カードのアイコンの大きさ px
  const COL_W = { min: 300, max: 460 };             // 列の幅
  const ROUTE = { min: 80, ideal: 170 };            // 列と丸のあいだ（折れ線を通す）
  const CIRCLE = { max: 460 };                      // 丸の直径の上限
  const CARD_H = { max: 104, rowExtra: 48 };        // カードの高さの上限・行のあいだの広げ過ぎの上限
  const HEAD = { h: 36, gap: 24, inset: 8 };        // 見出しの高さ・カードまでのあいだ・左の字下げ
  const SPREAD = { share: 0.55, cap: 0.62, sep: 12 }; // 丸に入る高さの散らばり（行のあいだの割合・丸の直径の割合・縦の線どうしのすき間）
  const MAX_ITEMS = 5;
  const ITEM_KEYS = ['label', 'sub', 'icon'];

  // ---------------------------------------------------------------- データの検証
  function readItem(raw, where, ctx) {
    const it = typeof raw === 'string' ? { label: raw } : raw;
    if (!it || typeof it !== 'object' || typeof it.label !== 'string' || !it.label) ctx.fail(`${where} は空でない文字か { label, sub, icon }`);
    Object.keys(it).forEach(k => { if (!ITEM_KEYS.includes(k)) ctx.fail(`${where} の知らない項目「${k}」（${ITEM_KEYS.join('・')}）`); });
    if (it.sub != null && typeof it.sub !== 'string') ctx.fail(`${where}.sub（小さい字）は文字（「${it.sub}」）`);
    const icons = global.EP_ICONS ? global.EP_ICONS.ICONS : {};
    if (it.icon != null && !(it.icon in icons)) ctx.fail(`${where} の icon「${it.icon}」は無い（engine/icons.js の名前）`);
    return { label: it.label, sub: it.sub, icon: it.icon };
  }
  function readList(fig, key, ctx) {
    if (!Array.isArray(fig[key]) || !fig[key].length) ctx.fail(`${key}（配列。1〜${MAX_ITEMS} 個）が要る`);
    ctx.limit(key, fig[key], MAX_ITEMS);
    return fig[key].map((it, i) => readItem(it, `${key}[${i}]`, ctx));
  }
  function read(fig, ctx) {
    const c = typeof fig.center === 'string' ? { title: fig.center } : fig.center;
    if (!c || typeof c !== 'object' || typeof c.title !== 'string' || !c.title) ctx.fail('center（丸の字。文字か { title, sub }）が要る');
    if (c.sub != null && typeof c.sub !== 'string') ctx.fail(`center.sub（小さい字）は文字（「${c.sub}」）`);
    ['inputsLabel', 'outputsLabel'].forEach(k => { if (fig[k] != null && (typeof fig[k] !== 'string' || !fig[k])) ctx.fail(`${k}（列の見出し）は空でない文字`); });
    return { inputs: readList(fig, 'inputs', ctx), outputs: readList(fig, 'outputs', ctx), center: { label: c.title, sub: c.sub } };
  }

  // ---------------------------------------------------------------- 並べ方
  // 英数字は units の見積もりより広い（README の「気をつけること」）。1 字ごとに字の大きさ×LATIN を足す（arch・state と同じ足し方）
  // 丸の字は ✓ が左にぶら下がる分も真ん中から左へ寄るので、足しを多めに（0.25。check の「portal MCP」36px で 0.12 だと 5px、0.2 でも 6px 足りなかった）
  const LATIN = 0.12, LATIN_CENTER = 0.25;
  const latin = (s, size, k) => (String(s || '').match(/[ -~]/g) || []).length * size * (k || LATIN);
  const cardNeed = (it, ctx) => {
    const n = ctx.need({ label: it.label, sub: it.sub, size: SIZE.card, icon: it.icon, iconSize: ICON, layout: 'row' });
    return { w: Math.ceil(n.w + latin(it.label, SIZE.card)), h: n.h };
  };
  // 丸の字は内側の四角（直径の 1/√2）に入るので、英数字の足しも √2 倍
  const centerNeed = (c, ctx) => {
    const n = ctx.need({ label: c.label, sub: c.sub, size: SIZE.center, subSize: SIZE.centerSub, shape: 'circle' });
    return Math.ceil(Math.max(n.w + latin(c.label, SIZE.center, LATIN_CENTER) * Math.SQRT2, n.h));
  };
  // 列の幅と丸の直径: 丸は高さと幅の余りの小さいほう（上限まで）。余った幅は、折れ線のあいだ（ideal まで）の次に列へ
  function columns(d, ctx, bodyH) {
    const A = ctx.area, items = d.inputs.concat(d.outputs);
    let colW = Math.max(COL_W.min, ...items.map(it => cardNeed(it, ctx).w));
    const need = centerNeed(d.center, ctx), spare = A.w - 2 * (colW + ctx.depth) - ctx.depth;
    if (spare - 2 * ROUTE.min < need) ctx.fail(`置き場所に入らない（幅。字から見積もって約 ${Math.ceil(A.w - spare + 2 * ROUTE.min + need)}px 要る / area の幅 ${A.w}px）`);
    if (bodyH < need) ctx.fail(`置き場所に入らない（高さ。丸に約 ${Math.ceil(need + A.h - bodyH)}px 要る / area の高さ ${A.h}px）`);
    const D = Math.floor(Math.min(Math.max(CIRCLE.max, need), bodyH, spare - 2 * ROUTE.min)); // 上限より字が大きければ字に合わせる
    const extra = spare - D - 2 * ROUTE.ideal;
    if (extra > 0) colW = Math.floor(Math.min(COL_W.max, colW + extra / 2));
    const xR = A.x + A.w - ctx.depth - colW, cx = Math.round((A.x + colW + ctx.depth + xR) / 2);
    return { colW, D, xL: A.x, xR, cx };
  }
  // 1 列のカードの行: 縦の真ん中にそろえて等間隔（カードの高さは上限まで、行のあいだは厚みを含めて ctx.gap 以上）
  function rows(list, ctx, top, bodyH) {
    const n = list.length, needH = Math.max(...list.map(it => cardNeed(it, ctx).h));
    const fit = (bodyH - (n - 1) * ctx.gap) / n;
    if (fit < needH) ctx.fail(`置き場所に入らない（高さ。カード ${n} 枚に約 ${Math.ceil(n * needH + (n - 1) * ctx.gap)}px 要る / 使える高さ ${Math.floor(bodyH)}px）`);
    const h = Math.floor(Math.max(needH, Math.min(CARD_H.max, fit)));
    const pitch = n > 1 ? Math.floor(Math.min((bodyH - h) / (n - 1), h + ctx.gap + CARD_H.rowExtra)) : 0;
    const block = h + pitch * (n - 1), y0 = Math.round(top + (bodyH - block) / 2);
    return { h, pitch, ys: list.map((_, i) => y0 + pitch * i) };
  }
  // 丸に入る（出る）高さ: 行の真ん中を丸の真ん中へ寄せて散らす。同じ x の縦の線どうしが重ならない広さ（kS ≥ (k−1)P＋sep）を取る
  function entries(n, R, D, ccy) {
    if (n === 1) return [ccy];
    const k = (n - 1) / 2, least = ((k - 1) * R.pitch + SPREAD.sep) / k;
    const S = Math.max(least, Math.min(R.pitch * SPREAD.share, D * SPREAD.cap / (n - 1)));
    return Array.from({ length: n }, (_, i) => Math.round(ccy + (i - k) * S));
  }
  function card(id, it, x, y, w, h) {
    return { id, kind: 'box', layout: 'row', x, y, w, h, label: it.label, sub: it.sub, size: SIZE.card, ...(it.icon ? { icon: it.icon, iconSize: ICON } : {}) };
  }
  function heads(fig, ctx, C) {
    const out = [], A = ctx.area;
    [['in', 'inputsLabel', C.xL], ['out', 'outputsLabel', C.xR]].forEach(([nm, key, x]) => {
      if (fig[key] == null) return;
      if (ctx.units(fig[key]) * SIZE.head > C.colW - HEAD.inset) ctx.fail(`${key}「${fig[key]}」が列の幅 ${C.colW}px に入らない`);
      out.push({ id: `head.${nm}`, kind: 'text', x: x + HEAD.inset, y: A.y, w: C.colW - HEAD.inset, h: HEAD.h, label: fig[key], size: SIZE.head, weight: 800, align: 'left', tone: 'muted' });
    });
    return out;
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx), A = ctx.area;
    const top = A.y + (fig.inputsLabel != null || fig.outputsLabel != null ? HEAD.h + HEAD.gap : 0), bodyH = A.y + A.h - ctx.depth - top;
    const C = columns(d, ctx, bodyH), ccy = Math.round(top + bodyH / 2);
    const nodes = heads(fig, ctx, C), edges = [];
    nodes.push({ id: 'center', kind: 'box', shape: 'circle', fill: 'accent', x: C.cx - Math.round(C.D / 2), y: ccy - Math.round(C.D / 2), w: C.D, h: C.D,
      label: d.center.label, sub: d.center.sub, size: SIZE.center, subSize: SIZE.centerSub });
    const mxL = Math.round((C.xL + C.colW + ctx.depth + C.cx - C.D / 2) / 2), mxR = Math.round((C.cx + C.D / 2 + C.xR) / 2);
    const side = (list, nm, x, mx) => {
      const R = rows(list, ctx, top, bodyH), ty = entries(list.length, R, C.D, ccy);
      list.forEach((it, i) => {
        const id = `${nm}.${i + 1}`, cy = R.ys[i] + R.h / 2, bend = Math.abs(cy - ty[i]) > 1;
        nodes.push(card(id, it, x, R.ys[i], C.colW, R.h));
        const via = nm === 'in' ? [[mx, cy], [mx, ty[i]]] : [[mx, ty[i]], [mx, cy]];
        edges.push({ id: nm === 'in' ? `${id}-center` : `center-${id}`, from: nm === 'in' ? id : 'center', to: nm === 'in' ? 'center' : id,
          fromSide: 'r', toSide: 'l', ...(bend ? { via } : {}) });
      });
    };
    side(d.inputs, 'in', C.xL, mxL);
    side(d.outputs, 'out', C.xR, mxR);
    return { nodes, edges };
  }

  // ---------------------------------------------------------------- 決まった動き
  const has = (parts, id) => parts.nodes.some(n => n.id === id);
  const ids = (parts, nm) => parts.nodes.filter(n => new RegExp(`^${nm}\\.\\d+$`).test(n.id)).map(n => n.id);
  // 入口が順に出る → 線が真ん中に集まる → 丸が出る → 右へ線が広がって出口が出る（見出しは、その列の最初と一緒に）
  function reveal(fig, parts) {
    const head = (nm, at) => (has(parts, `head.${nm}`) ? [{ do: 'pop', on: `head.${nm}`, at }] : []);
    const ins = ids(parts, 'in'), outs = ids(parts, 'out');
    const beats = ins.map((k, i) => ({ items: [{ do: 'pop', on: k }, ...(i === 0 ? head('in', 0) : [])], gap: 0.3 }));
    beats.push({ items: ins.map(k => ({ do: 'grow', on: `${k}-center`, dur: 0.6 })), gap: 0.5 });
    beats.push({ items: [{ do: 'pop', on: 'center' }], gap: 0.5 });
    beats.push({ items: outs.flatMap(k => [{ do: 'grow', on: `center-${k}`, dur: 0.6 }, { do: 'pop', on: k, at: 0.45 }]).concat(head('out', 0.45)) });
    return beats;
  }
  function token(opt, ctx) {
    ['text', 'icon'].forEach(k => { if (opt[k] != null && (typeof opt[k] !== 'string' || !opt[k])) ctx.fail(`trace の ${k}（札の${k === 'text' ? '字' : 'アイコンの名前'}）は文字（「${opt[k]}」）`); });
    return { tone: 'lime', ...(opt.text ? { text: opt.text } : {}), ...(opt.icon || !opt.text ? { icon: opt.icon || 'arrow' } : {}) };
  }
  function pick(opt, key, nm, all, ctx) {
    if (opt[key] == null) return all;
    const k = ctx.local(String(opt[key]));
    if (!all.includes(k)) ctx.fail(`trace の ${key}「${opt[key]}」は${nm === 'in' ? '入口' : '出口'}の名前（${ctx.id}.${nm}.1〜${ctx.id}.${nm}.${all.length}）`);
    return [k];
  }
  // 入口が済み → 札が丸へ集まる → 丸に波紋（済み）→ 札が出口へ広がる → 出口が今ここ。
  // 丸から出る線は、丸の外の四角の中（縁より外の角）から出るので、札は ease: 'out'（速く出て、出口の手前でゆっくり止まる）にして、
  // check の撮る 1/3 の時刻に丸の外の四角から離れているようにする。入る線は inOut のまま（着く所は丸の縁で、外の四角の角を通らない分 余裕がある）
  function trace(fig, parts, opt, ctx) {
    const tok = token(opt, ctx), ins = pick(opt, 'from', 'in', ids(parts, 'in'), ctx), outs = pick(opt, 'to', 'out', ids(parts, 'out'), ctx);
    const inE = ins.map(k => `${k}-center`), outE = outs.map(k => `center-${k}`);
    ctx.fitPacket(parts, inE, tok);
    ctx.fitPacket(parts, outE, tok, { ease: 'out' });
    const run = (id, ease) => [{ do: 'packet', on: id, dur: 1, ease, ...tok }, { do: 'grow', on: id, dur: 1, ease }, { do: 'set', on: id, to: 'active' }];
    return [
      { items: ins.flatMap(k => [{ do: 'ripple', on: k }, { do: 'set', on: k, to: 'done', at: 0.3 }]), gap: 0.5 },
      { items: inE.flatMap(id => run(id, 'inOut')), gap: 1 },
      { items: [{ do: 'ripple', on: 'center' }, { do: 'set', on: 'center', to: 'done', at: 0.4 }], gap: 0.7 },
      { items: outE.flatMap(id => run(id, 'out')), gap: 1 },
      { items: outs.flatMap(k => [{ do: 'ripple', on: k }, { do: 'set', on: k, to: 'active', at: 0.3 }]) },
    ];
  }

  global.EP.figures.register('hub', { keys: ['inputs', 'center', 'outputs', 'inputsLabel', 'outputsLabel'], traceKeys: ['from', 'to', 'text', 'icon'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
