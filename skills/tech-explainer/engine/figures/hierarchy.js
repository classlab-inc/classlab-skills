/* 図の型 hierarchy（階層図）。根を上（direction: 'right' なら左）に置き、子を次の段へ。葉（子の無い箱）を等間隔に並べ、親は最初と最後の子の真ん中に寄せる。
 * 段は塗りで読めるようにする（元の tech〈slidegen の trial-types 06.png〉の表し方）: 根は濃紺（字は白）、1 段目は薄い水色、2 段目から下は白で字を少し細く。
 * down の根は 1 段目より広く（max(380, 1 段目でいちばん広い箱×1.3)。area に収まる分まで）
 * データ: root: 'src/lib' か { label, sub }
 *         children: ['app', { label: 'lib', sub: '中身', children: ['domain', 'infrastructure'] }]（根の下に 1〜6 個。各箱の children も 6 個まで。
 *                   深さは根の下 3 段まで、箱は根のほかに 16 個まで、葉は down で 8 個・right で 6 個まで）
 *         direction: 'down'（既定。上から下）か 'right'（左から右）
 * 名前: 箱 root・1〜n（1 段目）・1.1（1 つ目の子の 1 つ目の子）…（道の番号）／線 <親>-<子>（root-1・1-1.2。矢印なし。段のあいだで折れる）
 * 決まった動き: reveal＝根が出る → 1 段目への線が伸びて子が出る → 2 段目…と段ごとに（同じ段は左〈上〉から少しずつずらす）
 *               trace＝根から札が段ごとに進む（to: '<図>.3.1' でその箱まで。省くと全部の葉へ）。根は波紋だけ（濃紺の塗りに ✓ を付けない）。
 *                     通った線は active（札と一緒に光って伸び、光ったまま残る）、途中の箱は done（塗りのまま ✓）、行き先は active。text・icon で札の字・アイコン（既定はアイコン arrow）。
 *                     札の字が線に収まらない（動きの途中で箱に重なる）ときはエラー
 * 英字の多い字（infrastructure・UseCase など）は、units の見積もり（半角 0.5 字）より広いので、1 字ごとに字の大きさの LATIN 倍を幅に足す
 */
(function (global) {
  'use strict';
  const SIZE = { root: 30, node: 26 };                          // 字の大きさ px
  // 箱の幅・高さの下限 px。根の高さは 96（元は根が一回り大きい）。down で段が多くて入らないときは rootHFit まで詰める（根の下 3 段が既定の area に入る）
  const MIN = { rootW: 240, w: 180, rootH: 96, rootHFit: 80, h: 64 };
  const ROOT_W = { min: 380, k: 1.3 };                          // down の根の幅: max(min, 1 段目でいちばん広い箱×k)。元は根が 1 段目より広く、根だと分かる
  const LEAF_WEIGHT = 600;                                      // 2 段目から下の字の太さ（根・1 段目は engine の既定 800）
  const GAP_MAIN = { min: 96, max: 160 };                       // 段と段のあいだ（厚みを除く）。下限はたどる札（高さ 44px）が箱にかからない広さ
  const STAGGER = 0.08;                                         // reveal で同じ段の箱をずらす秒
  const LATIN = 0.12;                                           // 英数字は見積もり（半角 0.5 字）より広い。1 字ごとに字の大きさのこの割合を幅に足す（arch・state と同じ）
  const SUB = 24;                                               // sub の字の大きさ px（engine の既定）
  const MAX = { depth: 3, children: 6, boxes: 16, leaves: { down: 8, right: 6 } };
  const ITEM_KEYS = ['label', 'sub', 'children'];
  const DIRS = ['down', 'right'];

  // ---------------------------------------------------------------- データの検証
  function readItem(c, where, ctx) {
    if (typeof c === 'string' && c) return { label: c };
    if (!c || typeof c !== 'object' || Array.isArray(c) || typeof c.label !== 'string' || !c.label) ctx.fail(`${where} は箱の字（'domain'）か { label, sub, children }`);
    Object.keys(c).forEach(k => { if (!ITEM_KEYS.includes(k)) ctx.fail(`${where} の知らない項目「${k}」（${ITEM_KEYS.join('・')}）`); });
    if (c.sub != null && typeof c.sub !== 'string') ctx.fail(`${where}.sub は文字`);
    if (c.children != null && !Array.isArray(c.children)) ctx.fail(`${where}.children は箱の配列`);
    return c;
  }
  // 子を読む（道の番号を名前にする）。箱は { id, depth, label, sub, kids } を新しく作る
  function readKids(list, at, prefix, depth, ctx) {
    ctx.limit(at, list, MAX.children);
    return list.map((c, i) => {
      const where = `${at}[${i}]`, id = prefix ? `${prefix}.${i + 1}` : `${i + 1}`;
      const item = readItem(c, where, ctx);
      if (depth > MAX.depth) ctx.fail(`children の深さは根の下 ${MAX.depth} 段まで（「${item.label}」が ${depth} 段目）`);
      const kids = item.children == null ? [] : readKids(item.children, `${where}.children`, id, depth + 1, ctx);
      return { id, depth, label: item.label, sub: item.sub, kids };
    });
  }
  const flat = n => [n].concat(...n.kids.map(flat)); // 根から左（上）の順（葉もこの順で並ぶ）
  function read(fig, ctx) {
    const root = ctx.text(fig.root);
    if (!root || !root.label) ctx.fail('root（根の字。文字か { label, sub }）が要る');
    if (root.sub != null && typeof root.sub !== 'string') ctx.fail(`root の sub（小さい字）は文字（「${root.sub}」）`);
    const dir = fig.direction == null ? 'down' : fig.direction;
    if (!DIRS.includes(dir)) ctx.fail(`direction は 'down'（上から下）か 'right'（左から右）（「${fig.direction}」）`);
    if (!Array.isArray(fig.children) || !fig.children.length) ctx.fail(`children（根の下の箱の配列。1〜${MAX.children} 個）が要る`);
    const top = { id: 'root', depth: 0, label: root.label, sub: root.sub, kids: readKids(fig.children, 'children', '', 1, ctx) };
    const all = flat(top), leaves = all.filter(n => !n.kids.length);
    if (all.length - 1 > MAX.boxes) ctx.fail(`箱は根のほかに ${MAX.boxes} 個まで（${all.length - 1} 個ある）`);
    if (leaves.length > MAX.leaves[dir]) ctx.fail(`端の箱（葉）は direction: '${dir}' で ${MAX.leaves[dir]} 個まで（${leaves.length} 個ある）`);
    return { dir, root: top, all, leaves };
  }

  // ---------------------------------------------------------------- 並べ方
  // 段の向き（down は縦・right は横）を main、段の中の向きを cross と呼ぶ。down: main＝y・高さ、cross＝x・幅
  const axis = down => (down ? { m: 'y', ms: 'h', c: 'x', cs: 'w', mWord: '高さ', cWord: '幅' } : { m: 'x', ms: 'w', c: 'y', cs: 'h', mWord: '幅', cWord: '高さ' });
  const minOf = (n, side) => (n.depth === 0 ? (side === 'w' ? MIN.rootW : MIN.rootH) : (side === 'w' ? MIN.w : MIN.h));
  // 段ごとの大きさ: main は段のいちばん大きい箱（段の箱はそろう）、cross は段の目標（いちばん大きい箱。隣とぶつかるなら狭める）
  function levels(d, X) {
    const n = Math.max(...d.all.map(x => x.depth)) + 1;
    const of = (l, side) => Math.max(...d.all.filter(x => x.depth === l).map(x => Math.max(minOf(x, side), x.need.want[side])));
    return Array.from({ length: n }, (_, l) => ({ main: of(l, X.ms), cross: of(l, X.cs) }));
  }
  // cross: 葉を等間隔の枠に置き、親は最初と最後の子の真ん中。返すのは id → { c（真ん中）, lo, hi（その箱の子孫の枠の端）}
  function crossPlace(d, ctx, X) {
    const A = ctx.area, len = A[X.cs], slot = (len - ctx.depth + ctx.gap) / d.leaves.length, c0 = A[X.c] - ctx.gap / 2;
    const at = new Map();
    const visit = n => {
      const i = d.leaves.indexOf(n);
      const ks = n.kids.map(visit);
      const v = ks.length ? { c: (ks[0].c + ks[ks.length - 1].c) / 2, lo: ks[0].lo, hi: ks[ks.length - 1].hi } : { c: c0 + slot * (i + 0.5), lo: c0 + slot * i, hi: c0 + slot * (i + 1) };
      at.set(n.id, v);
      return v;
    };
    visit(d.root);
    return at;
  }
  // down の根の高さ（main）: 段が area の高さに入らないときは、入る分まで詰める（rootHFit と字の要る高さより低くしない。それでも入らなければ mainPlace が止める）
  function fitRoot(L, d, ctx, down) {
    if (!down) return L;
    const nGap = L.length - 1, over = L.reduce((a, l) => a + l.main, 0) + nGap * (GAP_MAIN.min + ctx.depth) + ctx.depth - ctx.area.h;
    if (over <= 0) return L;
    const floor = Math.max(MIN.rootHFit, d.root.need.want.h);
    return L.map((l, i) => (i ? l : { ...l, main: Math.max(floor, l.main - over) }));
  }
  // main: 段を並べる。段のあいだは厚み＋下限以上、上限まで。余りは前後に空けて真ん中にそろえる
  function mainPlace(L, ctx, X) {
    const A = ctx.area, sum = L.reduce((a, l) => a + l.main, 0), nGap = L.length - 1, free = A[X.ms] - ctx.depth - sum, min = GAP_MAIN.min + ctx.depth;
    if (free < nGap * min) ctx.fail(`置き場所に入らない（${X.mWord}。${L.length} 段に約 ${Math.ceil(sum + nGap * min + ctx.depth)}px 要る / area の${X.mWord} ${A[X.ms]}px）`);
    const gap = nGap ? Math.floor(Math.min(GAP_MAIN.max + ctx.depth, free / nGap)) : 0;
    const m0 = Math.round(A[X.m] + (A[X.ms] - ctx.depth - sum - gap * nGap) / 2);
    return L.map((_, l) => m0 + L.slice(0, l).reduce((a, x) => a + x.main, 0) + gap * l);
  }
  // 段ごとの見た目: 根は濃紺の塗り、1 段目は薄い水色の塗り、2 段目から下は白（塗りを書かない）で字を少し細く。塗りは状態で変わらない（engine の fill）
  const lookOf = depth => (depth === 0 ? { fill: 'ink' } : depth === 1 ? { fill: 'accentTint' } : { weight: LEAF_WEIGHT });
  function boxOf(n, d, ctx, X, L, M, at) {
    const v = at.get(n.id), room = 2 * Math.min(v.c - v.lo, v.hi - v.c) - ctx.gap - 1; // 隣の枠とのあいだに ctx.gap を残す（丸めの 1px も）
    if (n.need[X.cs] > room) ctx.fail(`置き場所に入らない（${X.cWord}。「${n.label}」に約 ${n.need[X.cs]}px 要る / 使えるのは ${Math.floor(room)}px。葉を減らすか area を広げる）`);
    const cs = Math.floor(Math.min(L[n.depth].cross, room));
    return {
      id: n.id, kind: 'box', label: n.label, sub: n.sub, size: n.depth === 0 ? SIZE.root : SIZE.node, ...lookOf(n.depth),
      [X.m]: M[n.depth], [X.ms]: L[n.depth].main, [X.c]: Math.round(v.c - cs / 2), [X.cs]: cs,
    };
  }
  // down の根を広げる: max(380, 1 段目でいちばん広い箱×1.3)。根の枠（葉の枠の端から ctx.gap を残す）に収まる分まで、字の要る幅より狭くしない
  function widenRoot(boxes, ctx, at) {
    const v = at.get('root'), room = 2 * Math.min(v.c - v.lo, v.hi - v.c) - ctx.gap - 1;
    const w1 = Math.max(...boxes.filter(b => /^\d+$/.test(b.id)).map(b => b.w));
    return boxes.map(b => {
      if (b.id !== 'root') return b;
      const w = Math.floor(Math.max(b.w, Math.min(room, Math.max(ROOT_W.min, Math.round(w1 * ROOT_W.k)))));
      return { ...b, w, x: Math.round(v.c - w / 2) };
    });
  }
  // 親の辺から子の辺へ。段のあいだの真ん中で折れる（同じ親の線は、親から折れ目までを共にする）
  function edgeOf(p, c, ctx, down) {
    const pc = down ? p.x + p.w / 2 : p.y + p.h / 2, cc = down ? c.x + c.w / 2 : c.y + c.h / 2;
    const mid = Math.round(down ? (p.y + p.h + ctx.depth + c.y) / 2 : (p.x + p.w + ctx.depth + c.x) / 2);
    const via = Math.abs(pc - cc) > 1 ? { via: down ? [[pc, mid], [cc, mid]] : [[mid, pc], [mid, cc]] } : {};
    return { id: `${p.id}-${c.id}`, from: p.id, to: c.id, fromSide: down ? 'b' : 'r', toSide: down ? 't' : 'l', arrow: 'none', fromGap: 0, toGap: 0, ...via };
  }
  // 箱に要る大きさ need（字の見積もり。✓ の分を含む。これより狭いとエラー）と、取りたい大きさ want（need＋英数字の分。英字の層の名前は
  // units の見積もりより広く、足りないと ✓ の分が削れて字が右へ寄る。場所があれば want まで広げる）
  const latin = (s, size) => (String(s || '').match(/[\x21-\x7e]/g) || []).length * LATIN * size;
  function needOf(n, ctx) {
    const size = n.depth === 0 ? SIZE.root : SIZE.node, need = ctx.need({ label: n.label, sub: n.sub, size });
    return { ...need, want: { w: Math.ceil(need.w + Math.max(latin(n.label, size), latin(n.sub, SUB))), h: need.h } };
  }
  function layout(fig, ctx) {
    const d0 = read(fig, ctx), down = d0.dir === 'down', X = axis(down);
    const withNeed = n => ({ ...n, need: needOf(n, ctx), kids: n.kids.map(withNeed) });
    const root = withNeed(d0.root), all = flat(root);
    const d = { ...d0, root, all, leaves: all.filter(n => !n.kids.length) };
    const L = fitRoot(levels(d, X), d, ctx, down), M = mainPlace(L, ctx, X), at = crossPlace(d, ctx, X);
    const laid = all.map(n => boxOf(n, d, ctx, X, L, M, at));
    const boxes = down ? widenRoot(laid, ctx, at) : laid;
    const byId = Object.fromEntries(boxes.map(b => [b.id, b]));
    const edges = all.flatMap(n => n.kids.map(k => edgeOf(byId[n.id], byId[k.id], ctx, down)));
    return { nodes: boxes, edges };
  }

  // ---------------------------------------------------------------- 決まった動き
  const depthOf = id => (id === 'root' ? 0 : id.split('.').length);
  const parentOf = id => (id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : 'root');
  const edgeInto = id => `${parentOf(id)}-${id}`;
  const byLevel = (ids, l) => ids.filter(id => depthOf(id) === l);
  // 根 → 段ごとに、線が伸びて子が出る（同じ段は左〈上〉から STAGGER 秒ずつ）
  function reveal(fig, parts) {
    const ids = parts.nodes.map(n => n.id), deepest = Math.max(...ids.map(depthOf));
    const beats = [{ items: [{ do: 'pop', on: 'root' }], gap: 0.55 }];
    for (let l = 1; l <= deepest; l++) {
      const lv = byLevel(ids, l);
      beats.push({ items: lv.flatMap((id, i) => [{ do: 'grow', on: edgeInto(id), at: i * STAGGER, dur: 0.45 }, { do: 'pop', on: id, at: 0.3 + i * STAGGER }]), gap: 0.5 + lv.length * STAGGER });
    }
    return beats;
  }
  // trace の札（既定はアイコン arrow）。text・icon は空でない文字（数などを黙って札にしない）
  function token(opt, ctx) {
    ['text', 'icon'].forEach(k => { if (opt[k] != null && (typeof opt[k] !== 'string' || !opt[k])) ctx.fail(`trace の ${k}（札の${k === 'text' ? '字' : 'アイコンの名前'}）は文字（「${opt[k]}」）`); });
    return { tone: 'lime', ...(opt.text ? { text: opt.text } : {}), ...(opt.icon || !opt.text ? { icon: opt.icon || 'arrow' } : {}) };
  }
  // 根から段ごとに札が進む。根は波紋だけ（濃紺の塗りに ✓ を付けると、根が通った 1 項目に見える）。通った箱と線は済み、行き先（葉）は今ここ
  function trace(fig, parts, opt, ctx) {
    const tok = token(opt, ctx), ids = parts.nodes.map(n => n.id).filter(id => id !== 'root');
    let goals = ids.filter(id => !ids.some(o => o.startsWith(`${id}.`)));
    if (opt.to != null) {
      const k = ctx.local(String(opt.to));
      if (!ids.includes(k)) ctx.fail(`trace の to「${opt.to}」は根のほかの箱の名前（${ctx.id}.1・${ctx.id}.1.1 など）`);
      goals = [k];
    }
    const on = new Set();
    goals.forEach(g => { for (let k = g; k !== 'root'; k = parentOf(k)) on.add(k); });
    const ahead = id => [...on].some(o => parentOf(o) === id);
    // 段のあいだが上限のときは、area を広げても線は伸びない（効く直し方だけを出す）
    const by = id => parts.nodes.find(n => n.id === id), r = by('root'), c = by('1'), right = fig.direction === 'right';
    const gap = right ? c.x - (r.x + r.w) : c.y - (r.y + r.h);
    const fix = gap >= GAP_MAIN.max + ctx.depth ? `段のあいだは上限の約 ${GAP_MAIN.max + ctx.depth}px で、area を広げても線は伸びない。札の字を短くするか、text を省いてアイコンだけにする` : undefined;
    ctx.fitPacket(parts, [...on].map(edgeInto), tok, { fix });
    const beats = [{ items: [{ do: 'ripple', on: 'root' }], gap: 0.6 }];
    for (let l = 1; l <= Math.max(...[...on].map(depthOf)); l++) {
      const lv = byLevel(ids, l).filter(id => on.has(id));
      // 札が進み、線は札と一緒に光って伸びる（active のまま残る）
      beats.push({ items: lv.flatMap(id => [{ do: 'packet', on: edgeInto(id), dur: 0.8, ...tok }, { do: 'grow', on: edgeInto(id), dur: 0.8 }, { do: 'set', on: edgeInto(id), to: 'active' }]), gap: 0.8 });
      beats.push({ items: lv.flatMap(id => [{ do: 'ripple', on: id }, { do: 'set', on: id, to: ahead(id) ? 'done' : 'active', at: 0.3 }]), gap: 0.6 });
    }
    return beats;
  }

  global.EP.figures.register('hierarchy', { keys: ['root', 'children', 'direction'], traceKeys: ['to', 'text', 'icon'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
