/* 図の型 flow（処理の流れ。元の tech の flow〈業務の流れ図〉と steps〈導入の流れ〉をまとめる）。左から右へ工程を矢印でつなぐ。
 * 元の表し方: flow＝上にアイコン・下に太字の工程名のカードを横 1 列、highlight の範囲はカードを強調し、上にまたがる角かっこと字、下に灰の字。
 *             steps＝角丸の札（STEP 1 …。後ろほど濃く、最後は塗りつぶし）を矢印でつなぎ、札の下（縦なら右）に太字の工程名と灰の説明。
 * データ: steps: ['push', { label: 'ビルド', sub: 'Docker', icon: 'blocks' }, 'デプロイ']（2〜6 個）
 *         highlight: { from: 2, to: 3, label: 'CI が自動で進める' }（任意。番号は 1 から。label は省ける）・caption: '…'（任意。下の灰の字）
 *         tags: true（STEP 1・STEP 2 … の札にする。lastLabel: 'START' で最後の札の字）か ['聞く', '作る', …]（工程の数だけ）
 *         dir: 'down'（tags のときだけ。札を上から下へ、工程名を札の右に。省くと左から右）
 * 名前: 箱 1〜n（工程のカードか札）・n.title・n.sub（tags の工程名と説明の字）・hl.label（角かっこの字）・caption（下の字）
 *       線 1-2・2-3 …（矢印）・hl（角かっこ。範囲の最初と最後のカードの上をつなぐ、矢印の無い強調の色の線）
 * 決まった動き: reveal＝箱が順に出て矢印が伸びる → 角かっこが伸びて字が出る → 下の字
 *               trace＝札が左から右へ通り抜け、通った箱は done、着いた箱は active（from・to で途中だけ）。札は ease: 'out'
 *                     （矢印は短いので、速く出て次の箱の手前でゆっくり止まる）。text・icon で札の字・アイコン（既定はアイコン arrow）
 */
(function (global) {
  'use strict';
  const SIZE = { card: 30, tag: 30, title: 36, sub: 26, hl: 30, caption: 28 }; // 字の大きさ px
  const ICON = 72;                                    // カードのアイコン（元は大きな線画のアイコン）
  const GAP_X = { min: 84, max: 140 };                // 箱と箱のあいだ（矢印を通す。84 は札〈ease out・アイコンだけ〉が撮る時刻に箱に重ならない下限）
  const CARD_H = { max: 300 };                        // カードの高さの上限
  const HL = { h: 40, gap: 16, leg: 40, inset: 28 };  // 角かっこの字の高さ・字から角かっこまで・角かっこの足の長さ・カードの端からの寄せ
  const CAP = { h: 40, gap: 24 };                     // 下の字の高さと、箱からのあいだ
  const TAG = { h: 72, padX: 48, minW: 220, radius: 16 }; // 札の高さ・字の左右の余白・幅の下限・角の丸み
  const TEXT = { title: 48, sub: 36, gap: 24, side: 32 }; // 工程名と説明の字の高さ・あいだ・札の右からのあいだ（縦）
  const ROW_EXTRA = 120;                              // 縦のとき、行のあいだの広げ過ぎの上限
  const STEPS = { min: 2, max: 6 };
  const STEP_KEYS = ['label', 'sub', 'icon'];
  const DIRS = ['right', 'down'];

  // ---------------------------------------------------------------- データの検証
  function readStep(raw, where, ctx) {
    const st = typeof raw === 'string' ? { label: raw } : raw;
    if (!st || typeof st !== 'object' || typeof st.label !== 'string' || !st.label) ctx.fail(`${where} は空でない文字か { label, sub, icon }`);
    Object.keys(st).forEach(k => { if (!STEP_KEYS.includes(k)) ctx.fail(`${where} の知らない項目「${k}」（${STEP_KEYS.join('・')}）`); });
    if (st.sub != null && typeof st.sub !== 'string') ctx.fail(`${where}.sub（小さい字）は文字（「${st.sub}」）`);
    const icons = global.EP_ICONS ? global.EP_ICONS.ICONS : {};
    if (st.icon != null && !(st.icon in icons)) ctx.fail(`${where} の icon「${st.icon}」は無い（engine/icons.js の名前）`);
    return { label: st.label, sub: st.sub, icon: st.icon };
  }
  function readHighlight(h, n, ctx) {
    if (h == null) return null;
    const ok = x => Number.isInteger(x) && x >= 1 && x <= n;
    if (!h || typeof h !== 'object' || !ok(h.from) || !ok(h.to) || h.from > h.to) ctx.fail(`highlight の from・to は 1〜${n} の整数で from ≦ to（${JSON.stringify(h)}）`);
    if (h.label != null && (typeof h.label !== 'string' || !h.label)) ctx.fail('highlight.label（角かっこの字）は空でない文字');
    return { from: h.from, to: h.to, label: h.label || null };
  }
  function readTags(fig, n, ctx) {
    if (fig.tags == null || fig.tags === false) return null;
    if (fig.tags === true) return Array.from({ length: n }, (_, i) => (i === n - 1 && fig.lastLabel ? String(fig.lastLabel) : `STEP ${i + 1}`));
    if (!Array.isArray(fig.tags) || fig.tags.length !== n || !fig.tags.every(t => typeof t === 'string' && t)) ctx.fail(`tags は true か、工程の数（${n} 個）だけの文字（${JSON.stringify(fig.tags)}）`);
    return fig.tags.slice();
  }
  function read(fig, ctx) {
    if (!Array.isArray(fig.steps) || fig.steps.length < STEPS.min) ctx.fail(`steps（工程の配列）は ${STEPS.min}〜${STEPS.max} 個`);
    ctx.limit('steps', fig.steps, STEPS.max);
    const steps = fig.steps.map((s, i) => readStep(s, `steps[${i}]`, ctx)), tags = readTags(fig, steps.length, ctx);
    const dir = fig.dir == null ? 'right' : fig.dir;
    if (!DIRS.includes(dir)) ctx.fail(`dir は right か down（「${fig.dir}」）`);
    if (dir === 'down' && !tags) ctx.fail('dir: \'down\' は tags（STEP の札）と使う（工程のカードは左から右だけ）');
    if (tags && steps.some(s => s.icon)) ctx.fail('tags（STEP の札）の工程に icon は使わない（札と工程名だけ。アイコンを出すなら tags を省いてカードにする）');
    if (tags && fig.highlight != null) ctx.fail('tags（STEP の札）に highlight は使わない（範囲の強調はカードのときだけ）');
    if (fig.caption != null && (typeof fig.caption !== 'string' || !fig.caption)) ctx.fail('caption（下の字）は空でない文字');
    return { steps, tags, dir, highlight: readHighlight(fig.highlight, steps.length, ctx), caption: fig.caption || null };
  }

  // ---------------------------------------------------------------- 並べ方（共通）
  // 横 1 列の列の幅とあいだ: あいだは上限まで、残りを列へ（列の幅は need より狭くしない）
  function columnsX(n, needW, ctx) {
    const A = ctx.area, free = A.w - ctx.depth - n * needW;
    if (free < (n - 1) * GAP_X.min) ctx.fail(`置き場所に入らない（幅。字から見積もって約 ${Math.ceil(n * needW + (n - 1) * GAP_X.min + ctx.depth)}px 要る / area の幅 ${A.w}px）`);
    const gx = Math.floor(Math.min(GAP_X.max, free / (n - 1))), w = Math.floor((A.w - ctx.depth - (n - 1) * gx) / n);
    return { w, gx, xs: Array.from({ length: n }, (_, i) => A.x + i * (w + gx)) };
  }
  const arrows = (n, fs, ts) => Array.from({ length: n - 1 }, (_, i) => ({ id: `${i + 1}-${i + 2}`, from: `${i + 1}`, to: `${i + 2}`, fromSide: fs, toSide: ts }));
  const text = (id, x, y, w, h, label, size, extra) => ({ id, kind: 'text', x, y, w, h, label, size, align: 'center', ...extra });
  // 札の塗り: 前半は淡い強調、後半は強調、最後は ink（元の「枠と字の色が段階ごとに濃くなり、最後は塗りつぶし」）
  const tagFill = (i, n) => (i === n - 1 ? 'ink' : i < (n - 1) / 2 ? 'accentTint' : 'accent');

  // ---------------------------------------------------------------- 工程のカード（flow）
  function cardLayout(d, ctx) {
    const A = ctx.area, n = d.steps.length;
    const need = d.steps.map(s => ctx.need({ label: s.label, sub: s.sub, size: SIZE.card, ...(s.icon ? { icon: s.icon, iconSize: ICON } : {}) }));
    const C = columnsX(n, Math.max(...need.map(x => x.w)), ctx);
    // 上に角かっこ（と字）、下に灰の字。カードの高さは上限まで、全体を area の縦の真ん中に
    const above = d.highlight ? (d.highlight.label ? HL.h + HL.gap : 0) + HL.leg : 0, below = ctx.depth + (d.caption ? CAP.h + CAP.gap : 0);
    const room = A.h - above - below, needH = Math.max(...need.map(x => x.h));
    if (room < needH) ctx.fail(`置き場所に入らない（高さ。字から見積もって約 ${Math.ceil(above + below + needH)}px 要る / area の高さ ${A.h}px）`);
    const h = Math.floor(Math.max(needH, Math.min(CARD_H.max, room))), y0 = Math.round(A.y + (room - h) / 2), y = y0 + above;
    const inHl = i => d.highlight && i + 1 >= d.highlight.from && i + 1 <= d.highlight.to;
    const nodes = d.steps.map((s, i) => ({ id: `${i + 1}`, kind: 'box', x: C.xs[i], y, w: C.w, h, label: s.label, sub: s.sub, size: SIZE.card,
      ...(s.icon ? { icon: s.icon, iconSize: ICON } : {}), ...(inHl(i) ? { fill: 'accentTint' } : {}) }));
    const edges = arrows(n, 'r', 'l');
    if (d.highlight) bracket(d.highlight, nodes, edges, ctx, y, y0);
    if (d.caption) nodes.push(text('caption', A.x, y + h + ctx.depth + CAP.gap, A.w - ctx.depth, CAP.h, d.caption, SIZE.caption, { tone: 'muted', weight: 600 }));
    return { nodes, edges };
  }
  // 角かっこ: 範囲の最初のカードの上の辺 → 上へ → 右へ → 最後のカードの上の辺（矢印なし・強調の色）。字は角かっこの真ん中の上
  function bracket(hl, nodes, edges, ctx, cardY, labelY) {
    const a = nodes[hl.from - 1], b = nodes[hl.to - 1], x1 = a.x + HL.inset, x2 = b.x + b.w - HL.inset, yb = cardY - HL.leg;
    edges.push({ id: 'hl', from: a.id, to: b.id, fromSide: 't', toSide: 't', arrow: 'none', tone: 'accent', via: [[x1, yb], [x2, yb]] });
    if (!hl.label) return;
    const w = Math.ceil(ctx.units(hl.label) * SIZE.hl + 2 * ctx.margin.padX), cx = (x1 + x2) / 2, A = ctx.area;
    if (w > A.w - ctx.depth) ctx.fail(`highlight.label「${hl.label}」が置き場所の幅に入らない`);
    const x = Math.round(Math.min(A.x + A.w - ctx.depth - w, Math.max(A.x, cx - w / 2)));
    nodes.push(text('hl.label', x, labelY, w, HL.h, hl.label, SIZE.hl, { weight: 800 }));
  }

  // ---------------------------------------------------------------- STEP の札（steps）
  function tagNeedW(d, ctx) { return Math.max(TAG.minW, ...d.tags.map(t => ctx.need({ label: t, size: SIZE.tag }).w + TAG.padX)); }
  function tagBox(d, i, x, y, w) {
    return { id: `${i + 1}`, kind: 'box', x, y, w, h: TAG.h, label: d.tags[i], size: SIZE.tag, fill: tagFill(i, d.tags.length), radius: TAG.radius };
  }
  // 横: 札を左から右へ。札の下に工程名、その下に説明（字も箱から 24px 空ける）
  function tagsRight(d, ctx) {
    const A = ctx.area, n = d.steps.length;
    const textW = Math.max(...d.steps.map(s => Math.max(ctx.units(s.label) * SIZE.title, ctx.units(s.sub || '') * SIZE.sub)));
    const C = columnsX(n, Math.max(tagNeedW(d, ctx), textW), ctx), hasSub = d.steps.some(s => s.sub);
    const blockH = TAG.h + ctx.depth + TEXT.gap + TEXT.title + (hasSub ? TEXT.gap + TEXT.sub : 0);
    if (blockH > A.h) ctx.fail(`置き場所に入らない（高さ。約 ${blockH}px 要る / area の高さ ${A.h}px）`);
    const y = Math.round(A.y + (A.h - blockH) / 2), ty = y + TAG.h + ctx.depth + TEXT.gap, nodes = [];
    d.steps.forEach((s, i) => {
      nodes.push(tagBox(d, i, C.xs[i], y, C.w), text(`${i + 1}.title`, C.xs[i], ty, C.w, TEXT.title, s.label, SIZE.title, { weight: 800 }));
      if (s.sub) nodes.push(text(`${i + 1}.sub`, C.xs[i], ty + TEXT.title + TEXT.gap, C.w, TEXT.sub, s.sub, SIZE.sub, { tone: 'muted', weight: 600 }));
    });
    return { nodes, edges: arrows(n, 'r', 'l') };
  }
  // 縦: 札を上から下へ。札の右に工程名、その下に説明。行の高さは札と字の高いほう
  function tagsDown(d, ctx) {
    const A = ctx.area, n = d.steps.length, tagW = tagNeedW(d, ctx), hasSub = d.steps.some(s => s.sub);
    const textH = TEXT.title + (hasSub ? TEXT.gap + TEXT.sub : 0), rowH = Math.max(TAG.h + ctx.depth, textH);
    const tx = A.x + tagW + ctx.depth + TEXT.side, tw = A.x + A.w - tx;
    const textW = Math.max(...d.steps.map(s => Math.max(ctx.units(s.label) * SIZE.title, ctx.units(s.sub || '') * SIZE.sub)));
    if (tw < textW) ctx.fail(`置き場所に入らない（幅。字から見積もって約 ${Math.ceil(tx - A.x + textW)}px 要る / area の幅 ${A.w}px）`);
    if (n * rowH + (n - 1) * ctx.gap > A.h) ctx.fail(`置き場所に入らない（高さ。札 ${n} 個に約 ${n * rowH + (n - 1) * ctx.gap}px 要る / area の高さ ${A.h}px）`);
    const pitch = n > 1 ? Math.floor(Math.min((A.h - rowH) / (n - 1), rowH + ctx.gap + ROW_EXTRA)) : 0;
    const y0 = Math.round(A.y + (A.h - (rowH + pitch * (n - 1))) / 2), nodes = [];
    d.steps.forEach((s, i) => {
      const r = y0 + i * pitch, tagY = Math.round(r + (rowH - TAG.h - ctx.depth) / 2), titleY = Math.round(r + (rowH - textH) / 2);
      nodes.push(tagBox(d, i, A.x, tagY, tagW), text(`${i + 1}.title`, tx, titleY, tw, TEXT.title, s.label, SIZE.title, { weight: 800, align: 'left' }));
      if (s.sub) nodes.push(text(`${i + 1}.sub`, tx, titleY + TEXT.title + TEXT.gap, tw, TEXT.sub, s.sub, SIZE.sub, { tone: 'muted', weight: 600, align: 'left' }));
    });
    return { nodes, edges: arrows(n, 'b', 't') };
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx);
    if (!d.tags) return cardLayout(d, ctx);
    return d.dir === 'down' ? tagsDown(d, ctx) : tagsRight(d, ctx);
  }

  // ---------------------------------------------------------------- 決まった動き
  const has = (parts, id) => parts.nodes.some(n => n.id === id);
  const stepIds = parts => parts.nodes.filter(n => /^\d+$/.test(n.id)).map(n => n.id);
  const words = (parts, k, at) => ['title', 'sub'].filter(w => has(parts, `${k}.${w}`)).map(w => ({ do: 'pop', on: `${k}.${w}`, at }));
  // 箱が順に出て矢印が伸びる（札の工程名は札と一緒に）→ 角かっこが伸びて字が出る → 下の字
  function reveal(fig, parts) {
    const ks = stepIds(parts);
    const beats = ks.map((k, i) => ({ gap: 0.4, items: (i === 0 ? [{ do: 'pop', on: k }] : [{ do: 'grow', on: `${ks[i - 1]}-${k}`, dur: 0.35 }, { do: 'pop', on: k, at: 0.25 }])
      .concat(words(parts, k, i === 0 ? 0.15 : 0.4)) }));
    if (parts.edges.some(e => e.id === 'hl')) beats.push({ items: [{ do: 'grow', on: 'hl', dur: 0.6 }].concat(has(parts, 'hl.label') ? [{ do: 'pop', on: 'hl.label', at: 0.5 }] : []), gap: 0.6 });
    if (has(parts, 'caption')) beats.push({ items: [{ do: 'pop', on: 'caption' }] });
    return beats;
  }
  function token(opt, ctx) {
    ['text', 'icon'].forEach(k => { if (opt[k] != null && (typeof opt[k] !== 'string' || !opt[k])) ctx.fail(`trace の ${k}（札の${k === 'text' ? '字' : 'アイコンの名前'}）は文字（「${opt[k]}」）`); });
    return { tone: 'lime', ...(opt.text ? { text: opt.text } : {}), ...(opt.icon || !opt.text ? { icon: opt.icon || 'arrow' } : {}) };
  }
  // 範囲: from・to は工程の名前（<図>.2）。省くと最初から最後まで
  function span(opt, all, ctx) {
    const at = (key, dflt) => {
      if (opt[key] == null) return dflt;
      const i = all.indexOf(String(ctx.local(String(opt[key]))));
      if (i < 0) ctx.fail(`trace の ${key}「${opt[key]}」は工程の名前（${ctx.id}.1〜${ctx.id}.${all.length}）`);
      return i;
    };
    const a = at('from', 0), b = at('to', all.length - 1);
    if (a >= b) ctx.fail(`trace の from「${opt.from}」は to「${opt.to}」より前の工程にする`);
    return all.slice(a, b + 1);
  }
  // 最初の箱が済み → 札が矢印を進み（線は札と一緒に光って伸びる）→ 次の箱が済み（最後は今ここ）
  function trace(fig, parts, opt, ctx) {
    const tok = token(opt, ctx), ks = span(opt, stepIds(parts), ctx), es = ks.slice(1).map((k, i) => `${ks[i]}-${k}`);
    ctx.fitPacket(parts, es, tok, { ease: 'out' });
    const beats = [{ items: [{ do: 'ripple', on: ks[0] }, { do: 'set', on: ks[0], to: 'done', at: 0.3 }], gap: 0.5 }];
    es.forEach((e, i) => {
      const k = ks[i + 1], last = i === es.length - 1;
      beats.push({ items: [{ do: 'packet', on: e, dur: 0.8, ease: 'out', ...tok }, { do: 'grow', on: e, dur: 0.8, ease: 'out' }, { do: 'set', on: e, to: 'active' }], gap: 0.8 });
      beats.push({ items: [{ do: 'ripple', on: k }, { do: 'set', on: k, to: last ? 'active' : 'done', at: 0.2 }], gap: 0.35 });
    });
    return beats;
  }

  global.EP.figures.register('flow', {
    keys: ['steps', 'highlight', 'caption', 'tags', 'lastLabel', 'dir'], traceKeys: ['from', 'to', 'text', 'icon'], layout, reveal, trace,
  });
})(typeof window !== 'undefined' ? window : globalThis);
