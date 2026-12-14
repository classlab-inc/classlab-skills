/* 図の型 contrast（2 つの流れの対比）。左右 2 枚の面に、上から下へ段の箱を下向きの矢印でつなぐ縦の流れ。面のあいだに右向きの矢印。
 * 元の tech（slidegen の contrast）の表し方: 面の上の真ん中に札（左は灰・右は強調の塗り）、段は面の幅いっぱいの箱、
 * 段の見た目は style で plain（白）・dashed（点線の枠・灰の字＝何も起きない）・warn（警告の塗り）・sol（強調の塗り）、面の下に小さな等幅の字。
 * データ: left: { label: 'キャッシュなし', steps: ['質問が来る', { label: '3 秒待つ', sub, style: 'warn' }], note: '…' }
 *         right: { label: 'キャッシュあり', steps: [...], note }（steps は 2〜4 個〈STEPS.max。元は 5 だが高さ 630px に入らない〉。段は文字か { label, sub, style }。note は省ける）
 * 名前: 箱 left・right（面。frame）・left.tag・right.tag（札）・left.1〜n・right.1〜n（段）・left.note・right.note（下の字）
 *       線 left.1-2・left.2-3 …（段の矢印）・left-right（面のあいだの矢印）
 * 決まった動き: reveal＝面と札 → 左右を同時に 1 段ずつ（矢印が伸びて段が出る）→ 面のあいだの矢印 → 下の字
 *               trace＝左右を同時に 1 段ずつ進む（札は流さない。矢印が光って伸び、通った段は done）。最後に左右の最後の段を同時に
 *                     warn の段は problem、ほかは active と波紋（分かれ目）。dashed の段は通っても点線のまま。side: 'left' | 'right' で片方だけ
 */
(function (global) {
  'use strict';
  const SIZE = { tag: 30, step: 32, note: 26 };     // 字の大きさ px（元の段の字は大きい。段の高さに入る範囲で大きく）
  const MID = { min: 110, max: 160 };                // 面と面のあいだ（右向きの矢印を通す）
  const PAD = 32;                                    // 面の内側の余白（厚み 8＋枠の内側の余白 16＋8）
  const TAG = { h: 60, padX: 40, gap: 36 };          // 札の高さ・字の左右の余白・札から最初の段まで（札の厚み 8＋箱のすき間 24 より広く）
  const ROW = { min: 48, max: 96 };                  // 段と段のあいだ（下向きの矢印を通す）
  const BOX_H = { min: 92, max: 120, room: 24 };     // 段の箱の高さ（字の高さに room を足し、min〜max に）
  const NOTE = { h: 36, gap: 24 };                   // 下の字の高さと、最後の段（厚みの下）からのあいだ（字も箱から 24px 空ける）
  // 段の数（元の tech は 2〜5。動画のステージは高さ 630px でスライドより低く、5 段は字の高さ 30px でも入らないので 4 まで）
  const STEPS = { min: 2, max: 4 };
  const SIDES = ['left', 'right'];
  const SIDE_KEYS = ['label', 'steps', 'note'];
  const STEP_KEYS = ['label', 'sub', 'style'];
  // 段の見た目（元の style）→ 箱の項目。dashed は点線の枠（idle）。warn・sol は塗り（状態で塗りを変えない）。
  // データの値で引くので Object.hasOwn で見る（style: 'constructor' のような元〈prototype〉の名前を通さない）
  const STYLE = { plain: {}, dashed: { state: 'idle' }, warn: { fill: 'warn' }, sol: { fill: 'accent' } };
  const TAG_FILL = { left: 'gray', right: 'accent' }; // 左＝これまで（灰）、右＝直したあと（強調）

  // ---------------------------------------------------------------- データの検証
  function readStep(raw, where, ctx) {
    const st = typeof raw === 'string' ? { label: raw } : raw;
    if (!st || typeof st !== 'object' || typeof st.label !== 'string' || !st.label) ctx.fail(`${where} は空でない文字か { label, sub, style }`);
    Object.keys(st).forEach(k => { if (!STEP_KEYS.includes(k)) ctx.fail(`${where} の知らない項目「${k}」（${STEP_KEYS.join('・')}）`); });
    if (st.sub != null && typeof st.sub !== 'string') ctx.fail(`${where}.sub（小さい字）は文字（「${st.sub}」）`);
    const style = st.style == null ? 'plain' : st.style;
    if (!Object.hasOwn(STYLE, style)) ctx.fail(`${where} の style は ${Object.keys(STYLE).join('・')} のどれか（「${style}」）`);
    return { label: st.label, sub: st.sub, style };
  }
  function readSide(fig, side, ctx) {
    const p = fig[side];
    if (!p || typeof p !== 'object') ctx.fail(`${side}（{ label, steps, note }）が要る`);
    Object.keys(p).forEach(k => { if (!SIDE_KEYS.includes(k)) ctx.fail(`${side} の知らない項目「${k}」（${SIDE_KEYS.join('・')}）`); });
    if (typeof p.label !== 'string' || !p.label) ctx.fail(`${side}.label（面の上の札の字）が要る`);
    if (!Array.isArray(p.steps) || p.steps.length < STEPS.min) ctx.fail(`${side}.steps（段の配列）は ${STEPS.min}〜${STEPS.max} 個`);
    ctx.limit(`${side}.steps`, p.steps, STEPS.max);
    if (p.note != null && (typeof p.note !== 'string' || !p.note)) ctx.fail(`${side}.note（面の下の字）は空でない文字（「${p.note}」）`);
    return { label: p.label, steps: p.steps.map((s, i) => readStep(s, `${side}.steps[${i}]`, ctx)), note: p.note || null };
  }

  // ---------------------------------------------------------------- 並べ方
  // 面の幅: 余りを 2 枚に分ける（あいだは上限まで）。段の箱が面に入らなければ止める
  function columns(d, ctx) {
    const A = ctx.area;
    const needW = Math.max(...SIDES.flatMap(s => d[s].steps.map(st => ctx.need({ label: st.label, sub: st.sub, size: SIZE.step }).w)),
      ...SIDES.map(s => ctx.need({ label: d[s].label, size: SIZE.tag }).w + TAG.padX));
    const panelMin = needW + 2 * PAD + ctx.depth;
    if (A.w < 2 * panelMin + MID.min) ctx.fail(`置き場所に入らない（幅。字から見積もって約 ${Math.ceil(2 * panelMin + MID.min)}px 要る / area の幅 ${A.w}px）`);
    const mid = Math.floor(Math.min(MID.max, A.w - 2 * panelMin)), w = Math.floor((A.w - mid) / 2);
    return { w, x: [A.x, A.x + A.w - w] };
  }
  // 段の行: 左右で同じ高さ（段の高さをそろえる）。箱の高さは字＋room（min〜max）、余りは段のあいだ（上限まで）へ
  function rows(d, ctx) {
    const A = ctx.area, n = Math.max(d.left.steps.length, d.right.steps.length), hasNote = d.left.note || d.right.note;
    const top = A.y + PAD + TAG.h + TAG.gap, usable = A.y + A.h - PAD - ctx.depth - (hasNote ? NOTE.h + NOTE.gap : 0) - top;
    const needH = Math.max(...SIDES.flatMap(s => d[s].steps.map(st => ctx.need({ label: st.label, sub: st.sub, size: SIZE.step }).h)));
    const fit = (usable - (n - 1) * ROW.min) / n;
    if (fit < needH) ctx.fail(`置き場所に入らない（高さ。段 ${n} 個に約 ${Math.ceil(A.h - usable + n * needH + (n - 1) * ROW.min)}px 要る / area の高さ ${A.h}px）`);
    const h = Math.floor(Math.min(fit, Math.min(BOX_H.max, Math.max(BOX_H.min, needH + BOX_H.room))));
    const g = n > 1 ? Math.floor(Math.min(ROW.max, (usable - n * h) / (n - 1))) : 0;
    return { h, ys: Array.from({ length: n }, (_, i) => top + i * (h + g)) };
  }
  function sideParts(d, side, ctx, C, R) {
    const A = ctx.area, x = C.x[SIDES.indexOf(side)], p = d[side];
    const tagW = ctx.need({ label: p.label, size: SIZE.tag }).w + TAG.padX, bx = x + PAD, bw = C.w - 2 * PAD - ctx.depth;
    const nodes = [
      { id: side, kind: 'frame', x, y: A.y, w: C.w, h: A.h, tone: 'gray' },
      { id: `${side}.tag`, kind: 'box', x: Math.round(x + (C.w - tagW) / 2), y: A.y + PAD, w: tagW, h: TAG.h, label: p.label, size: SIZE.tag,
        fill: TAG_FILL[side], radius: TAG.h / 2 },
    ];
    const edges = [];
    p.steps.forEach((st, i) => {
      nodes.push({ id: `${side}.${i + 1}`, kind: 'box', x: bx, y: R.ys[i], w: bw, h: R.h, label: st.label, sub: st.sub, size: SIZE.step, ...STYLE[st.style] });
      if (i > 0) edges.push({ id: `${side}.${i}-${i + 1}`, from: `${side}.${i}`, to: `${side}.${i + 1}`, fromSide: 'b', toSide: 't' });
    });
    if (p.note) {
      const y = R.ys[p.steps.length - 1] + R.h + ctx.depth + NOTE.gap;
      nodes.push({ id: `${side}.note`, kind: 'text', x: bx, y, w: bw, h: NOTE.h, label: p.note, size: SIZE.note, font: 'mono', tone: 'muted', align: 'center' });
    }
    return { nodes, edges };
  }
  function layout(fig, ctx) {
    const d = { left: readSide(fig, 'left', ctx), right: readSide(fig, 'right', ctx) };
    const C = columns(d, ctx), R = rows(d, ctx);
    const L = sideParts(d, 'left', ctx, C, R), Rt = sideParts(d, 'right', ctx, C, R);
    const mid = { id: 'left-right', from: 'left', to: 'right', fromSide: 'r', toSide: 'l' };
    return { nodes: L.nodes.concat(Rt.nodes), edges: L.edges.concat(Rt.edges, [mid]) };
  }

  // ---------------------------------------------------------------- 決まった動き
  const has = (parts, id) => parts.nodes.some(n => n.id === id);
  const count = (parts, side) => parts.nodes.filter(n => new RegExp(`^${side}\\.\\d+$`).test(n.id)).length;
  const styleOf = (fig, side, i) => { const s = fig[side].steps[i - 1]; return (s && typeof s === 'object' && s.style) || 'plain'; };
  // 面と札 → 左右を同時に 1 段ずつ（矢印が伸びて段が出る）→ 面のあいだの矢印 → 下の字
  function reveal(fig, parts) {
    const n = Math.max(count(parts, 'left'), count(parts, 'right'));
    const beats = [{ items: SIDES.flatMap(s => [{ do: 'pop', on: s }, { do: 'pop', on: `${s}.tag`, at: 0.2 }]), gap: 0.6 }];
    for (let i = 1; i <= n; i++) {
      beats.push({ items: SIDES.filter(s => i <= count(parts, s)).flatMap(s => (i > 1
        ? [{ do: 'grow', on: `${s}.${i - 1}-${i}`, dur: 0.4 }, { do: 'pop', on: `${s}.${i}`, at: 0.3 }] : [{ do: 'pop', on: `${s}.${i}` }])), gap: 0.5 });
    }
    beats.push({ items: [{ do: 'grow', on: 'left-right', dur: 0.5 }], gap: 0.4 });
    beats.push({ items: SIDES.filter(s => has(parts, `${s}.note`)).map(s => ({ do: 'pop', on: `${s}.note` })) });
    return beats;
  }
  // 左右を同時に 1 段ずつ: 矢印が光って伸び（札は流さない。段のあいだは短く、札が箱に重なる）、通った段は done（dashed はそのまま）。
  // 最後の段は、左右とも最後の拍で同時に（warn は problem、ほかは active と波紋）
  function trace(fig, parts, opt, ctx) {
    if (opt.side != null && !SIDES.includes(opt.side)) ctx.fail(`trace の side は left か right（「${opt.side}」）`);
    const sides = opt.side ? [opt.side] : SIDES, n = Math.max(...sides.map(s => count(parts, s)));
    const beats = [];
    for (let i = 1; i <= n; i++) {
      const items = sides.filter(s => i <= count(parts, s)).flatMap(s => {
        const edge = i > 1 ? [{ do: 'grow', on: `${s}.${i - 1}-${i}`, dur: 0.4 }, { do: 'set', on: `${s}.${i - 1}-${i}`, to: 'active' }] : [];
        const pass = i < count(parts, s) && styleOf(fig, s, i) !== 'dashed' ? [{ do: 'ripple', on: `${s}.${i}`, at: 0.3 }, { do: 'set', on: `${s}.${i}`, to: 'done', at: 0.4 }] : [];
        return edge.concat(pass);
      });
      beats.push({ items, gap: 0.6 });
    }
    beats.push({ items: sides.flatMap(s => {
      const k = `${s}.${count(parts, s)}`;
      return styleOf(fig, s, count(parts, s)) === 'warn' ? [{ do: 'set', on: k, to: 'problem' }] : [{ do: 'ripple', on: k }, { do: 'set', on: k, to: 'active' }];
    }) });
    return beats;
  }

  global.EP.figures.register('contrast', { keys: ['left', 'right'], traceKeys: ['side'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
