/* 図の型 arch（構成図）。列を左から右へ（2〜4 列）、列の中は箱を縦に等間隔。データベース（store）は既定で円柱、アイコンのある箱は横長（row）。
 * 元の tech（slidegen）の 37.png の表し方: 線は横と縦だけ（高さの違う箱は、列のあいだの真ん中で折れる直角の折れ線）、線の札は線の横の字、
 * データベースは図の下に横長の円柱を置いて箱から真下へ線を下ろす、複数台は束（stack）、行きと帰りは 2 本、列の見出しは控えめ。
 * データ: columns: [{ label: '入口', nodes: ['ブラウザ', { id: 'api', label: 'API', sub: 'Vercel', icon: 'server' }, { id: 'db', label: 'DB', store: true }] }]
 *           （列は 2〜4 個、列の箱は 1〜4 個。箱は文字か { id, label, sub, icon, store, stack, note, mono }。label のほかは省ける。
 *           store: true で列の中の保管所（既定は円柱）。shape: 'cylinder' | 'open' はその保管所の形（store: true の箱だけ。下の storeShape に勝つ）。
 *           stack: true で同じ箱を 2 枚重ねた束（×台数）。note: '…' で箱の下の小さな灰の字（名前 <id>.note）。
 *           mono: true で sub と、その箱から出る線の札を等幅の字に（英字の名前・コマンド）。
 *           アイコンは書いた箱だけ左に出る。同じ列でアイコンの有る箱と無い箱を混ぜると字の位置がずれるので、列の中でそろえる）
 *         edges: [{ from: 'api', to: 'db', label: '読む', arrow: 'both', dotted: true }]（任意。12 本まで。from・to は箱の名前か label。
 *           隣の列の箱か、同じ列の隣の箱、図の下の円柱（store）をつなぐ。逆向きの 2 本〈行きと帰り〉は横の線なら書ける〈上下に分かれる〉。
 *           離れた箱は、場面の edges に via を書いて自分でつなぐ）
 *         store: { id: 'db', label: 'PostgreSQL', sub: 'Supabase', place: 'base', mono: true }（任意。place: 'base'〈既定〉は列の箱の下に
 *           横長の円柱を 1 本〈つながる箱の列の左端〜右端〉置き、つながる箱から真下へ縦の線を下ろす〈列のいちばん下の箱だけ〉。
 *           place: 'column' は col の列〈既定は右の列〉のいちばん下に円柱を足す。shape: 'open' で左右が開いた長方形に〈storeShape に勝つ〉）
 *         storeShape: 'cylinder'（既定。円柱）| 'open'（左右が開いた横長の長方形。元の tech・DFD の形。ふたと底が無いので列の箱と同じ高さ）。
 *           図の保管所（列の store: true と store）の形をまとめて決める（資料に合わせて選ぶ）
 * 高さの目安: 3 段の列と図の下の円柱は既定の高さ 600px に入らない（area をステージいっぱいの 630px に）。3 段の列・束・札のある円柱へ下りる線
 *   （テストの FAN）は、円柱の字が 2 行（sub あり）だと 630px にも入らない（約 633px。線の横の札を 24px〈高さ 32px〉にしてから）。
 *   円柱の字を 1 行にするか、円柱へ下りる線の札を省く（入らないときのエラーの「約 N px」は、図の下の円柱の分も数える）
 * 名前: 箱 <id>（id が無ければ <列>.<行>。例 2.1）・store（store の id を書かなければ）・<id>.note（注記）・head.<列>（列の見出し。列の label を書いたときだけ）／
 *       線 <from>-<to>（id に - があって、線の名前がほかの線・箱の名前と同じになるときはエラー）
 * 線の形: 高さのそろった隣の列へは横にまっすぐ、そろわなければ直角の折れ線（1 つの辺に n 本入る・出るときは、辺の高さの (i+1)/(n+1) に散らす。
 *         縦の区間が重なる折れ線は 14px ずつずらす）。同じ列の隣へと図の下の円柱へは縦。札は横の線は上、縦の線は右、折れ線は最後の横の区間の横
 *         （縦の区間の無い側）、行きと帰りは上の線の札が上・下の線の札が下
 * 決まった動き: reveal＝左の列から: 前の列から入る線（合流する折れ線は一緒に）が伸びて、その列の箱が上から出る（見出しは列の最初の箱と、注記は箱と一緒）。
 *               左へ戻る線はそのあと。図の下の円柱は最後に、つながる線が同時に伸びてから出る
 *               trace＝線の上を札（packet）が流れる。path: ['browser', 'api', 'db'] でその順に（線が逆向きなら終点から始点へ）。
 *                     省くと全部の線を、入る線の無い箱から何本目の線で着くかの順に（札が箱に着いてから、その箱から次の線へ出る）。
 *                     通った線は active（札と一緒に光って伸び、光ったまま残る。逆向きの線は札が着いてから光る）、
 *                     通った箱は done（✓）、最後の箱は active。text・icon で札の字・アイコン（既定はアイコン arrow）
 *                     札が線に収まらない（線が短い）ときはエラーにする（check の「動きの途中」で箱に重なるため）。
 *                     縦の線の横の札（線から 26px）には字の札が重なるので、札のある縦の線を通る trace はアイコンだけにする
 */
(function (global) {
  'use strict';
  const SIZE = { node: 28, head: 24, sub: 24, note: 24 };     // 字の大きさ px（sub は engine の既定。見出しは控えめに 24px）
  const LATIN = 0.12;                                         // 英数字は見積もり（半角 0.5 字）より広い。1 字ごとに字の大きさのこの割合を幅に足す
  const COL_W = { min: 240, max: 420 };                       // 列の幅の下限と、余りを箱に分けるときの上限 px
  const GAP_X = { min: 120, max: 360 };                       // 列と列のあいだ（線・札・packet を通す）
  const BOX_H = { min: 104, rowExtra: 60 };                   // 箱の高さの下限・行のあいだの広げ過ぎの上限
  const CYL_EXTRA = 40;                                       // 列の中の円柱は、ふたと底の分だけ箱より高くする
  const HEAD = { h: 34, gap: 24, weight: 600 };               // 列の見出しの行の高さと、箱までのあいだ・字の太さ（箱の名前より控えめ）
  const NOTE = { gap: 12, h: 30, weight: 600 };               // 箱の下の注記: 箱（厚みを含む）とのあいだ・行の高さ・字の太さ
  const LANE = 14;                                            // 縦の区間が重なる折れ線を、横にずらす量 px
  const PAIR = { bare: 14, label: 24 };                       // 行きと帰りの 2 本を、真ん中から上下にずらす量（札があれば札の分広く）
  const STAGGER = 0.15;                                       // reveal で同じ列の箱を出す間隔（秒）
  const PACKET_DUR = 0.9;                                     // trace の札が 1 本の線を進む秒
  const MAX = { columns: 4, nodes: 4, edges: 12 };
  const ARROWS = ['end', 'none', 'both'];
  const PLACES = ['base', 'column'];
  const STORE_SHAPES = ['cylinder', 'open'];                  // 保管所の形（円柱・左右が開いた長方形。2026-12-09 user「可変にして資料によるやろ」）
  const KEYS = {
    column: ['label', 'nodes'], node: ['id', 'label', 'sub', 'icon', 'store', 'stack', 'note', 'mono', 'shape'],
    edge: ['from', 'to', 'label', 'arrow', 'dotted'], store: ['id', 'label', 'sub', 'icon', 'col', 'place', 'mono', 'shape'],
  };
  const ID = /^[^\s.+]+$/;                                    // 箱の id（点は <列>.<行> の名前に使うので含めない）
  // 線の横の札（engine/lib.js の SIDE_LABEL: 字 24px・縁取りの分 8px・高さ 32px・線から 26px）と、束のずれ（engine/nodes.js の STACK: 14px × 2 枚）
  const SIDE = global.EP.lib.SIDE_LABEL;
  const STACK_OFF = global.EP.nodes.STACK.step * global.EP.nodes.STACK.count;
  // trace の札（.pkt: 字 24px・余白と縁 36px・アイコン 32px・高さ 44px）。check は動きの 1/3・2/3 を撮る（inOut の進みは線の端から 14.8%）。
  // 線の端は箱から 10px（end）、矢印の分 14px 短い
  const PACKET = { at: 0.148, h: 44, icon: 44, size: 24, pad: 36, iconW: 32, end: 10, arrow: 14, margin: 4 };
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  // 円柱の保管所（ふたと底の分だけ高い）。開いた長方形の保管所は列の箱と同じ高さに並べる
  const isCyl = n => n.store && n.shape === 'cylinder';
  const sum = a => a.reduce((x, y) => x + y, 0);

  // ---------------------------------------------------------------- データの検証
  function unknown(obj, keys, where, ctx) {
    Object.keys(obj).forEach(k => { if (!keys.includes(k)) ctx.fail(`${where} の知らない項目「${k}」（${keys.join('・')}）`); });
  }
  // 保管所の形: 箱の shape → 図の storeShape（figShape）。shape は保管所（store: true）の箱だけに書ける
  function readShape(v, where, figShape, ctx) {
    if (v == null) return figShape;
    if (!STORE_SHAPES.includes(v)) ctx.fail(`${where} は ${STORE_SHAPES.join('・')}（「${v}」。cylinder は円柱、open は左右が開いた長方形）`);
    return v;
  }
  function readNode(v, where, pos, seen, ctx, figShape) {
    const o = typeof v === 'string' ? { label: v } : v;
    if (!isObj(o) || typeof o.label !== 'string' || !o.label) ctx.fail(`${where} に label（箱の字）が要る（文字か { label, sub, icon, store }）`);
    unknown(o, KEYS.node, where, ctx);
    if (o.id != null && (typeof o.id !== 'string' || !ID.test(o.id))) ctx.fail(`${where}.id「${o.id}」は点・空白・+ を含まない文字`);
    ['sub', 'note'].forEach(k => { if (o[k] != null && (typeof o[k] !== 'string' || (k === 'note' && !o[k]))) ctx.fail(`${where}.${k}（箱の${k === 'sub' ? '小さい字' : '下の注記'}）は文字（「${o[k]}」）`); });
    if (o.shape != null && o.store !== true) ctx.fail(`${where}.shape は保管所（store: true）の箱だけに書ける（「${o.shape}」）`);
    const name = o.id || `${pos.col + 1}.${pos.row + 1}`;
    if (seen.has(name)) ctx.fail(`id「${name}」が重なる（箱の名前は図の中で 1 つずつ）`);
    seen.add(name);
    const shape = o.store === true ? readShape(o.shape, `${where}.shape`, figShape, ctx) : null;
    return { name, ...pos, label: o.label, sub: o.sub, icon: o.icon, store: o.store === true, shape, stack: o.stack === true, note: o.note || null, mono: o.mono === true };
  }
  function readColumn(c, col, seen, ctx, figShape) {
    const where = `columns[${col}]`;
    if (!isObj(c)) ctx.fail(`${where} は { label, nodes: [...] } と書く`);
    unknown(c, KEYS.column, where, ctx);
    if (c.label != null && typeof c.label !== 'string') ctx.fail(`${where}.label（列の見出し）は文字`);
    if (!Array.isArray(c.nodes) || !c.nodes.length) ctx.fail(`${where}.nodes（箱の配列。1〜${MAX.nodes} 個）が要る`);
    ctx.limit(`${where}.nodes`, c.nodes, MAX.nodes);
    return { label: c.label, nodes: c.nodes.map((v, row) => readNode(v, `${where}.nodes[${row}]`, { col, row }, seen, ctx, figShape)) };
  }
  // store: place 'base'（既定）は図の下の横長の円柱（列に入れない）。place 'column' は指した列のいちばん下に円柱を足す（列は新しく作る）
  function readStore(s, columns, seen, ctx, figShape) {
    if (!isObj(s) || typeof s.label !== 'string' || !s.label) ctx.fail('store は { id, label, sub, place }（label は円柱の字）');
    unknown(s, KEYS.store, 'store', ctx);
    if (s.sub != null && typeof s.sub !== 'string') ctx.fail(`store.sub（円柱の小さい字）は文字（「${s.sub}」）`);
    if (s.id != null && (typeof s.id !== 'string' || !ID.test(s.id))) ctx.fail(`store.id「${s.id}」は点・空白・+ を含まない文字`);
    const place = s.place == null ? 'base' : s.place;
    if (!PLACES.includes(place)) ctx.fail(`store.place は ${PLACES.join('・')}（「${s.place}」。base は図の下の横長の円柱、column は列のいちばん下）`);
    const name = s.id || 'store';
    if (seen.has(name)) ctx.fail(`id「${name}」が重なる（store の名前〈id。既定は store〉と箱の id が同じ）`);
    seen.add(name);
    const node = { name, label: s.label, sub: s.sub, icon: s.icon, store: true, shape: readShape(s.shape, 'store.shape', figShape, ctx), stack: false, note: null, mono: s.mono === true };
    if (place === 'base') { if (s.col != null) ctx.fail('store.col は place: \'column\' のときだけ（base は、つながる箱の列の下に置く）'); return { columns, base: { ...node, base: true, col: columns.length, row: 0 } }; }
    const col = s.col == null ? columns.length : s.col;
    if (!Number.isInteger(col) || col < 1 || col > columns.length) ctx.fail(`store.col は列の番号（1〜${columns.length}。「${s.col}」）`);
    const target = columns[col - 1];
    if (target.nodes.length >= MAX.nodes) ctx.fail(`store を足すと columns[${col - 1}].nodes が ${MAX.nodes} 個を超える`);
    const added = { ...node, col: col - 1, row: target.nodes.length };
    return { columns: columns.map((c, i) => (i === col - 1 ? { ...c, nodes: c.nodes.concat([added]) } : c)), base: null };
  }
  // 箱を名前か label で探す（名前が先。label は改行を除いても比べる）
  function findNode(nodes, v, where, ctx) {
    const s = typeof v === 'string' ? ctx.local(v) : v;
    if (typeof s !== 'string' || !s) ctx.fail(`${where} は箱の名前か label（「${v}」）`);
    const byName = nodes.find(n => n.name === s);
    if (byName) return byName;
    const flat = x => String(x).replace(/\n/g, '');
    const hits = nodes.filter(n => flat(n.label) === flat(s));
    if (hits.length > 1) ctx.fail(`${where}: label「${s}」の箱が ${hits.length} 個ある（id で書く）`);
    if (!hits.length) ctx.fail(`${where}: 「${s}」という箱は無い（${nodes.map(n => n.name).join('・')}）`);
    return hits[0];
  }
  // 線の種類: h（隣の列）・v（同じ列の隣）・base（図の下の円柱と、列のいちばん下の箱）
  function kindOf(a, b, d, where, ctx) {
    if (a.base || b.base) {
      const box = a.base ? b : a, col = d.columns[box.col], below = col.nodes[box.row + 1];
      if (below) ctx.fail(`${where}: ${box.name} の下に ${below.name} があるので、図の下の円柱（${(a.base ? a : b).name}）へ縦の線を下ろせない（列のいちばん下の箱からつなぐか、store を place: 'column' にする）`);
      return 'base';
    }
    const kind = Math.abs(a.col - b.col) === 1 ? 'h' : a.col === b.col && Math.abs(a.row - b.row) === 1 ? 'v' : null;
    if (!kind) ctx.fail(`${where}: ${a.name} と ${b.name} は隣の列でも、同じ列の隣でもない（線は隣の列か、同じ列の隣の箱へ。離れた箱は場面の edges に via を書いてつなぐ）`);
    return kind;
  }
  function readEdge(e, i, d, seen, ctx) {
    const where = `edges[${i}]`;
    if (!isObj(e)) ctx.fail(`${where} は { from, to, label } と書く`);
    unknown(e, KEYS.edge, where, ctx);
    const a = findNode(d.nodes, e.from, `${where}.from`, ctx), b = findNode(d.nodes, e.to, `${where}.to`, ctx);
    const kind = kindOf(a, b, d, where, ctx);
    if (e.arrow != null && !ARROWS.includes(e.arrow)) ctx.fail(`${where}.arrow は ${ARROWS.join('・')}（「${e.arrow}」）`);
    if (e.label != null && typeof e.label !== 'string') ctx.fail(`${where}.label（線の札）は文字`);
    // 重なりは箱の組で見る（名前の - で別の組が同じ線の名前になるのは、read の owner で見る）。逆向きの 2 本は、横の線で arrow: 'both' を使わないときだけ
    const back = seen.get(`${b.name}\n${a.name}`);
    if (seen.has(`${a.name}\n${b.name}`) || (back && (kind !== 'h' || back.arrow === 'both' || e.arrow === 'both'))) {
      ctx.fail(`${where}: ${a.name} と ${b.name} のあいだの線が重なる（行きと帰りの 2 本は横の線で、どちらも arrow: 'both' にしないときだけ。縦の線は arrow: 'both' の 1 本にする）`);
    }
    const x = { id: `${a.name}-${b.name}`, a, b, kind, label: e.label || null, arrow: e.arrow, dotted: e.dotted === true };
    seen.set(`${a.name}\n${b.name}`, x);
    return x;
  }
  function read(fig, ctx) {
    if (!Array.isArray(fig.columns) || !fig.columns.length) ctx.fail(`columns（列の配列。2〜${MAX.columns} 個）が要る`);
    ctx.limit('columns', fig.columns, MAX.columns);
    if (fig.columns.length < 2) ctx.fail(`columns は 2〜${MAX.columns} 個（${fig.columns.length} 個ある。1 列なら tree や自由な箱で描く）`);
    const seen = new Set(), figShape = readShape(fig.storeShape, 'storeShape（保管所の形）', 'cylinder', ctx);
    const cols = fig.columns.map((c, i) => readColumn(c, i, seen, ctx, figShape));
    const S = fig.store != null ? readStore(fig.store, cols, seen, ctx, figShape) : { columns: cols, base: null };
    const d = { columns: S.columns, base: S.base, nodes: S.columns.flatMap(c => c.nodes).concat(S.base ? [S.base] : []) };
    if (fig.edges != null && !Array.isArray(fig.edges)) ctx.fail('edges は線の配列（[{ from, to, label }]）');
    const list = fig.edges || [];
    if (list.length > MAX.edges) ctx.fail(`edges は ${MAX.edges} 本まで（${list.length} 本ある）`);
    const seenEdge = new Map(), owner = new Map(d.nodes.map(n => [n.name, `箱 ${n.name}`]));
    d.edges = list.map((e, i) => {
      const x = readEdge(e, i, d, seenEdge, ctx);
      // 線の名前（<from>-<to>）が、ほかの線・箱の名前と同じにならないか（a→b-c と a-b→c は同じ「a-b-c」）
      if (owner.has(x.id)) ctx.fail(`edges[${i}]: ${x.a.name} から ${x.b.name} への線の名前「${x.id}」が、${owner.get(x.id)}の名前と同じになる（線の名前は <from>-<to>。箱の id に - を使わない）`);
      owner.set(x.id, `${x.a.name} から ${x.b.name} への線`);
      return x;
    });
    return d;
  }

  // ---------------------------------------------------------------- 大きさの見積もり（札と packet）
  const latin = (s, size) => (String(s || '').match(/[\x21-\x7e]/g) || []).length * LATIN * size;
  // 横の札の幅（等幅の札は英字を 0.6 字で数える。英字の分を足して少し広めに見る）
  const sideW = (s, mono, ctx) => (s ? Math.ceil((mono ? global.EP.lib.monoUnits(s) : ctx.units(s)) * SIDE.size + SIDE.pad + latin(s, SIDE.size)) : 0);
  const edgeW = (e, ctx) => sideW(e.label, e.a.mono, ctx);
  const packetW = (tok, ctx) => (tok.text ? ctx.units(tok.text) * PACKET.size + PACKET.pad + (tok.icon ? PACKET.iconW : 0) : PACKET.icon);
  // まっすぐな線（矢印の分を引いた長さ）に要る下限: 動きの 1/3・2/3 で packet が端の箱から離れる（横の札は線から 26px なので packet は重ならない）
  const lineNeed = half => Math.ceil((half + PACKET.margin - PACKET.end) / PACKET.at);
  // 線の端で短くなる分: 両端の箱から 10px ずつ・矢印の三角の分 14px ずつ（arrow: 'both' は 2 つ・'none' は 0）
  const ends = e => 2 * PACKET.end + (e && e.arrow === 'both' ? 2 : e && e.arrow === 'none' ? 0 : 1) * PACKET.arrow;
  // 札が線の両側の箱（厚みを含む）から 8px 空く、線の向きの長さ（札は矢印の分 7px 出る側の箱へ寄る）
  const labelRoom = (size, ctx) => size + 2 * (ctx.depth + ctx.margin.badge + PACKET.arrow / 2) + 2;
  // あいだを goals まで広げる（budget が足りなければ、足りない分の割合で分ける）。新しいあいだと、残りの幅を返す
  function widen(gaps, goals, budget) {
    const lack = gaps.map((g, i) => Math.max(0, goals[i] - g)), total = sum(lack);
    const k = total > 0 ? Math.min(1, budget / total) : 0;
    const out = gaps.map((g, i) => Math.floor(g + lack[i] * k));
    return { gaps: out, left: budget - (sum(out) - sum(gaps)) };
  }

  // ---------------------------------------------------------------- 並べ方（縦）
  const spec = n => ({ label: n.label, sub: n.sub, icon: n.icon, size: SIZE.node, ...(n.mono ? { font: 'mono' } : {}),
    ...(n.store ? { shape: n.shape } : n.icon ? { layout: 'row' } : {}) });
  // 保管所の高さ。円柱は、ふたの大きさが高さで変わる（高さの 12%）ので、見積もりを 3 回くり返して詰める（上から近づくので、どの回でも字は入る）。
  // 開いた長方形は高さで字の場所が変わらないので、くり返しても同じ値
  function cylNeed(n, ctx) {
    let h = ctx.need(spec(n)).h;
    for (let i = 0; i < 3; i++) h = ctx.need({ ...spec(n), h }).h;
    return h;
  }
  // 箱の下に足す分: 束のずれ（手前の箱を行にそろえ、後ろの 2 枚は下へはみ出す）・注記（箱の厚みの下 12px に字の行）
  const footOf = n => (n.stack ? STACK_OFF : 0) + (n.note ? NOTE.gap + NOTE.h : 0);
  // 図の下の円柱の高さと、列の箱とのあいだ（must＝縦の線と札が通る。want＝アイコンの packet も箱に重ならない）
  function baseRoom(d, ctx) {
    if (!d.base) return null;
    const h = Math.max(BOX_H.min, cylNeed(d.base, ctx)), lines = d.edges.filter(e => e.kind === 'base');
    const must = ctx.depth + Math.max(ctx.gap, lines.some(e => e.label) ? labelRoom(SIDE.h, ctx) - 2 * ctx.depth : 0);
    return { h, must, want: Math.max(must, ctx.depth + lineNeed(PACKET.h / 2) + Math.max(0, ...lines.map(ends))) };
  }
  // 行: 箱の数が同じ列は同じ高さにそろう（いちばん高い箱 H で間隔を決め、箱は自分の高さで真ん中にそろえる）。いちばん下の箱の足（束・注記）は
  // どの列も同じだけ空けるので、箱の数が同じ列・1 つだけの列と 3 つの列の真ん中もそろう（線がまっすぐになる）。
  // 行のあいだは、must＝箱の余白（足・縦の線の札の分）。縦の線のある列は、入るなら want＝アイコンの packet が端の箱に重ならない長さ
  // 入らないときの「約 N px 要る」は、bottom の下に空けた分（図の下の円柱と、円柱へ下りる線の分）も足す（area の高さより小さい数を出さない）
  function rows(d, ctx, top, bottom) {
    const plain = d.nodes.filter(n => !n.base && !isCyl(n)), cyl = d.nodes.filter(n => !n.base && isCyl(n));
    const hb = Math.max(BOX_H.min, ...plain.map(n => ctx.need({ ...spec(n) }).h));
    const hc = cyl.length ? Math.max(hb + CYL_EXTRA, ...cyl.map(n => cylNeed(n, ctx))) : 0;
    const H = Math.max(hb, hc), last = Math.max(0, ...d.columns.map(c => footOf(c.nodes[c.nodes.length - 1])));
    const usable = bottom - top - last, below = ctx.area.y + ctx.area.h - ctx.depth - bottom;
    const vLabel = d.edges.some(e => e.kind === 'v' && e.label) ? labelRoom(SIDE.h, ctx) : 0;
    const need = c => H + Math.max(0, ...c.nodes.slice(0, -1).map(footOf)) + Math.max(ctx.gap, vLabel);
    d.columns.forEach(c => {
      const k = c.nodes.length;
      if (H > usable || (k > 1 && (usable - H) / (k - 1) < need(c))) ctx.fail(`置き場所に入らない（高さ。列の箱 ${k} 個${below ? 'と図の下の円柱' : ''}に約 ${Math.ceil(H + (k - 1) * need(c) + last + below + ctx.depth + top - ctx.area.y)}px 要る / area の高さ ${ctx.area.h}px）`);
    });
    const vNeed = ci => Math.max(0, ...d.edges.filter(e => e.kind === 'v' && e.a.col === ci).map(e => lineNeed(PACKET.h / 2) + ends(e)));
    const centers = d.columns.map((c, ci) => {
      const k = c.nodes.length, room = k > 1 ? (usable - H) / (k - 1) : 0, want = Math.max(need(c), H + Math.max(ctx.gap, vNeed(ci)));
      const pitch = k > 1 ? Math.min(room, (room >= want ? want : need(c)) + BOX_H.rowExtra) : 0;
      const c0 = top + (usable - H - pitch * (k - 1)) / 2 + H / 2;
      return c.nodes.map((_, i) => c0 + pitch * i);
    });
    return { hb, hc, centers };
  }
  // 箱の場所（x は列が決まってから）。束は手前の箱を行にそろえ、後ろの 2 枚の分だけ右下へ広い。face は手前の箱（線をつなぐ辺）
  function boxY(n, R) {
    const h = isCyl(n) ? R.hc : R.hb, cy = R.centers[n.col][n.row];
    return { y: Math.round(cy - h / 2), h: h + (n.stack ? STACK_OFF : 0), face: { y: Math.round(cy - h / 2), h } };
  }

  // ---------------------------------------------------------------- 線の形（横と縦だけ）
  // 横の線の両端の高さ: 1 つの辺に n 本つくときは、辺の高さの (i+1)/(n+1) に散らす（相手の高さの順。行きと帰りの 2 本だけなら真ん中から上下に）。
  // 相手の辺に 1 本しかなく、散らした高さが相手の箱の辺の中なら、相手もその高さにそろえて横にまっすぐ引く
  function endYs(d, R) {
    const h = d.edges.filter(e => e.kind === 'h'), Y = new Map(), sides = new Map();
    const key = (n, e) => `${n.name}\n${(e.a === n ? e.b : e.a).col > n.col ? 'r' : 'l'}`;
    h.forEach(e => [e.a, e.b].forEach(n => { const k = key(n, e); sides.set(k, (sides.get(k) || []).concat([e])); }));
    const face = n => boxY(n, R).face, mid = n => face(n).y + face(n).h / 2;
    sides.forEach((list, k) => {
      const n = list[0].a.name === k.split('\n')[0] ? list[0].a : list[0].b, f = face(n);
      const pair = list.length === 2 && list[0].a === list[1].b && list[0].b === list[1].a;
      const right = e => (e.b.col > e.a.col ? 0 : 1); // 右へ向かう線（行き）を上に
      const other = e => (e.a === n ? e.b : e.a);
      const order = list.slice().sort((p, q) => mid(other(p)) - mid(other(q)) || right(p) - right(q));
      order.forEach((e, i) => {
        const off = pair ? (i === 0 ? -1 : 1) * (list.some(x => x.label) ? PAIR.label : PAIR.bare) : null;
        Y.set(`${e.id}\n${n.name}`, pair ? mid(n) + off : list.length > 1 ? f.y + f.h * (i + 1) / (list.length + 1) : mid(n));
      });
    });
    // 相手の辺に 1 本しか無ければ、散らした高さにそろえる（相手の箱の辺の中で、角から 16px 内側なら）
    h.forEach(e => [[e.a, e.b], [e.b, e.a]].forEach(([n, o]) => {
      if (sides.get(key(n, e)).length < 2 || sides.get(key(o, e)).length !== 1) return;
      const y = Y.get(`${e.id}\n${n.name}`), f = face(o);
      if (y > f.y + 16 && y < f.y + f.h - 16) Y.set(`${e.id}\n${o.name}`, y);
    }));
    return Y;
  }
  // 列のあいだ g の折れ線の縦の区間を、重ならないよう段に分ける（14px ずつ。段の真ん中を列のあいだの真ん中に）
  function lanesOf(d, Y) {
    const lane = new Map(), count = new Map();
    d.columns.slice(1).forEach((_, g) => {
      const list = d.edges.filter(e => e.kind === 'h' && Math.min(e.a.col, e.b.col) === g).map(e => {
        const ya = Y.get(`${e.id}\n${e.a.name}`), yb = Y.get(`${e.id}\n${e.b.name}`);
        return { e, lo: Math.min(ya, yb), hi: Math.max(ya, yb), bent: Math.abs(ya - yb) >= 1 };
      }).filter(x => x.bent).sort((p, q) => p.lo - q.lo);
      const lanes = [];
      list.forEach(x => {
        let k = 0;
        while (lanes[k] && lanes[k].some(y => x.lo < y.hi + 8 && y.lo < x.hi + 8)) k += 1;
        lanes[k] = (lanes[k] || []).concat([x]);
        lane.set(x.e.id, k);
      });
      count.set(g, lanes.length);
    });
    return { lane, count };
  }

  // ---------------------------------------------------------------- 並べ方（横）
  // 箱に要る幅: 字の見積もり＋英数字の分（API・Supabase・pg_cron のような英字が多い）。注記も列の幅に収める
  const boxW = (n, ctx) => Math.ceil(Math.max(ctx.need(spec(n)).w + Math.max(latin(n.label, SIZE.node), latin(n.sub, SIZE.sub)) + (n.stack ? STACK_OFF : 0),
    n.note ? ctx.units(n.note) * SIZE.note + latin(n.note, SIZE.note) : 0));
  // 列のあいだ g: must＝まっすぐな線の札が両側の箱から 8px・折れ線の札が最後の横の区間（列のあいだの半分）に収まる・縦の区間の段が並ぶ。
  // want＝アイコンの packet が端の箱に重ならない（まっすぐな線）
  function gapNeed(g, d, Y, Ln, ctx) {
    const list = d.edges.filter(e => e.kind === 'h' && Math.min(e.a.col, e.b.col) === g), K = Ln.count.get(g) || 0;
    const lanes = K ? (K - 1) * LANE + 2 * (ctx.depth + 16) : 0;
    const need = list.map(e => {
      const w = edgeW(e, ctx), bent = Ln.lane.has(e.id);
      if (!w) return { must: 0, want: bent ? 0 : lineNeed(PACKET.icon / 2) + ends(e) };
      const must = bent ? 2 * (w + 2 * ctx.margin.badge + PACKET.end + PACKET.arrow) + (K - 1) * LANE + ctx.depth : labelRoom(w, ctx);
      return { must, want: bent ? must : lineNeed(PACKET.icon / 2) + ends(e) };
    });
    const must = Math.max(GAP_X.min, lanes, ...need.map(x => x.must));
    return { must, want: Math.max(must, ...need.map(x => x.want)) };
  }
  // 列の幅は字から（下限あり）。列のあいだは札（must）→ packet（want）→ 上限の順に広げ、余りは箱（上限まで）に分け、残りは左右に空けて真ん中へ
  function columns(d, Y, Ln, ctx) {
    const A = ctx.area, n = d.columns.length;
    const w0 = d.columns.map(c => Math.max(COL_W.min, ...c.nodes.map(x => boxW(x, ctx))));
    const need = w0.slice(1).map((_, g) => gapNeed(g, d, Y, Ln, ctx));
    const must = need.map(g => g.must), free = A.w - ctx.depth - sum(w0) - sum(must);
    if (free < 0) ctx.fail(`置き場所に入らない（幅。字と線の札から見積もって約 ${Math.ceil(sum(w0) + sum(must) + ctx.depth)}px 要る / area の幅 ${A.w}px）`);
    const s1 = widen(must, need.map(g => g.want), free);
    const s2 = widen(s1.gaps, s1.gaps.map(g => Math.max(g, GAP_X.max)), s1.left);
    const w = w0.map(x => Math.floor(Math.min(Math.max(x, COL_W.max), x + s2.left / n)));
    const gaps = s2.gaps, x0 = A.x + Math.floor((A.w - ctx.depth - sum(w) - sum(gaps)) / 2);
    return { w, gaps, x: w.map((_, i) => x0 + sum(w.slice(0, i)) + sum(gaps.slice(0, i))) };
  }

  // ---------------------------------------------------------------- 箱と線
  function heads(d, ctx, C) {
    if (!d.columns.some(c => c.label)) return [];
    return d.columns.flatMap((c, i) => {
      if (!c.label) return [];
      if (ctx.units(c.label) * SIZE.head + latin(c.label, SIZE.head) > C.w[i]) ctx.fail(`columns[${i}].label「${c.label}」が列の幅 ${C.w[i]}px に入らない`);
      return [{ id: `head.${i + 1}`, kind: 'text', x: C.x[i], y: ctx.area.y, w: C.w[i], h: HEAD.h, label: c.label, size: SIZE.head, weight: HEAD.weight, align: 'left' }];
    });
  }
  // 図の下の円柱: つながる箱の列の左端〜右端（つながる箱が無ければ全部の列）。area の下の端（厚みを含む）にそろえる
  function baseBox(d, C, B, ctx) {
    const cols = d.edges.filter(e => e.kind === 'base').map(e => (e.a.base ? e.b : e.a).col);
    const lo = cols.length ? Math.min(...cols) : 0, hi = cols.length ? Math.max(...cols) : d.columns.length - 1;
    const A = ctx.area, n = d.base;
    return { id: n.name, kind: 'box', x: C.x[lo], y: A.y + A.h - ctx.depth - B.h, w: C.x[hi] + C.w[hi] - C.x[lo], h: B.h, label: n.label, sub: n.sub, size: SIZE.node,
      shape: n.shape, ...(n.icon ? { icon: n.icon } : {}), ...(n.mono ? { font: 'mono' } : {}) };
  }
  function nodeOut(n, C, R) {
    const b = boxY(n, R);
    return { id: n.name, kind: 'box', x: C.x[n.col], y: b.y, w: C.w[n.col], h: b.h, label: n.label, sub: n.sub, size: SIZE.node,
      ...(n.icon ? { icon: n.icon } : {}), ...(n.store ? { shape: n.shape } : n.icon ? { layout: 'row' } : {}),
      ...(n.stack ? { stack: true } : {}), ...(n.mono ? { font: 'mono' } : {}) };
  }
  function noteOut(n, box, ctx) {
    const w = Math.ceil(ctx.units(n.note) * SIZE.note + latin(n.note, SIZE.note));
    return { id: `${n.name}.note`, kind: 'text', x: box.x, y: box.y + box.h + ctx.depth + NOTE.gap, w, h: NOTE.h, label: n.note, size: SIZE.note,
      weight: NOTE.weight, align: 'left', tone: 'muted' };
  }
  // 横の線: 両端の高さ（endYs）がそろえば横にまっすぐ、そろわなければ列のあいだの真ん中（段の分ずらす）で直角に折れる。
  // X は { d, C, R, Y, Ln }。札はまっすぐなら straightLabel、折れ線は bentLabel
  function hEdge(e, base, X) {
    const { C, R, Y, Ln } = X, right = e.b.col > e.a.col, ya = Y.get(`${e.id}\n${e.a.name}`), yb = Y.get(`${e.id}\n${e.b.name}`);
    // 辺の真ん中（engine は箱の外の四角の真ん中を辺の真ん中にする。束は後ろの 2 枚の分だけ下へずれる）からのずれ
    const shift = (n, y) => { const b = boxY(n, R); return Math.round(y - (b.y + b.h / 2)); };
    const sides = { fromSide: right ? 'r' : 'l', toSide: right ? 'l' : 'r', fromShift: shift(e.a, ya), toShift: shift(e.b, yb) };
    if (!Ln.lane.has(e.id)) return { ...base, ...sides, ...(e.label ? { labelPos: straightLabel(e, X, ya) } : {}) };
    const g = Math.min(e.a.col, e.b.col), K = Ln.count.get(g), xm = Math.round(C.x[g] + C.w[g] + C.gaps[g] / 2 + (Ln.lane.get(e.id) - (K - 1) / 2) * LANE);
    return { ...base, ...sides, via: [[xm, Math.round(ya)], [xm, Math.round(yb)]], ...(e.label ? bentLabel(e, X, ya, yb) : {}) };
  }
  // 箱 n の、線 e と同じ側の辺につく横の線
  const sideMates = (n, e, d) => {
    const right = x => (x.a === n ? x.b : x.a).col > n.col;
    return d.edges.filter(x => x.kind === 'h' && (x.a === n || x.b === n) && right(x) === right(e));
  };
  // まっすぐな横の線の札: 上。行きと帰りの下の線と、散らした辺のいちばん下の線は下（散らした線どうしは 26px より近く、上の札が隣の線にかかる）
  function straightLabel(e, X, ya) {
    const { d, R, Y } = X;
    if (d.edges.some(x => x.a === e.b && x.b === e.a)) return ya > R.centers[e.a.col][e.a.row] + 1 ? 'below' : 'above';
    const lowest = n => {
      const mates = sideMates(n, e, d), mine = Y.get(`${e.id}\n${n.name}`);
      return mates.length > 1 && mates.every(x => Y.get(`${x.id}\n${n.name}`) <= mine + 0.5);
    };
    return lowest(e.a) || lowest(e.b) ? 'below' : 'above';
  }
  // 折れ線の札: 最後の横の区間に、縦の区間の無い側（入る辺にほかの線が無いとき）。入る辺に線が並ぶなら、出る辺が 1 本の最初の横の区間に。
  // 両方の辺に線が並ぶなら（散らした線どうしは 26px より近く、横の札が隣の線にかかる）、縦の区間の右
  function bentLabel(e, X, ya, yb) {
    const down = yb > ya, alone = n => sideMates(n, e, X.d).length === 1;
    if (alone(e.b)) return { labelSeg: -1, labelPos: down ? 'below' : 'above' };
    if (alone(e.a)) return { labelSeg: 0, labelPos: down ? 'above' : 'below' };
    return { labelSeg: 1, labelPos: 'right' };
  }
  // 縦の線（同じ列の隣・図の下の円柱）: 箱の真ん中（束は手前の箱の真ん中）。円柱の側も同じ x にそろえる。札は右
  function vEdge(e, base, C) {
    const down = e.kind === 'base' ? e.b.base : e.b.row > e.a.row, box = e.a.base ? e.b : e.a;
    const x = C.x[box.col] + (C.w[box.col] - (box.stack ? STACK_OFF : 0)) / 2;
    const shift = n => Math.round(x - (n.base ? C.baseX + C.baseW / 2 : C.x[n.col] + C.w[n.col] / 2));
    return { ...base, fromSide: down ? 'b' : 't', toSide: down ? 't' : 'b', fromShift: shift(e.a), toShift: shift(e.b), ...(e.label ? { labelPos: 'right' } : {}) };
  }
  function edgeOut(e, X) {
    const base = { id: e.id, from: e.a.name, to: e.b.name, ...(e.label ? { label: e.label } : {}), ...(e.arrow ? { arrow: e.arrow } : {}),
      ...(e.dotted ? { dotted: true } : {}), ...(e.a.mono && e.label ? { font: 'mono' } : {}) };
    return e.kind === 'h' ? hEdge(e, base, X) : vEdge(e, base, X.C);
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx), A = ctx.area, B = baseRoom(d, ctx);
    const top = A.y + (d.columns.some(c => c.label) ? HEAD.h + HEAD.gap : 0);
    const floor = A.y + A.h - ctx.depth, room = B ? floor - top - B.h : 0;
    // 円柱との間は、入るなら want（packet が通る）。入らなければ must で並べ、縦の線の trace はそのときにエラーにする
    const R = rows(d, ctx, top, B ? floor - B.h - (room - B.want >= minRows(d, ctx) ? B.want : B.must) : floor);
    const Y = endYs(d, R), Ln = lanesOf(d, Y), C = columns(d, Y, Ln, ctx);
    const boxes = d.columns.flatMap(c => c.nodes).map(n => nodeOut(n, C, R));
    const notes = d.columns.flatMap(c => c.nodes).filter(n => n.note).map(n => noteOut(n, boxes.find(b => b.id === n.name), ctx));
    const bb = d.base ? baseBox(d, C, B, ctx) : null;
    const nodes = heads(d, ctx, C).concat(boxes, notes, bb ? [bb] : []);
    const Cb = bb ? { ...C, baseX: bb.x, baseW: bb.w } : C;
    return { nodes, edges: d.edges.map(e => edgeOut(e, { d, C: Cb, R, Y, Ln })) };
  }
  // 列の箱が入るのに要る高さの下限（円柱とのあいだを want にできるかの見積もり）
  function minRows(d, ctx) {
    const H = Math.max(BOX_H.min, ...d.nodes.filter(n => !n.base && !isCyl(n)).map(n => ctx.need(spec(n)).h));
    const last = Math.max(0, ...d.columns.map(c => footOf(c.nodes[c.nodes.length - 1])));
    return Math.max(...d.columns.map(c => H + (c.nodes.length - 1) * (H + ctx.gap + Math.max(0, ...c.nodes.slice(0, -1).map(footOf))))) + last;
  }

  // ---------------------------------------------------------------- 決まった動き
  // 左の列から: 前の列から入る線が伸びる → その列の箱（と注記）が上から出る → 列の中の線が伸びる。左へ戻る線はそのあと。図の下の円柱は最後
  function reveal(fig, parts, opt, ctx) {
    const d = read(fig, ctx), shown = new Set(), beats = [];
    const has = id => parts.nodes.some(n => n.id === id);
    d.columns.forEach((c, ci) => {
      const into = d.edges.filter(e => e.kind === 'h' && e.b.col === ci && shown.has(e.a.name));
      const t0 = into.length ? 0.3 : 0, popEnd = t0 + c.nodes.length * STAGGER;
      const inside = d.edges.filter(e => e.kind === 'v' && e.a.col === ci);
      beats.push({
        items: into.map(e => ({ do: 'grow', on: e.id, dur: 0.5 }))
          .concat(c.nodes.flatMap((n, r) => [{ do: 'pop', on: n.name, at: t0 + r * STAGGER }].concat(n.note ? [{ do: 'pop', on: `${n.name}.note`, at: t0 + r * STAGGER }] : [])))
          .concat(has(`head.${ci + 1}`) ? [{ do: 'pop', on: `head.${ci + 1}`, at: t0 }] : [])
          .concat(inside.map(e => ({ do: 'grow', on: e.id, dur: 0.4, at: popEnd + 0.2 }))),
        gap: popEnd + (inside.length ? 0.6 : 0.2),
      });
      c.nodes.forEach(n => shown.add(n.name));
    });
    const back = d.edges.filter(e => e.kind === 'h' && e.b.col < e.a.col);
    if (back.length) beats.push({ items: back.map(e => ({ do: 'grow', on: e.id, dur: 0.5 })), gap: 0.6 });
    // 図の下の円柱: つながる線（点線も）が同時に伸びて、0.35 秒で円柱が出る
    if (d.base) beats.push({ items: d.edges.filter(e => e.kind === 'base').map(e => ({ do: 'grow', on: e.id, dur: 0.5 })).concat([{ do: 'pop', on: d.base.name, at: 0.35 }]) });
    return beats;
  }
  // path の線を順に（線が逆向きなら reverse）。同じ箱を 2 回通る path はエラー（状態の切り替えは 1 つの名前に 1 回まで）
  function pathLegs(d, path, ctx) {
    if (!Array.isArray(path) || path.length < 2) ctx.fail(`trace の path は箱の名前の配列（2 個以上。「${JSON.stringify(path)}」）`);
    const names = path.map(v => findNode(d.nodes, v, 'trace の path', ctx).name);
    names.forEach((n, i) => { if (names.indexOf(n) !== i) ctx.fail(`trace の path に ${n} が 2 回ある（行きと帰りは 2 回の trace に分ける）`); });
    return names.slice(1).map((b, i) => {
      const a = names[i];
      const e = d.edges.find(x => x.a.name === a && x.b.name === b) || d.edges.find(x => x.a.name === b && x.b.name === a);
      if (!e) ctx.fail(`trace の path: ${a} と ${b} のあいだに線が無い`);
      return { e, from: a, to: b, reverse: e.a.name !== a };
    });
  }
  // 札が線に収まるか: 端の箱に重ならない（check と同じ見方の ctx.fitPacket。edit・omit のあとの場所で見る）。直し方は線の種類で変える。
  // 縦の線の横の札（線から 26px）は、幅の半分が 26px を超える字の札が通ると重なるので止める
  const FIX = {
    h: '札の字を短くするか、text を省いてアイコンだけにするか、列を減らす・area を広げる',
    v: '同じ列の箱を減らすか、area を高くする（縦の線は札の高さ 44px の分、行のあいだが要る）',
    base: 'area を高くする（図の下の円柱へ下りる線は、札の高さ 44px の分の長さが要る）',
  };
  function checkPackets(legs, parts, tok, ctx) {
    const P = ctx.final || parts, pw = packetW(tok, ctx);
    legs.forEach(({ e, reverse }) => {
      const x = P.edges.find(y => y.id === e.id);
      if (!x) return;
      if (e.kind !== 'h' && x.label && pw / 2 > SIDE.off - PACKET.margin) ctx.fail(`trace の札「${tok.text}」（幅 約 ${Math.ceil(pw)}px）が、線 ${e.id} の横の札「${x.label}」に重なる（縦の線の札は線から ${SIDE.off}px）。この線を通る trace は text を省いてアイコンだけにする`);
      ctx.fitPacket(parts, [e.id], tok, { reverse, fix: FIX[e.kind] });
    });
  }
  // trace の札（既定はアイコン arrow）。text・icon は空でない文字（数などを黙って札にしない）
  function token(opt, ctx) {
    ['text', 'icon'].forEach(k => { if (opt[k] != null && (typeof opt[k] !== 'string' || !opt[k])) ctx.fail(`trace の ${k}（札の${k === 'text' ? '字' : 'アイコンの名前'}）は文字（「${opt[k]}」）`); });
    return { tone: 'lime', ...(opt.text ? { text: opt.text } : {}), ...(opt.icon || !opt.text ? { icon: opt.icon || 'arrow' } : {}) };
  }
  // 札が進み、線は札と一緒に光って伸びる（active のまま残る）。逆向きの線は伸びる向きが札と逆になるので、札が着いてから光る
  const glow = l => (l.reverse ? [{ do: 'set', on: l.e.id, to: 'active', at: PACKET_DUR }]
    : [{ do: 'grow', on: l.e.id, dur: PACKET_DUR }, { do: 'set', on: l.e.id, to: 'active' }]);
  const packetBeat = (legs, tok) => ({
    items: legs.flatMap(l => [{ do: 'packet', on: l.e.id, dur: PACKET_DUR, ...tok, ...(l.reverse ? { reverse: true } : {}) }].concat(glow(l))),
    gap: PACKET_DUR,
  });
  const arriveBeat = (names, last) => ({ items: names.flatMap(n => [{ do: 'ripple', on: n }, { do: 'set', on: n, to: last(n) ? 'active' : 'done', at: 0.2 }]), gap: 0.35 });
  // 線ごとの段（何本目の線で出るか）: 入る線の無い箱から幅優先でたどる。どこからも着かない輪（行って戻るだけ）は、左上の箱から始める。
  // 列の順で拍を分けると、同じ列の縦の線（web→auth）とその先の横の線（auth→api）が同じ拍になり、札が着く前の箱から札が出る
  function levelsOf(legs, roots) {
    const depth = new Map(roots.map(n => [n, 0])), level = new Map(), queue = roots.slice();
    for (;;) {
      while (queue.length) {
        const n = queue.shift();
        legs.filter(l => l.from === n && !level.has(l)).forEach(l => {
          level.set(l, depth.get(n));
          if (!depth.has(l.to)) { depth.set(l.to, depth.get(n) + 1); queue.push(l.to); }
        });
      }
      const rest = legs.filter(l => !level.has(l)).sort((p, q) => p.e.a.col - q.e.a.col || p.e.a.row - q.e.a.row);
      if (!rest.length) return level;
      depth.set(rest[0].from, 0);
      queue.push(rest[0].from);
    }
  }
  // path なし: 入る線の無い箱から始め、何本目の線で着くかの順に札を流す。着いた箱は、線を出すなら done、出さないなら active
  function allBeats(d, tok) {
    const legs = d.edges.map(e => ({ e, from: e.a.name, to: e.b.name, reverse: false }));
    const srcs = new Set(legs.map(l => l.from)), dsts = new Set(legs.map(l => l.to)), seen = new Set();
    const roots = Array.from(srcs).filter(n => !dsts.has(n));
    roots.forEach(n => seen.add(n));
    const beats = [{ items: roots.flatMap(n => [{ do: 'ripple', on: n }, { do: 'set', on: n, to: 'done', at: 0.4 }]), gap: 0.5 }];
    const level = levelsOf(legs, roots), max = Math.max(-1, ...level.values());
    for (let k = 0; k <= max; k++) {
      const group = legs.filter(l => level.get(l) === k);
      const arrive = Array.from(new Set(group.map(l => l.to))).filter(n => !seen.has(n));
      arrive.forEach(n => seen.add(n));
      beats.push(packetBeat(group, tok), arriveBeat(arrive, n => !srcs.has(n)));
    }
    return { legs, beats };
  }
  function trace(fig, parts, opt, ctx) {
    const tok = token(opt, ctx), d = read(fig, ctx);
    if (opt.path == null) {
      const all = allBeats(d, tok);
      checkPackets(all.legs, parts, tok, ctx);
      return all.beats;
    }
    const legs = pathLegs(d, opt.path, ctx);
    checkPackets(legs, parts, tok, ctx);
    const first = legs[0].from, last = legs[legs.length - 1].to;
    const beats = [{ items: [{ do: 'ripple', on: first }, { do: 'set', on: first, to: 'done', at: 0.4 }], gap: 0.5 }];
    legs.forEach(l => beats.push(packetBeat([l], tok), arriveBeat([l.to], n => n === last)));
    return beats;
  }

  global.EP.figures.register('arch', { keys: ['columns', 'edges', 'store', 'storeShape'], traceKeys: ['path', 'text', 'icon'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
