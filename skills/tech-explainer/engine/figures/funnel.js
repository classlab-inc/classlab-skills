/* 図の型 funnel（絞り込み・ファネル）。元の tech（slidegen のギャラリー 25）と同じ、下が狭い台形を上から広い順に真ん中へそろえて積む。
 * 段の中に名前と数。上の段ほど淡い色・下の段ほど濃い色。斜めの辺は段をまたいで 1 本の線にそろう（漏斗に見える）。
 * データ: stages: [{ label: '全部のかたまり', value: 12000 }, { label: '近い候補', value: 100 }, { label: 'AI に渡す', value: 3 }]
 *           （上から。2〜5 個。value は数〈3 桁ごとに区切る〉か文字〈'〇〇件'〉。省ける）
 *         unit: '件'（任意。数の value の後ろに付ける）
 * 名前: 箱 1〜n（段。上から）／線 なし
 * 決まった動き: reveal＝上の段から 1 つずつ出る
 *               trace＝上の段から順に波紋が下りて、通った段は done（✓）、着いた段は active（to: '<図>.3' で 3 段目まで。省くといちばん下まで）
 */
(function (global) {
  'use strict';
  const SIZE = 32;                  // 段の字の大きさ px（元の絵は段の字が太く大きい）
  const BAND_H = { max: 130 };      // 段の高さの上限（area が高くても段を厚くしすぎない）
  const MAX_W = 1400;               // いちばん上の段の幅の上限（元の絵は画面の約 7 割）
  const MIN_STAGES = 2, MAX_STAGES = 5;
  const LATIN_EXTRA = 0.22;         // 英数字 1 字の幅の足し（units は英数字を狭く見積もる。「Agent RAG」の太字 30px は units＋0.12 で 172px と出て、実際は 191px だった）
  const VALUE_SEP = '　　';          // 名前と数のあいだ（元の絵は名前を左寄り、数を右寄りに置く）
  const STAGE_KEYS = ['label', 'value'];
  // 上の段ほど淡く、下の段ほど濃い（段の数ごと。どれもテーマの役の色。塗りは状態で変わらない）。元の絵と同じ水色の系統の濃淡だけで並べる
  // （white → accentTint → accent → accentDeep → ink。灰〈muted〉を挟むと、使われていない段〈idle・dim〉と同じ見た目になる）
  const FILLS = {
    2: ['accentTint', 'ink'], 3: ['accentTint', 'accent', 'ink'],
    4: ['accentTint', 'accent', 'accentDeep', 'ink'], 5: ['white', 'accentTint', 'accent', 'accentDeep', 'ink'],
  };
  const LIB = () => global.EP.lib;

  // ---------------------------------------------------------------- データの検証
  function valueText(v, unit) {
    if (v == null) return '';
    if (typeof v === 'number') return `${v.toLocaleString('en-US')}${unit ? ` ${unit}` : ''}`;
    return v;
  }
  function read(fig, ctx) {
    if (!Array.isArray(fig.stages) || !fig.stages.length) ctx.fail(`stages（段の配列。上から ${MIN_STAGES}〜${MAX_STAGES} 個）が要る`);
    ctx.limit('stages', fig.stages, MAX_STAGES);
    if (fig.stages.length < MIN_STAGES) ctx.fail(`stages は ${MIN_STAGES} 個から（${fig.stages.length} 個ある）`);
    if (fig.unit != null && typeof fig.unit !== 'string') ctx.fail(`unit（数の後ろの字）は文字（「${fig.unit}」）`);
    return fig.stages.map((s, i) => {
      if (!s || typeof s !== 'object' || typeof s.label !== 'string' || !s.label) ctx.fail(`stages[${i}] に label（段の名前）が要る`);
      Object.keys(s).forEach(k => { if (!STAGE_KEYS.includes(k)) ctx.fail(`stages[${i}] の知らない項目「${k}」（${STAGE_KEYS.join('・')}）`); });
      const ok = s.value == null || (typeof s.value === 'number' && Number.isFinite(s.value)) || (typeof s.value === 'string' && s.value);
      if (!ok) ctx.fail(`stages[${i}].value は数か空でない文字（「${s.value}」）`);
      const v = valueText(s.value, fig.unit);
      return v ? `${s.label}${VALUE_SEP}${v}` : s.label;
    });
  }

  // ---------------------------------------------------------------- 並べ方
  // 字の箱に要る幅（✓ の分を含む。英数字の分を足す）と高さ
  function needOf(text, ctx) {
    const nd = ctx.need({ label: text, size: SIZE });
    const latin = (String(text).match(/[\x21-\x7e]/g) || []).length;
    return { w: Math.ceil(nd.w + latin * SIZE * LATIN_EXTRA), h: nd.h };
  }
  function layout(fig, ctx) {
    const texts = read(fig, ctx), A = ctx.area, n = texts.length, gap = ctx.gap;
    const needs = texts.map(t => needOf(t, ctx));
    const needH = Math.max(...needs.map(x => x.h)), hMax = (A.h - ctx.depth - (n - 1) * gap) / n;
    if (hMax < needH) ctx.fail(`置き場所に入らない（高さ。段 ${n} 個に約 ${Math.ceil(n * needH + (n - 1) * gap + ctx.depth)}px 要る / area の高さ ${A.h}px）`);
    const h = Math.floor(Math.max(needH, Math.min(BAND_H.max, hMax)));
    // 段ごとに両側が shift ずつ狭まると、斜めの辺が段のあいだをまたいで 1 本の線になる
    const s = LIB().trapSlant(h), shift = LIB().trapSlant(h + gap), avail = A.w - ctx.depth;
    const need0 = Math.max(...needs.map((x, i) => x.w + s * 2 + shift * 2 * i));
    if (need0 > avail) ctx.fail(`置き場所に入らない（幅。字から見積もって約 ${Math.ceil(need0 + ctx.depth)}px 要る / area の幅 ${A.w}px）`);
    const w0 = Math.max(need0, Math.min(avail, MAX_W));
    const block = n * h + (n - 1) * gap, y0 = Math.round(A.y + (A.h - ctx.depth - block) / 2), cx = A.x + avail / 2;
    const fills = FILLS[n];
    const nodes = texts.map((label, i) => {
      const w = Math.round(w0 - shift * 2 * i);
      return { id: `${i + 1}`, kind: 'box', shape: 'trapezoid-down', fill: fills[i], x: Math.round(cx - w / 2), y: y0 + (h + gap) * i, w, h, label, size: SIZE };
    });
    return { nodes, edges: [] };
  }

  // ---------------------------------------------------------------- 決まった動き
  const stageIds = parts => parts.nodes.filter(x => /^\d+$/.test(x.id)).map(x => x.id);
  // 上の段から 1 つずつ（絞り込まれていく順）
  function reveal(fig, parts) {
    return stageIds(parts).map(k => ({ items: [{ do: 'pop', on: k }], gap: 0.45 }));
  }
  // 上の段から順に波紋が下りる。通った段は済み、着いた段は今ここ
  function trace(fig, parts, opt, ctx) {
    const all = stageIds(parts);
    let last = all.length - 1;
    if (opt.to != null) {
      last = all.indexOf(String(ctx.local(String(opt.to))));
      if (last < 0) ctx.fail(`trace の to「${opt.to}」は段の名前（${fig.id}.1〜${fig.id}.${all.length}）`);
    }
    return all.slice(0, last + 1).map((k, i) => ({
      items: [{ do: 'ripple', on: k }, { do: 'set', on: k, to: i === last ? 'active' : 'done', at: 0.25 }], gap: 0.55,
    }));
  }

  global.EP.figures.register('funnel', { keys: ['stages', 'unit'], traceKeys: ['to'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
