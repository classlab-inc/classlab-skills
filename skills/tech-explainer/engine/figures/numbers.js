/* 図の型 numbers（数字のカード）。元: slidegen tech の numbers（pattern-gallery 23）。カードを横に 2〜4 枚並べ、左上に項目名、
 * 真ん中に大きな数（単位は数の 1/3 ほどの字で右）、下に灰の補足。カードは平らな枠（frame・灰の細い輪郭。元のカードと同じ）。
 * データ: kpis: [{ title: 'しきい値', value: 80, unit: '％', note: '超えたら Slack へ' }]（2〜4 個。value は数か文字。
 *         数なら reveal で 0 から数える。文字〈「知らせない」など〉は数えずにそのまま出す。unit・note は省ける）
 * 名前: 箱 1〜n（カードの枠）・n.title・n.value・n.unit・n.note（字）／線 なし
 * 決まった動き: reveal＝カードが左から順に出て、項目名 → 数（0 から数える）と単位 → 補足。trace は無い（強調は ripple を n.value に、
 *               ほかのカードを set で dim に。灰の枠は状態で色を変えないので、active にしても見た目は変わらない）
 * 気をつけること: 数は「隠れているあいだに 0 にしてから数える」ので、一度 reveal で出したカードを only なしの reveal で出し直すと、
 *               数がもう一度 0 から数え直す（出したカードは only から外す）
 */
(function (global) {
  'use strict';
  const MIN_KPIS = 2, MAX_KPIS = 4;
  const SIZE = { title: 34, value: 120, unit: 44, note: 26 }; // 字の大きさ px（単位は数の 1/3 ほど。元の「100 円」。96px では元より小さく見えた）
  const MIN_VALUE = 48;                                       // 数が入らないときに縮める下限 px
  const PAD = 32;                                             // カードの枠と中身のあいだ（枠の内側の 16px の 2 倍。元のカードの余白）
  const ROW_GAP = 24;                                         // 項目名・数・補足の行のあいだ
  const UNIT_GAP = 12;                                        // 数と単位のあいだ（同じ組の字なので箱どうしの 24px より詰める）
  const CARD_H_MAX = 420;                                     // カードの高さの上限（area が高くても間延びさせない）
  const KPI_KEYS = ['title', 'value', 'unit', 'note'];

  // 大きな太い字の幅: ctx.units は英数字を狭く見積もる（半角 0.5 字）。太い 120px の「84」は 186px だったので、半角 0.8 字・全角 1.02 字で見積もる
  const bigWidth = (s, size) => Math.ceil(Array.from(String(s)).reduce((a, c) => a + (/[\x20-\x7e]/.test(c) ? 0.8 : 1.02), 0) * size) + 8;
  const textH = size => Math.ceil(size * 1.3);
  const decimals = v => { const m = /\.(\d+)$/.exec(String(v)); return m ? m[1].length : 0; };

  // ---------------------------------------------------------------- データの検証
  function read(fig, ctx) {
    if (!Array.isArray(fig.kpis) || fig.kpis.length < MIN_KPIS) ctx.fail(`kpis（カードの配列。${MIN_KPIS}〜${MAX_KPIS} 個）が要る`);
    ctx.limit('kpis', fig.kpis, MAX_KPIS);
    return fig.kpis.map((k, i) => {
      if (!k || typeof k !== 'object') ctx.fail(`kpis[${i}] は { title, value, unit, note }`);
      Object.keys(k).forEach(x => { if (!KPI_KEYS.includes(x)) ctx.fail(`kpis[${i}] の知らない項目「${x}」（${KPI_KEYS.join('・')}）`); });
      if (typeof k.title !== 'string' || !k.title) ctx.fail(`kpis[${i}] に title（項目名の字）が要る`);
      const isNum = typeof k.value === 'number' && Number.isFinite(k.value);
      if (!isNum && (typeof k.value !== 'string' || !k.value)) ctx.fail(`kpis[${i}] に value（数か、空でない文字）が要る（「${k.value}」）`);
      ['unit', 'note'].forEach(x => { if (k[x] != null && (typeof k[x] !== 'string' || !k[x])) ctx.fail(`kpis[${i}].${x} は空でない文字（「${k[x]}」）`); });
      return { title: k.title, value: k.value, isNum, unit: k.unit, note: k.note };
    });
  }

  // ---------------------------------------------------------------- 並べ方
  // 数と単位の組の幅（数の字の大きさ size のとき）
  const rowW = (k, size) => bigWidth(k.isNum ? k.value.toFixed(decimals(k.value)) : k.value, size) + (k.unit ? UNIT_GAP + bigWidth(k.unit, SIZE.unit) : 0);
  // 数の字の大きさ: 既定から、カードの内側の幅に入るまで縮める（MIN_VALUE まで）
  function valueSize(k, inner) {
    let size = SIZE.value;
    while (size > MIN_VALUE && rowW(k, size) > inner) size -= 4;
    return size;
  }
  // カードの内側に要る幅（数を MIN_VALUE まで縮めても要る幅）
  const innerNeed = (k, ctx) => Math.max(ctx.units(k.title) * SIZE.title, k.note ? ctx.units(k.note) * SIZE.note : 0, rowW(k, MIN_VALUE));
  function cardBox(ks, ctx) {
    const A = ctx.area, n = ks.length, gap = ctx.gap;
    const w = Math.floor((A.w - (n - 1) * gap) / n);
    const need = Math.max(...ks.map(k => innerNeed(k, ctx))) + 2 * PAD;
    if (w < need) ctx.fail(`置き場所に入らない（幅。カード ${n} 枚に約 ${Math.ceil(n * need + (n - 1) * gap)}px 要る / area の幅 ${A.w}px）`);
    const hNeed = 2 * PAD + textH(SIZE.title) + ROW_GAP + textH(SIZE.value) + (ks.some(k => k.note) ? ROW_GAP + textH(SIZE.note) : 0);
    if (hNeed > A.h) ctx.fail(`置き場所に入らない（高さ。カードに約 ${hNeed}px 要る / area の高さ ${A.h}px）`);
    const h = Math.min(A.h, Math.max(hNeed, CARD_H_MAX));
    return { w, h, gap, y: Math.round(A.y + (A.h - h) / 2) };
  }
  // 1 枚のカードの中身（項目名は左上・数と単位は真ん中・補足は下）
  function cardParts(k, id, x, C) {
    const inner = C.w - 2 * PAD, top = C.y + PAD, bottom = C.y + C.h - PAD;
    const out = [{ id, kind: 'frame', tone: 'gray', x, y: C.y, w: C.w, h: C.h },
      { id: `${id}.title`, kind: 'text', x: x + PAD, y: top, w: inner, h: textH(SIZE.title), label: k.title, size: SIZE.title, weight: 800, align: 'left' }];
    const noteTop = k.note ? bottom - textH(SIZE.note) : bottom;
    if (k.note) out.push({ id: `${id}.note`, kind: 'text', x: x + PAD, y: noteTop, w: inner, h: textH(SIZE.note), label: k.note, size: SIZE.note, tone: 'muted' });
    const size = valueSize(k, inner), vh = textH(size), vw = bigWidth(k.isNum ? k.value.toFixed(decimals(k.value)) : k.value, size);
    const mid = (top + textH(SIZE.title) + (k.note ? noteTop : bottom)) / 2, vy = Math.round(mid - vh / 2);
    const vx = Math.round(x + C.w / 2 - rowW(k, size) / 2);
    out.push({ id: `${id}.value`, kind: 'text', x: vx, y: vy, w: vw, h: vh, size, weight: 800,
      ...(k.isNum ? { label: '{v}', value: k.value, digits: decimals(k.value) } : { label: k.value }) });
    // 単位の字の下の端を、数の字の下の端（字の並ぶ線の少し上）にそろえる
    if (k.unit) out.push({ id: `${id}.unit`, kind: 'text', x: vx + vw + UNIT_GAP, y: vy + vh - textH(SIZE.unit) - Math.round(size * 0.1),
      w: bigWidth(k.unit, SIZE.unit), h: textH(SIZE.unit), label: k.unit, size: SIZE.unit, weight: 800, align: 'left' });
    return out;
  }
  function layout(fig, ctx) {
    const ks = read(fig, ctx), C = cardBox(ks, ctx);
    return { nodes: ks.flatMap((k, i) => cardParts(k, `${i + 1}`, ctx.area.x + i * (C.w + C.gap), C)), edges: [] };
  }

  // ---------------------------------------------------------------- 決まった動き
  const has = (parts, id) => parts.nodes.some(n => n.id === id);
  // 数を 0 から数える: 出す前（隠れているあいだ）に 0 にしてから、出たあとに値まで数える（reveal を使わない場面では最初から値が出る）
  function countUp(n, at) {
    return n.value == null ? [] : [{ do: 'count', on: n.id, to: 0, at: 0, dur: 0.05 }, { do: 'count', on: n.id, to: n.value, at, dur: 0.9 }];
  }
  function reveal(fig, parts) {
    const cards = parts.nodes.filter(n => n.kind === 'frame');
    return cards.map(c => {
      const v = parts.nodes.find(n => n.id === `${c.id}.value`), on = id => (has(parts, id) ? [id] : []);
      // カードの枠は ease out で出す（既定の back は行き過ぎて縮み直し、灰の細い枠の下の線のラスタが撮るたびに 1/255 揺れて same-frame が通らない）
      return {
        items: [{ do: 'pop', on: c.id, ease: 'out' }, { do: 'pop', on: `${c.id}.title`, at: 0.15 }, ...countUp(v, 0.45),
          { do: 'pop', on: v.id, at: 0.3 }, ...on(`${c.id}.unit`).map(id => ({ do: 'pop', on: id, at: 0.35 })),
          ...on(`${c.id}.note`).map(id => ({ do: 'pop', on: id, at: 0.7 }))],
        gap: 0.6,
      };
    });
  }

  global.EP.figures.register('numbers', { keys: ['kpis'], layout, reveal });
})(typeof window !== 'undefined' ? window : globalThis);
