/* 図の型 pyramid（ピラミッド・レイヤー）。元の tech（slidegen のギャラリー 20）と同じ、上が狭い台形を上から狭い順に真ん中へそろえて積み、
 * 各段の右に点線でつないだ説明を左揃えで並べる。上の段ほど濃い色・下の段ほど淡い色。斜めの辺は段をまたいで 1 本の線にそろう。
 * データ: levels: [{ label: 'E2E', desc: '少なく・本番に近い' }, { label: '結合', desc: '…' }, { label: '単体', desc: '多く・速く回す' }]
 *           （上から。2〜5 個。desc は省ける）
 * 名前: 箱 1〜n（段。上から）・n.desc（説明の字）／線 n-desc（点線。矢印なし）
 * 決まった動き: reveal＝下の段から積み上がる → 点線が伸びて説明が出る（下から）
 *               trace＝下の段から登り、通った段は done（✓）、着いた段は active（to: '<図>.1' で 1 段目まで。省くといちばん上まで）
 */
(function (global) {
  'use strict';
  const SIZE = { band: 34, desc: 30 };   // 字の大きさ px（段の名前は太く大きく、説明は灰の太字）
  const BAND_H = { max: 150 };           // 段の高さの上限
  const PYR_W = { max: 900, share: 0.5 }; // いちばん下の段の幅の上限と、area の幅に対する割合（元の絵は左の約 45%）
  const LINE = { min: 120 };             // いちばん下の段の右から説明までの点線の長さの下限
  const DESC_H = 44;                     // 説明の字の箱の高さ
  const LATIN_EXTRA = 0.22;              // 英数字 1 字の幅の足し（units は英数字を狭く見積もる。「Agent RAG」の太字 30px は units＋0.12 で 172px と出て、実際は 191px だった）
  const MIN_LEVELS = 2, MAX_LEVELS = 5;
  const LEVEL_KEYS = ['label', 'desc'];
  // 上の段ほど濃い（段の数ごと。どれもテーマの役の色）。元の絵と同じ水色の系統の濃淡だけで並べる
  // （ink → accentDeep → accent → accentTint → white。灰〈muted〉を挟むと、使われていない段〈idle・dim〉と同じ見た目になる）
  const FILLS = {
    2: ['ink', 'accentTint'], 3: ['ink', 'accent', 'accentTint'],
    4: ['ink', 'accentDeep', 'accent', 'accentTint'], 5: ['ink', 'accentDeep', 'accent', 'accentTint', 'white'],
  };
  const LIB = () => global.EP.lib;
  const latin = s => (String(s).match(/[\x21-\x7e]/g) || []).length;

  // ---------------------------------------------------------------- データの検証
  function read(fig, ctx) {
    if (!Array.isArray(fig.levels) || !fig.levels.length) ctx.fail(`levels（段の配列。上から ${MIN_LEVELS}〜${MAX_LEVELS} 個）が要る`);
    ctx.limit('levels', fig.levels, MAX_LEVELS);
    if (fig.levels.length < MIN_LEVELS) ctx.fail(`levels は ${MIN_LEVELS} 個から（${fig.levels.length} 個ある）`);
    return fig.levels.map((lv, i) => {
      if (!lv || typeof lv !== 'object' || typeof lv.label !== 'string' || !lv.label) ctx.fail(`levels[${i}] に label（段の名前）が要る`);
      Object.keys(lv).forEach(k => { if (!LEVEL_KEYS.includes(k)) ctx.fail(`levels[${i}] の知らない項目「${k}」（${LEVEL_KEYS.join('・')}）`); });
      if (lv.desc != null && (typeof lv.desc !== 'string' || !lv.desc)) ctx.fail(`levels[${i}].desc（説明）は空でない文字（「${lv.desc}」）`);
      return { label: lv.label, desc: lv.desc || null };
    });
  }

  // ---------------------------------------------------------------- 並べ方
  // 段の高さと、斜めの辺のずれ（s＝段の片側、shift＝段 1 つ分で広がる片側）
  function bandSize(d, ctx) {
    const A = ctx.area, n = d.length, needH = Math.max(...d.map(l => ctx.need({ label: l.label, size: SIZE.band }).h));
    const hMax = (A.h - ctx.depth - (n - 1) * ctx.gap) / n;
    if (hMax < needH) ctx.fail(`置き場所に入らない（高さ。段 ${n} 個に約 ${Math.ceil(n * needH + (n - 1) * ctx.gap + ctx.depth)}px 要る / area の高さ ${A.h}px）`);
    const h = Math.floor(Math.max(needH, Math.min(BAND_H.max, hMax)));
    return { h, s: LIB().trapSlant(h), shift: LIB().trapSlant(h + ctx.gap) };
  }
  // いちばん下の段の幅: どの段も狭い辺（上の辺）に字が入る幅と、area の割合の大きいほう。説明の列が右に入らなければ止める
  function columns(d, ctx, B) {
    const A = ctx.area, n = d.length, avail = A.w - ctx.depth;
    const minW = Math.max(...d.map((l, i) => {
      const nd = ctx.need({ label: l.label, size: SIZE.band }).w + latin(l.label) * SIZE.band * LATIN_EXTRA;
      return nd + B.s * 2 + B.shift * 2 * (n - 1 - i);
    }));
    const descW = Math.max(0, ...d.filter(l => l.desc).map(l => Math.ceil(ctx.units(l.desc) * SIZE.desc + latin(l.desc) * SIZE.desc * LATIN_EXTRA + 8)));
    const hasDesc = descW > 0, room = hasDesc ? LINE.min + descW : 0;
    if (minW + room > avail) ctx.fail(`置き場所に入らない（幅。字から見積もって約 ${Math.ceil(minW + room + ctx.depth)}px 要る / area の幅 ${A.w}px）`);
    const W = Math.round(Math.max(minW, Math.min(PYR_W.max, avail * PYR_W.share, avail - room)));
    const x0 = hasDesc ? A.x : Math.round(A.x + (avail - W) / 2);
    return { W, x0, descX: x0 + W + LINE.min, descW };
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx), A = ctx.area, n = d.length, B = bandSize(d, ctx), C = columns(d, ctx, B);
    const block = n * B.h + (n - 1) * ctx.gap, y0 = Math.round(A.y + (A.h - ctx.depth - block) / 2), cx = C.x0 + C.W / 2;
    const nodes = [], edges = [];
    d.forEach((l, i) => {
      const k = `${i + 1}`, w = Math.round(C.W - B.shift * 2 * (n - 1 - i)), y = y0 + (B.h + ctx.gap) * i;
      nodes.push({ id: k, kind: 'box', shape: 'trapezoid', fill: FILLS[n][i], x: Math.round(cx - w / 2), y, w, h: B.h, label: l.label, size: SIZE.band });
      if (!l.desc) return;
      // 説明の幅は area の右の端まで（edit で字を足しても箱からはみ出さない）
      nodes.push({ id: `${k}.desc`, kind: 'text', x: C.descX, y: Math.round(y + B.h / 2 - DESC_H / 2), w: A.x + A.w - C.descX, h: DESC_H, label: l.desc, size: SIZE.desc, weight: 800, align: 'left', tone: 'muted' });
      edges.push({ id: `${k}-desc`, from: k, to: `${k}.desc`, fromSide: 'r', toSide: 'l', arrow: 'none', dotted: true, weight: 'thin', tone: 'accent', fromGap: 12, toGap: 16 });
    });
    return { nodes, edges };
  }

  // ---------------------------------------------------------------- 決まった動き
  const bandIds = parts => parts.nodes.filter(x => /^\d+$/.test(x.id)).map(x => x.id);
  const has = (parts, id) => parts.nodes.some(x => x.id === id);
  // 下の段から積み上がる → 点線が伸びて説明が出る（下から）
  function reveal(fig, parts) {
    const up = bandIds(parts).slice().reverse();
    const beats = up.map(k => ({ items: [{ do: 'pop', on: k }], gap: 0.4 }));
    up.filter(k => has(parts, `${k}.desc`)).forEach(k => beats.push({
      items: [{ do: 'grow', on: `${k}-desc`, dur: 0.5 }, { do: 'pop', on: `${k}.desc`, at: 0.35 }], gap: 0.35,
    }));
    return beats;
  }
  // 下の段から登る。通った段は済み、着いた段は今ここ
  function trace(fig, parts, opt, ctx) {
    const all = bandIds(parts);
    let top = 0;
    if (opt.to != null) {
      top = all.indexOf(String(ctx.local(String(opt.to))));
      if (top < 0) ctx.fail(`trace の to「${opt.to}」は段の名前（${fig.id}.1〜${fig.id}.${all.length}）`);
    }
    return all.slice(top).reverse().map((k, i, a) => ({
      items: [{ do: 'ripple', on: k }, { do: 'set', on: k, to: i === a.length - 1 ? 'active' : 'done', at: 0.25 }], gap: 0.55,
    }));
  }

  global.EP.figures.register('pyramid', { keys: ['levels'], traceKeys: ['to'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
