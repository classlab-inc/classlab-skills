// 型 arch（構成図）のテスト: 列を左から右へ、列の中は縦に等間隔。データベースは円柱、アイコンつきの箱は横長（row）。
// 元の tech（slidegen）の 37.png の表し方: 線は横と縦だけ（高さの違う箱は直角の折れ線）、札は線の横の字、図の下に横長の円柱（store）、
// 複数台の束（stack）、行きと帰りの 2 本、控えめな列の見出し、箱の下の注記（note）、英字の等幅（mono）。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, edgeGeometries, assertLinesClear as linesClear, assertPacketClear as packetClear, assertTracedEdges, PACKET_BOX } from '../helpers/figures.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const COLUMNS = [
  { label: '入口', nodes: [{ id: 'browser', label: 'ブラウザ', icon: 'browser' }, { id: 'cron', label: 'pg_cron', icon: 'clock' }] },
  { label: '処理', nodes: [{ id: 'api', label: 'API', sub: 'Vercel', icon: 'server' }, { id: 'usage', label: '利用量を取る', icon: 'gear' }] },
  { label: '保存・通知', nodes: [{ id: 'db', label: 'DB', sub: 'Supabase', store: true }, { id: 'slack', label: 'Slack', icon: 'chat' }] },
];
const EDGES = [
  { from: 'browser', to: 'api', label: '質問' },
  { from: 'api', to: 'db', label: '読む', arrow: 'both' },
  { from: 'cron', to: 'usage', label: '毎時' },
  { from: 'usage', to: 'db', label: '書く' },
  { from: 'usage', to: 'slack', label: '通知' },
];
const ARCH = { id: 'a', type: 'arch', columns: COLUMNS, edges: EDGES };
const assertLinesClear = out => linesClear(E, out);
const assertPacketClear = (out, ids, pw) => packetClear(E, out, ids, pw);
const run = (extra, sceneExtra) => expandOne(META, { ...ARCH, ...extra }, sceneExtra);
const geoOf = out => byId(edgeGeometries(E, out).map(g => ({ id: g.e.id, pts: g.geo.pts, label: g.label })));
// 37.png の形（見出しは無い）: 入口 3 つが 1 つの処理へ合流（折れ線）→ 束の働き手 → 外。処理と働き手から、図の下の円柱へ縦の線。
// 3 段の列と図の下の円柱は、既定の高さ 600px に入らないので、ステージいっぱいの高さ TALL に置く。円柱の字は 1 行（sub なし）にする
// （線の横の札が 24px〈高さ 32px〉になって、円柱へ下りる線の札の分が 4px 広がり、2 行の字の円柱〈約 149px〉はステージいっぱいにも入らなくなった）
const TALL = [100, 250, 1720, 630];
const FAN = {
  area: TALL,
  columns: [
    { nodes: [{ id: 'csv', label: 'CSV アップロード' }, { id: 'api', label: 'API 受付' }, { id: 'sweep', label: 'Sweep（1 分）' }] },
    { nodes: [{ id: 'c', label: 'C', sub: 'starter (Lambda)', mono: true }] },
    { nodes: [{ id: 'w', label: 'W ×アカウント数', sub: 'ECS Fargate', stack: true, mono: true }] },
    { nodes: [{ id: 'occto', label: 'OCCTO' }] },
  ],
  edges: [
    { from: 'csv', to: 'c' }, { from: 'api', to: 'c' }, { from: 'sweep', to: 'c' },
    { from: 'c', to: 'w', label: 'RunTask' }, { from: 'w', to: 'occto' },
    { from: 'c', to: 'q', label: '数える', dotted: true }, { from: 'w', to: 'q', label: 'take_next_work' },
  ],
  store: { id: 'q', label: 'Q：PostgreSQL' },
};
const isAxis = (a, b) => Math.abs(a.x - b.x) < 0.5 || Math.abs(a.y - b.y) < 0.5;
// 1 段の列と図の下の円柱（既定の高さに入り、円柱へ下りる線を札〈packet〉が通れる）
const BASE2 = {
  columns: [{ label: '入口', nodes: [{ id: 'web', label: 'Web', note: 'stg は無し' }] }, { label: '処理', nodes: [{ id: 'api', label: 'API', mono: true }] },
    { label: '働き手', nodes: [{ id: 'worker', label: '集計 ×件数', stack: true }] }],
  edges: [{ from: 'web', to: 'api' }, { from: 'api', to: 'worker', label: 'invoke' }, { from: 'api', to: 'db', label: '読む' }, { from: 'worker', to: 'db', label: '書く' }],
  store: { id: 'db', label: 'DB', sub: 'Supabase' },
};

describe('arch: 並べ方', () => {
  test('名前が決まる（箱は id、列の見出しは head.<列>、線は <from>-<to>）', () => {
    const out = run({});
    assert.deepEqual(out.nodes.map(n => n.id).sort(), [
      'a.api', 'a.browser', 'a.cron', 'a.db', 'a.head.1', 'a.head.2', 'a.head.3', 'a.slack', 'a.usage',
    ]);
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['a.api-db', 'a.browser-api', 'a.cron-usage', 'a.usage-db', 'a.usage-slack']);
  });

  test('id の無い箱は <列>.<行>。線の from・to は名前でも label でも書ける', () => {
    const out = run({ columns: [{ nodes: ['ブラウザ'] }, { nodes: [{ label: 'API', icon: 'server' }, 'キュー'] }], edges: [{ from: 'ブラウザ', to: '2.1' }, { from: 'API', to: 'キュー' }] });
    assert.deepEqual(out.nodes.map(n => n.id).sort(), ['a.1.1', 'a.2.1', 'a.2.2']);
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['a.1.1-2.1', 'a.2.1-2.2']);
  });

  test('既定の置き場所（ステージ）と、決めた置き場所に収まる（厚みを含む）', () => {
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
    const area = [100, 270, 1300, 600];
    assertInArea(run({ area }).nodes, area, DEPTH);
  });

  test('箱どうしが重ならない（厚みを含めて 24px 以上空く）', () => {
    assertNoOverlap(run({}).nodes, GAP, DEPTH);
    const four = Array.from({ length: 4 }, (_, i) => ({ id: `n${i}`, label: `処理 ${i + 1}` }));
    assertNoOverlap(run({ columns: [{ nodes: four }, { nodes: ['DB'] }], edges: [] }).nodes, GAP, DEPTH);
  });

  test('列は左から右、列の中は上から等間隔。箱の数が同じ列は高さがそろう', () => {
    const n = byId(run({}).nodes);
    const col = [['a.browser', 'a.cron'], ['a.api', 'a.usage'], ['a.db', 'a.slack']];
    const cy = id => n[id].y + n[id].h / 2;
    for (let c = 1; c < 3; c++) col[c].forEach(id => assert.ok(n[id].x > n[col[c - 1][0]].x + n[col[c - 1][0]].w, `${id} が左の列の右にない`));
    col.forEach(ids => assert.equal(n[ids[0]].x, n[ids[1]].x));
    col.forEach(ids => assert.ok(cy(ids[1]) > cy(ids[0])));
    for (let c = 1; c < 3; c++) col[c].forEach((id, r) => assert.ok(Math.abs(cy(id) - cy(col[0][r])) < 1, `${id} の高さがそろわない`));
    const three = byId(run({ columns: [{ nodes: ['A', 'B', 'C'] }, { nodes: ['D'] }], edges: [] }).nodes);
    const c3 = ['a.1.1', 'a.1.2', 'a.1.3'].map(id => three[id].y + three[id].h / 2);
    assert.ok(Math.abs((c3[1] - c3[0]) - (c3[2] - c3[1])) < 1, '縦が等間隔でない');
    const one = three['a.2.1'].y + three['a.2.1'].h / 2;
    assert.ok(Math.abs(one - c3[1]) < 1, '1 つだけの列が真ん中にない');
  });

  test('データベースは円柱、アイコンのある箱は横長（row）、見出しは字だけ', () => {
    const n = byId(run({}).nodes);
    assert.equal(n['a.db'].shape, 'cylinder');
    assert.equal(n['a.api'].layout, 'row');
    assert.equal(n['a.api'].icon, 'server');
    assert.equal(n['a.head.1'].kind, 'text');
    assert.ok(n['a.head.1'].y + n['a.head.1'].h + GAP <= n['a.browser'].y, '見出しと箱が近い');
  });

  test('store（place: column）: 指した列（既定は右の列）のいちばん下に円柱を足す', () => {
    const bare = EDGES.map(({ label, ...e }) => e); // 置き場所だけを見る（3 段になった右の列へ入る線の札は、散らした線どうしが近い）
    const out = byId(run({ store: { label: 'PostgreSQL', sub: 'Supabase', place: 'column' }, edges: bare }).nodes);
    assert.equal(out['a.store'].shape, 'cylinder');
    assert.equal(out['a.store'].x, out['a.slack'].x);
    assert.ok(out['a.store'].y > out['a.slack'].y);
    const left = byId(run({ store: { label: 'PostgreSQL', col: 2, place: 'column' }, edges: bare }).nodes);
    assert.equal(left['a.store'].x, left['a.api'].x);
  });

  test('store（既定は place: base）: 列の箱の下に横長の円柱を 1 本。つながる箱の列の左端〜右端で、線は箱の真ん中から真下へ', () => {
    const out = run(FAN), n = byId(out.nodes), e = byId(out.edges), G = geoOf(out);
    const q = n['a.q'];
    assert.equal(q.shape, 'cylinder');
    assert.equal(q.x, n['a.c'].x, '円柱の左端が、つながる箱の列の左端でない');
    assert.equal(q.x + q.w, n['a.w'].x + n['a.w'].w, '円柱の右端が、つながる箱の列の右端でない');
    const boxes = out.nodes.filter(x => x.id !== 'a.q' && x.kind !== 'text');
    boxes.forEach(b => assert.ok(q.y >= b.y + b.h + DEPTH + GAP, `${b.id} と円柱が近い`));
    ['a.c-q', 'a.w-q'].forEach(id => {
      assert.deepEqual([e[id].fromSide, e[id].toSide], ['b', 't']);
      const p = G[id].pts;
      assert.ok(p.every(pt => Math.abs(pt.x - p[0].x) < 0.5), `${id} が縦でない`);
    });
    assert.ok(Math.abs(G['a.c-q'].pts[0].x - (n['a.c'].x + n['a.c'].w / 2)) < 0.5, '縦の線が箱の真ん中から出ない');
    assert.equal(e['a.c-q'].dotted, true);
    assertInArea(out.nodes, TALL, DEPTH);
    assertLinesClear(out);
    const b2 = run(BASE2);
    assertInArea(b2.nodes, META.FIGURE_AREA, DEPTH);
    assertNoOverlap(b2.nodes.filter(x => x.id !== 'a.web.note'), GAP, DEPTH);
    assertLinesClear(b2);
    // 列の箱の下に別の箱があると、縦の線がその箱を横切るので止める
    assertFigureError(() => run({ ...FAN, edges: FAN.edges.concat([{ from: 'csv', to: 'q' }]) }), [SCENE_FILE, '図 a', 'edges[7]', 'csv', '下ろせない']);
    assertFigureError(() => run({ ...FAN, store: { ...FAN.store, place: 'side' } }), [SCENE_FILE, '図 a', 'store.place']);
  });

  // 入らないときの「約 N px 要る」は、図の下の円柱と、円柱へ下りる線の分も数える（area の高さより小さい数を出すと、直し方が分からない）
  test('置き場所に入らない（高さ）の数は、図の下の円柱の分も数える（area の高さより大きい）', () => {
    for (const h of [560, 600, 630]) {
      const err = assertFigureError(() => run({ ...FAN, area: [100, 250, 1720, h], store: { ...FAN.store, sub: 'jobs・account_locks' } }), [SCENE_FILE, '図 a', '置き場所に入らない', '高さ']);
      const need = Number(/約 (\d+)px 要る/.exec(err.message)[1]);
      assert.ok(need > h, `約 ${need}px 要る / area の高さ ${h}px`);
    }
  });

  test('線は横と縦だけ（斜めの線が無い）。高さの違う箱は、列のあいだの真ん中で折れる直角の折れ線', () => {
    [run({}), run(FAN), run({ area: [100, 270, 1300, 600] })].forEach(out => {
      edgeGeometries(E, out).forEach(({ e, geo }) => {
        for (let i = 1; i < geo.pts.length; i++) assert.ok(isAxis(geo.pts[i - 1], geo.pts[i]), `${e.id} の区間 ${i} が斜め`);
      });
    });
    const out = run(FAN), n = byId(out.nodes), e = byId(out.edges);
    const mid = (n['a.csv'].x + n['a.csv'].w + n['a.c'].x) / 2;
    ['a.csv-c', 'a.sweep-c'].forEach(id => {
      assert.equal(e[id].via.length, 2, `${id} が折れ線でない`);
      assert.ok(Math.abs(e[id].via[0][0] - mid) <= 14 * 2, `${id} の折れる所が列のあいだの真ん中から遠い`);
    });
    assert.equal(e['a.c-w'].via, undefined, '高さのそろった線が折れ線');
  });

  test('1 つの辺に n 本入るときは、入る点を辺の高さの (i+1)/(n+1) に散らす。縦の区間が重なる線は 14px ずらす', () => {
    const out = run(FAN), n = byId(out.nodes), G = geoOf(out), c = n['a.c'];
    const ys = ['a.csv-c', 'a.api-c', 'a.sweep-c'].map(id => G[id].pts.at(-1).y);
    ys.forEach((y, i) => assert.ok(Math.abs(y - (c.y + c.h * (i + 1) / 4)) < 1, `入る点 ${i} が ${Math.round(y)}（${Math.round(c.y + c.h * (i + 1) / 4)} のはず）`));
    // 縦の区間が重なる 2 本（左の列の 1 つの箱から、右の列の 2 つの箱へ）は、折れる x が 14px 離れる
    const two = run({ columns: [{ nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'x', label: 'X' }] }, { nodes: [{ id: 'p', label: 'P' }, { id: 'q', label: 'Q' }] }],
      edges: [{ from: 'a', to: 'q' }, { from: 'x', to: 'p' }] });
    const v = byId(two.edges);
    assert.ok(Math.abs(v['a.a-q'].via[0][0] - v['a.x-p'].via[0][0]) >= 14, '縦の区間が重なる 2 本が同じ x で折れる');
    assertLinesClear(two);
  });

  test('束（stack）: 箱の幅と高さに 2×14px を足す。線は手前の箱の辺の真ん中につなぐ', () => {
    const out = run(FAN), n = byId(out.nodes), G = geoOf(out), w = n['a.w'], c = n['a.c'];
    assert.equal(w.stack, true);
    assert.equal(w.h, c.h + 28, '束の箱の高さに 28px 足していない');
    const front = { y: w.y, h: w.h - 28 };
    assert.ok(Math.abs(G['a.c-w'].pts.at(-1).y - (front.y + front.h / 2)) < 1, '入る線が手前の箱の真ん中でない');
    assert.ok(Math.abs((front.y + front.h / 2) - (c.y + c.h / 2)) < 1, '束の手前の箱が、列の高さにそろわない');
    const need = META.contentNeed(w, [{ text: w.label, size: w.size }], true, META.MARGIN, META.textUnits);
    assert.ok(need.w <= w.w + 1 && need.h <= w.h + 1, `束の箱が字より小さい（要る ${Math.round(need.w)}×${Math.round(need.h)} / ${w.w}×${w.h}）`);
  });

  test('行きと帰りの 2 本（逆向き）: 横の線は上下に分かれる（札があれば ±24px）。上の札は上、下の札は下', () => {
    const out = run({ edges: [{ from: 'browser', to: 'api', label: '質問' }, { from: 'api', to: 'browser', label: '答え' }] });
    const e = byId(out.edges), G = geoOf(out);
    const go = G['a.browser-api'].pts, back = G['a.api-browser'].pts;
    assert.ok(go.every(p => Math.abs(p.y - go[0].y) < 0.5) && back.every(p => Math.abs(p.y - back[0].y) < 0.5), '行きと帰りが横でない');
    assert.ok(Math.abs((back[0].y - go[0].y) - 48) < 1, `行きと帰りの間が ${back[0].y - go[0].y}px（48px のはず）`);
    assert.equal(e['a.browser-api'].labelPos, 'above');
    assert.equal(e['a.api-browser'].labelPos, 'below');
    const bare = geoOf(run({ edges: [{ from: 'browser', to: 'api' }, { from: 'api', to: 'browser' }] }));
    assert.ok(Math.abs((bare['a.api-browser'].pts[0].y - bare['a.browser-api'].pts[0].y) - 28) < 1, '札の無い行きと帰りの間が 28px でない');
    assertLinesClear(out);
  });

  test('線の札は線の横の字（横の線は上、縦の線は右、折れ線は最後の横の区間）', () => {
    const e = byId(run({}).edges), f = byId(run(FAN).edges);
    assert.equal(e['a.browser-api'].labelPos, 'above');
    assert.equal(f['a.w-q'].labelPos, 'right');
    assert.equal(f['a.c-w'].labelPos, 'above');
    // 折れ線: 入る辺に線が 1 本なら最後の横の区間（縦の区間の無い側）。両方の辺に線が並ぶなら、縦の区間の右（散らした線どうしは近く、横の札がかかる）
    const poly = e['a.usage-db'];
    assert.ok(poly.via, 'usage → db（高さが違う）が折れ線でない');
    assert.deepEqual([poly.labelSeg, poly.labelPos], [1, 'right']);
    const one = byId(run({ columns: [{ nodes: ['A', 'B'] }, { nodes: ['C'] }], edges: [{ from: 'A', to: 'C', label: '送る' }] }).edges)['a.1.1-2.1'];
    assert.ok(one.via);
    assert.deepEqual([one.labelSeg, one.labelPos], [-1, 'below']);
    // 散らした辺のいちばん下のまっすぐな線は、札を下に（上の隣の線にかからない）
    assert.equal(e['a.usage-slack'].via, undefined);
    assert.equal(e['a.usage-slack'].labelPos, 'below');
    const v = byId(run({ columns: [{ nodes: ['A', 'B'] }, { nodes: ['C'] }], edges: [{ from: 'A', to: 'B', label: '送る' }] }).edges);
    assert.equal(v['a.1.1-1.2'].labelPos, 'right');
  });

  test('列の見出しは控えめ（24px・太さ 600・列の左端にそろえる）', () => {
    const n = byId(run({}).nodes);
    ['a.head.1', 'a.head.2', 'a.head.3'].forEach((id, i) => {
      assert.equal(n[id].size, 24);
      assert.equal(n[id].weight, 600);
      assert.equal(n[id].align, 'left');
    });
    assert.equal(n['a.head.2'].x, n['a.api'].x);
  });

  test('箱の下の注記（note）と、英字の等幅（mono）', () => {
    const cols = COLUMNS.map((c, i) => (i ? c : { ...c, nodes: [c.nodes[0], { ...c.nodes[1], note: 'stg は無し' }] }));
    const withNote = run({ columns: cols }), m = byId(withNote.nodes), cr = m['a.cron'], note = m['a.cron.note'];
    assert.equal(note.kind, 'text');
    assert.equal(note.label, 'stg は無し');
    assert.equal(note.tone, 'muted');
    assert.ok(note.size >= 24);
    assert.ok(Math.abs(note.y - (cr.y + cr.h + DEPTH + 12)) < 1, `注記が箱の下 12px でない（${note.y - cr.y - cr.h - DEPTH}）`);
    assert.equal(note.x, cr.x);
    assertInArea(withNote.nodes, META.FIGURE_AREA, DEPTH);
    assertNoOverlap(withNote.nodes.filter(x => x.id !== 'a.cron'), GAP, DEPTH);
    assertLinesClear(withNote);
    // 注記のある列も、ほかの列と箱の高さがそろう（線がまっすぐのまま）
    assert.equal(byId(withNote.edges)['a.cron-usage'].via, undefined);
    const out = run(FAN), n = byId(out.nodes), e = byId(out.edges);
    assert.equal(n['a.c'].font, 'mono');
    assert.equal(e['a.c-w'].font, 'mono', '等幅の箱から出る線の札が等幅でない');
    assert.equal(n['a.occto'].font, undefined);
    assert.equal(e['a.w-q'].font, 'mono');
    assert.equal(e['a.w-occto'].font, undefined, '札の無い線に font');
  });


  test('箱は字（と ✓ の分）より大きい（build の「箱が小さいかもしれない」が出ない）', () => {
    const bare = EDGES.map(({ label, ...e }) => e);
    run({ store: { label: 'PostgreSQL', sub: 'Supabase', place: 'column' }, edges: bare }).nodes.concat(run(BASE2).nodes, run(FAN).nodes).filter(n => n.kind !== 'text').forEach(n => {
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
      assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `${n.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    });
  });

  test('線: 隣の列へは横（右の辺 → 左の辺）、同じ列の隣へは縦。線はほかの箱・札を横切らない', () => {
    const e = byId(run({}).edges);
    assert.equal(e['a.browser-api'].fromSide, 'r');
    assert.equal(e['a.browser-api'].toSide, 'l');
    assert.equal(e['a.api-db'].arrow, 'both');
    assertLinesClear(run({}));
    assertLinesClear(run({ area: [100, 270, 1300, 600] }));
    const v = run({ columns: [{ nodes: ['A', 'B'] }, { nodes: ['C'] }], edges: [{ from: 'A', to: 'B', label: '送る' }, { from: 'B', to: 'C' }, { from: 'A', to: 'C' }] });
    assert.equal(byId(v.edges)['a.1.1-1.2'].fromSide, 'b');
    assertLinesClear(v);
  });

  test('円柱が続く列も、置き場所に収まり重ならない（間隔は円柱の高さで決める）', () => {
    const area = [100, 270, 1720, 530];
    const out = run({ area, columns: [{ nodes: [{ label: 'A', store: true }, { label: 'B', store: true }, { label: 'C', store: true }] }, { nodes: ['D'] }], edges: [] });
    assertInArea(out.nodes, area, DEPTH);
    assertNoOverlap(out.nodes, GAP, DEPTH);
  });

  test('札の長い線は、列のあいだを札の幅＋両側 8px（厚みを含む）以上にする（入らなければエラー）', () => {
    const cols = [{ nodes: ['A'] }, { nodes: ['B'] }, { nodes: ['C'] }];
    const edges = [{ from: 'A', to: 'B', label: 'データを読む' }, { from: 'B', to: 'C', label: 'データを書く' }];
    // 横の札（枠の無い字。lib.js の SIDE_LABEL: 21px・縁取り 8px のとき幅 134px）＋ 両側 23px（厚み 8・余白 8・矢印の半分 7）＋2 → あいだ × 2 ＋ 列 240px × 3 ＋ 厚み
    // （21px のとき 182 × 2 ＋ 720 ＋ 8 ＝ 1092px。札の字の大きさは SIDE_LABEL から読むので、字を大きくしてもこの見方のまま）
    const S = E.EP.lib.SIDE_LABEL, room = size => size + 2 * (DEPTH + META.MARGIN.badge + 7) + 2;
    const wide = 2 * room(Math.ceil(META.textUnits('データを読む') * S.size + S.pad)) + 3 * 240 + DEPTH;
    assertLinesClear(run({ area: [100, 270, wide + 8, 600], columns: cols, edges }));
    assertFigureError(() => run({ area: [100, 270, wide - 12, 600], columns: cols, edges }), [SCENE_FILE, '図 a', '置き場所に入らない', '幅']);
    // 縦の線の横の札（高さ SIDE_LABEL.h。28px のとき行のあいだ 76px）→ 104 ＋ 2 ×（104 ＋ 76）＋ 厚み 8 ＝ 472px
    const high = 104 + 2 * (104 + Math.max(GAP + DEPTH, room(S.h))) + DEPTH;
    const tall = [{ nodes: ['A', 'B', 'C'] }, { nodes: ['D'] }], down = [{ from: 'A', to: 'B', label: '送る' }, { from: 'B', to: 'C', label: '送る' }];
    assertLinesClear(run({ area: [100, 270, 1720, high + 8], columns: tall, edges: down }));
    assertFigureError(() => run({ area: [100, 270, 1720, high - 12], columns: tall, edges: down }), [SCENE_FILE, '図 a', '置き場所に入らない', '高さ']);
  });

  test('列のあいだは、札のある線でもアイコンの packet が箱と札に重ならない長さ', () => {
    const out = run({});
    assertPacketClear(out, out.edges.map(e => e.id), PACKET_BOX.icon);
    const fan = run(FAN);
    assertPacketClear(fan, fan.edges.filter(e => !e.id.endsWith('-q')).map(e => e.id), PACKET_BOX.icon);
  });

  test('edit・omit が効く（箱を消すと、その線も消える）', () => {
    const out = run({ edit: { 'a.api': { sub: 'Vercel（東京）' } }, omit: ['a.slack'] });
    const n = byId(out.nodes);
    assert.equal(n['a.api'].sub, 'Vercel（東京）');
    assert.equal(n['a.slack'], undefined);
    assert.ok(!out.edges.some(e => e.id === 'a.usage-slack'));
  });
});

describe('arch: データの間違い', () => {
  test('数が多すぎる（列は 4 個まで・列の箱は 4 個まで・線は 12 本まで）', () => {
    const five = Array.from({ length: 5 }, (_, i) => ({ nodes: [`箱${i}`] }));
    assertFigureError(() => run({ columns: five, edges: [] }), [SCENE_FILE, '図 a', 'columns は 4 個まで', '5 個']);
    assertFigureError(() => run({ columns: [{ nodes: ['A', 'B', 'C', 'D', 'E'] }, { nodes: ['F'] }], edges: [] }), [SCENE_FILE, '図 a', 'columns[0].nodes は 4 個まで']);
    const many = Array.from({ length: 13 }, () => ({ from: 'browser', to: 'api' }));
    assertFigureError(() => run({ edges: many }), [SCENE_FILE, '図 a', 'edges は 12 本まで', '13']);
  });
  test('columns・nodes・label が無い／列が 1 つだけ', () => {
    assertFigureError(() => run({ columns: undefined }), [SCENE_FILE, '図 a', 'columns']);
    assertFigureError(() => run({ columns: [{ nodes: ['A'] }], edges: [] }), [SCENE_FILE, '図 a', 'columns は 2〜4 個']);
    assertFigureError(() => run({ columns: [{ nodes: [] }, { nodes: ['A'] }], edges: [] }), [SCENE_FILE, '図 a', 'columns[0].nodes']);
    assertFigureError(() => run({ columns: [{ nodes: [{ icon: 'server' }] }, { nodes: ['A'] }], edges: [] }), [SCENE_FILE, '図 a', 'columns[0].nodes[0]', 'label']);
  });
  test('名前が重なる・知らない項目', () => {
    assertFigureError(() => run({ columns: [{ nodes: [{ id: 'x', label: 'A' }] }, { nodes: [{ id: 'x', label: 'B' }] }], edges: [] }), [SCENE_FILE, '図 a', 'id「x」が重なる']);
    assertFigureError(() => run({ columns: [{ nodes: [{ label: 'A', color: 'red' }] }, { nodes: ['B'] }], edges: [] }), [SCENE_FILE, '図 a', '知らない項目「color」']);
  });
  test('線の from・to が無い箱／隣でない箱をつなぐ', () => {
    assertFigureError(() => run({ edges: [{ from: 'browser', to: 'nowhere' }] }), [SCENE_FILE, '図 a', 'edges[0]', '「nowhere」という箱は無い']);
    assertFigureError(() => run({ edges: [{ from: 'browser', to: 'db' }] }), [SCENE_FILE, '図 a', 'edges[0]', '隣の列']);
    assertFigureError(() => run({ columns: [{ nodes: ['A', 'B', 'C'] }, { nodes: ['D'] }], edges: [{ from: 'A', to: 'C' }] }), [SCENE_FILE, '図 a', 'edges[0]', '隣の列']);
    assertFigureError(() => run({ edges: [{ from: 'browser', to: 'api' }, { from: 'browser', to: 'api' }] }), [SCENE_FILE, '図 a', 'edges[1]', '重なる']);
    assertFigureError(() => run({ edges: [{ from: 'browser', to: 'api', arrow: 'both' }, { from: 'api', to: 'browser' }] }), [SCENE_FILE, '図 a', 'edges[1]', '重なる']);
  });
  // 線の名前は <from>-<to>。箱の id に - があると、別の線や箱が同じ名前になる（a→b-c と a-b→c は「a-b-c」）。行きと帰りの重なりとは別の文で、直し方を出す
  test('線の名前（<from>-<to>）が、ほかの線・箱の名前と同じになるなら止まる（名前に - を使わない）', () => {
    const columns = [{ nodes: [{ id: 'a', label: 'A' }, { id: 'a-b', label: 'AB' }] }, { nodes: [{ id: 'b-c', label: 'BC' }, { id: 'c', label: 'C' }] }];
    const err = assertFigureError(() => run({ columns, edges: [{ from: 'a', to: 'b-c' }, { from: 'a-b', to: 'c' }] }),
      [SCENE_FILE, '図 a', 'edges[1]', '「a-b-c」', 'a から b-c への線', '- を使わない']);
    assert.ok(!err.message.includes('重なる') && !err.message.includes('型の layout'), err.message);
    const box = [{ nodes: [{ id: 'a', label: 'A' }] }, { nodes: [{ id: 'b', label: 'B' }, { id: 'a-b', label: 'AB' }] }];
    assertFigureError(() => run({ columns: box, edges: [{ from: 'a', to: 'b' }] }), [SCENE_FILE, '図 a', 'edges[0]', '「a-b」', '箱 a-b', '- を使わない']);
  });
  test('sub は文字（箱・store。数などはエラー）', () => {
    assertFigureError(() => run({ columns: [{ nodes: [{ label: 'A', sub: 5 }] }, { nodes: ['B'] }], edges: [] }), [SCENE_FILE, '図 a', 'columns[0].nodes[0].sub', '文字']);
    assertFigureError(() => run({ store: { label: 'DB', sub: 5 } }), [SCENE_FILE, '図 a', 'store.sub', '文字']);
  });
  // 以前は斜めの線が X に交わり、札が重なってエラーだった。直角の折れ線は縦の区間を 14px ずらし、札は入る側の横の区間に置くので、交わっても札にかからない
  test('隣の列のあいだで札のある 2 本の線が交わっても、直角の折れ線の札はほかの線・札にかからない', () => {
    const columns = [{ nodes: [{ id: 'n00', label: '受付', icon: 'cloud' }, { id: 'n01', label: '送る' }, { id: 'n02', label: 'キュー' }] },
      { nodes: [{ id: 'n10', label: 'ログ' }, { id: 'n11', label: '保存' }] }];
    const x = run({ columns, edges: [{ from: 'n02', to: 'n10', label: '書く' }, { from: 'n11', to: 'n01', label: '読む' }] });
    const e = byId(x.edges);
    assert.ok(Math.abs(e['a.n02-n10'].via[0][0] - e['a.n11-n01'].via[0][0]) >= 14, '縦の区間が重なる');
    assertLinesClear(x);
    assertLinesClear(run({ columns: [{ nodes: ['A', 'B'] }, { nodes: ['C', 'D'] }], edges: [{ from: 'A', to: 'D', label: '書く' }, { from: 'B', to: 'C', label: '読む' }] }));
  });
  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [100, 270, 700, 600] }), [SCENE_FILE, '図 a', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [100, 270, 1700, 200] }), [SCENE_FILE, '図 a', '置き場所に入らない', '高さ']);
  });
});

describe('arch: 決まった動き', () => {
  const motionOf = (step, extra) => run(extra || {}, { steps: [{ caption: '一', motion: [step] }] }).steps[0];
  const atOf = (s, id) => s.motion.find(m => m.on === id && m.do !== 'ripple').at;

  test('reveal: 左の列から箱が出る → 線が伸びて次の列の箱が出る（見出しは列の最初の箱と一緒）', () => {
    const s = motionOf({ do: 'reveal', on: 'a', at: 0.2 });
    assert.equal(atOf(s, 'a.browser'), 0.2);
    assert.equal(atOf(s, 'a.head.1'), 0.2);
    assert.ok(atOf(s, 'a.cron') > atOf(s, 'a.browser'));
    assert.ok(atOf(s, 'a.browser-api') < atOf(s, 'a.api'), '線が先に伸びない');
    assert.ok(atOf(s, 'a.api') > atOf(s, 'a.cron'), '2 列目が 1 列目より先に出る');
    assert.ok(atOf(s, 'a.db') > atOf(s, 'a.usage'));
    assert.equal(s.motion.find(m => m.on === 'a.browser-api').do, 'grow');
    assert.equal(s.set['a.browser-api'], 'plain');
  });

  test('reveal: 図の下の円柱は全部の列のあと。つながる線が伸びてから円柱が出る。注記は箱と一緒', () => {
    const s = motionOf({ do: 'reveal', on: 'a', at: 0.2 }, FAN);
    const last = Math.max(...['a.csv', 'a.c', 'a.w', 'a.occto'].map(id => atOf(s, id)));
    assert.ok(atOf(s, 'a.q') > last, '円柱が列の箱より先に出る');
    ['a.c-q', 'a.w-q'].forEach(id => assert.ok(atOf(s, id) < atOf(s, 'a.q'), `${id} が円柱より後に伸びる`));
    assert.equal(atOf(s, 'a.c-q'), atOf(s, 'a.w-q'), '円柱へ下りる線が同時に伸びない');
    const b = motionOf({ do: 'reveal', on: 'a', at: 0.2 }, BASE2);
    assert.equal(atOf(b, 'a.web.note'), atOf(b, 'a.web'), '注記が箱と一緒に出ない');
    // 合流する折れ線は同じ拍で一緒に伸びる
    assert.equal(atOf(s, 'a.csv-c'), atOf(s, 'a.sweep-c'));
  });

  test('trace（path）: 線の上を札が順に流れる。通った箱は済み、最後の箱は今ここ。逆向きの線は reverse', () => {
    const s = motionOf({ do: 'trace', on: 'a', path: ['browser', 'api', 'db'], text: '質問' });
    const pk = s.motion.filter(m => m.do === 'packet');
    assert.deepEqual(pk.map(m => m.on), ['a.browser-api', 'a.api-db']);
    assert.ok(pk[1].at > pk[0].at);
    assert.equal(pk[0].text, '質問');
    assert.equal(s.set['a.browser'], 'done');
    assert.equal(s.set['a.api'], 'done');
    assert.equal(s.set['a.db'], 'active');
    assert.ok(s.delay['a.db'] > s.delay['a.api']);
    assertTracedEdges(s, ['a.browser-api', 'a.api-db']);
    const back = motionOf({ do: 'trace', on: 'a', path: ['a.db', 'a.api'], text: '答え' });
    const p = back.motion.find(m => m.do === 'packet');
    assert.equal(p.on, 'a.api-db');
    assert.equal(p.reverse, true);
    // 逆向きの線は、伸びる向き（始点から）が札と逆になるので、札が着いてから光る
    assert.equal(back.set['a.api-db'], 'active');
    assert.ok(!back.motion.some(m => m.do === 'grow' && m.on === 'a.api-db'));
    assert.ok(back.delay['a.api-db'] >= p.at + p.dur - 1e-9);
  });

  test('trace（path なし）: 全部の線を、左の列から順に流れる（アイコンの札）', () => {
    const s = motionOf({ do: 'trace', on: 'a' });
    const pk = s.motion.filter(m => m.do === 'packet');
    assert.equal(pk.length, 5);
    assert.ok(pk.every(m => m.icon === 'arrow' && !m.text));
    const at = id => pk.find(m => m.on === id).at;
    assert.ok(at('a.api-db') > at('a.browser-api'));
    assert.equal(at('a.browser-api'), at('a.cron-usage'));
    assert.equal(s.set['a.db'], 'active');
    assert.equal(s.set['a.usage'], 'done');
    assertTracedEdges(s, pk.map(m => m.on));
  });

  test('trace の間違い: つながっていない・同じ箱が 2 回・札が線に収まらない', () => {
    assertFigureError(() => motionOf({ do: 'trace', on: 'a', path: ['browser', 'db'] }), [SCENE_FILE, '図 a', 'path', 'browser', 'db', '線が無い']);
    assertFigureError(() => motionOf({ do: 'trace', on: 'a', path: ['browser', 'api', 'browser'] }), [SCENE_FILE, '図 a', 'path', '2 回']);
    assertFigureError(() => motionOf({ do: 'trace', on: 'a', path: ['browser', 'api'], text: 'とても長い札の字をここに書く' }), [SCENE_FILE, '図 a', '札', 'browser-api']);
    // 縦の線の横の札（線から 26px）には、字の札（幅の半分が 26px を超える）が重なる。縦の線を通る trace はアイコンだけ
    assertFigureError(() => motionOf({ do: 'trace', on: 'a', path: ['api', 'db'], text: '読む' }, BASE2), [SCENE_FILE, '図 a', 'api-db', 'アイコンだけ']);
    motionOf({ do: 'trace', on: 'a', path: ['api', 'db'] }, BASE2);
    // 円柱との間が狭い（3 段の列で高さが足りず、円柱とのあいだを must で並べた）と、いちばん下の箱から円柱へ下りる線は札が通れない。
    // 高くする直し方を出す（並べるのは通る）
    const low = { area: [100, 270, 1720, 420], columns: [{ nodes: [{ id: 'p', label: 'P' }, { id: 'b', label: 'B' }] }, { nodes: [{ id: 'c', label: 'C' }] }],
      edges: [{ from: 'b', to: 'db' }], store: { id: 'db', label: 'DB' } };
    run(low);
    assertFigureError(() => motionOf({ do: 'trace', on: 'a', path: ['b', 'db'] }, low), [SCENE_FILE, '図 a', 'b-db', '収まらない', '高く']);
  });

  test('trace: 折れ線と、円柱へ下りる縦の線も札が通る', () => {
    const s = motionOf({ do: 'trace', on: 'a', path: ['csv', 'c', 'w'] }, FAN);
    assert.deepEqual(s.motion.filter(m => m.do === 'packet').map(m => m.on), ['a.csv-c', 'a.c-w']);
    assertTracedEdges(s, ['a.csv-c', 'a.c-w']);
    const b = motionOf({ do: 'trace', on: 'a', path: ['web', 'api', 'worker', 'db'] }, BASE2);
    assert.deepEqual(b.motion.filter(m => m.do === 'packet').map(m => m.on), ['a.web-api', 'a.api-worker', 'a.worker-db']);
    assert.equal(b.set['a.db'], 'active');
    assertTracedEdges(b, ['a.web-api', 'a.api-worker', 'a.worker-db']);
    const out = run(BASE2);
    assertPacketClear(out, out.edges.map(e => e.id), PACKET_BOX.icon);
  });

  // path なしの trace: 札が箱に着いてから、その箱から次の線へ出る（同じ列の縦の線 web→auth と、その先の横の線 auth→api を同時に流さない）
  test('trace（path なし）: 根の箱から何本目の線で着くかの順に流す（着く前の箱から札が出ない）', () => {
    const V = { columns: [{ nodes: [{ id: 'web', label: 'Web' }, { id: 'auth', label: '認証' }] }, { nodes: [{ id: 'api', label: 'API' }] }],
      edges: [{ from: 'web', to: 'auth' }, { from: 'auth', to: 'api' }], area: [100, 252, 1720, 620] };
    const s = run(V, { steps: [{ caption: '一', motion: [{ do: 'trace', on: 'a' }] }] }).steps[0];
    const pk = id => s.motion.find(m => m.do === 'packet' && m.on === id);
    assert.ok(pk('a.auth-api').at >= pk('a.web-auth').at + pk('a.web-auth').dur - 1e-9, `auth→api（${pk('a.auth-api').at}）が web→auth の札が着く前（${pk('a.web-auth').at}＋${pk('a.web-auth').dur}）に出る`);
    assert.ok(s.delay['a.auth'] <= pk('a.auth-api').at, '認証の箱が光る前に札が出る');
    assert.equal(s.set['a.auth'], 'done');
    assert.equal(s.set['a.api'], 'active');
  });

  test('trace の text（札の字）は文字（数などはエラー）', () => {
    assertFigureError(() => motionOf({ do: 'trace', on: 'a', text: 5 }), [SCENE_FILE, '図 a', 'trace の text', '文字']);
  });

  // 同じ列の縦の線（kind 'v'）は、行の間隔を札（packet）の要る長さまで取る（以前は上限 gap＋60px で、どの area でも trace できなかった）
  test('trace: 同じ列の縦の線も流せる（path に縦の線・path なし・縦の線に札）。場所が足りなければ、高さの直し方を出す', () => {
    const V = { columns: [{ nodes: [{ id: 'web', label: 'Web' }, { id: 'auth', label: '認証' }] }, { nodes: [{ id: 'api', label: 'API' }] }],
      edges: [{ from: 'web', to: 'auth' }, { from: 'auth', to: 'api' }], area: [100, 252, 1720, 620] };
    const tr = (extra, motion) => run({ ...V, ...extra }, { steps: [{ caption: '一', motion: [{ do: 'trace', on: 'a', ...motion }] }] });
    const out = tr({}, { path: ['a.web', 'a.auth', 'a.api'] });
    assertTracedEdges(out.steps[0], ['a.web-auth', 'a.auth-api']);
    assertPacketClear(out, ['a.web-auth', 'a.auth-api'], PACKET_BOX.icon);
    tr({}, {});
    const lab = tr({ edges: [{ from: 'web', to: 'auth', label: '確かめる' }, { from: 'auth', to: 'api' }] }, {});
    assertLinesClear(lab);
    assertPacketClear(lab, ['a.web-auth'], PACKET_BOX.icon);
    // 低い area: 並べるのは通り（packet の分を取らない）、trace で、高くする直し方を出して止まる
    const low = { area: [100, 270, 1720, 330] };
    run({ ...V, ...low });
    assertFigureError(() => tr(low, {}), [SCENE_FILE, '図 a', '線 web-auth', '収まらない', '高く']);
  });

  test('trace の札の見張りは edit のあとの場所で見る（edit の dy で箱を離すと通る）', () => {
    const V = { columns: [{ nodes: [{ id: 'web', label: 'Web' }, { id: 'auth', label: '認証' }] }, { nodes: [{ id: 'api', label: 'API' }] }],
      edges: [{ from: 'web', to: 'auth' }, { from: 'auth', to: 'api' }], area: [100, 270, 1720, 330] };
    const tr = extra => run({ ...V, ...extra }, { steps: [{ caption: '一', motion: [{ do: 'trace', on: 'a', path: ['a.web', 'a.auth'] }] }] });
    assertFigureError(() => tr({}), [SCENE_FILE, '線 web-auth']);
    tr({ edit: { 'a.web': { dy: -60 } } });
  });

  test('build と同じ検証の通る部品だけになる（normalizeScene で秒数が決まる）', () => {
    const raw = { no: 1, title: '見出し', figures: [{ ...ARCH }], steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'a' }] }, { caption: '二', motion: [{ do: 'trace', on: 'a', path: ['browser', 'api', 'db'], text: '質問' }] }] };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do))));
    assert.ok(sc.dur > 5 && sc.dur < 25, `場面 ${sc.dur} 秒`);
  });
});

// ---------------------------------------------------------------- 保管所の形を選ぶ（2026-12-09 user「可変にして資料によるやろ」）
// 保管所（列の store: true・図の下の store）は、図ごと（storeShape）と箱ごと（shape）に、円柱（既定）か左右が開いた横長の長方形
// （元の tech・DFD の形）を選べる。箱ごとの shape が図ごとの storeShape に勝つ。開いた長方形はふたと底が無いので、列の箱と同じ高さ
describe('arch: 保管所の形（storeShape・shape）', () => {
  const parts = out => ({ nodes: out.nodes, edges: out.edges });   // 並べた結果（場面に残る図のデータ〈storeShape〉は外す）
  const need = n => META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
  const withDb = extra => COLUMNS.map((c, i) => (i === 2 ? { ...c, nodes: [{ ...c.nodes[0], ...extra }, c.nodes[1]] } : c));

  test('既定は円柱。storeShape: cylinder は既定と同じ', () => {
    assert.deepEqual(parts(run({ storeShape: 'cylinder' })), parts(run({})));
    assert.deepEqual(parts(run({ ...FAN, storeShape: 'cylinder' })), parts(run(FAN)));
  });

  test('storeShape: open で、列の保管所も図の下の保管所も左右の開いた長方形。並べ方の決まりを保つ', () => {
    const a = run({ storeShape: 'open' }), n = byId(a.nodes);
    assert.equal(n['a.db'].shape, 'open');
    assert.equal(n['a.db'].head, undefined);
    assert.equal(n['a.db'].h, n['a.slack'].h, '開いた長方形が列の箱と同じ高さでない（円柱のふたの分を足した）');
    const f = run({ ...FAN, storeShape: 'open' });
    assert.equal(byId(f.nodes)['a.q'].shape, 'open');
    [[a, META.FIGURE_AREA], [f, TALL], [run({ ...BASE2, storeShape: 'open' }), META.FIGURE_AREA]].forEach(([out, area]) => {
      assertInArea(out.nodes, area, DEPTH);
      assertNoOverlap(out.nodes.filter(x => !x.id.endsWith('.note')), GAP, DEPTH);
      assertLinesClear(out);
      out.nodes.filter(x => x.shape === 'open').forEach(x => assert.ok(need(x).w <= x.w + 1 && need(x).h <= x.h + 1, `${x.id}: 要る ${Math.round(need(x).w)}×${Math.round(need(x).h)} / ${x.w}×${x.h}`));
    });
    assertPacketClear(a, a.edges.map(e => e.id), PACKET_BOX.icon);
  });

  test('箱ごとの shape が storeShape に勝つ', () => {
    assert.equal(byId(run({ columns: withDb({ shape: 'open' }) }).nodes)['a.db'].shape, 'open');
    assert.equal(byId(run({ columns: withDb({ shape: 'cylinder' }), storeShape: 'open' }).nodes)['a.db'].shape, 'cylinder');
    assert.equal(byId(run({ ...FAN, store: { ...FAN.store, shape: 'open' } }).nodes)['a.q'].shape, 'open');
    assert.equal(byId(run({ ...FAN, storeShape: 'open', store: { ...FAN.store, shape: 'cylinder' } }).nodes)['a.q'].shape, 'cylinder');
    assert.equal(byId(run({ store: { label: 'PostgreSQL', place: 'column', shape: 'open' }, edges: [] }).nodes)['a.store'].shape, 'open');
  });

  test('storeShape・shape の間違いで止まる（値と、書ける箱）', () => {
    assertFigureError(() => run({ storeShape: 'box' }), [SCENE_FILE, '図 a', 'storeShape', 'cylinder', 'open']);
    assertFigureError(() => run({ columns: withDb({ shape: 'circle' }) }), [SCENE_FILE, '図 a', 'columns[2].nodes[0]', 'shape', 'cylinder', 'open']);
    assertFigureError(() => run({ ...FAN, store: { ...FAN.store, shape: 'box' } }), [SCENE_FILE, '図 a', 'store.shape']);
    const plainShape = COLUMNS.map((c, i) => (i === 0 ? { ...c, nodes: [{ ...c.nodes[0], shape: 'open' }, c.nodes[1]] } : c));
    assertFigureError(() => run({ columns: plainShape }), [SCENE_FILE, '図 a', 'columns[0].nodes[0]', 'shape', 'store']);
  });
});
