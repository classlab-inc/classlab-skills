/* 図の型 options（案の比較）。元の tech（pattern-gallery 44・slidegen engineering.mjs の options）の表し方:
 * 案ごとの縦長の枠を横に等幅で並べ、上に題、真ん中に上から下への小さな構成図（1〜4 個）、下に 1 行の評価
 * （good は強調のマーカー、ほかは警告の色）。おすすめの案（pick）は枠の上に丸い札、reveal の終わりに太い強調の枠と波紋。
 * データ: options: [{ title: '案 1 いまの形', pick: 'おすすめ',
 *                     nodes: [{ label: 'C', tone: 'sol', edge: 'RunTask' }, { label: 'W', tone: 'hi', note: '20 件で終了' }],
 *                     side: { of: 2, label: 'Q', shape: 'store', edge: '取りに行く' }, verdict: '費用ほぼ 0 円', good: true }]（2〜3 個）
 *         箱: tone 'sol'（水色の塗り）・'hi'（薄い水色）・省く（白）、shape 'store'（円柱）、edge（下の箱への矢印の札）、note（箱の下の注記）
 *         side: of 番目（1 始まり）の箱の右に置く箱と右向きの矢印（edge は矢印の上の札）
 * 名前: 箱 k（案の枠）・k.title・k.j（構成図の箱）・k.j.note・k.side・k.verdict（k・j は 1 始まり）／線 k.j-(j+1)・k.<of>-side
 * 決まった動き: reveal＝枠と題が順に出る → 構成図の線が伸びて箱が出る → 評価 → おすすめの枠が光る（active）と波紋
 *               trace＝card: '<図>.2' でその案の構成図を上から下へ（通った箱は済み、最後の箱と横の箱は今ここ、通った線は光る。札は流さない）
 */
(function (global) {
  'use strict';
  const SIZE = { title: 36, box: 28, note: 24, verdict: 36 }; // 字の大きさ px（元は題と評価が大きい）
  const MIN_W = { box: 140, side: 100 };                      // 箱の幅の下限 px
  const BOX_H = 64;                                           // 構成図の箱の高さの下限（字が高ければ字に合わせる）
  const TEXT_H = { title: 50, note: 32, verdict: 52 };        // 字だけの箱の高さ
  const NOTE_GAP = 12;                                        // 箱（厚みを含む）と下の注記のあいだ
  const SPAN = { min: 48, label: 72, max: 120 };              // 縦の矢印の長さ（箱と箱のあいだ。札のある矢印は長く、広げ過ぎない）
  const PAD = 24;                                             // 枠の内側の余白
  const TAG_UP = 23;                                          // おすすめの札（.nd .tag。高さ 46・top −23）が枠の上に出る分
  const SIDE_LABEL = global.EP.lib.SIDE_LABEL;              // 線の横の札（字 24・縁取り 8・線から 26・高さ 32。lib.js の SIDE_LABEL・engine.css の .elabel.side を写さずに読む）
  const ARROW_HEAD = 14;                                      // 線は先の矢印の分だけ短く、札は始めの箱へ 7px 寄る（両側に 7px ずつ足す）
  const MAX = { options: 3, nodes: 4 };
  const TONES = { sol: 'accent', hi: 'accentTint' };             // 引くときは Object.hasOwn で見る（tone: 'constructor' を通さない）
  const LATIN = 0.12;                                         // 英数字は ctx.units の見積もりより広い（1 字ごとに字の大きさ×0.12 を足す。arch・state と同じ）
  const latin = s => (String(s).match(/[\x21-\x7e]/g) || []).length;
  const KEYS = { option: ['title', 'pick', 'nodes', 'side', 'verdict', 'good'], node: ['label', 'tone', 'shape', 'edge', 'note'], side: ['of', 'label', 'shape', 'edge'] };

  // ---------------------------------------------------------------- データの検証
  const str = v => typeof v === 'string' && v.length > 0;
  const keysOk = (o, list, where, ctx) => Object.keys(o).forEach(k => { if (!list.includes(k)) ctx.fail(`${where} の知らない項目「${k}」（${list.join('・')}）`); });
  function readBox(b, where, ctx, isSide) {
    if (!b || typeof b !== 'object' || !str(b.label)) ctx.fail(`${where} に label（箱の字）が要る`);
    keysOk(b, isSide ? KEYS.side : KEYS.node, where, ctx);
    if (b.tone != null && !Object.hasOwn(TONES, b.tone)) ctx.fail(`${where}.tone は sol・hi（「${b.tone}」）`);
    if (b.shape != null && b.shape !== 'store') ctx.fail(`${where}.shape は store（円柱。「${b.shape}」）`);
    ['edge', 'note'].forEach(k => { if (b[k] != null && !str(b[k])) ctx.fail(`${where}.${k} は空でない文字（「${b[k]}」）`); });
    return b;
  }
  function read(fig, ctx) {
    if (!Array.isArray(fig.options) || fig.options.length < 2) ctx.fail(`options（案の配列。2〜${MAX.options} 個）が要る`);
    ctx.limit('options', fig.options, MAX.options);
    return fig.options.map((o, i) => {
      const where = `options[${i}]`;
      if (!o || typeof o !== 'object' || !str(o.title)) ctx.fail(`${where} に title（案の題）が要る`);
      keysOk(o, KEYS.option, where, ctx);
      if (!Array.isArray(o.nodes) || !o.nodes.length) ctx.fail(`${where}.nodes（構成図の箱。1〜${MAX.nodes} 個）が要る`);
      ctx.limit(`${where}.nodes`, o.nodes, MAX.nodes);
      o.nodes.forEach((b, j) => readBox(b, `${where}.nodes[${j}]`, ctx));
      if (o.side != null) {
        readBox(o.side, `${where}.side`, ctx, true);
        if (!Number.isInteger(o.side.of) || o.side.of < 1 || o.side.of > o.nodes.length) ctx.fail(`${where}.side の of は箱の番号（1〜${o.nodes.length}。「${o.side.of}」）`);
      }
      ['pick', 'verdict'].forEach(k => { if (o[k] != null && !str(o[k])) ctx.fail(`${where}.${k} は空でない文字（「${o[k]}」）`); });
      return o;
    });
  }

  // ---------------------------------------------------------------- 並べ方
  const sideLabelW = (s, ctx) => Math.ceil(ctx.units(s) * SIDE_LABEL.size) + SIDE_LABEL.pad;
  // 構成図の大きさ: 箱の幅と高さ、縦の矢印の長さの下限、横の箱と、そこまでのあいだ
  function measure(o, ctx) {
    const need = b => { const r = ctx.need({ label: b.label, size: SIZE.box, shape: b.shape === 'store' ? 'cylinder' : undefined }); return { w: r.w + latin(b.label) * SIZE.box * LATIN, h: r.h }; };
    // 幅は案の中でそろえ、高さは箱ごと（円柱はふたと底の分だけ高い）
    const w = Math.max(MIN_W.box, ...o.nodes.map(b => need(b).w)), hs = o.nodes.map(b => Math.max(BOX_H, need(b).h));
    const spans = o.nodes.slice(0, -1).map((b, j) => {
      let s = (b.edge ? SPAN.label : SPAN.min) + (b.note ? ctx.depth + NOTE_GAP + TEXT_H.note : 0);
      // 横の箱へ出る矢印の札（線の上）と、上から入る矢印の札（線の右）が近づかないように
      if (o.side && o.side.edge && b.edge && j + 2 === o.side.of) s = Math.max(s, 2 * (SIDE_LABEL.off + SIDE_LABEL.h + ctx.margin.badge + SIDE_LABEL.h / 2) - hs[j + 1]);
      return s;
    });
    const side = o.side ? { w: Math.max(MIN_W.side, need(o.side).w), h: Math.max(BOX_H, need(o.side).h),
      gap: Math.max(80, (o.side.edge ? sideLabelW(o.side.edge, ctx) : 0) + 2 * (ctx.margin.badge + ctx.depth + ARROW_HEAD / 2)) } : null;
    const labelR = Math.max(0, ...o.nodes.filter(b => b.edge).map(b => SIDE_LABEL.off + sideLabelW(b.edge, ctx)));
    return { w, hs, spans, side, groupW: Math.max(w + ctx.depth, w / 2 + labelR) + (side ? side.gap + side.w : 0) };
  }
  // 枠: 横に等幅。上はおすすめの札の分を空ける。枠（frame）は厚みを持たないので、枠のあいだは箱と箱の決まり（MARGIN.gap）だけ
  // （ctx.gap は厚みを足す。厚み 10px の dark では、線の横の字を 24px にした見本 12 の案 1 が枠に 1px 入らなかった）
  function frames(n, ctx) {
    const A = ctx.area, gap = ctx.margin.gap, w = Math.floor((A.w - (n - 1) * gap) / n);
    return Array.from({ length: n }, (_, i) => ({ x: A.x + i * (w + gap), y: A.y + TAG_UP, w, h: A.h - TAG_UP }));
  }
  function card(o, k, F, M, ctx) {
    const nodes = [], edges = [], inner = F.w - 2 * PAD;
    if (M.groupW > inner) ctx.fail(`置き場所に入らない（幅。案 ${k} の構成図に約 ${Math.ceil(M.groupW + 2 * PAD)}px 要る / 枠の幅 ${F.w}px）`);
    if (ctx.units(o.title) * SIZE.title > inner) ctx.fail(`置き場所に入らない（幅。options[${k - 1}].title「${o.title}」が枠の幅 ${F.w}px に入らない）`);
    nodes.push({ id: `${k}`, kind: 'frame', x: F.x, y: F.y, w: F.w, h: F.h, ...(o.pick ? { label: o.pick, tagPos: 'center', tagTone: 'lime' } : { tone: 'gray' }) });
    const titleY = F.y + TAG_UP + PAD - 8;
    nodes.push({ id: `${k}.title`, kind: 'text', x: F.x + PAD, y: titleY, w: inner, h: TEXT_H.title, label: o.title, size: SIZE.title, weight: 800, align: 'center' });
    // 字だけの箱（題・評価）と構成図の箱のあいだは MARGIN.gap（24px。厚みを含む）
    const top = titleY + TEXT_H.title + ctx.margin.gap, bottom = F.y + F.h - PAD - (o.verdict ? TEXT_H.verdict + ctx.margin.gap : 0);
    const last = o.nodes[o.nodes.length - 1], tail = ctx.depth + (last.note ? NOTE_GAP + TEXT_H.note : 0);
    const sum = list => list.reduce((a, b) => a + b, 0), minH = sum(M.hs) + sum(M.spans) + tail;
    if (minH > bottom - top) ctx.fail(`置き場所に入らない（高さ。案 ${k} の構成図に約 ${Math.ceil(minH + top - F.y + F.y + F.h - bottom + TAG_UP)}px 要る / area の高さ ${ctx.area.h}px）`);
    const grow = M.spans.length ? Math.min(SPAN.max - SPAN.min, (bottom - top - minH) / M.spans.length) : 0;
    const spans = M.spans.map(s => Math.floor(Math.max(s, Math.min(SPAN.max, s + grow))));
    const used = sum(M.hs) + sum(spans) + tail;
    const x = Math.round(F.x + (F.w - M.groupW) / 2);
    let y = Math.round(top + (bottom - top - used) / 2);
    o.nodes.forEach((b, j) => {
      const id = `${k}.${j + 1}`;
      nodes.push({ id, kind: 'box', x, y, w: M.w, h: M.hs[j], label: b.label, size: SIZE.box,
        ...(b.tone ? { fill: TONES[b.tone] } : {}), ...(b.shape === 'store' ? { shape: 'cylinder' } : {}) });
      const noteH = b.note ? ctx.depth + NOTE_GAP + TEXT_H.note : 0;
      if (b.note) nodes.push({ id: `${id}.note`, kind: 'text', x: x - 40, y: y + M.hs[j] + ctx.depth + NOTE_GAP, w: M.w + 80, h: TEXT_H.note, label: b.note, size: SIZE.note, align: 'center', tone: 'muted' });
      if (j < o.nodes.length - 1) {
        edges.push({ id: `${k}.${j + 1}-${j + 2}`, from: id, to: `${k}.${j + 2}`, fromSide: 'b', toSide: 't', ...(b.note ? { fromGap: noteH + 10 } : {}),
          ...(b.edge ? { label: b.edge, labelPos: 'right' } : {}) });
        y += M.hs[j] + spans[j];
      }
    });
    if (o.side) addSide(o, k, x, M, nodes, edges, ctx);
    if (o.verdict) nodes.push({ id: `${k}.verdict`, kind: 'text', x: F.x + PAD, y: F.y + F.h - PAD - TEXT_H.verdict, w: inner, h: TEXT_H.verdict,
      label: o.verdict, size: SIZE.verdict, weight: 800, align: 'center', ...(o.good ? { mark: o.verdict } : { tone: 'warn' }) });
    return { nodes, edges };
  }
  function addSide(o, k, x, M, nodes, edges, ctx) {
    const of = nodes.find(n => n.id === `${k}.${o.side.of}`), s = o.side;
    nodes.push({ id: `${k}.side`, kind: 'box', x: x + M.w + M.side.gap, y: Math.round(of.y + (of.h - M.side.h) / 2), w: M.side.w, h: M.side.h, label: s.label, size: SIZE.box,
      ...(s.tone ? { fill: TONES[s.tone] } : {}), ...(s.shape === 'store' ? { shape: 'cylinder' } : {}) });
    edges.push({ id: `${k}.${o.side.of}-side`, from: of.id, to: `${k}.side`, fromSide: 'r', toSide: 'l', ...(s.edge ? { label: s.edge, labelPos: 'above' } : {}) });
  }
  function layout(fig, ctx) {
    const opts = read(fig, ctx), F = frames(opts.length, ctx);
    const out = { nodes: [], edges: [] };
    opts.forEach((o, i) => { const c = card(o, i + 1, F[i], measure(o, ctx), ctx); out.nodes.push(...c.nodes); out.edges.push(...c.edges); });
    return out;
  }

  // ---------------------------------------------------------------- 決まった動き
  const has = (parts, id) => parts.nodes.some(n => n.id === id);
  const cards = parts => parts.nodes.filter(n => /^\d+$/.test(n.id)).map(n => n.id);
  const chain = (parts, k) => parts.nodes.filter(n => new RegExp(`^${k}\\.\\d+$`).test(n.id)).map(n => n.id);
  // 枠と題 → 構成図（線が伸びて箱が出る）→ 評価 → おすすめの枠が光る
  function reveal(fig, parts) {
    const ks = cards(parts), beats = [];
    ks.forEach(k => beats.push({ items: [{ do: 'pop', on: k }, { do: 'pop', on: `${k}.title`, at: 0.15 }], gap: 0.35 }));
    ks.forEach(k => {
      const ids = chain(parts, k), noteOf = id => (has(parts, `${id}.note`) ? [{ do: 'pop', on: `${id}.note`, at: 0.15 }] : []);
      beats.push({ items: [{ do: 'pop', on: ids[0] }, ...noteOf(ids[0])], gap: 0.3 });
      ids.slice(1).forEach((id, j) => beats.push({ items: [{ do: 'grow', on: `${ids[j]}-${id.split('.')[1]}`, dur: 0.4 }, { do: 'pop', on: id, at: 0.3 }, ...noteOf(id).map(m => ({ ...m, at: 0.45 }))], gap: 0.5 }));
      const sideEdge = parts.edges.find(e => e.to === `${k}.side`);
      if (sideEdge) beats.push({ items: [{ do: 'grow', on: sideEdge.id, dur: 0.4 }, { do: 'pop', on: `${k}.side`, at: 0.3 }], gap: 0.5 });
    });
    // 評価（verdict）は省いてよいので、評価のある案だけを出す（無い名前を指すと止まる）。どの案にも無ければ拍を足さない
    const vs = ks.filter(k => has(parts, `${k}.verdict`));
    if (vs.length) beats.push({ items: vs.map((k, i) => ({ do: 'pop', on: `${k}.verdict`, at: i * 0.25 })), gap: 0.4 + vs.length * 0.25 });
    const picks = ks.filter(k => fig.options[Number(k) - 1].pick);
    if (picks.length) beats.push({ items: picks.flatMap(k => [{ do: 'set', on: k, to: 'active' }, { do: 'ripple', on: k, at: 0.1 }]) });
    return beats;
  }
  // その案の構成図を上から下へ（札は流さない。線は光って伸び、光ったまま残る）
  function trace(fig, parts, opt, ctx) {
    const all = cards(parts), k = opt.card == null ? null : String(ctx.local(String(opt.card))).split('.')[0];
    if (!all.includes(k)) ctx.fail(`trace の card「${opt.card}」は案の名前（${fig.id}.1〜${fig.id}.${all.length}）`);
    const ids = chain(parts, k), beats = [];
    const lit = id => [{ do: 'grow', on: id, dur: 0.5 }, { do: 'set', on: id, to: 'active' }];
    ids.forEach((id, j) => {
      const end = j === ids.length - 1;
      beats.push({ items: [{ do: 'ripple', on: id }, { do: 'set', on: id, to: end ? 'active' : 'done', at: 0.2 }], gap: 0.45 });
      if (!end) beats.push({ items: lit(`${id}-${j + 2}`), gap: 0.5 });
    });
    const sideEdge = parts.edges.find(e => e.to === `${k}.side`);
    if (sideEdge) beats.push({ items: lit(sideEdge.id), gap: 0.5 }, { items: [{ do: 'ripple', on: `${k}.side` }, { do: 'set', on: `${k}.side`, to: 'active', at: 0.2 }] });
    return beats;
  }

  global.EP.figures.register('options', { keys: ['options'], traceKeys: ['card'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
