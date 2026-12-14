/* 図の型 screen（画面の略図）。元の tech（slidegen の試し 08）と同じ、ブラウザの枠（左上の丸 3 つと URL の帯）の中を区画に分け、
 * 区画は灰の線と面だけで描く（字は描かない）。説明のある区画は番号の札で指し、画面の右に「番号の丸＋太い字」の説明を並べる。
 * データ: areas: [{ label: '絞り込み', pos: 'left', kind: 'form' }, …]（2〜8 個。label は呼び名〈画面には描かない。callouts の area に書く〉。
 *           pos は header・left・main・right・footer か、枠の中の % で 'x,y,w,h'〈main は header・left・right・footer の残り〉。
 *           kind は nav・table・form・button・card・chart・list・text〈省くと pos で決まる〉）
 *         callouts: [{ n: 1, text: '状態で絞り込む', area: '絞り込み' }]（1〜6 個。n は 1〜9〈省くと順に〉）
 *         device: 'browser'（任意。今はブラウザだけ）
 * 名前: 箱 window（枠）・dot.1〜3・url（上の帯）・area.N（区画。areas の順）・area.N.k（区画の中の線と面）・
 *       n（説明の字。callouts の n）・n.num（番号の丸）／線 なし
 * 決まった動き: reveal＝枠 → 丸と URL → 区画が 1 つずつ（中の線と一緒）→ 説明が番号の順に（区画に波紋 → 番号の丸 → 字）
 *               trace＝区画に波紋が出て、番号の丸が今ここ（to: '<図>.2'。省くと全部の説明を順に）
 */
(function (global) {
  'use strict';
  const POS = ['header', 'left', 'main', 'right', 'footer'];
  const KINDS = ['nav', 'table', 'form', 'button', 'card', 'chart', 'list', 'text'];
  const KIND_OF_POS = { header: 'nav', left: 'form', main: 'table', right: 'card', footer: 'text' };
  const AREA_KEYS = ['label', 'pos', 'kind'], CALL_KEYS = ['n', 'text', 'area'];
  const MIN_AREAS = 2, MAX_AREAS = 8, MAX_CALLOUTS = 6;
  const WIN = { share: 0.62, max: 1200, min: 640, minShare: 0.5 }; // 枠の幅（area の割合・上限・下限）
  const BAR = { pad: 24, dot: 22, pitch: 50, urlH: 36, top: 100 };  // 上の帯: 丸の直径と間隔・URL の帯の高さ・区画の始まり（枠の上から）
  const AREA = { headerH: 72, footerH: 60, leftShare: 0.26, rightShare: 0.24, gapX: 24, gapY: 32, pad: 24 };
  const TAG = { right: 80, below: 23, room: 8 };  // 番号の札（engine.css の .tag: 左 24px・高さ 46px が上の線に乗る）の右の端・線から下・離す分
  const CALL = { d: 80, size: 32, h: 46, gap: 32, colGap: 56, pitch: 150, textMin: 200 }; // 番号の丸の直径は字 28px と丸の内側の余白（左右 16・上下 10）から
  const LATIN_EXTRA = 0.22; // 英数字 1 字の幅の足し（units は英数字を狭く見積もる。「Agent RAG」の太字 30px は units＋0.12 で 172px と出て、実際は 191px だった）
  const latin = s => (String(s).match(/[\x21-\x7e]/g) || []).length;
  const textW = (s, size, ctx) => Math.ceil(ctx.units(s) * size + latin(s) * size * LATIN_EXTRA + 8);

  // ---------------------------------------------------------------- データの検証
  function readAreas(fig, ctx) {
    if (!Array.isArray(fig.areas) || fig.areas.length < MIN_AREAS) ctx.fail(`areas（区画の配列）は ${MIN_AREAS} 個から（${Array.isArray(fig.areas) ? fig.areas.length : 0} 個ある）`);
    ctx.limit('areas', fig.areas, MAX_AREAS);
    const seen = new Set();
    return fig.areas.map((a, i) => {
      if (!a || typeof a !== 'object' || typeof a.label !== 'string' || !a.label) ctx.fail(`areas[${i}] に label（区画の呼び名）が要る`);
      Object.keys(a).forEach(k => { if (!AREA_KEYS.includes(k)) ctx.fail(`areas[${i}] の知らない項目「${k}」（${AREA_KEYS.join('・')}）`); });
      if (seen.has(a.label)) ctx.fail(`areas[${i}] の label「${a.label}」が重なる`);
      seen.add(a.label);
      const pct = typeof a.pos === 'string' ? a.pos.split(',').map(Number) : null;
      const isPct = pct && pct.length === 4 && pct.every(v => Number.isFinite(v) && v >= 0 && v <= 100);
      if (!POS.includes(a.pos) && !isPct) ctx.fail(`areas[${i}].pos は ${POS.join('・')} か、枠の中の % の 'x,y,w,h'（「${a.pos}」）`);
      if (a.kind != null && !KINDS.includes(a.kind)) ctx.fail(`areas[${i}].kind は ${KINDS.join('・')} のどれか（「${a.kind}」）`);
      if (POS.includes(a.pos) && fig.areas.findIndex(b => b && b.pos === a.pos) !== i) ctx.fail(`areas[${i}].pos「${a.pos}」はほかの区画と重なる`);
      return { label: a.label, pos: isPct ? pct : a.pos, kind: a.kind || KIND_OF_POS[a.pos] || 'card' };
    });
  }
  function readCallouts(fig, areas, ctx) {
    if (!Array.isArray(fig.callouts) || !fig.callouts.length) ctx.fail(`callouts（番号つきの説明の配列。1〜${MAX_CALLOUTS} 個）が要る`);
    ctx.limit('callouts', fig.callouts, MAX_CALLOUTS);
    const used = new Set();
    return fig.callouts.map((c, i) => {
      if (!c || typeof c !== 'object' || typeof c.text !== 'string' || !c.text) ctx.fail(`callouts[${i}] に text（説明の字）が要る`);
      Object.keys(c).forEach(k => { if (!CALL_KEYS.includes(k)) ctx.fail(`callouts[${i}] の知らない項目「${k}」（${CALL_KEYS.join('・')}）`); });
      const n = c.n == null ? i + 1 : c.n;
      if (!Number.isInteger(n) || n < 1 || n > 9 || used.has(n)) ctx.fail(`callouts[${i}].n は 1〜9 の重ならない整数（「${c.n}」）`);
      used.add(n);
      const ai = areas.findIndex(a => a.label === c.area);
      if (ai < 0) ctx.fail(`callouts[${i}].area「${c.area}」は areas の label に無い（${areas.map(a => a.label).join('・')}）`);
      return { n, text: c.text, area: ai };
    }).sort((a, b) => a.n - b.n);
  }

  // ---------------------------------------------------------------- 並べ方
  // 枠と説明の列の幅（説明の字が入らなければ、その説明を名指しで止める）
  function frameBox(calls, ctx) {
    const A = ctx.area, widths = calls.map(c => textW(c.text, CALL.size, ctx)), col = CALL.d + CALL.gap;
    const winMin = Math.max(WIN.min, A.w * WIN.minShare);
    if (A.w - CALL.colGap - col - CALL.textMin < winMin) ctx.fail(`置き場所に入らない（幅。枠と説明に約 ${Math.ceil(winMin + CALL.colGap + col + CALL.textMin)}px 要る / area の幅 ${A.w}px）`);
    const wi = widths.indexOf(Math.max(...widths));
    const w = Math.floor(Math.min(WIN.max, A.w * WIN.share, A.w - CALL.colGap - col - widths[wi] - ctx.depth));
    if (w < winMin) ctx.fail(`callouts[${wi}] の字「${calls[wi].text}」が右の列（約 ${Math.floor(A.w - winMin - CALL.colGap - col)}px）に入らない（約 ${widths[wi]}px 要る。字を短くするか area を広げる）`);
    return { x: A.x, y: A.y, w, h: A.h };
  }
  function titleBar(win) {
    const y = win.y + BAR.pad, dots = [1, 2, 3].map(k => ({ id: `dot.${k}`, kind: 'box', shape: 'circle', fill: 'gray', tone: 'gray',
      x: win.x + BAR.pad + BAR.pitch * (k - 1), y: y + (BAR.urlH - BAR.dot) / 2, w: BAR.dot, h: BAR.dot }));
    const ux = win.x + BAR.pad + BAR.pitch * 3;
    return dots.concat({ id: 'url', kind: 'frame', fill: 'white', tone: 'gray', radius: BAR.urlH / 2, x: ux, y, w: win.x + win.w - BAR.pad - ux, h: BAR.urlH });
  }
  // 区画の四角: header・footer は上下いっぱい、left・right は残りの高さの左右、main はその残り。% は枠の中の区画の場所に対して
  function areaRects(areas, win, ctx) {
    const c = { x: win.x + AREA.pad, y: win.y + BAR.top, w: win.w - AREA.pad * 2, h: win.h - BAR.top - AREA.pad };
    const has = p => areas.some(a => a.pos === p);
    const top = has('header') ? c.y + AREA.headerH + AREA.gapY : c.y, bottom = has('footer') ? c.y + c.h - AREA.footerH - AREA.gapY : c.y + c.h;
    const lw = Math.round(c.w * AREA.leftShare), rw = Math.round(c.w * AREA.rightShare);
    const left = has('left') ? c.x + lw + AREA.gapX : c.x, right = has('right') ? c.x + c.w - rw - AREA.gapX : c.x + c.w;
    if (bottom - top < 120 || right - left < 160) ctx.fail(`置き場所に入らない（区画の main が ${Math.round(right - left)}×${Math.round(bottom - top)}px しかない。area を広げるか区画を減らす）`);
    const R = {
      header: { x: c.x, y: c.y, w: c.w, h: AREA.headerH }, footer: { x: c.x, y: c.y + c.h - AREA.footerH, w: c.w, h: AREA.footerH },
      left: { x: c.x, y: top, w: lw, h: bottom - top }, right: { x: c.x + c.w - rw, y: top, w: rw, h: bottom - top },
      main: { x: left, y: top, w: right - left, h: bottom - top },
    };
    return areas.map(a => (Array.isArray(a.pos)
      ? { x: Math.round(c.x + c.w * a.pos[0] / 100), y: Math.round(c.y + c.h * a.pos[1] / 100), w: Math.round(c.w * a.pos[2] / 100), h: Math.round(c.h * a.pos[3] / 100) }
      : R[a.pos]));
  }
  function calloutNodes(calls, win, ctx) {
    const A = ctx.area, k = calls.length, x = win.x + win.w + CALL.colGap, tx = x + CALL.d + CALL.gap;
    const pitch = k > 1 ? Math.min(CALL.pitch, (A.h - ctx.depth - CALL.d) / (k - 1)) : 0;
    const y0 = Math.round(A.y + (A.h - ctx.depth - CALL.d - pitch * (k - 1)) / 2);
    return calls.flatMap((c, i) => {
      const y = Math.round(y0 + pitch * i);
      return [{ id: `${c.n}.num`, kind: 'box', shape: 'circle', fill: 'accent', x, y, w: CALL.d, h: CALL.d, label: String(c.n), size: 28 },
        { id: `${c.n}`, kind: 'text', x: tx, y: y + (CALL.d - CALL.h) / 2, w: A.x + A.w - tx, h: CALL.h, label: c.text, size: CALL.size, weight: 800, align: 'left' }];
    });
  }
  function layout(fig, ctx) {
    if (fig.device != null && fig.device !== 'browser') ctx.fail(`device は 'browser' だけ（「${fig.device}」。スマートフォンの枠はまだ無い）`);
    const areas = readAreas(fig, ctx), calls = readCallouts(fig, areas, ctx), win = frameBox(calls, ctx);
    const rects = areaRects(areas, win, ctx);
    const nodes = [{ id: 'window', kind: 'frame', fill: 'white', ...win }].concat(titleBar(win));
    areas.forEach((a, i) => {
      const nums = calls.filter(c => c.area === i).map(c => c.n), id = `area.${i + 1}`;
      nodes.push({ id, kind: 'frame', fill: 'grayTint', tone: 'gray', ...rects[i], ...(nums.length ? { label: nums.join('・'), tagTone: 'lime' } : {}) });
      SKELETON[a.kind](rects[i], nums.length > 0).forEach((p, k) => nodes.push({ id: `${id}.${k + 1}`, kind: 'frame', tone: 'gray', ...p }));
    });
    return { nodes: nodes.concat(calloutNodes(calls, win, ctx)), edges: [] };
  }

  // ---------------------------------------------------------------- 区画の中の線と面（字は描かない）
  // r は区画の四角、tagged は番号の札があるか。札は上の線に乗って内へ 23px 出るので、札の下か右を 8px 以上空ける。
  // どの部品も flat な枠（frame）で、部品どうし 24px 以上空ける（check の箱と箱の余白）
  const P = AREA.pad, G = 24;
  const inner = (r, tagged) => ({ x: r.x + P, y: r.y + (tagged ? TAG.below + TAG.room + 12 : P), w: r.w - P * 2, h: r.h - (tagged ? TAG.below + TAG.room + 12 : P) - P });
  const rowInner = (r, tagged) => { const x = r.x + (tagged ? TAG.right + TAG.room : P); return { x, y: r.y + P, w: r.x + r.w - P - x, h: r.h - P * 2 }; };
  const bar = (x, y, w, h, fill) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h, fill: fill || 'gray', radius: Math.min(8, h / 2) });
  const stackRows = (I, h, max, fill) => {
    const k = Math.max(0, Math.min(max, Math.floor((I.h + G) / (h + G))));
    return Array.from({ length: k }, (_, i) => bar(I.x, I.y + (h + G) * i, I.w, h, fill));
  };
  const SKELETON = {
    nav(r, t) { const I = rowInner(r, t), k = Math.max(0, Math.min(4, Math.floor((I.w + G) / (110 + G)))); return Array.from({ length: k }, (_, i) => bar(I.x + (110 + G) * i, r.y + r.h / 2 - 8, 110, 16)); },
    button(r, t) { const I = rowInner(r, t); return I.w >= 80 && I.h >= 40 ? [{ ...bar(I.x, r.y + r.h / 2 - 22, Math.min(220, I.w), 44, 'accent'), radius: 22 }] : []; },
    form(r, t) {
      const I = inner(r, t), k = Math.max(0, Math.min(3, Math.floor((I.h + 28) / (14 + G + 40 + 28))));
      return Array.from({ length: k }, (_, i) => { const y = I.y + (14 + G + 40 + 28) * i; return [bar(I.x, y, I.w * 0.45, 14), bar(I.x, y + 14 + G, I.w, 40, 'white')]; }).flat();
    },
    table(r, t) { const I = inner(r, t); return I.h < 36 ? [] : [bar(I.x, I.y, I.w, 36)].concat(stackRows({ ...I, y: I.y + 36 + G, h: I.h - 36 - G }, 30, 5, 'white')); },
    list(r, t) { return stackRows(inner(r, t), 40, 5, 'white'); },
    text(r, t) { const I = inner(r, t); return stackRows(I, 14, 4).map((b, i) => ({ ...b, w: Math.round(I.w * [1, 0.85, 0.92, 0.6][i]) })); },
    card(r, t) { const I = inner(r, t), k = Math.max(0, Math.min(3, Math.floor((I.w + G) / (160 + G)))), w = (I.w - G * (k - 1)) / k; return I.h < 40 ? [] : Array.from({ length: k }, (_, i) => bar(I.x + (w + G) * i, I.y, w, I.h, 'white')); },
    chart(r, t) { const I = inner(r, t), w = (I.w - G * 3) / 4; return w < 20 ? [] : [0.55, 0.85, 0.65, 1].map((f, i) => ({ ...bar(I.x + (w + G) * i, I.y + I.h * (1 - f), w, Math.round(I.h * f), 'accentTint'), radius: 4 })); },
  };

  // ---------------------------------------------------------------- 決まった動き
  const has = (parts, id) => parts.nodes.some(x => x.id === id);
  const areaIds = parts => parts.nodes.filter(x => /^area\.\d+$/.test(x.id)).map(x => x.id);
  const callIds = parts => parts.nodes.filter(x => /^\d+$/.test(x.id)).map(x => x.id);
  // 説明 n の指す区画（番号の札の字に n がある区画）
  const areaOf = (fig, parts, n) => (parts.nodes.find(x => /^area\.\d+$/.test(x.id) && String(x.label || '').split('・').includes(n)) || {}).id;
  function reveal(fig, parts) {
    const beats = [{ items: [{ do: 'pop', on: 'window' }], gap: 0.5 },
      { items: ['dot.1', 'dot.2', 'dot.3', 'url'].filter(id => has(parts, id)).map((id, i) => ({ do: 'pop', on: id, at: i * 0.08 })), gap: 0.5 }];
    areaIds(parts).forEach(a => beats.push({
      items: [{ do: 'pop', on: a }].concat(parts.nodes.filter(x => x.id.startsWith(`${a}.`)).map((x, i) => ({ do: 'pop', on: x.id, at: 0.15 + i * 0.03 }))), gap: 0.45,
    }));
    callIds(parts).forEach(n => {
      const a = areaOf(fig, parts, n);
      beats.push({ items: (a ? [{ do: 'ripple', on: a }] : []).concat([{ do: 'pop', on: `${n}.num`, at: 0.3 }, { do: 'pop', on: n, at: 0.5 }]), gap: 0.8 });
    });
    return beats;
  }
  function trace(fig, parts, opt, ctx) {
    let ns = callIds(parts);
    if (opt.to != null) {
      const n = String(ctx.local(String(opt.to))).split('.')[0];
      if (!ns.includes(n)) ctx.fail(`trace の to「${opt.to}」は説明の名前（${ns.map(x => `${fig.id}.${x}`).join('・')}）`);
      ns = [n];
    }
    return ns.map(n => {
      const a = areaOf(fig, parts, n);
      return { items: (a ? [{ do: 'ripple', on: a }] : []).concat([{ do: 'ripple', on: `${n}.num`, at: 0.2 }, { do: 'set', on: `${n}.num`, to: 'active', at: 0.2 }]), gap: 0.9 };
    });
  }

  global.EP.figures.register('screen', { keys: ['areas', 'callouts', 'device'], traceKeys: ['to'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
