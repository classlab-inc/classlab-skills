/* 図の型 timeline（年表とロードマップ）。元の tech の timeline の年表（横の太い線に出来事ごとの丸い印、印の上に日付、下に中身）と
 * roadmap（左下から右上へ上がる丸の段階を矢印でつなぎ、下に中身の札、今の段に「現在地」の札）を 1 つの型にした。
 * データ: events: [{ date: '2020', title: 'RAG', note: '近さで探す' }]（2〜6 個。左から時間の順。date・note は省ける）
 *         current: 3（任意。今の出来事の番号。1 始まり）・variant: 'roadmap'（任意。省くと年表）
 * 名前: 年表＝箱 axis（軸。帯 span・重なってよい）・N.dot（点）・N.date（日付）・N（出来事の箱。title と note）
 *       ロードマップ＝箱 N（丸。title と date）・N.note（下の札）・now（現在地の札）／線 N-(N+1)（丸から次の丸への矢印）
 * 決まった動き: reveal＝年表は軸が伸びる → 時間の順に点・日付・箱が出る、ロードマップは丸と札 → 矢印が伸びて次の丸 → 最後に現在地（札と波紋。箱は active）。
 *               part: 'frame'（年表の軸だけ）| 'current'（現在地だけ）・events: [番号]（その出来事だけ。軸・現在地は出さない）
 */
(function (global) {
  'use strict';
  const SIZE = { title: 30, date: 30, note: 24, road: 32, card: 26, tag: 24 }; // 字の大きさ px
  const DOT = 28, AXIS_T = 6;                                    // 年表の点の大きさ・軸の太さ
  const GAP = { date: 12, box: 28 };                             // 日付と点・点と箱のすき間
  // 丸の直径の上限・丸のあいだ（矢印）の下限・現在地の札・上がり幅（直径に対する割合。元の絵は約 0.35。入らなければ丸を字に合わせて小さくし、上がり幅を減らす）
  const ROAD = { maxD: 300, arrow: 80, rise: 0.35 };
  const HALF_EXTRA = 0.24; // 半角 1 字に足す幅（字の大きさに対する割合）。英字の太字は units の見積もり（0.5）より広い（GraphRAG などで確かめた）
  const LIMITS = { min: 2, max: 6 };
  const EVENT_KEYS = ['date', 'title', 'note'];
  const SHADES = ['accentTint', 'accent', 'ink'];               // 丸の塗り（後ろほど濃い）
  const NOW = '現在地';

  // ---------------------------------------------------------------- データの検証
  function read(fig, ctx) {
    if (fig.variant != null && fig.variant !== 'roadmap') ctx.fail(`variant は 'roadmap'（丸の段階）だけ。省くと年表（「${fig.variant}」）`);
    if (!Array.isArray(fig.events) || fig.events.length < LIMITS.min) ctx.fail(`events（出来事の配列）は ${LIMITS.min}〜${LIMITS.max} 個`);
    ctx.limit('events', fig.events, LIMITS.max);
    const events = fig.events.map((e, i) => {
      if (!e || typeof e !== 'object' || typeof e.title !== 'string' || !e.title) ctx.fail(`events[${i}] に title（出来事の字）が要る`);
      Object.keys(e).forEach(k => { if (!EVENT_KEYS.includes(k)) ctx.fail(`events[${i}] の知らない項目「${k}」（${EVENT_KEYS.join('・')}）`); });
      ['date', 'note'].forEach(k => { if (e[k] != null && (typeof e[k] !== 'string' || !e[k])) ctx.fail(`events[${i}].${k} は空でない文字（「${e[k]}」）`); });
      return e;
    });
    const n = events.length;
    if (fig.current != null && !(Number.isInteger(fig.current) && fig.current >= 1 && fig.current <= n)) ctx.fail(`current は出来事の番号 1〜${n}（「${fig.current}」）`);
    return { events, current: fig.current || null, road: fig.variant === 'roadmap' };
  }

  // ---------------------------------------------------------------- 並べ方（年表）
  function layoutAxis(d, ctx) {
    const A = ctx.area, n = d.events.length, colW = A.w / n, boxW = Math.floor(colW - ctx.gap);
    const needs = d.events.map(e => ctx.need({ label: e.title, sub: e.note, size: SIZE.title }));
    const wNeed = Math.max(...needs.map(x => x.w));
    if (wNeed > boxW) ctx.fail(`置き場所に入らない（幅。出来事 ${n} 個に約 ${Math.ceil((wNeed + ctx.gap) * n)}px 要る / area の幅 ${A.w}px）`);
    const dateH = Math.ceil(SIZE.date * 1.3), boxH = Math.max(...needs.map(x => x.h));
    const H = dateH + GAP.date + DOT + GAP.box + boxH + ctx.depth;
    if (H > A.h) ctx.fail(`置き場所に入らない（高さ。約 ${Math.ceil(H)}px 要る / area の高さ ${A.h}px）`);
    const y0 = Math.round(A.y + (A.h - H) / 2), dotY = y0 + dateH + GAP.date, boxY = dotY + DOT + GAP.box;
    const nodes = [{ id: 'axis', kind: 'span', x: A.x, y: Math.round(dotY + DOT / 2 - AXIS_T / 2), w: A.w - 2, h: AXIS_T, fill: 'ink', overlap: true }];
    d.events.forEach((e, i) => {
      const k = `${i + 1}`, cx = A.x + colW * (i + 0.5);
      nodes.push({ id: `${k}.dot`, kind: 'box', shape: 'circle', solid: true, x: Math.round(cx - DOT / 2), y: dotY, w: DOT, h: DOT });
      if (e.date) nodes.push({ id: `${k}.date`, kind: 'text', x: Math.round(cx - boxW / 2), y: y0, w: boxW, h: dateH, label: e.date, size: SIZE.date, weight: 800, font: 'mono', align: 'center' });
      nodes.push({ id: k, kind: 'box', x: Math.round(cx - boxW / 2), y: boxY, w: boxW, h: boxH, label: e.title, sub: e.note, size: SIZE.title });
    });
    return { nodes, edges: [] };
  }

  // ---------------------------------------------------------------- 並べ方（ロードマップ）
  const shade = (i, n) => SHADES[n === 1 ? 1 : Math.round(i * (SHADES.length - 1) / (n - 1))];
  // 丸の中の字（title と date）に要る直径。ロードマップの丸は ✓ を出さない（済みにせず、今の段は active）
  const halfW = (s, size, ctx) => Array.from(String(s || '')).filter(c => ctx.units(c) === 0.5).length * size * HALF_EXTRA;
  function circleNeed(e, ctx) {
    const x = ctx.need({ label: e.title, sub: e.date, size: SIZE.road, shape: 'circle', check: false });
    return Math.ceil(Math.max(x.w + halfW(e.title, SIZE.road, ctx) * Math.SQRT2, x.h));
  }
  function cards(d, ctx, colW) {
    const notes = d.events.filter(e => e.note), cardW = Math.floor(colW - ctx.gap);
    notes.forEach(e => { if (ctx.need({ label: e.note, size: SIZE.card, check: false }).w > cardW) ctx.fail(`events の note「${e.note}」が札の幅 ${cardW}px に入らない`); });
    return { cardW, cardH: notes.length ? Math.max(...notes.map(e => ctx.need({ label: e.note, size: SIZE.card, check: false }).h)) : 0 };
  }
  // 丸の直径: 上がり幅が直径の ROAD.rise になる大きさ（上限 maxD・矢印の分）。字がそれより大きければ字に合わせる（上がり幅が減る）
  function layoutRoad(d, ctx) {
    const A = ctx.area, n = d.events.length, colW = A.w / n, C = cards(d, ctx, colW), dep = ctx.depth;
    const top = A.y + (d.current ? tagSize(ctx).h + ctx.gap : 0), cardY = A.y + A.h - dep - C.cardH;
    const lowBottom = C.cardH ? cardY - ctx.gap : A.y + A.h - dep, avail = lowBottom - dep - top;
    const needs = d.events.map(e => circleNeed(e, ctx)), dNeed = Math.max(...needs), dMax = Math.floor(Math.min(colW - ROAD.arrow, avail));
    if (dNeed > dMax) ctx.fail(`丸の中の字「${d.events[needs.indexOf(dNeed)].title}」が入らない（丸に約 ${dNeed}px 要る / 丸は ${dMax}px まで。字を短くするか、area を広げる）`);
    const D = Math.max(dNeed, Math.floor(Math.min(ROAD.maxD, dMax, avail / (1 + ROAD.rise * (n - 1)))));
    const rise = n > 1 ? Math.min((avail - D) / (n - 1), D * ROAD.rise) : 0;
    const nodes = [], edges = [];
    d.events.forEach((e, i) => {
      const k = `${i + 1}`, cx = A.x + colW * (i + 0.5), y = Math.round(lowBottom - dep - D - rise * i);
      nodes.push({ id: k, kind: 'box', shape: 'circle', x: Math.round(cx - D / 2), y, w: D, h: D, label: e.title, sub: e.date, size: SIZE.road, fill: shade(i, n) });
      if (e.note) nodes.push({ id: `${k}.note`, kind: 'box', x: Math.round(cx - C.cardW / 2), y: cardY, w: C.cardW, h: C.cardH, label: e.note, size: SIZE.card, tone: 'gray' });
      if (i) edges.push(stepArrow(i, k, D, colW, rise));
    });
    if (d.current) nodes.push(nowTag(nodes.find(x => x.id === `${d.current}`), ctx));
    return { nodes, edges };
  }
  // 丸から次の丸への矢印: 中心どうしを結ぶ向きの、丸の縁の点から縁の点へ（元の絵の斜めに上がる矢印）。
  // 右の辺・左の辺の点を shift で縁に沿って上下にずらす（shift を書くと、高さの重なりで水平にそろえる働きが止まる）
  function stepArrow(i, k, D, colW, rise) {
    const shift = Math.round((D / 2) * (-rise / Math.hypot(colW, rise)));
    return { id: `${i}-${k}`, from: `${i}`, to: k, fromSide: 'r', toSide: 'l', fromShift: shift || -1, toShift: -shift || 1 };
  }
  // 現在地の札: 今の丸の真上（矢印は丸の左右の端の近くに着くので、札にかからない）
  const tagSize = ctx => { const x = ctx.need({ label: NOW, size: SIZE.tag, check: false }); return { w: Math.ceil(x.w), h: Math.ceil(x.h) }; };
  function nowTag(c, ctx) {
    const t = tagSize(ctx);
    return { id: 'now', kind: 'box', x: Math.round(c.x + c.w / 2 - t.w / 2), y: c.y - ctx.gap - t.h, w: t.w, h: t.h, label: NOW, size: SIZE.tag, radius: 12 };
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx);
    return d.road ? layoutRoad(d, ctx) : layoutAxis(d, ctx);
  }
  // 図の大きさ auto に保たせる形（README の keep）: ロードマップの段差（隣の丸の上がり幅 ÷ 直径の小さいほう）。縮めた置き場所では
  // 上がり幅を減らして並べるので、見張らないと大きくした図がほぼ平らになった（見本 21 で 1 段 53px が 13px）。年表は {}
  function keep(parts) {
    const cs = parts.nodes.filter(n => /^\d+$/.test(n.id) && n.shape === 'circle').sort((a, b) => Number(a.id) - Number(b.id));
    return cs.length < 2 ? {} : { rise: Math.min(...cs.slice(1).map((c, i) => (cs[i].y - c.y) / cs[i].w)) };
  }

  // ---------------------------------------------------------------- 決まった動き
  const has = (parts, id) => parts.nodes.some(n => n.id === id);
  const eventCount = parts => parts.nodes.filter(n => /^\d+$/.test(n.id)).length;
  function eventBeat(parts, k) {
    const road = !has(parts, 'axis'), prev = `${Number(k) - 1}-${k}`, items = [];
    if (road) {
      const lead = parts.edges.some(e => e.id === prev) ? [{ do: 'grow', on: prev, dur: 0.5 }] : [];
      const t = lead.length ? 0.35 : 0;
      items.push(...lead, { do: 'pop', on: k, at: t });
      if (has(parts, `${k}.note`)) items.push({ do: 'pop', on: `${k}.note`, at: t + 0.2 });
      return { items, gap: t + 0.45 };
    }
    items.push({ do: 'pop', on: `${k}.dot` });
    if (has(parts, `${k}.date`)) items.push({ do: 'pop', on: `${k}.date`, at: 0.1 });
    items.push({ do: 'pop', on: k, at: 0.25 });
    return { items, gap: 0.55 };
  }
  function currentBeat(fig, parts) {
    if (!fig.current) return [];
    const k = `${fig.current}`, road = !has(parts, 'axis');
    const items = road ? [{ do: 'pop', on: 'now' }, { do: 'ripple', on: k, at: 0.2 }] : [{ do: 'ripple', on: `${k}.dot` }];
    return [{ items: items.concat([{ do: 'set', on: k, to: 'active', at: 0.4 }]) }];
  }
  function reveal(fig, parts, opt, ctx) {
    const n = eventCount(parts), all = Array.from({ length: n }, (_, i) => `${i + 1}`);
    if (opt.part != null && !['frame', 'current'].includes(opt.part)) ctx.fail(`reveal の part は 'frame'（年表の軸）か 'current'（現在地）（「${opt.part}」）`);
    if (opt.events != null && !(Array.isArray(opt.events) && opt.events.length && opt.events.every(x => Number.isInteger(x) && x >= 1 && x <= n))) {
      ctx.fail(`reveal の events は出来事の番号 1〜${n} の配列（${JSON.stringify(opt.events)}）`);
    }
    const frame = has(parts, 'axis') ? [{ items: [{ do: 'grow', on: 'axis', dur: 0.8 }], gap: 0.8 }] : [];
    if (opt.events != null) return opt.events.map(x => eventBeat(parts, `${x}`));
    if (opt.part === 'frame') return frame;
    if (opt.part === 'current') return currentBeat(fig, parts);
    return frame.concat(all.map(k => eventBeat(parts, k)), currentBeat(fig, parts));
  }

  global.EP.figures.register('timeline', { keys: ['events', 'current', 'variant'], revealKeys: ['part', 'events'], layout, reveal, keep });
})(typeof window !== 'undefined' ? window : globalThis);
