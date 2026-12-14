/* 図の型 chart（棒グラフ）。元: slidegen tech の chart（pattern-gallery 22）。左のカードに縦の棒（軸・目盛り・格子は描かず、下に細い基準線
 * だけ。値は棒の上に太い字、名前は棒の下に灰の字。強調の棒は水色、ほかは灰）、右のカードに要点の大きな数（任意）。カードは平らな枠（frame）。
 * データ: bars: [{ label: '9 月', value: 12, highlight: true }]（2〜6 本。value は正の数。棒の高さは最大の棒を 100 とした比）
 *         title: '上限で止まった回数'（任意。左のカードの左上）・unit: '回'（任意。値の字のあと）
 *         kpi: { title: '減った割合', value: 83, unit: '％', note: '9 月と 11 月の比較' }（任意。value は数か文字。unit・note は省ける）
 * 名前: 箱 card（左のカード）・title・1〜n（棒）・n.value・n.label・base.l・base.r（基準線の両端の見えない点）・kpi（右のカード）・
 *       kpi.title・kpi.value・kpi.unit・kpi.note／線 base（基準線）
 * 決まった動き: reveal＝カードと題 → 基準線が左から伸びる → 棒が左から順に出て、値が 0 から数える → 強調の棒に波紋 → 要点のカード
 *               （数が 0 から数える）。trace は無い（強調は set で棒を active にするか、ripple。灰の枠は状態で色を変えない）。
 *               数は隠れているあいだに 0 にしてから数えるので、出した棒・要点を only なしの reveal で出し直すと数え直す（only で外す）
 * 棒は下から伸びずに pop で出る（エンジンの箱には縦に伸ばす動きが無い。値の数え上げで伸びを見せる）
 */
(function (global) {
  'use strict';
  const MIN_BARS = 2, MAX_BARS = 6;
  const SIZE = { title: 34, value: 40, label: 28, kpiTitle: 34, big: 132, unit: 60, note: 26 }; // 字の大きさ px（元の 22 に合わせて、要点の単位は数の半分ほど）
  const MIN_BIG = 56;          // 要点の数が入らないときに縮める下限 px
  const PAD = 32;              // カードの枠と中身のあいだ
  const KPI_SHARE = 0.42;      // 要点のカードの幅の割合（元は左 55%・右 40% ほど）
  const BAR_W = { max: 200, ratio: 0.56 }; // 棒の幅: 1 本の場所の 56%（上限 200px）
  const MIN_BAR_H = 24;        // いちばん小さい棒の高さ（値が小さくても棒が見える）
  const VALUE_GAP = 12;        // 値の字と棒のあいだ
  const BASE_GAP = 2;          // 棒の厚みの下の端と基準線のあいだ
  const LABEL_GAP = 16;        // 基準線と名前の字のあいだ
  const UNIT_GAP = 12;         // 要点の数と単位のあいだ
  const PLOT_MIN = 120;        // 棒を描く高さの下限（これより低いと比が読めない）
  const BAR_KEYS = ['label', 'value', 'highlight'];
  const KPI_KEYS = ['title', 'value', 'unit', 'note'];

  // 大きな太い字の幅（numbers と同じ見積もり。英数字は半角 0.8 字・全角 1.02 字）と、字の箱の高さ
  const bigWidth = (s, size) => Math.ceil(Array.from(String(s)).reduce((a, c) => a + (/[\x20-\x7e]/.test(c) ? 0.8 : 1.02), 0) * size) + 8;
  const textH = size => Math.ceil(size * 1.3);
  const decimals = v => { const m = /\.(\d+)$/.exec(String(v)); return m ? m[1].length : 0; };
  const fmt = v => v.toFixed(decimals(v));

  // ---------------------------------------------------------------- データの検証
  const unknown = (obj, keys, where, ctx) => Object.keys(obj).forEach(k => { if (!keys.includes(k)) ctx.fail(`${where} の知らない項目「${k}」（${keys.join('・')}）`); });
  const optText = (v, where, ctx) => { if (v != null && (typeof v !== 'string' || !v)) ctx.fail(`${where} は空でない文字（「${v}」）`); };
  function readBars(fig, ctx) {
    if (!Array.isArray(fig.bars) || fig.bars.length < MIN_BARS) ctx.fail(`bars（棒の配列。${MIN_BARS}〜${MAX_BARS} 本）が要る`);
    ctx.limit('bars', fig.bars, MAX_BARS);
    return fig.bars.map((b, i) => {
      if (!b || typeof b !== 'object') ctx.fail(`bars[${i}] は { label, value, highlight }`);
      unknown(b, BAR_KEYS, `bars[${i}]`, ctx);
      if (typeof b.label !== 'string' || !b.label) ctx.fail(`bars[${i}] に label（棒の名前の字）が要る`);
      if (!(typeof b.value === 'number' && Number.isFinite(b.value) && b.value > 0)) ctx.fail(`bars[${i}].value は正の数（「${b.value}」）`);
      return { label: b.label, value: b.value, highlight: !!b.highlight };
    });
  }
  function readKpi(fig, ctx) {
    const k = fig.kpi;
    if (k == null) return null;
    if (typeof k !== 'object') ctx.fail('kpi は { title, value, unit, note }');
    unknown(k, KPI_KEYS, 'kpi', ctx);
    if (typeof k.title !== 'string' || !k.title) ctx.fail('kpi に title（要点の項目名の字）が要る');
    const isNum = typeof k.value === 'number' && Number.isFinite(k.value);
    if (!isNum && (typeof k.value !== 'string' || !k.value)) ctx.fail(`kpi に value（数か、空でない文字）が要る（「${k.value}」）`);
    optText(k.unit, 'kpi.unit', ctx);
    optText(k.note, 'kpi.note', ctx);
    return { title: k.title, value: k.value, isNum, unit: k.unit, note: k.note };
  }
  function read(fig, ctx) {
    optText(fig.title, 'title', ctx);
    optText(fig.unit, 'unit', ctx);
    return { bars: readBars(fig, ctx), kpi: readKpi(fig, ctx), title: fig.title, unit: fig.unit || '' };
  }

  // ---------------------------------------------------------------- 並べ方
  // 左のカードの棒と字。棒の下の端（厚みを含む）を基準線の少し上にそろえ、高さは値の比
  function barParts(d, ctx, C) {
    const inner = C.w - 2 * PAD, n = d.bars.length, slot = inner / n;
    const top0 = C.y + PAD + (d.title ? textH(SIZE.title) + ctx.margin.gap : 0);
    const baseY = C.y + C.h - PAD - textH(SIZE.label) - LABEL_GAP;
    const barTop = top0 + textH(SIZE.value) + VALUE_GAP, barBottom = baseY - ctx.depth - BASE_GAP;
    if (barBottom - barTop < PLOT_MIN) ctx.fail(`置き場所に入らない（高さ。棒に約 ${Math.ceil(PLOT_MIN + C.h - (barBottom - barTop))}px 要る / area の高さ ${C.h}px）`);
    const widest = Math.max(...d.bars.map(b => Math.max(bigWidth(fmt(b.value), SIZE.value) + ctx.units(d.unit) * SIZE.value, ctx.units(b.label) * SIZE.label)));
    if (widest + ctx.margin.gap > slot) ctx.fail(`置き場所に入らない（幅。棒 ${n} 本の字に約 ${Math.ceil((widest + ctx.margin.gap) * n + 2 * PAD)}px 要る / 棒のカードの幅 ${C.w}px）`);
    const bw = Math.round(Math.min(BAR_W.max, slot * BAR_W.ratio)), max = Math.max(...d.bars.map(b => b.value));
    const nodes = [];
    d.bars.forEach((b, i) => {
      const k = `${i + 1}`, cx = C.x + PAD + slot * (i + 0.5), h = Math.max(MIN_BAR_H, Math.round((barBottom - barTop) * b.value / max));
      const y = barBottom - h, tw = Math.floor(slot - ctx.margin.gap);
      nodes.push({ id: k, kind: 'box', x: Math.round(cx - bw / 2), y, w: bw, h, fill: b.highlight ? 'accent' : 'gray' },
        { id: `${k}.value`, kind: 'text', x: Math.round(cx - tw / 2), y: y - VALUE_GAP - textH(SIZE.value), w: tw, h: textH(SIZE.value),
          label: `{v}${d.unit}`, value: b.value, digits: decimals(b.value), size: SIZE.value, weight: 800 },
        { id: `${k}.label`, kind: 'text', x: Math.round(cx - tw / 2), y: baseY + LABEL_GAP, w: tw, h: textH(SIZE.label), label: b.label, size: SIZE.label, tone: 'muted' });
    });
    // 基準線の両端は見えない点（字の無い字の箱）。線は箱と箱を結ぶので、点を置いて細い線でつなぐ
    const dot = (id, x) => ({ id, kind: 'text', x, y: baseY - 1, w: 2, h: 2, label: '' });
    nodes.push(dot('base.l', C.x + PAD - 2), dot('base.r', C.x + C.w - PAD));
    return nodes;
  }
  // 要点のカード: 左上に項目名、真ん中に大きな数と小さな単位、その下に灰の補足
  function kpiParts(k, ctx, K) {
    const inner = K.w - 2 * PAD, shown = k.isNum ? fmt(k.value) : k.value;
    const row = s => bigWidth(shown, s) + (k.unit ? UNIT_GAP + bigWidth(k.unit, SIZE.unit) : 0);
    let size = SIZE.big;
    while (size > MIN_BIG && row(size) > inner) size -= 4;
    if (row(size) > inner || ctx.units(k.title) * SIZE.kpiTitle > inner || (k.note && ctx.units(k.note) * SIZE.note > inner)) {
      ctx.fail(`置き場所に入らない（幅。要点のカードの字が幅 ${K.w}px に入らない）`);
    }
    const top = K.y + PAD + textH(SIZE.kpiTitle), vh = textH(size), noteH = k.note ? textH(SIZE.note) + ctx.margin.gap : 0;
    if (top + ctx.margin.gap + vh + noteH > K.y + K.h - PAD) ctx.fail(`置き場所に入らない（高さ。要点のカードに約 ${Math.ceil(2 * PAD + textH(SIZE.kpiTitle) + ctx.margin.gap + vh + noteH)}px 要る / area の高さ ${K.h}px）`);
    const vy = Math.round(Math.max(top + ctx.margin.gap, K.y + K.h / 2 - vh / 2)), vw = bigWidth(shown, size), vx = Math.round(K.x + K.w / 2 - row(size) / 2);
    const out = [{ id: 'kpi', kind: 'frame', tone: 'gray', x: K.x, y: K.y, w: K.w, h: K.h },
      { id: 'kpi.title', kind: 'text', x: K.x + PAD, y: K.y + PAD, w: inner, h: textH(SIZE.kpiTitle), label: k.title, size: SIZE.kpiTitle, weight: 800, align: 'left' },
      { id: 'kpi.value', kind: 'text', x: vx, y: vy, w: vw, h: vh, size, weight: 800,
        ...(k.isNum ? { label: '{v}', value: k.value, digits: decimals(k.value) } : { label: k.value }) }];
    if (k.unit) out.push({ id: 'kpi.unit', kind: 'text', x: vx + vw + UNIT_GAP, y: vy + vh - textH(SIZE.unit) - Math.round(size * 0.1),
      w: bigWidth(k.unit, SIZE.unit), h: textH(SIZE.unit), label: k.unit, size: SIZE.unit, weight: 800, align: 'left' });
    if (k.note) out.push({ id: 'kpi.note', kind: 'text', x: K.x + PAD, y: vy + vh + ctx.margin.gap, w: inner, h: textH(SIZE.note), label: k.note, size: SIZE.note, tone: 'muted' });
    return out;
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx), A = ctx.area;
    const kw = d.kpi ? Math.round((A.w - ctx.gap) * KPI_SHARE) : 0;
    const C = { x: A.x, y: A.y, w: d.kpi ? A.w - kw - ctx.gap : A.w, h: A.h };
    const nodes = [{ id: 'card', kind: 'frame', tone: 'gray', x: C.x, y: C.y, w: C.w, h: C.h }];
    if (d.title) nodes.push({ id: 'title', kind: 'text', x: C.x + PAD, y: C.y + PAD, w: C.w - 2 * PAD, h: textH(SIZE.title), label: d.title, size: SIZE.title, weight: 800, align: 'left' });
    nodes.push(...barParts(d, ctx, C));
    if (d.kpi) nodes.push(...kpiParts(d.kpi, ctx, { x: C.x + C.w + ctx.gap, y: A.y, w: kw, h: A.h }));
    const base = { id: 'base', from: 'base.l', to: 'base.r', fromSide: 'r', toSide: 'l', fromGap: 0, toGap: 0, arrow: 'none', weight: 'thin', tone: 'ink' };
    return { nodes, edges: [base] };
  }

  // ---------------------------------------------------------------- 決まった動き
  const has = (parts, id) => parts.nodes.some(n => n.id === id);
  const by = (parts, id) => parts.nodes.find(n => n.id === id);
  // 数を 0 から数える: 出す前（隠れているあいだ）に 0 にしてから、出たあとに値まで数える（reveal を使わない場面では最初から値が出る）
  const countUp = (n, at) => (n.value == null ? [] : [{ do: 'count', on: n.id, to: 0, at: 0, dur: 0.05 }, { do: 'count', on: n.id, to: n.value, at, dur: 0.9 }]);
  const popIf = (parts, id, at) => (has(parts, id) ? [{ do: 'pop', on: id, at }] : []);
  function reveal(fig, parts) {
    const bars = parts.nodes.filter(n => /^\d+$/.test(n.id));
    // カードの枠は既定の back で出す（ease out にすると右上の角のラスタが撮るたびに揺れて same-frame が落ちた。numbers は逆に out で通る）
    const beats = [{ items: [{ do: 'pop', on: 'card' }, ...popIf(parts, 'title', 0.15), { do: 'grow', on: 'base', at: 0.3, dur: 0.6 }], gap: 0.8 }];
    bars.forEach(b => beats.push({
      items: [{ do: 'pop', on: b.id, ease: 'out' }, { do: 'pop', on: `${b.id}.label`, at: 0.1 }, ...countUp(by(parts, `${b.id}.value`), 0.3),
        { do: 'pop', on: `${b.id}.value`, at: 0.2 }],
      gap: 0.45,
    }));
    const hi = bars.filter(b => b.fill === 'accent');
    if (hi.length) beats.push({ items: hi.map(b => ({ do: 'ripple', on: b.id, at: 0.6 })), gap: 0.9 });
    if (has(parts, 'kpi')) {
      beats.push({
        items: [{ do: 'pop', on: 'kpi' }, { do: 'pop', on: 'kpi.title', at: 0.15 }, ...countUp(by(parts, 'kpi.value'), 0.45),
          { do: 'pop', on: 'kpi.value', at: 0.3 }, ...popIf(parts, 'kpi.unit', 0.35), ...popIf(parts, 'kpi.note', 0.8)],
      });
    }
    return beats;
  }

  global.EP.figures.register('chart', { keys: ['bars', 'title', 'unit', 'kpi'], layout, reveal });
})(typeof window !== 'undefined' ? window : globalThis);
