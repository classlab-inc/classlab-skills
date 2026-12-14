/* 図の型 tree（ロジックツリー）。左に結論（root。濃紺の塗りで枝より大きく）、右へ縦に理由（branches の title）。理由の箱の右に根拠の字（note）、
 * 理由の右の 3 列目に打ち手（next）。元の tech（slidegen の pattern-gallery 41.png）の表し方に合わせる。
 * データ: root: '答えが外れる' か { label, sub }
 *         branches: [{ title: '資料を読んでいない', sub: 'そもそも渡していない', note: '週末は完走した', next: 'RAG' か { label, sub } }]
 *                   （1〜6 個。sub・note・next は省ける。note は理由の箱の右に寄せた薄い字、next は矢印の先の箱）
 *         heads: ['結論', '理由', '足すやり方']（任意。列の見出し。列の数〈next が 1 つも無ければ 2〉だけ書く）
 *         next が 1 つも無ければ 2 列で、理由の箱を area の右の端まで伸ばす（題は左、根拠は右。元の 41.png の形）
 * 名前: 箱 root・1〜n（理由）・n.next（打ち手）・head.root・head.branch・head.next（見出し）／理由の箱の中の根拠の字 n.note（行と同じに名前で出し入れ）／
 *       線 root-n（枝。矢印なし）・n-next（矢印）
 * 決まった動き: reveal＝結論が出る → 最初と最後の枝の線が同時に伸びる（幹が上下へ一度に）→ 間の枝の線を上から → 理由を上から（根拠の字は箱と一緒）→
 *                       打ち手が出る（根拠の字を後から出すなら only に '<図>.n.note'）
 *               trace＝根から葉へ札が進む（to: '<図>.2' でその枝だけ。省くと全部の枝へ同時に）。結論は波紋だけ（濃紺の塗りに ✓ を付けない）。
 *                     通った線は active（札と一緒に光って伸び、光ったまま残る）、打ち手のある理由は done（✓）、打ち手の無い理由と打ち手は active。
 *                     text・icon で札の字・アイコン（既定はアイコン arrow）。札の字が線に収まらない（動きの途中で箱に重なる）ときはエラー
 */
(function (global) {
  'use strict';
  const SIZE = { root: 34, branch: 30, next: 30, head: 26 };   // 字の大きさ px
  const ROOT_W = 0.22;                                         // 結論の幅の下限（area の幅に対する割合。元の 41.png は横幅の 22%）
  const MIN_W = { branch: 300, next: 260 };                    // 理由・打ち手の列の幅の下限 px
  const GAP_X = { min: 96, max: 200 };                         // 列と列のあいだ（枝の線・矢印を通す）
  // 理由の箱の高さの上限・結論の高さの下限と枝に対する倍率（元は結論が枝より一回り大きく、結論だと分かる）・行のあいだの広げ過ぎの上限
  const BOX_H = { max: 132, root: 150, rootK: 1.4, rowExtra: 40 };
  const TRUNK = 0.35;                                          // 幹の位置（結論の右〈厚みを含む〉から、列のあいだのこの割合）。元は結論の近く
  const HEAD = { h: 40, gap: 24 };                             // 見出しの行の高さと、箱までのあいだ（箱と箱の余白と同じ）
  const NOTE_LAG = 0.15;                                       // reveal で根拠の字を箱のあとに出す秒（箱と同じ拍）
  const MAX_BRANCHES = 6;
  const BRANCH_KEYS = ['title', 'sub', 'note', 'next'];

  // ---------------------------------------------------------------- データの検証
  // 字の箱の sub は文字（数などを黙って「5」の箱にしない）
  const subOk = (t, where, ctx) => { if (t && t.sub != null && typeof t.sub !== 'string') ctx.fail(`${where} の sub（小さい字）は文字（「${t.sub}」）`); };
  // 根拠（note）は箱の中の字。第 1 回は 3 列目の箱だったので、{ label, sub } のまま書かれたら黙って字にせず、next へ移す直し方を出す
  function readNote(b, i, ctx) {
    if (b.note == null) return null;
    if (typeof b.note !== 'string' || !b.note) ctx.fail(`branches[${i}].note は根拠の字（空でない文字。理由の箱の右に薄く出す）。矢印の先の箱にするなら next に書く（「${JSON.stringify(b.note)}」）`);
    return b.note;
  }
  function readNext(b, i, ctx) {
    if (b.next == null) return null;
    const next = ctx.text(b.next);
    if (!next || !next.label) ctx.fail(`branches[${i}].next は空でない文字か { label, sub }（字の無い打ち手の箱は作らない）`);
    subOk(next, `branches[${i}].next`, ctx);
    return next;
  }
  function read(fig, ctx) {
    const root = ctx.text(fig.root);
    if (!root || !root.label) ctx.fail('root（結論の字。文字か { label, sub }）が要る');
    subOk(root, 'root', ctx);
    if (!Array.isArray(fig.branches) || !fig.branches.length) ctx.fail(`branches（理由の配列。1〜${MAX_BRANCHES} 個）が要る`);
    ctx.limit('branches', fig.branches, MAX_BRANCHES);
    const branches = fig.branches.map((b, i) => {
      if (!b || typeof b !== 'object' || typeof b.title !== 'string' || !b.title) ctx.fail(`branches[${i}] に title（理由の字）が要る`);
      Object.keys(b).forEach(k => { if (!BRANCH_KEYS.includes(k)) ctx.fail(`branches[${i}] の知らない項目「${k}」（${BRANCH_KEYS.join('・')}）`); });
      if (b.sub != null && typeof b.sub !== 'string') ctx.fail(`branches[${i}].sub（小さい字）は文字（「${b.sub}」）`);
      return { title: b.title, sub: b.sub, note: readNote(b, i, ctx), next: readNext(b, i, ctx) };
    });
    return { root, branches, hasNext: branches.some(b => b.next) };
  }

  // ---------------------------------------------------------------- 並べ方
  // 理由の箱: 横長（layout row）で題と sub を左に、根拠の字を右に寄せる（元の 41.png）
  const branchSpec = b => ({ label: b.title, sub: b.sub, size: SIZE.branch, layout: 'row', ...(b.note ? { aside: { id: 'note', text: b.note } } : {}) });
  // 列の幅: 字から見積もった幅（✓ の分・根拠の字を含む）と下限の大きいほう。余りは列のあいだ（上限まで）と箱に分ける。
  // 打ち手の列が無いときは、余りを全部理由の列に入れて area の右の端まで伸ばす（結論は下限の幅のまま。元は結論 22%・枝 62%）
  function columns(d, ctx) {
    const A = ctx.area;
    const need = spec => ctx.need(spec).w;
    const cols = [Math.max(Math.round(A.w * ROOT_W), need({ label: d.root.label, sub: d.root.sub, size: SIZE.root })),
      Math.max(MIN_W.branch, ...d.branches.map(b => need(branchSpec(b))))];
    if (d.hasNext) cols.push(Math.max(MIN_W.next, ...d.branches.filter(b => b.next).map(b => need({ label: b.next.label, sub: b.next.sub, size: SIZE.next }))));
    const sum = cols.reduce((a, b) => a + b, 0), nGap = cols.length - 1, free = A.w - ctx.depth - sum;
    if (free < nGap * GAP_X.min) ctx.fail(`置き場所に入らない（幅。字から見積もって約 ${Math.ceil(sum + nGap * GAP_X.min + ctx.depth)}px 要る / area の幅 ${A.w}px）`);
    const gap = Math.floor(Math.min(GAP_X.max, free / nGap)), extra = free - gap * nGap;
    const w = d.hasNext ? cols.map(c => Math.floor(c + extra * c / sum)) : [cols[0], cols[1] + extra];
    const x = w.map((_, i) => A.x + w.slice(0, i).reduce((a, b) => a + b, 0) + gap * i);
    return { w, x, gap };
  }
  // 行: 理由の箱を上から等間隔に（箱の高さは上限まで。行のあいだは厚みを含めて ctx.gap 以上）
  function rows(d, ctx, top) {
    const A = ctx.area, n = d.branches.length, bottom = A.y + A.h - ctx.depth, usable = bottom - top;
    const needH = Math.max(...d.branches.map(b => ctx.need(branchSpec(b)).h),
      ...d.branches.filter(b => b.next).map(b => ctx.need({ label: b.next.label, sub: b.next.sub, size: SIZE.next }).h));
    const hMax = (usable - (n - 1) * ctx.gap) / n;
    if (hMax < needH) ctx.fail(`置き場所に入らない（高さ。理由 ${n} 個に約 ${Math.ceil(n * needH + (n - 1) * ctx.gap + ctx.depth + top - A.y)}px 要る / area の高さ ${A.h}px）`);
    const h = Math.floor(Math.max(needH, Math.min(BOX_H.max, hMax))); // 字が上限より高いときは字に合わせる（hMax 以下なので収まる）
    const pitch = n > 1 ? Math.floor(Math.min((usable - h) / (n - 1), h + ctx.gap + BOX_H.rowExtra)) : 0;
    const block = h + pitch * (n - 1), y0 = Math.round(top + (usable - block) / 2);
    return { h, ys: d.branches.map((_, i) => y0 + pitch * i), mid: y0 + block / 2, top, bottom };
  }
  // 結論: 濃紺の塗り（字は engine が白にする）。高さは max(150, 枝×1.4) を下限に、置き場所の高さまで
  function rootBox(d, ctx, C, R) {
    const need = ctx.need({ label: d.root.label, sub: d.root.sub, size: SIZE.root }).h;
    if (need > R.bottom - R.top) ctx.fail(`置き場所に入らない（高さ。結論の箱に約 ${need}px 要る）`);
    const h = Math.min(R.bottom - R.top, Math.max(need, BOX_H.root, Math.ceil(R.h * BOX_H.rootK)));
    const y = Math.min(R.bottom - h, Math.max(R.top, Math.round(R.mid - h / 2)));
    return { id: 'root', kind: 'box', fill: 'ink', x: C.x[0], y, w: C.w[0], h, label: d.root.label, sub: d.root.sub, size: SIZE.root };
  }
  function heads(fig, d, ctx, C) {
    if (fig.heads == null) return [];
    const names = ['root', 'branch', 'next'].slice(0, C.w.length);
    if (!Array.isArray(fig.heads) || fig.heads.length !== names.length || !fig.heads.every(h => typeof h === 'string')) {
      ctx.fail(`heads は列の数（${names.length} 個）だけ文字で書く（${JSON.stringify(fig.heads)}）`);
    }
    return names.map((nm, i) => {
      if (ctx.units(fig.heads[i]) * SIZE.head > C.w[i]) ctx.fail(`heads[${i}]「${fig.heads[i]}」が列の幅 ${C.w[i]}px に入らない`);
      return { id: `head.${nm}`, kind: 'text', x: C.x[i], y: ctx.area.y, w: C.w[i], h: HEAD.h, label: fig.heads[i], size: SIZE.head, weight: 800, align: 'center' };
    });
  }
  // 理由の箱（根拠の字は aside。名前 n.note）・打ち手の箱と線。幹（mx）で折れる枝の線は、結論と同じ高さなら折らない
  function branchParts(b, k, y, ctx, C, R, rootCy, mx) {
    const cy = y + R.h / 2;
    const box = { id: k, kind: 'box', ...branchSpec(b), x: C.x[1], y, w: C.w[1], h: R.h };
    if (b.note) box.aside = { id: `${k}.note`, text: b.note };
    const nodes = [box], edges = [{ id: `root-${k}`, from: 'root', to: k, fromSide: 'r', toSide: 'l', arrow: 'none', fromGap: 0, toGap: 0,
      ...(Math.abs(cy - rootCy) > 1 ? { via: [[mx, rootCy], [mx, cy]] } : {}) }];
    if (b.next) {
      nodes.push({ id: `${k}.next`, kind: 'box', x: C.x[2], y, w: C.w[2], h: R.h, label: b.next.label, sub: b.next.sub, size: SIZE.next });
      edges.push({ id: `${k}-next`, from: k, to: `${k}.next`, fromSide: 'r', toSide: 'l' });
    }
    return { nodes, edges };
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx);
    const C = columns(d, ctx);
    const R = rows(d, ctx, ctx.area.y + (fig.heads != null ? HEAD.h + HEAD.gap : 0));
    const root = rootBox(d, ctx, C, R), rootCy = root.y + root.h / 2;
    const mx = C.x[0] + C.w[0] + ctx.depth + Math.round((C.gap - ctx.depth) * TRUNK);
    const nodes = [root], edges = [];
    d.branches.forEach((b, i) => {
      const p = branchParts(b, `${i + 1}`, R.ys[i], ctx, C, R, rootCy, mx);
      nodes.push(...p.nodes);
      edges.push(...p.edges);
    });
    return { nodes: heads(fig, d, ctx, C).concat(nodes), edges };
  }

  // ---------------------------------------------------------------- 決まった動き
  const byIdOf = (parts, id) => parts.nodes.find(n => n.id === id);
  const has = (parts, id) => !!byIdOf(parts, id);
  const branchIds = parts => parts.nodes.filter(n => /^\d+$/.test(n.id)).map(n => n.id);
  // 結論 → 最初と最後の枝の線を同時に（幹が上下へ一度に伸びる）→ 理由を上から（間の枝は横の線が伸びてから。根拠の字は箱と同じ拍）→ 打ち手。
  // 見出しは、その列の最初の箱と一緒に出る
  function reveal(fig, parts) {
    const head = (nm, at) => (has(parts, `head.${nm}`) ? [{ do: 'pop', on: `head.${nm}`, at }] : []);
    const note = (k, at) => { const a = byIdOf(parts, k).aside; return a ? [{ do: 'pop', on: a.id, at: at + NOTE_LAG }] : []; };
    const ks = branchIds(parts), ends = Array.from(new Set([ks[0], ks[ks.length - 1]]));
    const beats = [{ items: [{ do: 'pop', on: 'root' }, ...head('root', 0)], gap: 0.55 }];
    beats.push({ items: ends.map(k => ({ do: 'grow', on: `root-${k}`, dur: 0.5 })), gap: 0.5 });
    ks.forEach((k, i) => {
      const mid = !ends.includes(k), at = mid ? 0.2 : 0;
      beats.push({ items: [...(mid ? [{ do: 'grow', on: `root-${k}`, dur: 0.3 }] : []), { do: 'pop', on: k, at }, ...note(k, at), ...(i === 0 ? head('branch', at) : [])], gap: 0.3 });
    });
    ks.filter(k => has(parts, `${k}.next`)).forEach((k, i) => beats.push({
      items: [{ do: 'grow', on: `${k}-next`, dur: 0.45 }, { do: 'pop', on: `${k}.next`, at: 0.3 }, ...(i === 0 ? head('next', 0.3) : [])], gap: 0.35,
    }));
    return beats;
  }
  // trace の札（既定はアイコン arrow）。text・icon は空でない文字（数などを黙って札にしない）
  function token(opt, ctx) {
    ['text', 'icon'].forEach(k => { if (opt[k] != null && (typeof opt[k] !== 'string' || !opt[k])) ctx.fail(`trace の ${k}（札の${k === 'text' ? '字' : 'アイコンの名前'}）は文字（「${opt[k]}」）`); });
    return { tone: 'lime', ...(opt.text ? { text: opt.text } : {}), ...(opt.icon || !opt.text ? { icon: opt.icon || 'arrow' } : {}) };
  }
  // 根から葉へ: 結論は波紋だけ（濃紺の塗りに ✓ を付けると、結論がチェックリストの 1 項目に見える）→ 枝を札が進む →
  // 理由が光る（打ち手のある理由は済み、無い理由は今ここ）→ 打ち手へ札 → 打ち手が今ここ
  function trace(fig, parts, opt, ctx) {
    const tok = token(opt, ctx), all = branchIds(parts);
    let ks = all;
    if (opt.to != null) {
      const k = String(ctx.local(String(opt.to))).split('.')[0];
      if (!all.includes(k)) ctx.fail(`trace の to「${opt.to}」は枝の名前（${fig.id}.1〜${fig.id}.${all.length}）`);
      ks = [k];
    }
    const leafy = ks.filter(k => has(parts, `${k}.next`));
    // 列のあいだが上限のときは、area を広げても線は伸びない（効く直し方だけを出す。edit の dx は最後の場所で確かめる）
    const by = id => byIdOf(parts, id), gap = by('1').x - (by('root').x + by('root').w);
    const fix = gap >= GAP_X.max ? `列のあいだは上限の ${GAP_X.max}px で、area を広げても線は伸びない。札の字を短くするか、text を省いてアイコンだけにするか、edit の dx で箱を離す` : undefined;
    ctx.fitPacket(parts, ks.map(k => `root-${k}`).concat(leafy.map(k => `${k}-next`)), tok, { fix });
    // 札が進み、線は札と一緒に光って伸びる（active のまま残る）
    const run = (id, dur) => [{ do: 'packet', on: id, dur, ...tok }, { do: 'grow', on: id, dur }, { do: 'set', on: id, to: 'active' }];
    return [
      { items: [{ do: 'ripple', on: 'root' }], gap: 0.6 },
      { items: ks.flatMap(k => run(`root-${k}`, 0.9)), gap: 0.9 },
      { items: ks.flatMap(k => [{ do: 'ripple', on: k }, { do: 'set', on: k, to: has(parts, `${k}.next`) ? 'done' : 'active', at: 0.3 }]), gap: 0.6 },
      { items: leafy.flatMap(k => run(`${k}-next`, 0.8)), gap: 0.8 },
      { items: leafy.flatMap(k => [{ do: 'ripple', on: `${k}.next` }, { do: 'set', on: `${k}.next`, to: 'active', at: 0.3 }]) },
    ];
  }

  global.EP.figures.register('tree', { keys: ['root', 'branches', 'heads'], traceKeys: ['to', 'text', 'icon'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
