/* 図の型 overview（全体像）。番号つきの箱を左から右へ並べ、グループを薄い面の帯で囲む。隣の箱は右向きの矢印でつなぐ。
 * 11 個以上は 2 段（なるべくグループの切れ目で折り返し、2 段目も左から）。元の tech の試し 03 overview（slidegen の visual-page.mjs）。
 * 場面の頭に置いて trace で「今ここ」を光らせると、章の扉の地図にも使える。
 * データ: groups: [{ label: '取込み', steps: ['取得', { label: '切る', who: 'Worker', note: '500 字ずつ' }] }]
 *         （1〜5 グループ、箱の合計 4〜20 個。箱は文字か { label, who〈箱の下の小さな字〉, note〈箱の中の 2 行目〉}）
 * 名前: 箱 1〜n（通し番号）・n.who（箱の下の字）・g1〜（帯）・g1.label（帯の名前）・g1.more（2 段目へ続く帯。名前なし）
 *       ／線 1-2・…・(n-1)-n（隣の箱。段の折り返しの線は、1 段目の右端の箱の下から 2 段目の左端の箱の上へ折れる）
 * 決まった動き: reveal＝帯と名前 → 箱が左から順に出て、矢印が伸びる（次の帯は、その帯の最初の箱の前に出る）
 *               trace＝from（既定 1）から to（既定は最後の箱）まで、済んだ箱は done（✓）、to が active。通った線は光る（札は流さない。矢印が短いため）
 */
(function (global) {
  'use strict';
  const SIZE = { box: 28, group: 30, who: 24 };  // 字の大きさ px
  const ROW_MAX = 10;                            // 1 段の箱の数の上限（元の絵と同じ。超えると 2 段）
  const MIN_STEPS = 4, MAX_STEPS = 20, MAX_GROUPS = 5;
  const BOX = { minH: 120, maxW: 300 };          // 箱の高さの下限・幅の上限（元の絵は字の 4 倍ほどの高さの箱）
  const PAD = { l: 16, r: 24, top: 16, bottom: 16 }; // 帯の内側の余白（内側の線から 16。右は箱の厚み 8 の分を足す）
  const STEP_GAP = 64;                           // 隣の箱のあいだ（帯の中も帯をまたぐ所も同じ。帯の右の余白 24＋帯のあいだ 24〈箱どうしの余白〉＋左の余白 16）
  const POP = 0.5;                               // 帯の pop の長さ（名前は帯が出きってから出す。拡大の途中で名前が帯からはみ出さない）
  const LABEL_H = 44;                            // 帯の名前の行の高さ
  const TAG = { up: 23, gap: 8 };                // 番号の札が箱の上の辺から上に出る分と、帯の名前とのあいだ
  const WHO_H = 34;                              // 箱の下の字の高さ
  const ROW_GAP = 56;                            // 2 段のあいだ（折り返しの線が通る）
  const FOLD_IN = 28;                            // 折り返しの線を箱の右の端から内へ寄せる px（箱の下の字と、帯の名前を避ける）
  const RADIUS = 20;                             // 帯の角の丸み
  const STEP_KEYS = ['label', 'who', 'note'];

  // ---------------------------------------------------------------- データの検証
  function readStep(s, where, ctx) {
    const t = typeof s === 'string' ? { label: s } : s;
    if (!t || typeof t !== 'object' || typeof t.label !== 'string' || !t.label) ctx.fail(`${where} に label（箱の字）が要る`);
    Object.keys(t).forEach(k => { if (!STEP_KEYS.includes(k)) ctx.fail(`${where} の知らない項目「${k}」（${STEP_KEYS.join('・')}）`); });
    ['who', 'note'].forEach(k => { if (t[k] != null && (typeof t[k] !== 'string' || !t[k])) ctx.fail(`${where}.${k} は文字（「${t[k]}」）`); });
    return t;
  }
  function read(fig, ctx) {
    if (!Array.isArray(fig.groups) || !fig.groups.length) ctx.fail(`groups（グループの配列。1〜${MAX_GROUPS} 個）が要る`);
    ctx.limit('groups', fig.groups, MAX_GROUPS);
    let no = 0;
    const groups = fig.groups.map((g, gi) => {
      if (!g || typeof g !== 'object' || typeof g.label !== 'string' || !g.label) ctx.fail(`groups[${gi}] に label（帯の名前）が要る`);
      if (!Array.isArray(g.steps) || !g.steps.length) ctx.fail(`groups[${gi}].steps（箱の配列）が要る`);
      return { label: g.label, gi, steps: g.steps.map((s, j) => ({ ...readStep(s, `groups[${gi}].steps[${j}]`, ctx), no: ++no, gi })) };
    });
    if (no < MIN_STEPS || no > MAX_STEPS) ctx.fail(`箱（steps）の合計は ${MIN_STEPS}〜${MAX_STEPS} 個（${no} 個）`);
    return { groups, steps: groups.flatMap(g => g.steps), hasWho: groups.some(g => g.steps.some(s => s.who)) };
  }

  // ---------------------------------------------------------------- 並べ方
  // 1 段目の箱の数（元の firstRow と同じ: なるべくグループの切れ目で、半分に近いところ）
  function firstRow(groups, n) {
    if (n <= ROW_MAX) return n;
    let acc = 0, best = null;
    groups.slice(0, -1).forEach(g => {
      acc += g.steps.length;
      const fits = acc <= ROW_MAX && n - acc <= ROW_MAX && Math.min(acc, n - acc) >= Math.floor(n / 2) - 2;
      if (fits && (best == null || Math.abs(acc - n / 2) < Math.abs(best - n / 2))) best = acc;
    });
    return best == null ? Math.ceil(n / 2) : best;
  }
  // 箱の大きさ: 幅は段に並ぶ数で area を分けた幅（上限まで）、高さは字から。字が幅に入らなければ止める
  function boxSize(d, ctx, perRow) {
    const A = ctx.area, w = Math.min(BOX.maxW, Math.floor((A.w - PAD.l - PAD.r - (perRow - 1) * STEP_GAP) / perRow));
    const need = d.steps.map(s => ctx.need({ label: s.label, sub: s.note, size: SIZE.box }));
    const needW = Math.max(...need.map(n => n.w));
    if (needW > w) ctx.fail(`置き場所に入らない（幅。1 段 ${perRow} 個の箱に約 ${Math.ceil(perRow * needW + (perRow - 1) * STEP_GAP + PAD.l + PAD.r)}px 要る / area の幅 ${A.w}px）`);
    return { w, h: Math.max(BOX.minH, ...need.map(n => n.h)) };
  }
  // 帯の縦: 名前 → 番号の札 → 箱（厚み）→ who → 余白
  function bandMetrics(d, ctx, S) {
    const boxTop = PAD.top + LABEL_H + TAG.gap + TAG.up;
    const whoTop = boxTop + S.h + ctx.gap;
    const h = d.hasWho ? whoTop + WHO_H + PAD.bottom : boxTop + S.h + ctx.depth + PAD.bottom;
    return { boxTop, whoTop, h };
  }
  function rowsOf(d, ctx) {
    const n = d.steps.length, b = firstRow(d.groups, n), rows = b === n ? [d.steps] : [d.steps.slice(0, b), d.steps.slice(b)];
    const S = boxSize(d, ctx, Math.max(...rows.map(r => r.length))), M = bandMetrics(d, ctx, S), A = ctx.area;
    const total = rows.length * M.h + (rows.length - 1) * ROW_GAP;
    if (total > A.h) ctx.fail(`置き場所に入らない（高さ。${rows.length} 段に約 ${total}px 要る / area の高さ ${A.h}px）`);
    const y0 = Math.round(A.y + (A.h - total) / 2);
    const widthOf = r => r.length * S.w + (r.length - 1) * STEP_GAP + PAD.l + PAD.r;
    // 1 段なら真ん中に、2 段は 2 段とも左から（元の絵と同じ）
    const x0 = rows.length === 1 ? Math.round(A.x + (A.w - widthOf(rows[0])) / 2) : A.x;
    return { rows, S, M, x0, ys: rows.map((_, i) => y0 + i * (M.h + ROW_GAP)) };
  }
  function boxNodes(R) {
    const nodes = [], pos = {};
    R.rows.forEach((row, ri) => row.forEach((s, k) => {
      const x = R.x0 + PAD.l + k * (R.S.w + STEP_GAP), y = R.ys[ri] + R.M.boxTop;
      pos[s.no] = { x, y, ri };
      nodes.push({ id: `${s.no}`, kind: 'box', x, y, w: R.S.w, h: R.S.h, label: s.label, sub: s.note, size: SIZE.box, tag: `${s.no}`, tagTone: 'lime' });
      if (s.who) nodes.push({ id: `${s.no}.who`, kind: 'text', x, y: R.ys[ri] + R.M.whoTop, w: R.S.w, h: WHO_H, label: s.who, size: SIZE.who, tone: 'muted', align: 'center' });
    }));
    return { nodes, pos };
  }
  // 帯: 段ごとに、同じグループの箱をまとめて囲む（2 段にまたがるグループの 2 段目は g<n>.more。名前は最初の帯だけ）
  function bandNodes(d, R, pos, ctx) {
    const out = [];
    R.rows.forEach((row, ri) => d.groups.forEach(g => {
      const mine = row.filter(s => s.gi === g.gi);
      if (!mine.length) return;
      const first = pos[mine[0].no], last = pos[mine[mine.length - 1].no], cont = g.steps[0].no !== mine[0].no;
      const id = `g${g.gi + 1}${cont ? '.more' : ''}`, x = first.x - PAD.l, y = R.ys[ri];
      out.push({ id, kind: 'frame', x, y, w: last.x + R.S.w - first.x + PAD.l + PAD.r, h: R.M.h, fill: 'grayTint', tone: 'gray', radius: RADIUS });
      if (cont) return;
      const w = Math.ceil(ctx.units(g.label) * SIZE.group + 8);
      out.push({ id: `${id}.label`, kind: 'text', x: x + PAD.l, y: y + PAD.top, w, h: LABEL_H, label: g.label, size: SIZE.group, weight: 800, align: 'left' });
    }));
    return out;
  }
  // 隣の箱へ右向きの矢印。段の折り返しは 1 段目の右端の箱の下から出て、段のあいだを左へ戻り、2 段目の左端の箱の上に入る
  function edgesOf(d, R, pos) {
    return d.steps.slice(0, -1).map(s => {
      const a = pos[s.no], b = pos[s.no + 1], id = `${s.no}-${s.no + 1}`;
      if (a.ri === b.ri) return { id, from: `${s.no}`, to: `${s.no + 1}`, fromSide: 'r', toSide: 'l' };
      const yFold = R.ys[a.ri] + R.M.h + ROW_GAP / 2, xa = a.x + R.S.w - FOLD_IN, xb = b.x + R.S.w - FOLD_IN;
      return { id, from: `${s.no}`, to: `${s.no + 1}`, fromSide: 'b', toSide: 't', via: [[xa, yFold], [xb, yFold]] };
    });
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx), R = rowsOf(d, ctx), B = boxNodes(R);
    return { nodes: bandNodes(d, R, B.pos, ctx).concat(B.nodes), edges: edgesOf(d, R, B.pos) };
  }

  // ---------------------------------------------------------------- 決まった動き
  const has = (parts, id) => parts.nodes.some(x => x.id === id);
  const boxIds = parts => parts.nodes.filter(x => /^\d+$/.test(x.id)).map(x => Number(x.id)).sort((a, b) => a - b);
  // 箱 k から始まる帯（その帯の最初の箱が k のもの）
  const bandsAt = (parts, k) => parts.nodes.filter(x => x.kind === 'frame' && parts.nodes.some(b => b.id === `${k}` && b.x - x.x === PAD.l && b.y > x.y && b.y < x.y + x.h));
  // 帯と名前 → 箱が左から順に出て、矢印が伸びる（who は箱と一緒に）
  function reveal(fig, parts) {
    const beats = [];
    boxIds(parts).forEach(k => {
      const bands = bandsAt(parts, k);
      if (bands.length) beats.push({ items: bands.flatMap(f => [{ do: 'pop', on: f.id, dur: POP }, ...(has(parts, `${f.id}.label`) ? [{ do: 'pop', on: `${f.id}.label`, at: POP }] : [])]), gap: 0.35 });
      const who = has(parts, `${k}.who`) ? [{ do: 'pop', on: `${k}.who`, at: 0.3 }] : [];
      const edge = k > 1 && parts.edges.some(e => e.id === `${k - 1}-${k}`) ? [{ do: 'grow', on: `${k - 1}-${k}`, dur: 0.3 }] : [];
      beats.push({ items: edge.concat([{ do: 'pop', on: `${k}`, at: edge.length ? 0.2 : 0 }], who), gap: 0.35 });
    });
    return beats;
  }
  function boxOf(v, key, fig, ids, ctx) {
    const k = Number(ctx.local(String(v)));
    if (!ids.includes(k)) ctx.fail(`trace の ${key}「${v}」は箱の名前（${fig.id}.1〜${fig.id}.${ids.length}）`);
    return k;
  }
  // from から to まで: 箱が波打って済み（✓）、線が光る。to が今ここ
  function trace(fig, parts, opt, ctx) {
    const ids = boxIds(parts), from = opt.from != null ? boxOf(opt.from, 'from', fig, ids, ctx) : ids[0];
    const to = opt.to != null ? boxOf(opt.to, 'to', fig, ids, ctx) : ids[ids.length - 1];
    if (to < from) ctx.fail(`trace の to「${opt.to}」は from より後ろの箱`);
    const beats = [];
    for (let k = from; k <= to; k++) {
      const edge = k < to ? [{ do: 'set', on: `${k}-${k + 1}`, to: 'active', at: 0.2 }] : [];
      beats.push({ items: [{ do: 'ripple', on: `${k}` }, { do: 'set', on: `${k}`, to: k === to ? 'active' : 'done', at: 0.1 }].concat(edge), gap: 0.3 });
    }
    return beats;
  }

  global.EP.figures.register('overview', { keys: ['groups'], traceKeys: ['from', 'to'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
