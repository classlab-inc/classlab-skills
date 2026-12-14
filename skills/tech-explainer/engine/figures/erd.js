/* 図の型 erd（ER 図）。元の tech（slidegen の ER 図）の表し方に合わせる: 表は見出しの帯つきの表（kind: 'table'。名前は帯に左寄せ、
 * 列は等幅の字で 1 行ずつ、行のあいだに細い灰の線、行の頭に PK・FK の札）、関係の数は線の端の記号（1＝短い縦線、多＝3 本に開いたカラスの足）。
 * 表は 3 列×2 段の格子に置く。同じ段の表は上の端がそろう（表の高さは自分の中身に合わせる）。
 * データ: entities: [{ name: 'かたまり', columns: [{ name: 'id', key: 'PK' }, { name: '取込み元 id', key: 'FK' }, '本文'], pos: 'r1c2', change: 'new' }]
 *           （1〜6 個。columns は 0〜6 個で、文字か { name, key: 'PK' | 'FK' }。pos は r1c1〜r2c3〈段と列〉で、省くと空いている所に順に。
 *            change: 'new'（太い輪郭＋右上の札「追加」）か 'changed'（太い輪郭＋札「変更」）。name に空白・点・+ があるときは id: 'key' を書き、名前の代わりにする）
 *         relations: [{ from: '取込み元', to: 'かたまり', card: '1:N', label: '持つ' }]（0〜7 本。card は 1・N・M を : でつなぐ〈既定 '1:N'〉。
 *            どの 2 つの表もつなげる: 隣は真っすぐ・違う段の違う列は Z の折れ線・同じ段の飛び越しはコの字〈段のあいだを通る。あいだが空なら真っすぐ〉。
 *            label は任意で、線の横の枠の無い字〈横の線は上・縦の線は右・折れ線は横の区間の上。重なるなら反対の側〉）
 * 名前: 箱 <表の名前>（表。行は <表>.1〜<表>.n）／線 <from>-<to>（データの書いた順。線は 1 の側の表から伸びる〈N:1 は to の表から〉。矢印なし。
 *       表の名前に - があって、線の名前がほかの線・表の名前と同じになるときはエラー）。from・to を name で書いて同じ name の表が 2 つあるときもエラー（id で書く）
 * 決まった動き: reveal＝表が 1 つずつ出て行が上から出る（区切りの線は行と一緒）→ 関係の線が 1 の側から伸びる（1 の縦線は伸び始め、カラスの足は
 *                      伸びきる直前に出る）→ 関係の名前 → N の側の表に波紋。part: 'tables'（表と行だけ）・'relations'（線だけ）で分けて出せる
 *               trace＝from（省くと親の表＝1 の側しか持たない表）から関係の線をたどる（to: '<図>.<表>' でそこまで。省くと届く表を全部）。
 *                      通った表は done（名前に ✓）、通った線は active（強調の色で伸びる。端の記号も同じ色）、行き先は active（帯が強調の色）。札（packet）は流さない
 */
(function (global) {
  'use strict';
  const LIB = () => global.EP.lib;                         // 線の形と札の場所（engine・build と同じ計算。読み込みの順に関わらず使う時に引く）
  const SIZE = { name: 28, column: 24 };                   // 字の大きさ px（表の名前・列）
  const TABLE = { minW: 280, maxW: 460, minH: 96, tagRow: 8 }; // 表の幅の下限・広げる上限・高さの下限・頭に札（PK・FK）のある行 1 つに足す高さ
  // （札の上下の padding と枠。ctx.need の見積もりに入っていない分。札の無い行は札の分だけ低い）
  const GAP_MAX = { x: 240, y: 120 };                      // 表と表のあいだを広げる上限（下限は線と札が入る広さか ctx.gap）
  const END = 40;                                          // 端の記号（1 の縦線・カラスの足 28px）が乗る、線の端のまっすぐな所の下限
  const LANE = { step: 24, base: 80 };                     // 段のあいだを通る線どうしのずれと、段のあいだの広さの下限（通る本数×24＋80）
  // 1 つの辺に何本もつく線のつなぐ所のずれ（狭ければ min まで詰める）・辺の端からの余白（角の丸み 16＋記号の半分 16）・記号の半分の幅
  const PORT = { step: 56, min: 40, edge: 32, mark: 16 };
  const SHIFTS = [0.5, 1, 1.5, 2];                         // 下の段の表のつなぐ所を、上の表のつなぐ所から離すずらし（ずれの何個分）
  const CLEAR = { box: 8, line: 6 };                       // 線の横の札と、箱・枠の札・ほかの札（8px）、線（6px）とのへだたり
  const LABEL_ROOM = 62;                                   // 線の横の札を線と表のあいだに置くのに要る広さ（線から 26＋札 28＋8）
  const TAG = { size: 24, pad: 42, rise: 23, inset: 24 };  // 枠の札（engine.css の .nd .tag: 字 24px・左右の余白と縁 42px・枠の上へ 23px・辺の端から 24px）
  const CHANGES = { new: { tag: '追加', tone: 'lime' }, changed: { tag: '変更', tone: 'light' } }; // warn は問題の色なので使わない
  const HIDDEN_TAG = 'PK';                                  // 見えない札の字（場所の幅だけに使う。PK と FK は同じ幅）
  const MONO_SLACK = 0.05;                                 // 等幅の英字は engine の見積もり 0.6 字に足して 0.65 字（gitgraph の LATIN と同じ 1.3 倍）で見る
  const ORDER_TRIES = 40;                                  // 段のあいだの線の上下の順を、交わりの少ない順にいくつまで試すか（札が置けるまで）
  const OVERLAP = 1000;                                    // 縦の区間どうしが同じ所を通る順（1 本に見える）を選ばないための重み
  const GRID = { rows: 2, cols: 3 };
  const MAX = { entities: 6, columns: 6, relations: 7 };
  const ENTITY_KEYS = ['name', 'id', 'columns', 'pos', 'change'];
  const COLUMN_KEYS = ['name', 'key'];
  const RELATION_KEYS = ['from', 'to', 'card', 'label'];
  const KEY_TONE = { PK: 'dark', FK: 'light' };            // 主キーは濃い札、外のキーは白い札
  // CHANGES・KEY_TONE はデータの値で引くので、Object.hasOwn で見る（元〈prototype〉の名前 constructor・toString を通さない）
  const CARD_SIDES = ['1', 'N', 'M'];
  const PARTS = ['tables', 'relations'];
  const POS = /^r([1-2])c([1-3])$/;
  const NAME = /^[^\s.+]+$/;

  // ---------------------------------------------------------------- データの検証
  function readColumn(c, at, ctx) {
    if (typeof c === 'string' && c) return { name: c };
    if (!c || typeof c !== 'object' || typeof c.name !== 'string' || !c.name) ctx.fail(`${at} は列の名前（'id'）か { name: 'id', key: 'PK' }`);
    Object.keys(c).forEach(k => { if (!COLUMN_KEYS.includes(k)) ctx.fail(`${at} の知らない項目「${k}」（${COLUMN_KEYS.join('・')}）`); });
    if (c.key != null && !Object.hasOwn(KEY_TONE, c.key)) ctx.fail(`${at}.key は 'PK'（主キー）か 'FK'（外のキー）（「${c.key}」）`);
    return { name: c.name, key: c.key };
  }
  function readEntity(e, i, ctx) {
    const at = `entities[${i}]`;
    if (!e || typeof e !== 'object' || typeof e.name !== 'string' || !e.name) ctx.fail(`${at} に name（表の名前）が要る`);
    Object.keys(e).forEach(k => { if (!ENTITY_KEYS.includes(k)) ctx.fail(`${at} の知らない項目「${k}」（${ENTITY_KEYS.join('・')}）`); });
    if (e.id != null && (typeof e.id !== 'string' || !NAME.test(e.id))) ctx.fail(`${at} の id「${e.id}」は空白・点・+ を含まない文字`);
    if (e.id == null && !NAME.test(e.name)) ctx.fail(`${at} の name「${e.name}」は空白・点・+ を含むので、名前の代わりの id（例 id: 'key'）を書く`);
    if (e.change != null && !Object.hasOwn(CHANGES, e.change)) ctx.fail(`${at}.change は 'new'（追加）か 'changed'（変更）（「${e.change}」）`);
    const cols = e.columns == null ? [] : e.columns;
    if (!Array.isArray(cols)) ctx.fail(`${at}.columns は列の配列（'id' か { name: 'id', key: 'PK' }）`);
    ctx.limit(`${at}.columns`, cols, MAX.columns);
    return { key: e.id == null ? e.name : e.id, name: e.name, pos: e.pos, change: e.change, columns: cols.map((c, j) => readColumn(c, `${at}.columns[${j}]`, ctx)) };
  }
  // 格子の場所: pos を書いた表を先に置き、残りは r1c1 から順に空いている所へ
  function placeGrid(ents, ctx) {
    const taken = new Map();
    const cells = ents.map((e, i) => {
      if (e.pos == null) return null;
      const m = typeof e.pos === 'string' ? POS.exec(e.pos) : null;
      if (!m) ctx.fail(`entities[${i}].pos は r1c1〜r2c3（段と列。「${e.pos}」）`);
      const cell = { r: Number(m[1]) - 1, c: Number(m[2]) - 1 }, k = `${cell.r},${cell.c}`;
      if (taken.has(k)) ctx.fail(`entities[${i}].pos ${e.pos} が「${taken.get(k)}」と重なる`);
      taken.set(k, e.key);
      return cell;
    });
    const free = [];
    for (let r = 0; r < GRID.rows; r++) for (let c = 0; c < GRID.cols; c++) if (!taken.has(`${r},${c}`)) free.push({ r, c });
    return ents.map((e, i) => ({ ...e, ...(cells[i] || free.shift()) }));
  }
  // 線は 1 の側の表から伸びる（src→dst。N:1 は to の表から）。1:1・N:M はデータの書いた順。端の記号は 1＝one・N と M＝many
  function readRelation(r, i, ents, find, ctx) {
    const at = `relations[${i}]`;
    if (!r || typeof r !== 'object') ctx.fail(`${at} は { from, to, card }`);
    Object.keys(r).forEach(k => { if (!RELATION_KEYS.includes(k)) ctx.fail(`${at} の知らない項目「${k}」（${RELATION_KEYS.join('・')}）`); });
    const [A, B] = [r.from, r.to].map(name => find(name) || ctx.fail(`${at} の表「${name}」が無い（表: ${ents.map(e => e.key).join('・')}）`));
    if (A === B) ctx.fail(`${at} の from と to が同じ表（${A.key}）`);
    const card = r.card == null ? '1:N' : r.card, sides = typeof card === 'string' ? card.split(':') : [];
    if (sides.length !== 2 || !sides.every(s => CARD_SIDES.includes(s))) ctx.fail(`${at}.card は '1:N'・'1:1'・'N:1'・'N:M' など（「${card}」）`);
    if (r.label != null && (typeof r.label !== 'string' || !r.label)) ctx.fail(`${at}.label は文字（線の横の字）`);
    const flip = sides[1] === '1' && sides[0] !== '1';
    const ends = (flip ? sides.slice().reverse() : sides).map(s => (s === '1' ? 'one' : 'many'));
    return { i, id: `${A.key}-${B.key}`, from: A, to: B, src: flip ? B : A, dst: flip ? A : B, ends, label: r.label };
  }
  function read(fig, ctx) {
    if (!Array.isArray(fig.entities) || !fig.entities.length) ctx.fail(`entities（表の配列。1〜${MAX.entities} 個）が要る`);
    ctx.limit('entities', fig.entities, MAX.entities);
    const seen = new Set();
    const ents = placeGrid(fig.entities.map((e, i) => readEntity(e, i, ctx)), ctx);
    ents.forEach(e => { if (seen.has(e.key)) ctx.fail(`表の名前「${e.key}」が重なる（id で分ける）`); seen.add(e.key); });
    const list = fig.relations == null ? [] : fig.relations;
    if (!Array.isArray(list)) ctx.fail('relations は関係の配列（[{ from, to, card }]）');
    if (list.length > MAX.relations) ctx.fail(`relations は ${MAX.relations} 本まで（${list.length} 本ある）`);
    const pairs = new Set(), owner = new Map(ents.map(e => [e.key, `表 ${e.key}`]));
    const rels = list.map((r, i) => {
      const rel = readRelation(r, i, ents, findIn(ents, `relations[${i}]`, ctx), ctx), pair = [rel.from.key, rel.to.key].sort().join('\n');
      if (pairs.has(pair)) ctx.fail(`relations[${i}]: ${rel.from.key} と ${rel.to.key} の関係が 2 本ある`);
      pairs.add(pair);
      // 線の名前（<from>-<to>）が、ほかの線・表の名前と同じにならないか（a→b-c と a-b→c は同じ「a-b-c」）
      if (owner.has(rel.id)) ctx.fail(`relations[${i}]: ${rel.from.key} と ${rel.to.key} の線の名前「${rel.id}」が、${owner.get(rel.id)}の名前と同じになる（線の名前は <from>-<to>。表の名前〈id〉に - を使わない）`);
      owner.set(rel.id, `${rel.from.key} と ${rel.to.key} の線`);
      return rel;
    });
    return { ents, rels };
  }
  // 表を key（id か name）で探す。無ければ name で探し、同じ name の表が 2 つ以上なら決められないので止める（arch の findNode と同じ）
  function findIn(ents, at, ctx) {
    return name => {
      const byKey = ents.find(e => e.key === name);
      if (byKey) return byKey;
      const hits = ents.filter(e => e.name === name);
      if (hits.length > 1) ctx.fail(`${at}: 表「${name}」が ${hits.length} つある（${hits.map(e => e.key).join('・')}。id で書く）`);
      return hits[0];
    };
  }

  // ---------------------------------------------------------------- 線の通し方（どの辺から出て、どこを通るか）
  // h＝同じ段の真っすぐ（隣か、あいだが空）・v＝同じ列の真っすぐ・z＝違う段の違う列（段のあいだで横へ）・u＝同じ段の飛び越し（あいだに表。
  // 段のあいだを通るコの字。1 段だけのときは表の下を通る）。gap は横の区間が通るすき間（mid＝段のあいだ・below＝表の下）
  function routeOf(rel, ents, nRows) {
    const A = rel.from, B = rel.to;
    if (A.r === B.r) {
      const lo = Math.min(A.c, B.c), hi = Math.max(A.c, B.c);
      const blocked = ents.some(e => e.r === A.r && e.c > lo && e.c < hi);
      return blocked ? { kind: 'u', gap: nRows > 1 ? 'mid' : 'below' } : { kind: 'h' };
    }
    return A.c === B.c ? { kind: 'v' } : { kind: 'z', gap: 'mid' };
  }
  // 線が表 T のどの辺につくか（l・r・t・b）
  function sideAt(rel, T) {
    const O = T === rel.from ? rel.to : rel.from, k = rel.route.kind;
    if (k === 'h') return O.c > T.c ? 'r' : 'l';
    if (k === 'u') return rel.route.gap === 'below' || T.r === 0 ? 'b' : 't';
    return O.r > T.r ? 'b' : 't';
  }
  // 上下の辺（b・t）に何本もつくときの並び: 相手の列の順（遠い線ほど外。同じ列なら、相手が違う段〈Z〉を内、同じ段〈コの字〉を外）。
  // 縦の線（同じ列）は辺の真ん中で、上の表と下の表で同じ x になる。unit は真ん中からのずれ（ずれの幅は表の幅で決める）
  function portGroups(rels) {
    const groups = {};
    rels.forEach(rel => [rel.from, rel.to].forEach(T => {
      const side = sideAt(rel, T);
      if (side !== 'b' && side !== 't') return;
      const O = T === rel.from ? rel.to : rel.from, d = O.c - T.c, key = `${T.key}:${side}`;
      groups[key] = groups[key] || { table: T.key, side, items: [] };
      groups[key].items.push({ rel, key: d + (rel.route.kind === 'u' ? 0.1 * Math.sign(d) : 0), v: d === 0 });
    }));
    Object.values(groups).forEach(g => {
      g.items.sort((a, b) => a.key - b.key || a.rel.i - b.rel.i);
      const vi = g.items.findIndex(it => it.v), k = g.items.length;
      g.items.forEach((it, j) => { it.unit = vi >= 0 ? j - vi : j - (k - 1) / 2; });
    });
    return groups;
  }
  // 段のあいだ（2 段）と表の下（1 段）の広さ。横の区間が L 本通るなら、区間どうしを 24px ずつずらし、上下にまっすぐな所（札があれば札の分）を取る
  function gapInfo(rels, nRows, ctx) {
    const lanes = rels.filter(r => r.route.gap), L = lanes.length;
    const labeled = lanes.some(r => r.label) || (L > 0 && rels.some(r => r.route.kind === 'v' && r.label));
    const m = labeled ? LABEL_ROOM : END, block = Math.max(0, L - 1) * LANE.step;
    if (nRows === 1) return { L, m, mid: 0, below: L ? ctx.depth + m + block + (labeled ? LABEL_ROOM : CLEAR.box) : 0 };
    const v = rels.some(r => r.route.kind === 'v') ? ctx.depth + 2 * END : 0;
    const lane = L ? Math.max(ctx.depth + 2 * m + block, L * LANE.step + LANE.base) : 0;
    return { L, m, mid: Math.max(ctx.gap, v, lane), below: 0 };
  }

  // ---------------------------------------------------------------- 表の大きさ
  // 行。図に PK・FK があれば、札の無い行に見えない札（tagTone 'none'。場所だけ取る）を付け、札のある行と高さと字の頭をそろえる
  // （user の決定「見えない札で行の高さをそろえる」。札の無い行が低いと、表の下が空き、行の区切りの間隔がそろわない）
  const rowsOf = (e, keyed) => e.columns.map(c => ({ text: c.name, ...(c.key ? { tag: c.key } : keyed ? { tag: HIDDEN_TAG, tagTone: 'none' } : {}) }));
  const latinOf = (s, ctx) => Array.from(String(s)).filter(ch => ctx.units(ch) === 0.5).length;
  const tagW = (text, ctx) => ctx.units(text) * TAG.size + TAG.pad;
  const sideLabelW = text => LIB().labelUnits({ label: text }) * LIB().SIDE_LABEL.size + LIB().SIDE_LABEL.pad;
  // 枠の札（いつも右。名前は帯の左に寄せるので、左に置くと名前にかかる）が上の辺にあって、その辺に線がつくとき、札の側に取る幅
  // （札の端から 8px と記号の半分を空ける）
  const tagRoom = (e, ctx) => TAG.inset + tagW(CHANGES[e.change].tag, ctx) + CLEAR.box + PORT.mark;
  const roomOf = (g, e, ctx) => ({ left: PORT.edge, right: g.side === 't' && e.change ? tagRoom(e, ctx) : PORT.edge });
  // 下の段の表の上の辺のつなぐ所の候補: そのまま → 半分ずつ大きくずらす（縦の線があればほかを外へ、無ければ全部を右→左へ）。
  // 同じ列の上の表の下の辺のつなぐ所と同じ x（か PORT.min より近い x）だと、上から下りる区間と下へ入る区間が 1 本の線に見えるため
  function unitVariants(g) {
    const base = g.items.map(it => it.unit);
    if (g.side !== 't') return [base];
    if (g.items.some(it => it.v)) return [base, ...SHIFTS.map(s => base.map(u => u + s * Math.sign(u)))];
    return [base, ...SHIFTS.flatMap(s => [base.map(u => u + s), base.map(u => u - s)])];
  }
  // 辺のつなぐ所が入る表の幅（ずれ PORT.min まで詰めたとき。札の側は札の分を空ける）
  function portW(units, room) {
    const lo = -Math.min(0, ...units), hi = Math.max(0, ...units);
    return 2 * Math.max(lo * PORT.min + room.left, hi * PORT.min + room.right);
  }
  // 表に要る大きさ: 帯と行（等幅の英字の足し）・枠の札と名前が並ぶ幅・上下の辺のつなぐ所が入る幅（下の段の上の辺は、ずらす候補の入る幅も）
  function withNeed(e, groups, keyed, ctx) {
    const base = ctx.need({ kind: 'table', font: 'mono', label: e.name, size: SIZE.name, lines: rowsOf(e, keyed), lineSize: SIZE.column });
    const slack = Math.max(0, ...e.columns.map(c => latinOf(c.name, ctx))) * MONO_SLACK * SIZE.column;
    const tag = e.change ? base.w + tagW(CHANGES[e.change].tag, ctx) + TAG.inset : 0;
    const ports = ['b', 't'].map(s => groups[`${e.key}:${s}`]).filter(Boolean).map(g => {
      const [first, ...moved] = unitVariants(g).map(u => portW(u, roomOf(g, e, ctx)));
      return Math.max(first, moved.length ? Math.min(...moved) : 0);
    });
    return { ...e, need: { w: Math.ceil(Math.max(base.w + slack, tag, ...ports)), h: base.h } };
  }

  // ---------------------------------------------------------------- 並べ方
  // 表と表のあいだ（横）: 隣どうしの横の線は、端の記号の分（両端 40px）と関係の名前の札（表から 8px）が入る広さ
  function colGapNeed(rels, ctx) {
    const one = r => ctx.depth + Math.max(2 * END, r.label ? sideLabelW(r.label) + 2 * CLEAR.box : 0);
    return Math.max(ctx.gap, ...rels.filter(r => r.route.kind === 'h' && Math.abs(r.from.c - r.to.c) === 1).map(one));
  }
  // 列の幅（表の字から）と左の x。入るなら列の幅をいちばん広い列にそろえる（元の ER 図と同じ。表の幅がそろうと格子に見える）。
  // 余りは列のあいだ（上限まで）→ 表の幅（上限まで）に分け、残りは左右に空けて真ん中にそろえる
  function columns(d, ctx) {
    const A = ctx.area, n = Math.max(...d.ents.map(e => e.c)) + 1, need = colGapNeed(d.rels, ctx);
    const fit = Array.from({ length: n }, (_, c) => Math.max(TABLE.minW, ...d.ents.filter(e => e.c === c).map(e => e.need.w)));
    const least = fit.reduce((a, b) => a + b, 0), even = Math.max(...fit);
    if (A.w - ctx.depth - least < (n - 1) * need) ctx.fail(`置き場所に入らない（幅。字から見積もって約 ${Math.ceil(least + (n - 1) * need + ctx.depth)}px 要る / area の幅 ${A.w}px）`);
    const w0 = even * n + (n - 1) * need <= A.w - ctx.depth ? fit.map(() => even) : fit;
    const sum = w0.reduce((a, b) => a + b, 0), free = A.w - ctx.depth - sum;
    const gap = n > 1 ? Math.floor(Math.max(need, Math.min(GAP_MAX.x, free / (n - 1)))) : 0, extra = free - gap * (n - 1);
    const w = w0.map(c => Math.floor(Math.min(c + extra * c / sum, Math.max(c, TABLE.maxW))));
    const total = w.reduce((a, b) => a + b, 0) + gap * (n - 1), x0 = Math.round(A.x + (A.w - ctx.depth - total) / 2);
    return { w, x: w.map((_, i) => x0 + w.slice(0, i).reduce((a, b) => a + b, 0) + gap * i) };
  }
  // 段の高さ（その段のいちばん高い表）と上の y。表は段の上の端にそろえ、高さは自分の中身に合わせる（見出しの帯は表の上に詰めるので、
  // 高さが違っても名前と 1 行目の y がそろう）。上の段に枠の札があれば、枠の上に出る札の分を空ける。段のあいだは線が入る広さ以上、上限まで
  // 図のどこかに PK・FK があれば、札の無い行も札のある行の高さで数える（user の決定「札の無い行に見えない札を付けて行の高さをそろえる」の
  // 並べ方の側。行の数が同じ表は同じ高さになる。行そのものの高さは、見えない札〈rowsOf〉で札のある行とそろう）
  function rows(d, G, ctx) {
    const A = ctx.area, n = Math.max(...d.ents.map(e => e.r)) + 1;
    const keyed = d.ents.some(e => e.columns.some(c => c.key));
    const tall = e => e.need.h + TABLE.tagRow * e.columns.filter(c => keyed || c.key).length;
    const inRow = r => d.ents.filter(e => e.r === r);
    const top = r => Math.max(...inRow(r).map(tall));
    const tableH = e => Math.ceil(tall(e) + Math.max(0, TABLE.minH - top(e.r))); // 段のいちばん高い表が下限より低いときは、段の表に同じだけ足す
    const h = Array.from({ length: n }, (_, r) => Math.ceil(Math.max(TABLE.minH, top(r))));
    const lift = inRow(0).some(e => e.change) ? TAG.rise + 1 : 0;
    const sum = h.reduce((a, b) => a + b, 0) + lift + G.below, free = A.h - ctx.depth - sum, need = n > 1 ? G.mid : 0;
    if (free < need) ctx.fail(`置き場所に入らない（高さ。表 ${n} 段に約 ${Math.ceil(sum + need + ctx.depth)}px 要る / area の高さ ${A.h}px）`);
    const gap = n > 1 ? Math.floor(Math.max(need, Math.min(Math.max(GAP_MAX.y, need), free))) : 0;
    const y0 = Math.round(A.y + lift + (A.h - ctx.depth - sum - gap) / 2);
    return { h, tableH, y: n > 1 ? [y0, y0 + h[0] + gap] : [y0] };
  }
  function tableNode(e, C, R, keyed) {
    const ch = CHANGES[e.change];
    return {
      id: e.key, kind: 'table', font: 'mono', x: C.x[e.c], y: R.y[e.r], w: C.w[e.c], h: R.tableH(e), label: e.name, size: SIZE.name, lineSize: SIZE.column,
      lines: rowsOf(e, keyed).map((row, j) => ({ id: `${e.key}.${j + 1}`, ...row, ...(row.tagTone ? {} : row.tag ? { tagTone: KEY_TONE[row.tag] } : {}) })),
      ...(ch ? { thick: true, tag: ch.tag, tagTone: ch.tone, tagPos: 'right' } : {}),
    };
  }
  // つなぐ所の x の並び。ずれは PORT.step から、表の幅（と札の側）に収まるまで詰める。PORT.min より詰まるなら null
  function placeUnits(units, t, room) {
    const lo = -Math.min(0, ...units), hi = Math.max(0, ...units), half = t.w / 2;
    const step = Math.min(PORT.step, lo ? (half - room.left) / lo : Infinity, hi ? (half - room.right) / hi : Infinity);
    const s = Number.isFinite(step) ? step : 0;
    if ((lo || hi) && step < PORT.min - 0.5) return null;
    if (lo * s > half - room.left + 0.5 || hi * s > half - room.right + 0.5) return null;
    return units.map(u => Math.round(t.x + half + u * s));
  }
  // つなぐ所の x（線の名前:表の名前 → x）。上の段の表（下の辺）を先に決め、下の段の表（上の辺）は、同じ列の上の表のつなぐ所
  // （縦の線のほか）から PORT.min 以上離れる最初の候補にする
  function portXs(groups, T, ents, ctx) {
    const X = new Map(), above = {};
    Object.values(groups).sort((a, b) => (a.side === 'b' ? 0 : 1) - (b.side === 'b' ? 0 : 1)).forEach(g => {
      const e = ents.find(x => x.key === g.table), near = above[e.c] || [];
      const tries = unitVariants(g).map(u => placeUnits(u, T[g.table], roomOf(g, e, ctx))).filter(Boolean);
      if (!tries.length) ctx.fail(`表「${e.name}」の${g.side === 'b' ? '下' : '上'}の辺に、線 ${g.items.length} 本のつなぐ所が入らない（area を広げるか、pos で表の場所を変える）`);
      const far = xs => xs.every((x, j) => g.items[j].v || near.every(y => Math.abs(x - y) >= PORT.min));
      const xs = tries.find(far) || tries[0];
      g.items.forEach((it, j) => X.set(`${it.rel.id}:${g.table}`, xs[j]));
      if (g.side === 'b') above[e.c] = xs.filter((_, j) => !g.items[j].v);
    });
    return X;
  }
  // 横の区間の 1 本目の高さ: 段のあいだの真ん中にそろえる（1 段のときは表の下から、まっすぐな所の分だけ下）
  function laneTop(G, R, ctx) {
    const block = (G.L - 1) * LANE.step, gTop = R.y[0] + R.h[0] + ctx.depth;
    if (R.y.length === 1) return gTop + G.m;
    return Math.round((gTop + G.m + R.y[1] - G.m - block) / 2);
  }

  // ---------------------------------------------------------------- 段のあいだの線の上下の順
  // 横の区間の線: ups＝上の段の表につく端の x（上から下りてくる縦の区間）・downs＝下の段の表につく端の x。lo・hi は横の区間の左右
  function laneLine(rel, X) {
    const ends = [rel.from, rel.to].map(T => ({ x: X.get(`${rel.id}:${T.key}`), up: rel.route.gap === 'below' || T.r === 0 }));
    const xs = ends.map(p => p.x);
    return { ups: ends.filter(p => p.up).map(p => p.x), downs: ends.filter(p => !p.up).map(p => p.x), lo: Math.min(...xs), hi: Math.max(...xs) };
  }
  // a を b より上に通したときの交わりの数: b の上からの縦の区間が a の横を切る＋a の下への縦の区間が b の横を切る。
  // a の下への区間と b の上からの区間が近い x（PORT.min より近い）だと、2 本の縦が重なって 1 本に見えるので選ばない
  function crossCost(a, b) {
    const inSpan = (x, l) => x > l.lo + 1 && x < l.hi - 1;
    const same = a.downs.some(x => b.ups.some(u => Math.abs(u - x) < PORT.min));
    return b.ups.filter(x => inSpan(x, a)).length + a.downs.filter(x => inSpan(x, b)).length + (same ? OVERLAP : 0);
  }
  // 上下の順を全部（7 本で 5040 通り）並べ、交わりの少ない順にする（同じなら作った順。結果は時刻や環境で変わらない）
  function laneOrders(lines) {
    const C = lines.map(a => lines.map(b => (a === b ? 0 : crossCost(a, b)))), all = [];
    const walk = (left, acc, cost) => {
      if (!left.length) { all.push({ order: acc, cost }); return; }
      left.forEach((k, i) => walk(left.filter((_, j) => j !== i), acc.concat(k), cost + acc.reduce((s, a) => s + C[a][k], 0)));
    };
    walk(lines.map((_, i) => i), [], 0);
    return all.sort((a, b) => a.cost - b.cost).map(x => x.order);
  }

  // ---------------------------------------------------------------- 線
  // 線は src（1 の側）から dst へ。厚みのある辺（右・下）は厚みの外から（端の記号が厚みに隠れない）、左・上は辺から
  function edgeOf(rel, T, X, lineY, laneY, ctx) {
    const sS = sideAt(rel, rel.src), sD = sideAt(rel, rel.dst), depthGap = s => (s === 'r' || s === 'b' ? ctx.depth : 0);
    const e = { id: rel.id, from: rel.src.key, to: rel.dst.key, fromSide: sS, toSide: sD, arrow: 'none', fromGap: depthGap(sS), toGap: depthGap(sD),
      fromEnd: rel.ends[0], toEnd: rel.ends[1], ...(rel.label ? { label: rel.label } : {}) };
    const k = rel.route.kind, mid = n => n.y + n.h / 2;
    // 同じ段の横の線は同じ高さ（段のいちばん低い表の真ん中）を通る。両方 0 のときは engine が高さの重なりの真ん中（＝lineY）にそろえる
    if (k === 'h') return { ...e, fromShift: lineY[rel.src.r] - mid(T[rel.src.key]), toShift: lineY[rel.src.r] - mid(T[rel.dst.key]) };
    if (k === 'v') return e;
    const y = laneY.get(rel.id);
    return { ...e, via: [[X.get(`${rel.id}:${rel.src.key}`), y], [X.get(`${rel.id}:${rel.dst.key}`), y]] };
  }
  // 関係の名前の候補: 札を置く区間（横の線・縦の線はその線、Z・コの字は横の区間）を、ほかの線がそばを横切る所で小さく分け（分けた所は
  // 同じ直線の上の折れ点 via にする。線の形は変わらない）、長い空きの順に、その真ん中の横（横の区間は上→下、縦の区間は右→左）を試す。
  // 区間の真ん中に置くと、段のあいだを横切る縦の線（真ん中の列の縦の線など）にちょうど重なることがあるため
  function candidates(rel, e, pts, others, w) {
    const k = rel.route.kind, at = k === 'z' || k === 'u' ? 1 : 0, a = pts[at], b = pts[at + 1];
    const horiz = Math.abs(a.y - b.y) < 0.5, cuts = cutsOn(a, b, horiz, others, w);
    const line = [a, ...cuts, b], head = pts.slice(1, at + 1), tail = pts.slice(at + 1, -1);
    const via = [...head, ...line.slice(1, -1), ...tail].map(p => [p.x, p.y]);
    const sides = horiz ? ['above', 'below'] : ['right', 'left'];
    return line.slice(1).map((p, j) => ({ j, len: Math.hypot(p.x - line[j].x, p.y - line[j].y) })).sort((p, q) => q.len - p.len || p.j - q.j)
      .flatMap(s => sides.map(pos => ({ labelPos: pos, ...(via.length ? { via, labelSeg: at + s.j } : at ? { labelSeg: at } : {}) })));
  }
  // 区間 a→b のそばを横切るほかの線の所（横の区間なら縦の区間の x、縦の区間なら横の区間の y）。a から b の向きに並べる
  function cutsOn(a, b, horiz, others, w) {
    const reach = horiz ? LABEL_ROOM : LIB().SIDE_LABEL.off + w + CLEAR.line, out = [];
    const lo = horiz ? Math.min(a.x, b.x) : Math.min(a.y, b.y), hi = horiz ? Math.max(a.x, b.x) : Math.max(a.y, b.y);
    others.forEach(p => p.slice(1).forEach((q, i) => {
      const r = p[i], cross = horiz ? Math.abs(q.x - r.x) < 0.5 : Math.abs(q.y - r.y) < 0.5, v = horiz ? q.x : q.y;
      const near = horiz ? Math.max(r.y, q.y) > a.y - reach && Math.min(r.y, q.y) < a.y + reach : Math.max(r.x, q.x) > a.x - reach && Math.min(r.x, q.x) < a.x + reach;
      if (cross && near && v > lo + 1 && v < hi - 1 && !out.includes(v)) out.push(v);
    }));
    const dir = horiz ? Math.sign(b.x - a.x) : Math.sign(b.y - a.y);
    return out.sort((p, q) => (p - q) * dir).map(v => (horiz ? { x: v, y: a.y } : { x: a.x, y: v }));
  }
  const grow = (r, m) => ({ x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m });
  const hitRect = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  // 折れ線が四角を通るか（4px ごとになぞる。inspect・テストの見方と同じ）
  function lineHits(pts, r) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], k = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
      for (let j = 0; j <= k; j++) { const x = a.x + (b.x - a.x) * j / k, y = a.y + (b.y - a.y) * j / k; if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) return true; }
    }
    return false;
  }
  // 端の記号の場所（線の端から 28px・横へ ±16px）
  function markRects(pts) {
    return [[pts[0], pts[1]], [pts[pts.length - 1], pts[pts.length - 2]]].map(([p, q]) => {
      const horiz = Math.abs(q.x - p.x) >= Math.abs(q.y - p.y), s = Math.sign(horiz ? q.x - p.x : q.y - p.y) || 1, L = 28, W = PORT.mark;
      return horiz ? { x: s > 0 ? p.x : p.x - L, y: p.y - W, w: L, h: 2 * W } : { x: p.x - W, y: s > 0 ? p.y : p.y - L, w: 2 * W, h: L };
    });
  }
  function tagRect(t, ctx) {
    if (!t.tag) return null;
    const w = tagW(t.tag, ctx), x = t.tagPos === 'left' ? t.x + TAG.inset : t.x + t.w - TAG.inset - w;
    return { x, y: t.y - TAG.rise, w, h: 2 * TAG.rise };
  }
  // 関係の名前を置く: 候補の中で、area に収まり、表（厚み込み）・枠の札・ほかの名前から 8px、線と端の記号から 6px 離れる最初の場所。
  // 置けない名前があれば { bad: その関係 }
  function placeLabels(rels, edges, tables, ctx) {
    const lib = LIB(), by = Object.fromEntries(tables.map(t => [t.id, t])), A = ctx.area;
    const pts = edges.map(e => lib.edgeGeometry(e, by).pts);
    const solid = tables.map(t => grow({ x: t.x, y: t.y, w: t.w + ctx.depth, h: t.h + ctx.depth }, CLEAR.box))
      .concat(tables.map(t => tagRect(t, ctx)).filter(Boolean).map(r => grow(r, CLEAR.box)), ...pts.map(p => markRects(p).map(r => grow(r, CLEAR.line))));
    const placed = [], out = [];
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i], w = e.label ? sideLabelW(e.label) : 0;
      if (!e.label) { out.push(e); continue; }
      const ok = candidates(rels[i], e, pts[i], pts.filter((_, j) => j !== i), w).map(c => ({ ...e, ...c })).find(ec => {
        const box = lib.labelBox(lib.edgeGeometry(ec, by), ec, { w, h: lib.SIDE_LABEL.h });
        const fits = box.x >= A.x && box.y >= A.y && box.x + box.w <= A.x + A.w && box.y + box.h <= A.y + A.h &&
          !solid.some(r => hitRect(box, r)) && !placed.some(r => hitRect(grow(box, CLEAR.box), r)) && !pts.some(p => lineHits(p, grow(box, CLEAR.line)));
        if (fits) placed.push(box);
        return fits;
      });
      if (!ok) return { bad: rels[i] };
      out.push(ok);
    }
    return { edges: out };
  }
  // 全部の線。段のあいだの線は、交わりの少ない上下の順から試し、関係の名前が全部置ける最初の順にする
  function routeEdges(d, tables, G, R, groups, ctx) {
    const T = Object.fromEntries(tables.map(t => [t.id, t])), X = portXs(groups, T, d.ents, ctx);
    const lineY = R.y.map((y, r) => Math.round(y + Math.min(...d.ents.filter(e => e.r === r).map(R.tableH)) / 2));
    const lanes = d.rels.filter(r => r.route.gap), lane0 = G.L ? laneTop(G, R, ctx) : 0;
    const orders = G.L ? laneOrders(lanes.map(r => laneLine(r, X))).slice(0, ORDER_TRIES) : [[]];
    let first = null;
    for (const order of orders) {
      const laneY = new Map(order.map((k, j) => [lanes[k].id, lane0 + j * LANE.step]));
      const res = placeLabels(d.rels, d.rels.map(r => edgeOf(r, T, X, lineY, laneY, ctx)), tables, ctx);
      if (res.edges) return res.edges;
      first = first || res.bad;
    }
    return ctx.fail(`relations[${first.i}] の名前「${first.label}」が置き場所に入らない（線の横に置くと表・線・ほかの名前に重なる。label を短くするか、area を広げるか、pos で表の場所を変える）`);
  }
  function layout(fig, ctx) {
    const d0 = read(fig, ctx), nRows = Math.max(...d0.ents.map(e => e.r)) + 1;
    const rels = d0.rels.map(r => ({ ...r, route: routeOf(r, d0.ents, nRows) }));
    const keyed = d0.ents.some(e => e.columns.some(c => c.key));
    const groups = portGroups(rels), ents = d0.ents.map(e => withNeed(e, groups, keyed, ctx));
    // 関係の from・to・src・dst も、大きさを足した表を指す（行の札の数・格子の場所は同じ）
    const byKey = Object.fromEntries(ents.map(e => [e.key, e]));
    const d = { ents, rels: rels.map(r => ({ ...r, from: byKey[r.from.key], to: byKey[r.to.key], src: byKey[r.src.key], dst: byKey[r.dst.key] })) };
    const G = gapInfo(d.rels, nRows, ctx), C = columns(d, ctx), R = rows(d, G, ctx);
    const tables = ents.map(e => tableNode(e, C, R, keyed));
    return { nodes: tables, edges: routeEdges(d, tables, G, R, portGroups(d.rels), ctx) };
  }
  // 図の大きさ auto に保たせる形（README の keep）: 表の幅のそろい（いちばん狭い表 ÷ いちばん広い表）。縮めた置き場所では幅を
  // そろえずに字に合わせるので、見張らないと大きくした表の幅がばらばらになった（見本 04 で 468px ×3 が 321・515・321px）
  function keep(parts) {
    const ws = parts.nodes.filter(n => n.kind === 'table').map(n => n.w);
    return ws.length > 1 ? { even: Math.min(...ws) / Math.max(...ws) } : {};
  }

  // ---------------------------------------------------------------- 決まった動き
  const ROW = { first: 0.3, step: 0.12 }; // 表が出てから行が出始めるまでと、行と行のあいだ（秒）
  const tablesOf = parts => parts.nodes.filter(n => n.kind === 'table');
  const manySides = e => [['fromEnd', 'from'], ['toEnd', 'to']].filter(([k]) => e[k] === 'many').map(([, s]) => e[s]); // N（M）の側の表
  function tableBeats(parts) {
    return tablesOf(parts).map(t => {
      const rs = t.lines || [];
      return { items: [{ do: 'pop', on: t.id }, ...rs.map((l, j) => ({ do: 'pop', on: l.id, at: ROW.first + j * ROW.step }))], gap: ROW.first + rs.length * ROW.step + 0.1 };
    });
  }
  // 線は 1 の側から伸びる（記号と名前は engine が伸びに合わせて出す）→ 伸びきったら N の側の表に波紋
  function relationBeats(parts) {
    return parts.edges.map(e => ({ items: [{ do: 'grow', on: e.id, dur: 0.5 }, ...manySides(e).map(t => ({ do: 'ripple', on: t, at: 0.75 }))], gap: 0.65 }));
  }
  function reveal(fig, parts, opt, ctx) {
    if (opt.part != null && !PARTS.includes(opt.part)) ctx.fail(`reveal の part は 'tables'（表と行）か 'relations'（線）（「${opt.part}」）`);
    return (opt.part === 'relations' ? [] : tableBeats(parts)).concat(opt.part === 'tables' ? [] : relationBeats(parts));
  }
  // 関係の線を向きに関係なくたどる（幅優先。いちばん少ない線で届く道）
  function walk(edges, start) {
    const seen = new Map([[start, { depth: 0 }]]), queue = [start];
    while (queue.length) {
      const cur = queue.shift();
      edges.forEach(e => {
        const next = e.from === cur ? e.to : e.to === cur ? e.from : null;
        if (next == null || seen.has(next)) return;
        seen.set(next, { parent: cur, edge: e.id, depth: seen.get(cur).depth + 1 });
        queue.push(next);
      });
    }
    return seen;
  }
  // 親の表: 関係を持ち、どの関係でも 1 の側にいる表（表の並びの最初のもの）。無ければ最初の表
  function parentOf(parts, names) {
    const one = new Set(), many = new Set();
    parts.edges.forEach(e => [['fromEnd', 'from'], ['toEnd', 'to']].forEach(([k, s]) => (e[k] === 'many' ? many : one).add(e[s])));
    return names.find(k => one.has(k) && !many.has(k)) || names[0];
  }
  function trace(fig, parts, opt, ctx) {
    const names = tablesOf(parts).map(t => t.id);
    const pick = (v, what) => {
      const k = ctx.local(String(v));
      if (!names.includes(k)) ctx.fail(`trace の ${what}「${v}」は表の名前（${names.map(t => `${ctx.id}.${t}`).join('・')}）`);
      return k;
    };
    const start = opt.from == null ? parentOf(parts, names) : pick(opt.from, 'from'), goal = opt.to == null ? null : pick(opt.to, 'to');
    const tree = walk(parts.edges, start);
    if (goal != null && (!tree.has(goal) || goal === start)) ctx.fail(`trace: ${ctx.id}.${start} から ${ctx.id}.${goal} へは関係の線でたどれない`);
    const chosen = new Set([start]);
    for (let k = goal; k != null && k !== start; k = tree.get(k).parent) chosen.add(k);
    if (goal == null) tree.forEach((_, k) => chosen.add(k));
    const ahead = k => [...chosen].some(c => c !== start && tree.get(c).parent === k); // 先へ進む表は done、行き止まりは active
    const beats = [{ items: [{ do: 'ripple', on: start }, { do: 'set', on: start, to: ahead(start) ? 'done' : 'active', at: 0.4 }], gap: 0.7 }];
    const deepest = Math.max(...[...chosen].map(k => tree.get(k).depth));
    for (let dep = 1; dep <= deepest; dep++) {
      const level = names.filter(k => chosen.has(k) && tree.get(k).depth === dep);
      beats.push({ items: level.flatMap(k => [{ do: 'set', on: tree.get(k).edge, to: 'active' }, { do: 'ripple', on: k, at: 0.5 },
        { do: 'set', on: k, to: ahead(k) ? 'done' : 'active', at: 0.6 }]), gap: 1.0 });
    }
    return beats;
  }

  global.EP.figures.register('erd', { keys: ['entities', 'relations'], revealKeys: ['part'], traceKeys: ['from', 'to'], layout, reveal, trace, keep });
})(typeof window !== 'undefined' ? window : globalThis);
