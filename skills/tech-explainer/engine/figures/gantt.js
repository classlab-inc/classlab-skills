/* 図の型 gantt（時間軸）。元の tech の gantt（下に目盛りの軸・行ごとの細い帯・終わりに警告の色の ✕ と字）と、
 * timeline の日程表（上に期間の見出し・区切りの点線・行ごとの太い角丸の帯。後ろの行ほど濃い）を 1 つの型にした。
 * データ: ticks: ['18時', '21時', …]（2〜10 個。等間隔の目盛り。下に軸）か periods: ['1 か月目', …]（2〜6 個。上に期間の見出し）のどちらか 1 つ
 *         rows: [{ label: 'W #1', bars: [{ from: 0, to: 0.7, end: 'x', text: '20:08 降りる' }] }]（1〜6 行。1 行に帯 1〜3 本、左から重ならずに）
 *           ticks の from・to は目盛りの番号（0 始まり。小数は途中）。periods の from・to は期間の番号（1 始まりの整数。to の期間の終わりまで）
 *           fill（塗り。既定は ticks が accent〈dotted は muted〉、periods は後ろの行ほど濃い accentTint → accent → ink）・dotted: true（点線の帯）・
 *           end: 'x'（ticks だけ。右端に ✕、text はその右に等幅で）・text（ticks は帯の上、inside: true なら帯の中。periods はいつも帯の中）
 * 名前: 箱 N（行の名前）・N.M（帯。kind: 'span'）・N.M.x（✕）・N.M.text（帯の外の字）／ticks: axis（軸）・tick.K（目盛り）・tick.K.label／
 *       periods: period.K（見出し）・div.K（区切りの点線。K=1〜期間-1）・sep.K（行の境。K=0〜行の数）・col（名前の列の線）。
 *       区切り・境・列の線は重なってよい（overlap: true。帯が上を通る）
 * 決まった動き: reveal＝軸と目盛り（か見出しと区切り）→ 帯が時刻の順に左から伸び、伸びきってから ✕ と字が出る（行の名前は最初の帯と一緒に）。
 *               part: 'frame'（軸・見出しだけ）| 'rows'（帯だけ）・rows: [行の番号]（その行の帯だけ。軸を伸ばし直さない）
 */
(function (global) {
  'use strict';
  const SIZE = { row: 32, tick: 26, text: 26, x: 40, period: 30, inside: 26 }; // 字の大きさ px
  const BAR_H = { thin: 24, inside: 56, dotted: 6, period: 64, periodMin: 40 }; // 帯の太さ px
  const AXIS = { t: 4, tickW: 4, tickH: 14, labelGap: 6, rowGap: 28 };          // 軸の太さ・目盛りの線・目盛りの字との間・行と軸の間
  const LABEL = { minW: 120, gap: 32, h: 48 };                                  // 行の名前の列（幅の下限・帯とのすき間・高さ）
  const XMARK = { w: 44, h: 52, gap: 10, textGap: 10 };                          // ✕ の字の箱と、帯・右の字とのすき間
  const TEXT = { gap: 8, pad: 6, half: 0.2, rowPad: 4 };                         // 帯の上の字との間・字の幅の余り・半角 1 字に足す幅（字の大きさに対する割合）
  const PERIOD = { headH: 44, headGap: 16, headPad: 8, barPad: 10, sep: 2, div: 3 };
  const INSIDE_PAD = 16;                                                         // 帯の中の字の左右の余白
  const LIMITS = { ticks: [2, 10], periods: [2, 6], rows: 6, bars: 3 };
  const BAR_KEYS = ['from', 'to', 'fill', 'dotted', 'end', 'text', 'inside'];
  const SHADES = ['accentTint', 'accent', 'ink'];                                 // periods の行の塗り（後ろほど濃い）
  const fills = () => global.EP.nodes.FILLS.filter(f => f !== 'white');

  // ---------------------------------------------------------------- データの検証
  function read(fig, ctx) {
    if ((fig.ticks == null) === (fig.periods == null)) ctx.fail('ticks（目盛り。下に軸）か periods（期間の見出し。上）のどちらか 1 つを書く');
    const mode = fig.ticks != null ? 'ticks' : 'periods', marks = fig[mode], [lo, hi] = LIMITS[mode];
    if (!Array.isArray(marks) || marks.length < lo) ctx.fail(`${mode} は ${lo}〜${hi} 個の文字の配列`);
    ctx.limit(mode, marks, hi);
    marks.forEach((t, i) => { if (typeof t !== 'string' || !t) ctx.fail(`${mode}[${i}] は空でない文字（「${t}」）`); });
    if (!Array.isArray(fig.rows) || !fig.rows.length) ctx.fail(`rows（行の配列。1〜${LIMITS.rows} 個）が要る`);
    ctx.limit('rows', fig.rows, LIMITS.rows);
    return { mode, marks, span: mode === 'ticks' ? marks.length - 1 : marks.length, rows: fig.rows.map((r, i) => readRow(r, i, mode, marks.length, ctx)) };
  }
  function readRow(r, i, mode, n, ctx) {
    if (!r || typeof r !== 'object' || typeof r.label !== 'string' || !r.label) ctx.fail(`rows[${i}] に label（行の名前の字）が要る`);
    Object.keys(r).forEach(k => { if (!['label', 'bars'].includes(k)) ctx.fail(`rows[${i}] の知らない項目「${k}」（label・bars）`); });
    if (!Array.isArray(r.bars) || !r.bars.length) ctx.fail(`rows[${i}].bars（帯の配列。1〜${LIMITS.bars} 個）が要る`);
    ctx.limit(`rows[${i}].bars`, r.bars, LIMITS.bars);
    const bars = r.bars.map((b, j) => readBar(b, `rows[${i}].bars[${j}]`, mode, n, ctx));
    bars.forEach((b, j) => {
      if (j && b.s < bars[j - 1].e - 1e-9) ctx.fail(`rows[${i}].bars[${j}] が前の帯と重なる（左から順に、重ならないように書く。from ${b.from} / 前の to ${bars[j - 1].to}）`);
    });
    return { label: r.label, bars };
  }
  function readBar(b, where, mode, n, ctx) {
    if (!b || typeof b !== 'object') ctx.fail(`${where} は { from, to, … }`);
    Object.keys(b).forEach(k => { if (!BAR_KEYS.includes(k)) ctx.fail(`${where} の知らない項目「${k}」（${BAR_KEYS.join('・')}）`); });
    const num = v => typeof v === 'number' && Number.isFinite(v);
    if (mode === 'ticks') {
      if (!num(b.from) || !num(b.to) || b.from < 0 || b.to > n - 1) ctx.fail(`${where} の from・to は目盛りの番号 0〜${n - 1}（小数は途中。「${b.from}」〜「${b.to}」）`);
      if (b.from >= b.to) ctx.fail(`${where} の from は to より小さく（${b.from} → ${b.to}）`);
    } else {
      if (!Number.isInteger(b.from) || !Number.isInteger(b.to) || b.from < 1 || b.to > n) ctx.fail(`${where} の from・to は期間の番号 1〜${n} の整数（「${b.from}」〜「${b.to}」）`);
      if (b.from > b.to) ctx.fail(`${where} の from は to 以下（${b.from} → ${b.to}）`);
      if (b.end != null) ctx.fail(`${where} の end（✕）は ticks の時間軸だけ`);
    }
    if (b.end != null && b.end !== 'x') ctx.fail(`${where} の end は 'x'（右端の ✕）だけ（「${b.end}」）`);
    if (b.fill != null && !fills().includes(b.fill)) ctx.fail(`${where} の fill は ${fills().join('・')}（「${b.fill}」）`);
    ['dotted', 'inside'].forEach(k => { if (b[k] != null && typeof b[k] !== 'boolean') ctx.fail(`${where} の ${k} は true か false`); });
    if (b.text != null && (typeof b.text !== 'string' || !b.text)) ctx.fail(`${where} の text は空でない文字`);
    if (b.inside && (!b.text || b.dotted)) ctx.fail(`${where} の inside は text と一緒に、点線（dotted）でない帯に書く`);
    return { ...b, s: mode === 'ticks' ? b.from : b.from - 1, e: b.to, inside: mode === 'periods' ? !!b.text : !!b.inside };
  }

  // ---------------------------------------------------------------- 並べ方（共通）
  // 字の幅: 半角は units の見積もり（0.5）より広く出る（英大文字・等幅）ので、半角 1 字ごとに字の大きさ × TEXT.half を足す
  const textW = (s, size, ctx) => Math.ceil(ctx.units(s) * size + Array.from(s).filter(c => ctx.units(c) === 0.5).length * size * TEXT.half + TEXT.pad);
  const text = (id, x, y, w, h, label, size, more) => ({ id, kind: 'text', x: Math.round(x), y: Math.round(y), w: Math.ceil(w), h: Math.ceil(h), label, size, weight: 800, ...more });
  // 帯の幅は右の端を丸めてから出す（x と w を別々に丸めると、続けて並ぶ帯〈前の帯の to が次の帯の from〉が 1px 重なった。
  // 図の大きさ auto で縮めた置き場所に並べた podcast の見本 20）
  const span = (id, x, y, w, h, more) => ({ id, kind: 'span', x: Math.round(x), y: Math.round(y), w: Math.max(1, Math.round(x + w) - Math.round(x)), h: Math.round(h), ...more });
  function labelColumn(d, ctx) {
    const w = Math.max(LABEL.minW, ...d.rows.map(r => textW(r.label, SIZE.row, ctx)));
    if (w > ctx.area.w / 3) ctx.fail(`行の名前が長すぎる（約 ${w}px。area の幅の 3 分の 1〈${Math.floor(ctx.area.w / 3)}px〉まで）`);
    return w;
  }
  function rowLabels(d, ctx, labW, cys) {
    return d.rows.map((r, i) => text(`${i + 1}`, ctx.area.x, cys[i] - LABEL.h / 2, labW, LABEL.h, r.label, SIZE.row, { align: 'left' }));
  }
  // 帯の中の字が入るか（左右の余白込み）
  function fitInside(b, w, where, ctx) {
    const need = textW(b.text, SIZE.inside, ctx) + INSIDE_PAD * 2;
    if (need > w) ctx.fail(`${where} の帯の中の字「${b.text}」が入らない（約 ${need}px 要る / 帯の幅 ${Math.round(w)}px。to を広げるか、inside を外して帯の上に置く）`);
  }

  // ---------------------------------------------------------------- 並べ方（ticks: 下に軸）
  function tickFrame(d, ctx, labW) {
    const A = ctx.area, n = d.marks.length, tws = d.marks.map(t => textW(t, SIZE.tick, ctx));
    const x0 = A.x + labW + Math.max(LABEL.gap, tws[0] / 2 + 12), x1 = A.x + A.w - tws[n - 1] / 2 - 4, step = (x1 - x0) / (n - 1);
    const minStep = Math.max(...tws.slice(1).map((w, i) => (w + tws[i]) / 2 + 12));
    if (step < minStep) ctx.fail(`置き場所に入らない（幅。目盛り ${n} 個の字に約 ${Math.ceil(minStep * (n - 1) + x0 - A.x + tws[n - 1] / 2 + 4)}px 要る / area の幅 ${A.w}px）`);
    const labH = Math.ceil(SIZE.tick * 1.3), labY = A.y + A.h - labH, tickY = labY - AXIS.labelGap - AXIS.tickH, axisY = tickY - AXIS.t;
    const X = v => x0 + step * v;
    const nodes = [span('axis', x0 - AXIS.tickW / 2, axisY, x1 - x0 + AXIS.tickW, AXIS.t, { fill: 'ink' })];
    d.marks.forEach((t, k) => {
      nodes.push(span(`tick.${k + 1}`, X(k) - AXIS.tickW / 2, tickY, AXIS.tickW, AXIS.tickH, { fill: 'ink' }));
      nodes.push(text(`tick.${k + 1}.label`, X(k) - tws[k] / 2, labY, tws[k], labH, t, SIZE.tick, { weight: 600 }));
    });
    return { nodes, X, top: A.y, bottom: axisY - AXIS.rowGap };
  }
  const barH = b => (b.dotted ? BAR_H.dotted : b.inside ? BAR_H.inside : BAR_H.thin);
  const aboveH = () => Math.ceil(SIZE.text * 1.3);
  // 行の上下に要る高さ（真ん中から）: 上は帯の上の字、下は ✕ と行の名前
  function rowExtent(r) {
    const up = Math.max(LABEL.h / 2, ...r.bars.map(b => barH(b) / 2 + (b.text && !b.inside && b.end !== 'x' ? TEXT.gap + aboveH() : 0)));
    const down = Math.max(LABEL.h / 2, ...r.bars.map(b => (b.end === 'x' ? XMARK.h / 2 : barH(b) / 2)));
    return { up, down };
  }
  function tickRows(d, ctx, F) {
    const n = d.rows.length, pitch = (F.bottom - F.top) / n, ext = d.rows.map(rowExtent);
    const need = Math.max(...ext.map(e => 2 * Math.max(e.up, e.down) + TEXT.rowPad * 2));
    if (pitch < need) ctx.fail(`置き場所に入らない（高さ。行 ${n} 個と軸に約 ${Math.ceil(need * n + ctx.area.y + ctx.area.h - F.bottom)}px 要る / area の高さ ${ctx.area.h}px）`);
    return d.rows.map((_, i) => Math.round(F.top + pitch * (i + 0.5)));
  }
  // 1 本の帯と、その ✕・字（ticks）
  function tickBar(b, k, cy, X, ctx, where) {
    const A = ctx.area, x = X(b.s), w = X(b.e) - x, h = barH(b), id = k;
    const out = [span(id, x, cy - h / 2, w, h, { fill: b.fill || (b.dotted ? 'muted' : 'accent'), ...(b.dotted ? { dotted: true } : {}),
      ...(b.inside ? { label: b.text, size: SIZE.inside } : {}) })];
    if (b.inside) fitInside(b, w, where, ctx);
    if (b.end === 'x') {
      const xm = text(`${id}.x`, x + w + XMARK.gap, cy - XMARK.h / 2, XMARK.w, XMARK.h, '✕', SIZE.x, { tone: 'warn', align: 'center' });
      out.push(xm);
      if (b.text) out.push(text(`${id}.text`, xm.x + XMARK.w + XMARK.textGap, cy - aboveH() / 2, textW(b.text, SIZE.text, ctx), aboveH(), b.text, SIZE.text, { font: 'mono', weight: 600, align: 'left' }));
      const right = out[out.length - 1].x + out[out.length - 1].w;
      if (right > A.x + A.w) ctx.fail(`${where} の ✕ と字が右に入らない（約 ${Math.ceil(right - A.x - A.w)}px はみ出す。to を小さくするか、text を短くするか、end を外す）`);
    } else if (b.text && !b.inside) {
      const tw = textW(b.text, SIZE.text, ctx), tx = Math.min(Math.max(x + w / 2 - tw / 2, x), A.x + A.w - tw);
      out.push(text(`${id}.text`, tx, cy - h / 2 - TEXT.gap - aboveH(), tw, aboveH(), b.text, SIZE.text, { weight: 600 }));
    }
    return out;
  }
  // 同じ行で、前の帯の ✕・字が次の帯にかからないか
  function checkRowClear(row, nodes, i, ctx) {
    row.bars.forEach((b, j) => {
      if (!j) return;
      const prev = nodes.filter(n => n.id.startsWith(`${i + 1}.${j}.`) || n.id === `${i + 1}.${j}`), next = nodes.find(n => n.id === `${i + 1}.${j + 1}`);
      const right = Math.max(...prev.map(n => n.x + n.w));
      if (right + 8 > next.x && prev.length > 1) ctx.fail(`rows[${i}].bars[${j - 1}] の ✕・字が次の帯にかかる（帯のあいだを広げるか、text を短くする）`);
    });
  }
  function layoutTicks(d, ctx) {
    const labW = labelColumn(d, ctx), F = tickFrame(d, ctx, labW), cys = tickRows(d, ctx, F);
    const nodes = F.nodes.concat(rowLabels(d, ctx, labW, cys));
    d.rows.forEach((r, i) => {
      const row = r.bars.flatMap((b, j) => tickBar(b, `${i + 1}.${j + 1}`, cys[i], F.X, ctx, `rows[${i}].bars[${j}]`));
      checkRowClear(r, row, i, ctx);
      nodes.push(...row);
    });
    return { nodes, edges: [] };
  }

  // ---------------------------------------------------------------- 並べ方（periods: 上に期間の見出し）
  function layoutPeriods(d, ctx) {
    const A = ctx.area, P = d.marks.length, n = d.rows.length, labW = labelColumn(d, ctx);
    const x0 = A.x + labW + LABEL.gap, x1 = A.x + A.w, cw = (x1 - x0) / P;
    const top = A.y + PERIOD.headH + PERIOD.headGap, bottom = A.y + A.h, pitch = (bottom - top) / n;
    const h = Math.min(BAR_H.period, Math.floor(pitch - 2 * TEXT.rowPad - 12));
    if (h < BAR_H.periodMin || pitch < LABEL.h + 2 * TEXT.rowPad) ctx.fail(`置き場所に入らない（高さ。行 ${n} 個に約 ${Math.ceil((BAR_H.periodMin + 20) * n + PERIOD.headH + PERIOD.headGap)}px 要る / area の高さ ${A.h}px）`);
    const nodes = [];
    d.marks.forEach((t, k) => {
      const w = cw - PERIOD.headPad * 2;
      if (textW(t, SIZE.period, ctx) > w) ctx.fail(`periods[${k}]「${t}」が期間の幅 ${Math.floor(w)}px に入らない`);
      nodes.push(text(`period.${k + 1}`, x0 + cw * k + PERIOD.headPad, A.y, w, PERIOD.headH, t, SIZE.period, { tone: 'muted' }));
    });
    for (let k = 1; k < P; k++) nodes.push(span(`div.${k}`, x0 + cw * k - PERIOD.div / 2, A.y, PERIOD.div, bottom - A.y, { fill: 'muted', dotted: true, overlap: true }));
    for (let k = 0; k <= n; k++) nodes.push(span(`sep.${k}`, A.x, Math.min(top + pitch * k, bottom - PERIOD.sep), x1 - A.x, PERIOD.sep, { fill: 'gray', overlap: true }));
    nodes.push(span('col', x0 - LABEL.gap / 2 - 1, top, PERIOD.sep, bottom - top, { fill: 'gray', overlap: true }));
    const cys = d.rows.map((_, i) => Math.round(top + pitch * (i + 0.5)));
    nodes.push(...rowLabels(d, ctx, labW, cys));
    d.rows.forEach((r, i) => r.bars.forEach((b, j) => {
      const x = x0 + cw * b.s + PERIOD.barPad, w = cw * (b.e - b.s) - PERIOD.barPad * 2, where = `rows[${i}].bars[${j}]`;
      if (b.inside) fitInside(b, w, where, ctx);
      nodes.push(span(`${i + 1}.${j + 1}`, x, cys[i] - h / 2, w, h, { fill: b.fill || shade(i, n), ...(b.dotted ? { dotted: true } : {}),
        ...(b.inside ? { label: b.text, size: SIZE.inside } : {}) }));
    }));
    return { nodes, edges: [] };
  }
  const shade = (i, n) => SHADES[n === 1 ? 1 : Math.round(i * (SHADES.length - 1) / (n - 1))];
  function layout(fig, ctx) {
    const d = read(fig, ctx);
    return d.mode === 'ticks' ? layoutTicks(d, ctx) : layoutPeriods(d, ctx);
  }

  // ---------------------------------------------------------------- 決まった動き
  const has = (parts, id) => parts.nodes.some(n => n.id === id);
  const node = (parts, id) => parts.nodes.find(n => n.id === id);
  const rowCount = parts => parts.nodes.filter(n => /^\d+$/.test(n.id)).length;
  // 何を出すか: part: 'frame'（軸・見出しだけ）| 'rows'（帯だけ）・rows: [行の番号]（その行の帯だけ）。省くと全部
  function pickOf(opt, parts, ctx) {
    const n = rowCount(parts), all = Array.from({ length: n }, (_, i) => i + 1);
    if (opt.part != null && !['frame', 'rows'].includes(opt.part)) ctx.fail(`reveal の part は 'frame'（軸・見出し）か 'rows'（帯）（「${opt.part}」）`);
    if (opt.rows != null && !(Array.isArray(opt.rows) && opt.rows.length && opt.rows.every(r => Number.isInteger(r) && r >= 1 && r <= n))) {
      ctx.fail(`reveal の rows は行の番号 1〜${n} の配列（${JSON.stringify(opt.rows)}）`);
    }
    if (opt.rows != null) return { frame: false, rows: opt.rows };
    return { frame: opt.part !== 'rows', rows: opt.part === 'frame' ? [] : all };
  }
  function frameBeats(parts) {
    const ids = prefix => parts.nodes.filter(n => n.id.startsWith(prefix)).map(n => n.id);
    if (has(parts, 'axis')) {
      const ticks = ids('tick.').filter(id => !id.endsWith('.label'));
      return [{ items: [{ do: 'grow', on: 'axis', dur: 0.7 }].concat(ticks.flatMap((id, i) => [{ do: 'pop', on: id, at: 0.2 + 0.06 * i }, { do: 'pop', on: `${id}.label`, at: 0.2 + 0.06 * i }])), gap: 0.9 + 0.06 * ticks.length }];
    }
    const lines = ids('sep.').concat(ids('col')).map(id => ({ do: 'grow', on: id, dur: 0.6 }));
    return [{ items: ids('period.').map((id, i) => ({ do: 'pop', on: id, at: 0.1 * i })).concat(lines, ids('div.').map(id => ({ do: 'grow', on: id, dur: 0.6, at: 0.2 }))), gap: 1.0 }];
  }
  // 帯を時刻の順に（同じ始まりは上の行から）1 本ずつ伸ばす。✕・字は伸びきってから
  function barBeats(parts, rows) {
    const bars = parts.nodes.filter(n => /^\d+\.\d+$/.test(n.id) && rows.includes(Number(n.id.split('.')[0])))
      .sort((a, b) => a.x - b.x || a.y - b.y);
    const width = Math.max(1, ...bars.map(b => b.x + b.w)) - Math.min(...bars.map(b => b.x));
    const named = new Set();
    return bars.map(b => {
      const r = b.id.split('.')[0], dur = Math.round(Math.min(1.2, Math.max(0.4, 0.4 + 0.8 * b.w / width)) * 100) / 100;
      const items = [];
      if (!named.has(r)) { named.add(r); items.push({ do: 'pop', on: r }); }
      items.push({ do: 'grow', on: b.id, dur, at: items.length ? 0.15 : 0 });
      const end = (items.length > 1 ? 0.15 : 0) + dur;
      [`${b.id}.x`, `${b.id}.text`].filter(id => has(parts, id)).forEach((id, i) => items.push({ do: 'pop', on: id, at: Math.round((end + 0.1 * i) * 100) / 100 }));
      return { items, gap: end + 0.15 };
    });
  }
  function reveal(fig, parts, opt, ctx) {
    const pick = pickOf(opt, parts, ctx);
    return (pick.frame ? frameBeats(parts) : []).concat(barBeats(parts, pick.rows));
  }

  global.EP.figures.register('gantt', { keys: ['ticks', 'periods', 'rows'], revealKeys: ['part', 'rows'], layout, reveal });
})(typeof window !== 'undefined' ? window : globalThis);
