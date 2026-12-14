/* 図の型 sequence（UML のシーケンス図）。元の tech に見本が無いので UML の決まりに合わせる: 上に参加者の箱を横一列、そこから下へ点線の
 * ライフライン、メッセージは上から時間の順の横の矢印（呼び出しは実線、戻り〈reply〉は点線）、札は矢印の上の枠の無い字。呼ばれてから
 * 戻すまでのあいだはライフラインの上に細い活性の箱を置く。
 * データ: participants: ['ブラウザ', { label: 'API', icon: 'server' }]（2〜5 個）
 *         messages: [{ from: 'ブラウザ', to: 2, label: 'GET /search' }, { from: 2, to: 1, label: '200', reply: true }]（1〜6 個〈MAX_MESSAGES。6 個で高さいっぱい〉。from・to は
 *         参加者の名前か番号〈1 から〉。自分あては描かない。参加者を飛ばすメッセージは、途中の参加者が活性でないときだけ）
 * 名前: 箱 1〜n（参加者）・n.a1…（活性の箱。上から）・n.end（ライフラインの下の端の見えない点）／
 *       線 m1…（メッセージ。上から）・n.l1…（ライフラインの区切り。参加者 → 活性 → … → 下の端）
 * 決まった動き: reveal＝参加者が左から出る → ライフラインが下へ伸び、活性の箱が出る → メッセージが上から順に伸びる
 *               trace＝札が上から順にメッセージを渡る（to: '<図>.m3' でそこまで、from: '<図>.m4' でそこから）。通ったメッセージは active
 *                     （札と一緒に光って伸び、光ったまま残る）、受けた活性の箱は active（細い箱なので ✓ は付けない）。text・icon で札（既定 doc）
 */
(function (global) {
  'use strict';
  const LIB = global.EP.lib;
  const MIN_PARTS = 2, MAX_PARTS = 5, MAX_MESSAGES = 6; // メッセージ 6 個でステージの高さ（630px）いっぱい
  const SIZE = { head: 28, icon: 40 };       // 参加者の名前の字とアイコン px（アイコンを既定の大きさにすると箱が 104px 高くなり、メッセージの場所が減る）
  const HEAD = { minW: 200, minH: 72 };      // 参加者の箱の大きさの下限
  const ACT = { w: 24, pad: 14, radius: 4 }; // 活性の箱: 幅・メッセージの上下に出す長さ・角の丸み（細い箱に既定の 16 は丸すぎる）
  const PITCH = { min: 150, max: 420 };      // ライフラインのあいだ（下限は札〈アイコン〉が箱にかからない長さ）
  // 線の横の札（lib.js の SIDE_LABEL: 字 24・高さ 32・線から 26）。札の場所の見積もりは写さずに lib から読む（札の大きさを変えたときに一緒に変わる）
  const SIDE = LIB.SIDE_LABEL, PKT_HALF = 22;
  // メッセージの行のあいだ（下限: 上の線の札〈packet の半分 22〉と下の線の札〈線から 26＋高さ 32〉が重ならない＝22＋26＋32＝80。
  // 札の四角は字〈24px〉の上下に 4px ずつ余白があるので、四角が接しても字は離れる。check の重なりも 2px まで許す。
  // 札が 21px〈高さ 28〉のころは 2px 空けていたが、24px にして空けると 6 個のメッセージが既定の高さ 600px に入らない〈606px〉）
  const ROW = { min: Math.max(80, PKT_HALF + SIDE.off + SIDE.h), max: 140 };
  const LABEL_ROOM = SIDE.off + SIDE.h + 10; // 最初のメッセージの上の札の場所（線から 26＋札の高さ 32＋箱の厚みから 8 余り＋2）
  const FOOT = 32;                           // 最後のメッセージの活性の箱の下に伸ばすライフライン
  const LABEL_SLACK = 1.2;                   // 札の幅の見積もりの余裕（英字は ctx.units の見積もりより広い）
  const ASCII_EXTRA = 0.16;                  // 参加者の名前の英数字 1 字に足す幅（字の大きさに対する割合。0.12 では「Claude Code」の右が 11px で足りない）
  const MSG_KEYS = ['from', 'to', 'label', 'reply'];
  const PART_KEYS = ['label', 'icon'];

  // ---------------------------------------------------------------- データの検証
  function readParts(fig, ctx) {
    if (!Array.isArray(fig.participants) || fig.participants.length < MIN_PARTS) ctx.fail(`participants（参加者の配列。${MIN_PARTS}〜${MAX_PARTS} 個）が要る`);
    ctx.limit('participants', fig.participants, MAX_PARTS);
    return fig.participants.map((p, i) => {
      const o = typeof p === 'string' ? { label: p } : p;
      if (!o || typeof o !== 'object' || typeof o.label !== 'string' || !o.label) ctx.fail(`participants[${i}] は空でない文字か { label, icon }`);
      Object.keys(o).forEach(k => { if (!PART_KEYS.includes(k)) ctx.fail(`participants[${i}] の知らない項目「${k}」（${PART_KEYS.join('・')}）`); });
      if (o.icon != null && (typeof o.icon !== 'string' || !o.icon)) ctx.fail(`participants[${i}].icon はアイコンの名前（「${o.icon}」）`);
      return { label: o.label, icon: o.icon };
    });
  }
  // from・to: 参加者の名前か番号（1 から） → 0 始まりの番号
  function who(v, parts, where, ctx) {
    const i = typeof v === 'number' ? v - 1 : parts.findIndex(p => p.label === v);
    if (!Number.isInteger(i) || i < 0 || i >= parts.length) ctx.fail(`${where}「${v}」は参加者の名前か番号（1〜${parts.length}）`);
    return i;
  }
  function readMessages(fig, parts, ctx) {
    if (!Array.isArray(fig.messages) || !fig.messages.length) ctx.fail(`messages（メッセージの配列。1〜${MAX_MESSAGES} 個）が要る`);
    ctx.limit('messages', fig.messages, MAX_MESSAGES);
    return fig.messages.map((m, i) => {
      if (!m || typeof m !== 'object') ctx.fail(`messages[${i}] は { from, to, label, reply }`);
      Object.keys(m).forEach(k => { if (!MSG_KEYS.includes(k)) ctx.fail(`messages[${i}] の知らない項目「${k}」（${MSG_KEYS.join('・')}）`); });
      if (typeof m.label !== 'string' || !m.label) ctx.fail(`messages[${i}] に label（矢印の上の字）が要る`);
      const from = who(m.from, parts, `messages[${i}].from`, ctx), to = who(m.to, parts, `messages[${i}].to`, ctx);
      if (from === to) ctx.fail(`messages[${i}] は自分あて（${parts[from].label}）。自分あてのメッセージは描かない（型から抜けて足す）`);
      return { from, to, label: m.label, reply: m.reply === true };
    });
  }

  // ---------------------------------------------------------------- 活性（呼ばれてから戻すまで）
  // 送る・受ける参加者は、その行で活性になる（まだなら始まる）。戻り（reply）を送ると、送った側の活性が終わる。
  // 最後まで戻さない参加者は、自分が出てくる最後の行で終わる。→ 参加者ごとの [始まりの行, 終わりの行] の配列（上から）
  function activations(msgs, n) {
    const open = new Map(), acts = Array.from({ length: n }, () => []);
    const touch = (p, i) => { if (!open.has(p)) open.set(p, i); };
    msgs.forEach((m, i) => {
      touch(m.from, i);
      touch(m.to, i);
      if (m.reply) { acts[m.from].push([open.get(m.from), i]); open.delete(m.from); }
    });
    open.forEach((s, p) => {
      const last = msgs.reduce((a, m, i) => (i >= s && (m.from === p || m.to === p) ? i : a), s);
      acts[p].push([s, last]);
    });
    return acts.map(a => a.sort((x, y) => x[0] - y[0]));
  }

  // ---------------------------------------------------------------- 並べ方
  const labelW = s => Math.ceil(LIB.textUnits(s) * LIB.SIDE_LABEL.size * LABEL_SLACK + LIB.SIDE_LABEL.pad);
  // 列: 参加者の箱の幅と、ライフラインのあいだ（箱が重ならず、札が送る側の隣のすき間に入り、札〈アイコン〉が通れる）
  function columns(parts, msgs, ctx) {
    // 英数字は ctx.units の見積もりより広いので、1 字ごとに字の大きさ×ASCII_EXTRA を足す（arch・state と同じ足し方。割合は ASCII_EXTRA）
    const ascii = s => Array.from(s).filter(c => /[\x21-\x7e]/.test(c)).length * SIZE.head * ASCII_EXTRA;
    const A = ctx.area, needs = parts.map(p => {
      const x = ctx.need({ label: p.label, icon: p.icon, iconSize: SIZE.icon, size: SIZE.head, layout: p.icon ? 'row' : undefined });
      return { w: Math.ceil(x.w + ascii(p.label)), h: x.h };
    });
    const w = Math.max(HEAD.minW, ...needs.map(x => x.w)), h = Math.max(HEAD.minH, ...needs.map(x => x.h));
    const need = Math.max(PITCH.min, w + ctx.gap, ...msgs.map(m => labelW(m.label) + ACT.w + 2 * ctx.margin.gap));
    const n = parts.length, room = A.w - ctx.depth - w;
    if (room / (n - 1) < need) ctx.fail(`置き場所に入らない（幅。参加者 ${n} 個に約 ${Math.ceil(w + need * (n - 1) + ctx.depth)}px 要る / area の幅 ${A.w}px）`);
    const pitch = Math.floor(Math.min(PITCH.max, room / (n - 1))), x0 = A.x + (room - pitch * (n - 1)) / 2;
    return { w, h, pitch, cx: parts.map((_, i) => Math.round(x0 + w / 2 + pitch * i)) };
  }
  // 行: メッセージの y（上から等間隔）
  function rows(msgs, ctx, headH) {
    const A = ctx.area, k = msgs.length, y1 = A.y + headH + ctx.depth + LABEL_ROOM, bottom = A.y + A.h - 2;
    const room = bottom - FOOT - ACT.pad - y1;
    const pitch = k > 1 ? Math.min(ROW.max, room / (k - 1)) : 0;
    if (room < 0 || (k > 1 && pitch < ROW.min)) ctx.fail(`置き場所に入らない（高さ。メッセージ ${k} 個に約 ${Math.ceil(headH + ctx.depth + LABEL_ROOM + ROW.min * (k - 1) + ACT.pad + FOOT + 2)}px 要る / area の高さ ${A.h}px）`);
    return msgs.map((_, i) => Math.round(y1 + pitch * i));
  }
  // ライフライン: 参加者 → 活性の箱 → … → 下の端。下の端はどの参加者も同じ高さ（最後のメッセージの下。UML のライフラインは図の下まで）
  function lifeline(p, C, ys, acts) {
    const id = `${p + 1}`, cx = C.cx[p], footY = ys[ys.length - 1] + ACT.pad + FOOT;
    const boxes = acts[p].map(([s, e], j) => ({ id: `${id}.a${j + 1}`, kind: 'box', x: cx - ACT.w / 2, y: ys[s] - ACT.pad, w: ACT.w, h: ys[e] - ys[s] + 2 * ACT.pad, radius: ACT.radius }));
    const foot = { id: `${id}.end`, kind: 'text', x: cx - 1, y: footY, w: 2, h: 2, label: '' };
    const chain = [id, ...boxes.map(b => b.id), foot.id];
    const edges = chain.slice(1).map((to, j) => ({ id: `${id}.l${j + 1}`, from: chain[j], to, fromSide: 'b', toSide: 't', fromGap: 0, toGap: 0, arrow: 'none', dotted: true, weight: 'thin', tone: 'muted' }));
    return { nodes: boxes.concat(foot), edges };
  }
  // メッセージ i の線: 送る側の活性の箱から受ける側の活性の箱へ、行の高さで水平に。途中のライフラインには折れ点（一直線のまま）を置き、
  // 札は送る側の隣のすき間（最初の区間）に置く（札が途中のライフラインにかからない）
  function message(m, i, C, ys, actNodes, ctx) {
    const y = ys[i], dir = m.to > m.from ? 1 : -1;
    const actOf = p => actNodes[p].find(b => b.y <= y && b.y + b.h >= y);
    const a = actOf(m.from), b = actOf(m.to), shift = n => y - (n.y + n.h / 2);
    const mids = [];
    for (let c = m.from + dir; c !== m.to; c += dir) {
      if (actOf(c)) ctx.fail(`m${i + 1}（${m.from + 1} → ${m.to + 1}）が参加者 ${c + 1} の活性の箱を横切る（間の参加者が活性のあいだは、飛ばすメッセージを描けない）`);
      mids.push([C.cx[c], y]);
    }
    return { id: `m${i + 1}`, from: a.id, to: b.id, fromSide: dir > 0 ? 'r' : 'l', toSide: dir > 0 ? 'l' : 'r', fromShift: shift(a), toShift: shift(b),
      fromGap: 0, toGap: 4, label: m.label, labelPos: 'above', ...(m.reply ? { dotted: true } : {}), ...(mids.length ? { via: mids, labelSeg: 0 } : {}) };
  }
  function layout(fig, ctx) {
    const parts = readParts(fig, ctx), msgs = readMessages(fig, parts, ctx);
    const C = columns(parts, msgs, ctx), ys = rows(msgs, ctx, C.h), acts = activations(msgs, parts.length);
    const heads = parts.map((p, i) => ({ id: `${i + 1}`, kind: 'box', x: C.cx[i] - C.w / 2, y: ctx.area.y, w: C.w, h: C.h,
      label: p.label, size: SIZE.head, ...(p.icon ? { icon: p.icon, iconSize: SIZE.icon, layout: 'row' } : {}) }));
    const lives = parts.map((_, p) => lifeline(p, C, ys, acts));
    const actNodes = lives.map(l => l.nodes.filter(n => n.kind === 'box'));
    const edges = msgs.map((m, i) => message(m, i, C, ys, actNodes, ctx));
    return { nodes: heads.concat(...lives.map(l => l.nodes)), edges: lives.flatMap(l => l.edges).concat(edges) };
  }

  // ---------------------------------------------------------------- 決まった動き
  const msgIds = parts => parts.edges.filter(e => /^m\d+$/.test(e.id)).map(e => e.id);
  // 参加者が左から出る → ライフラインが下へ伸び（区切りごとに順に）、活性の箱が出る → メッセージが上から順に伸びる
  function reveal(fig, parts) {
    const heads = parts.nodes.filter(n => /^\d+$/.test(n.id));
    const beats = [{ items: heads.map((n, i) => ({ do: 'pop', on: n.id, at: i * 0.12 })), gap: 0.5 + heads.length * 0.12 }];
    const lifeItems = heads.flatMap(h => {
      const segs = parts.edges.filter(e => e.id.startsWith(`${h.id}.l`));
      return segs.flatMap((e, j) => [{ do: 'grow', on: e.id, at: j * 0.3, dur: 0.3 }].concat(e.to.endsWith('.end') ? [] : [{ do: 'pop', on: e.to, at: j * 0.3 + 0.25 }]));
    });
    beats.push({ items: lifeItems, gap: 0.3 * Math.max(...heads.map(h => parts.edges.filter(e => e.id.startsWith(`${h.id}.l`)).length)) + 0.3 });
    msgIds(parts).forEach(id => beats.push({ items: [{ do: 'grow', on: id, dur: 0.45 }], gap: 0.35 }));
    return beats;
  }
  function token(opt, ctx) {
    ['text', 'icon'].forEach(k => { if (opt[k] != null && (typeof opt[k] !== 'string' || !opt[k])) ctx.fail(`trace の ${k}（札の${k === 'text' ? '字' : 'アイコンの名前'}）は文字（「${opt[k]}」）`); });
    return { tone: 'lime', ...(opt.text ? { text: opt.text } : {}), ...(opt.icon || !opt.text ? { icon: opt.icon || 'doc' } : {}) };
  }
  // trace の from・to（メッセージの名前） → 番号（0 始まり）
  function msgIndex(v, ids, fig, ctx, key) {
    const k = ids.indexOf(String(ctx.local(String(v))));
    if (k < 0) ctx.fail(`trace の ${key}「${v}」はメッセージの名前（${fig.id}.m1〜${fig.id}.m${ids.length}）`);
    return k;
  }
  // 札が上から順にメッセージを渡る。最初の送り手の活性が光り、メッセージごとに札が進んで線が光って伸び、受けた活性が光る
  function trace(fig, parts, opt, ctx) {
    const tok = token(opt, ctx), all = msgIds(parts);
    const i0 = opt.from != null ? msgIndex(opt.from, all, fig, ctx, 'from') : 0, i1 = opt.to != null ? msgIndex(opt.to, all, fig, ctx, 'to') : all.length - 1;
    if (i1 < i0) ctx.fail(`trace の from「${opt.from}」が to「${opt.to}」より後ろ`);
    const ids = all.slice(i0, i1 + 1), lit = new Set(), DUR = 0.8;
    ctx.fitPacket(parts, ids, tok);
    const light = (id, at) => (lit.has(id) ? [] : (lit.add(id), [{ do: 'set', on: id, to: 'active', at }]));
    const first = parts.edges.find(e => e.id === ids[0]).from;
    const beats = [{ items: [{ do: 'ripple', on: first }, ...light(first, 0.2)], gap: 0.5 }];
    ids.forEach(id => {
      const to = parts.edges.find(e => e.id === id).to;
      beats.push({
        items: [{ do: 'packet', on: id, dur: DUR, ...tok }, { do: 'grow', on: id, dur: DUR }, { do: 'set', on: id, to: 'active' },
          { do: 'ripple', on: to, at: DUR }, ...light(to, DUR)],
        gap: DUR + 0.2,
      });
    });
    return beats;
  }

  global.EP.figures.register('sequence', { keys: ['participants', 'messages'], traceKeys: ['to', 'from', 'text', 'icon'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
