// 型 state（状態遷移図）のテスト: 開始の丸 → 状態を左から右へ 1 列。往復の 2 本は上下の弧、先へ飛ぶ線は上の弧、戻る線は下の弧（元の tech の 39.png）。
// 下の段の状態は、真上の状態とは縦の線、ほかの列の上の段の状態とは斜めのまっすぐな線でつなぐ。線の札は線の横の字。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, edgeGeometries, assertLinesClear as linesClear, assertPacketClear as packetClear, assertTracedEdges, PACKET_BOX } from '../helpers/figures.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const STATES = [
  { name: 'pending', sub: 'ログイン待ち' },
  { name: 'active', sub: '使える' },
  { name: 'error', sub: '止まった', stop: true },
];
const TRANS = [
  { from: 'pending', to: 'active', label: 'ログイン' },
  { from: 'active', to: 'error', label: '失敗' },
  { from: 'error', to: 'active', label: '再認証' },
];
const ST = { id: 's', type: 'state', states: STATES, transitions: TRANS, start: { to: 'pending' } };
const assertLinesClear = out => linesClear(E, out);
const assertPacketClear = (out, ids, pw) => packetClear(E, out, ids, pw);
const run = (extra, sceneExtra) => expandOne(META, { ...ST, ...extra }, sceneExtra);
const TALL = [100, 250, 1720, 630]; // ステージの高さいっぱい（上下 2 段ずつの弧）
// 線の多い形: 先へ飛ぶ線 1 本（上の弧）・戻る線 1 本（下の弧。下の段との縦の線を越える）・下の段 1 つ（行き来する縦の線 2 本）。
// 弧の入れ子（往復の弧の外を回る弧）は「片道の戻る線は下の弧…」で見る（弧は 2 次の曲線で端の近くが低いので、入れ子は高さを取る）
const BUSY = {
  states: [{ name: 'a' }, { name: 'b' }, { name: 'c' }, { name: 'x', sub: '止めた', pos: 'bottom', stop: true }, { name: 'd' }],
  transitions: [
    { from: 'a', to: 'b', label: '取る' }, { from: 'b', to: 'c', label: '進む' }, { from: 'c', to: 'd', label: '終える' },
    { from: 'a', to: 'c', label: '飛ばす' },
    { from: 'd', to: 'a', label: 'やり直す' },
    { from: 'c', to: 'x', label: '止める' }, { from: 'x', to: 'c', label: '再開' },
  ],
  start: 'a',
};

// 元の 39.png の形: queued ⇄ running → done、running の下に stopped、stopped から queued へ点線の斜めの線。開始の丸の上に「受付」
const JOB = {
  states: [{ name: 'queued', sub: '待ち' }, { name: 'running', sub: '処理中' }, { name: 'stopped', sub: '止めた', stop: true, pos: 'bottom' }, { name: 'done', sub: '完了' }],
  transitions: [
    { from: 'queued', to: 'running', label: 'W が取る' }, { from: 'running', to: 'queued', label: '45 分で譲る' },
    { from: 'running', to: 'done', label: '全部を処理' }, { from: 'running', to: 'stopped', label: '証明書切れ' },
    { from: 'stopped', to: 'queued', label: '原因が解消', dotted: true },
  ],
  start: { to: 'queued', label: '受付' },
};
const NARROW_TALL = [100, 260, 1300, 620];
const cy = n => n.y + n.h / 2;
// 線の横の札が、自分の線にかからない（線の上を 2px ごとに見て、札の四角〈2px 内側〉に入らない）
const ownLabelClear = (out, id) => {
  const g = byId(edgeGeometries(E, out).map(x => ({ id: x.e.id, pts: x.geo.pts, label: x.label })))[id], r = g.label;
  for (let i = 1; i < g.pts.length; i++) {
    const a = g.pts[i - 1], b = g.pts[i], k = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2);
    for (let j = 0; j <= k; j++) {
      const x = a.x + (b.x - a.x) * j / k, y = a.y + (b.y - a.y) * j / k;
      assert.ok(!(x > r.x + 2 && x < r.x + r.w - 2 && y > r.y + 2 && y < r.y + r.h - 2), `線 ${id} が自分の札にかかる（${Math.round(x)},${Math.round(y)}）`);
    }
  }
};
const geoOf = out => byId(edgeGeometries(E, out).map(g => ({ id: g.e.id, pts: g.geo.pts, label: g.label })));

describe('state: 並べ方', () => {
  test('名前が決まる（状態は name、開始の丸は start、線は <from>-<to>）。start は文字でも書ける', () => {
    const out = run({});
    assert.deepEqual(out.nodes.map(n => n.id).sort(), ['s.active', 's.error', 's.pending', 's.start']);
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['s.active-error', 's.error-active', 's.pending-active', 's.start-pending']);
    assert.deepEqual(run({ start: 'pending' }).nodes.map(n => n.id).sort(), ['s.active', 's.error', 's.pending', 's.start']);
    assert.deepEqual(run({ start: undefined }).nodes.map(n => n.id).sort(), ['s.active', 's.error', 's.pending']);
  });

  test('既定の置き場所（ステージ）と、決めた置き場所に収まる（厚みを含む）', () => {
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
    const area = [100, 270, 1300, 600];
    assertInArea(run({ area }).nodes, area, DEPTH);
    assertInArea(run({ ...JOB, area }).nodes, area, DEPTH);
    // BUSY は戻る線の弧の札の真下に、下の段と行き来する縦の線の札が来るので、縦の線の札を弧の札より下へ下ろす分だけ高さが要る
    assertInArea(run({ ...BUSY, area: NARROW_TALL }).nodes, NARROW_TALL, DEPTH);
  });

  test('箱どうしが重ならない（厚みを含めて 24px 以上空く。開始の丸の上の字は丸から 12px で、ほかの箱からは 24px）', () => {
    assertNoOverlap(run({}).nodes, GAP, DEPTH);
    assertNoOverlap(run(BUSY).nodes, GAP, DEPTH);
    const job = run(JOB).nodes;
    assertNoOverlap(job.filter(n => n.id !== 's.start.label'), GAP, DEPTH);
    assertNoOverlap(job.filter(n => n.id !== 's.start'), GAP, DEPTH);
  });

  test('状態は左から右へ 1 列（高さがそろう）。開始は小さな塗りつぶしの丸（UML の黒丸）で、最初の状態の左', () => {
    const n = byId(run({}).nodes);
    assert.ok(n['s.active'].x > n['s.pending'].x + n['s.pending'].w);
    assert.ok(n['s.error'].x > n['s.active'].x + n['s.active'].w);
    ['s.active', 's.error', 's.start'].forEach(id => assert.ok(Math.abs(cy(n[id]) - cy(n['s.pending'])) < 1, `${id} の高さがそろわない`));
    assert.equal(n['s.start'].shape, 'circle');
    assert.equal(n['s.start'].solid, true, '開始が塗りつぶしの丸でない（白い輪は「終わり」〈BPMN の終了〉と読まれる）');
    assert.ok(!n['s.start'].thick, '開始が太い輪郭（終わりの印）');
    assert.equal(n['s.start'].w, n['s.start'].h);
    assert.ok(n['s.start'].w <= 48, '開始の丸が大きい');
    assert.ok(n['s.start'].x + n['s.start'].w < n['s.pending'].x);
    assert.equal(n['s.pending'].label, 'pending');
    assert.equal(byId(run({ states: [{ name: 'pending', label: '待ち' }, ...STATES.slice(1)] }).nodes)['s.pending'].label, '待ち');
  });

  test('往復の 2 本は上下の弧（行きは上の辺どうしを上へ、帰りは下の辺どうしを下へふくらむ）。往復の無い右隣はまっすぐ', () => {
    const out = run(JOB), n = byId(out.nodes), e = byId(out.edges), G = geoOf(out);
    const go = e['s.queued-running'], back = e['s.running-queued'];
    assert.ok(go.curve > 0 && back.curve > 0, '往復が弧でない');
    assert.deepEqual([go.fromSide, go.toSide, back.fromSide, back.toSide], ['t', 't', 'b', 'b']);
    assert.equal(go.via, undefined);
    assert.equal(back.via, undefined);
    const top = Math.min(n['s.queued'].y, n['s.running'].y), bottom = Math.max(n['s.queued'].y + n['s.queued'].h, n['s.running'].y + n['s.running'].h) + DEPTH;
    G['s.queued-running'].pts.forEach(p => assert.ok(p.y < top, `行きの弧が箱の上の辺より下（${Math.round(p.y)}）`));
    G['s.running-queued'].pts.forEach(p => assert.ok(p.y > bottom, `帰りの弧が箱の下の辺（厚みを含む）より上（${Math.round(p.y)}）`));
    // 弧の端は、相手の箱に近い側（行きは queued の右寄り → running の左寄り）
    const q = n['s.queued'], r = n['s.running'];
    assert.ok(G['s.queued-running'].pts[0].x > q.x + q.w / 2 && G['s.queued-running'].pts.at(-1).x < r.x + r.w / 2, '行きの弧の端が相手から遠い');
    assert.equal(e['s.running-done'].curve, undefined, '往復の無い右隣が弧');
    assert.equal(e['s.running-done'].fromSide, 'r');
    assert.equal(e['s.start-queued'].curve, undefined);
  });

  test('片道の戻る線は下の弧、先へ飛ぶ線は上の弧（入れ子の弧は内の弧の札の上を通る）', () => {
    // 上下 2 段ずつの弧は、線の横の札を 24px（高さ 32）にしてから既定の高さ 600px に入らない（約 623px）のでステージの高さいっぱいの area で
    const out = run({ transitions: TRANS.concat([{ from: 'pending', to: 'error', label: '失効' }, { from: 'error', to: 'pending', label: '作り直す' }]), area: TALL });
    const n = byId(out.nodes), e = byId(out.edges), G = geoOf(out);
    const top = Math.min(...['s.pending', 's.active', 's.error'].map(id => n[id].y));
    const bottom = Math.max(...['s.pending', 's.active', 's.error'].map(id => n[id].y + n[id].h)) + DEPTH;
    const skip = e['s.pending-error'], back = e['s.error-pending'];
    assert.ok(skip.curve > 0 && back.curve > 0);
    assert.deepEqual([skip.fromSide, skip.toSide, back.fromSide, back.toSide], ['t', 't', 'b', 'b']);
    G['s.pending-error'].pts.forEach(p => assert.ok(p.y < top));
    G['s.error-pending'].pts.forEach(p => assert.ok(p.y > bottom));
    const apex = id => Math.min(...G[id].pts.map(p => p.y)), low = id => Math.max(...G[id].pts.map(p => p.y));
    assert.ok(apex('s.pending-error') < G['s.active-error'].label.y, '飛ぶ線の弧が、内の弧の札より低い');
    assert.ok(low('s.error-pending') > G['s.error-active'].label.y + G['s.error-active'].label.h, '戻る線の弧が、内の弧の札より高い');
    assertLinesClear(out);
  });

  test('線の札は線の横の字（右隣・上の弧は上、下の弧は下、縦の線は右、斜めの線は外側の横）', () => {
    const e = byId(run(JOB).edges);
    assert.equal(e['s.queued-running'].labelPos, 'above');
    assert.equal(e['s.running-queued'].labelPos, 'below');
    assert.equal(e['s.running-done'].labelPos, 'above');
    assert.equal(e['s.running-stopped'].labelPos, 'right');
    // 斜めの線の札は外側（左上へ向かう線なら、立っていれば左・寝ていれば下）。どちらでも自分の線にかからない
    assert.ok(['left', 'below'].includes(e['s.stopped-queued'].labelPos), e['s.stopped-queued'].labelPos);
    assert.equal(byId(run({ ...JOB, area: [100, 270, 1380, 600] }).edges)['s.stopped-queued'].labelPos, 'left', '詰めた置き場所（立った線）で札が左でない');
    [run(JOB), run({ ...JOB, area: [100, 270, 1380, 600] }), run({ ...JOB, area: [100, 270, 1300, 600] })].forEach(out => ownLabelClear(out, 's.stopped-queued'));
    assert.equal(e['s.start-queued'].labelPos, undefined, '札の無い線に labelPos');
    const busy = byId(run(BUSY).edges);
    assert.equal(busy['s.a-c'].labelPos, 'above');
    assert.equal(busy['s.d-a'].labelPos, 'below');
  });

  test('開始の丸は平ら（厚み・影なし）。start の label は丸の上 12px の字（start.label）', () => {
    const n = byId(run(JOB).nodes), dot = n['s.start'], lb = n['s.start.label'];
    assert.equal(E.EP.nodes.hasDepth(dot), false, '開始の丸に厚みが付く');
    assert.equal(lb.kind, 'text');
    assert.equal(lb.label, '受付');
    assert.equal(lb.size, 24);
    assert.ok(Math.abs(lb.y + lb.h + 12 - dot.y) < 1, `札と丸のあいだが 12px でない（${dot.y - lb.y - lb.h}）`);
    assert.ok(Math.abs(lb.x + lb.w / 2 - (dot.x + dot.w / 2)) < 1, '札が丸の真上でない');
    assert.equal(byId(run({}).nodes)['s.start.label'], undefined, 'label を書かないのに札が出る');
    assertFigureError(() => run({ start: { to: 'pending', label: 5 } }), [SCENE_FILE, '図 s', 'start.label', '文字']);
  });

  test('止まる状態（stop）は最初から warn の輪郭。ほかの状態は tone なし。角は 24px', () => {
    const n = byId(run(JOB).nodes);
    assert.equal(n['s.stopped'].tone, 'warn');
    ['s.queued', 's.running', 's.done'].forEach(id => assert.equal(n[id].tone, undefined, `${id} に tone`));
    ['s.queued', 's.running', 's.stopped', 's.done'].forEach(id => assert.equal(n[id].radius, 24, `${id} の角`));
    assert.equal(n['s.start'].radius, undefined);
  });

  test('下の段の状態から、上の段の別の列の状態へ、斜めのまっすぐな線（相手の側の辺 → 相手の下の辺）。dotted が効く', () => {
    const out = run(JOB), e = byId(out.edges), G = geoOf(out);
    const d = e['s.stopped-queued'];
    assert.deepEqual([d.fromSide, d.toSide], ['l', 'b']);
    assert.equal(d.via, undefined);
    assert.equal(d.curve, undefined);
    assert.equal(d.dotted, true);
    assert.equal(e['s.queued-running'].dotted, undefined);
    const p = G['s.stopped-queued'].pts;
    assert.ok(p[0].x > p.at(-1).x && p[0].y > p.at(-1).y, '斜めの線が右下から左上へ向かわない');
    assertLinesClear(out);
  });
  test('pos: bottom の状態は、前の状態の真下（下の段）。真上の状態とは縦の線', () => {
    const out = run(BUSY);
    const n = byId(out.nodes), e = byId(out.edges);
    assert.equal(n['s.x'].x, n['s.c'].x);
    assert.ok(n['s.x'].y > n['s.c'].y + n['s.c'].h + DEPTH + GAP);
    assert.equal(e['s.c-x'].fromSide, 'b');
    assert.equal(e['s.c-x'].toSide, 't');
    assert.equal(e['s.x-c'].fromSide, 't');
  });

  test('線はほかの箱・札を横切らず、札どうし・札と箱は 8px 以上', () => {
    assertLinesClear(run({}));
    assertLinesClear(run(BUSY));
    assertLinesClear(run({ ...BUSY, area: NARROW_TALL }));
    assertLinesClear(run({ transitions: TRANS.concat([{ from: 'pending', to: 'error', label: '失効' }, { from: 'error', to: 'pending', label: '作り直す' }]), area: TALL }));
    assertLinesClear(run(JOB));
    assertLinesClear(run({ ...JOB, area: [100, 270, 1380, 600] }));
  });

  test('アイコンの packet が、動きの 1/3・2/3 で箱と札に重ならない（全部の線）', () => {
    const out = run({});
    assertPacketClear(out, out.edges.map(e => e.id), PACKET_BOX.icon);
    const busy = run(BUSY);
    assertPacketClear(busy, busy.edges.map(e => e.id), PACKET_BOX.icon);
    const job = run(JOB);
    assertPacketClear(job, job.edges.map(e => e.id), PACKET_BOX.icon);
  });

  test('箱は字（と ✓ の分）より大きい', () => {
    run(BUSY).nodes.forEach(n => {
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
      assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `${n.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    });
  });

  test('edit・omit が効く（状態を消すと、その線も消える）', () => {
    const out = run({ edit: { 's.active': { sub: 'いつも使える' } }, omit: ['s.error'] });
    const n = byId(out.nodes);
    assert.equal(n['s.active'].sub, 'いつも使える');
    assert.equal(n['s.error'], undefined);
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['s.pending-active', 's.start-pending']);
  });
});

describe('state: データの間違い', () => {
  test('数が多すぎる（状態は 6 個まで・線は 10 本まで）', () => {
    const seven = Array.from({ length: 7 }, (_, i) => ({ name: `s${i}` }));
    assertFigureError(() => run({ states: seven, transitions: [], start: undefined }), [SCENE_FILE, '図 s', 'states は 6 個まで', '7 個']);
    const eleven = Array.from({ length: 11 }, () => ({ from: 'pending', to: 'active' }));
    assertFigureError(() => run({ transitions: eleven }), [SCENE_FILE, '図 s', 'transitions は 10 本まで', '11']);
  });
  test('states・name が無い／name が重なる・空白を含む・start', () => {
    assertFigureError(() => run({ states: undefined }), [SCENE_FILE, '図 s', 'states']);
    assertFigureError(() => run({ states: [{ sub: 'x' }] }), [SCENE_FILE, '図 s', 'states[0]', 'name']);
    assertFigureError(() => run({ states: [{ name: 'a b' }] }), [SCENE_FILE, '図 s', 'states[0]', 'name']);
    assertFigureError(() => run({ states: STATES.concat([{ name: 'active' }]) }), [SCENE_FILE, '図 s', 'name「active」が重なる']);
    assertFigureError(() => run({ states: STATES.concat([{ name: 'start' }]) }), [SCENE_FILE, '図 s', 'start']);
    assertFigureError(() => run({ states: [{ name: 'a', colour: 'x' }] }), [SCENE_FILE, '図 s', '知らない項目「colour」']);
  });
  test('線の from・to が無い状態／自分へ戻る／重なる', () => {
    assertFigureError(() => run({ transitions: [{ from: 'pending', to: 'nowhere' }] }), [SCENE_FILE, '図 s', 'transitions[0]', '「nowhere」という状態は無い']);
    assertFigureError(() => run({ transitions: [{ from: 'active', to: 'active' }] }), [SCENE_FILE, '図 s', 'transitions[0]', '同じ']);
    assertFigureError(() => run({ transitions: [TRANS[0], TRANS[0]] }), [SCENE_FILE, '図 s', 'transitions[1]', '重なる']);
  });
  test('下の段: 前に状態が無い・同じ状態の下に 2 つ・下の段どうしをつなぐ・斜めの線が間の箱を横切る', () => {
    assertFigureError(() => run({ states: [{ name: 'x', pos: 'bottom' }, ...STATES], start: undefined }), [SCENE_FILE, '図 s', 'states[0]', '下の段']);
    assertFigureError(() => run({ states: STATES.concat([{ name: 'x', pos: 'bottom' }, { name: 'y', pos: 'bottom' }]) }), [SCENE_FILE, '図 s', 'states[4]', '下の段']);
    assertFigureError(() => run({ states: [{ name: 'a' }, { name: 'y', pos: 'bottom' }, { name: 'b' }, { name: 'x', pos: 'bottom' }], transitions: [{ from: 'x', to: 'y' }], start: undefined }),
      [SCENE_FILE, '図 s', 'transitions[0]', '下の段どうし']);
    // x（c の下）から a へ斜めに上がる線は、b の下の y を横切る
    const cross = { states: [{ name: 'a' }, { name: 'b' }, { name: 'y', pos: 'bottom' }, { name: 'c' }, { name: 'x', pos: 'bottom' }], transitions: [{ from: 'x', to: 'a' }], start: undefined };
    assertFigureError(() => run(cross), [SCENE_FILE, '図 s', 'transitions[0]', 'y', '横切る']);
    run({ ...BUSY, transitions: [{ from: 'x', to: 'a', label: '戻す' }] }); // 間に箱が無ければ、離れた列へも斜めにつなげる
    assertFigureError(() => run({ states: [{ name: 'a', pos: 'side' }] }), [SCENE_FILE, '図 s', 'states[0].pos']);
  });
  test('start.to は左端の状態', () => {
    assertFigureError(() => run({ start: { to: 'active' } }), [SCENE_FILE, '図 s', 'start', '左端']);
    assertFigureError(() => run({ start: { to: 'nowhere' } }), [SCENE_FILE, '図 s', 'start', 'nowhere']);
  });
  test('下の段から上がる縦の線が、戻る線の札を横切るなら止まる（check の前に build で）', () => {
    const states = [{ name: 's0' }, { name: 's1' }, { name: 's2' }, { name: 's3', pos: 'bottom' }, { name: 's4' }];
    const transitions = [{ from: 's4', to: 's1', label: '再開' }, { from: 's3', to: 's2' }, { from: 's2', to: 's1', label: 'やり直す' }];
    assertFigureError(() => run({ states, transitions, start: 's0', area: [400, 300, 1400, 560] }), [SCENE_FILE, '図 s', '線 s.s3-s2 が線 s.s4-s1 の札「再開」を横切る']);
  });

  // 線の名前は <from>-<to>。状態の名前に - があると、別の線や状態が同じ名前になる（a→b-c と a-b→c は「a-b-c」）。重なる線とは別の文で、直し方を出す
  test('線の名前（<from>-<to>）が、ほかの線・状態の名前と同じになるなら止まる（名前に - を使わない）', () => {
    const three = [{ name: 'a' }, { name: 'a-b' }, { name: 'b-c' }, { name: 'c' }];
    const err = assertFigureError(() => run({ states: three, transitions: [{ from: 'a', to: 'b-c' }, { from: 'a-b', to: 'c' }], start: undefined }),
      [SCENE_FILE, '図 s', 'transitions[1]', '「a-b-c」', 'a から b-c への線', '- を使わない']);
    assert.ok(!err.message.includes('重なる') && !err.message.includes('型の layout'), err.message);
    assertFigureError(() => run({ states: [{ name: 'a' }, { name: 'b' }, { name: 'a-b' }], transitions: [{ from: 'a', to: 'b' }], start: undefined }),
      [SCENE_FILE, '図 s', 'transitions[0]', '「a-b」', '状態 a-b', '- を使わない']);
    assertFigureError(() => run({ states: [{ name: 'q' }, { name: 'start-q' }], transitions: [], start: 'q' }), [SCENE_FILE, '図 s', 'start', '「start-q」', '状態 start-q']);
  });

  test('sub・label は文字（数などはエラー）', () => {
    assertFigureError(() => run({ states: [{ name: 'a', sub: 5 }, { name: 'b' }], transitions: [], start: undefined }), [SCENE_FILE, '図 s', 'states[0].sub', '文字']);
  });

  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [100, 270, 600, 600] }), [SCENE_FILE, '図 s', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ ...BUSY, area: [100, 270, 1700, 300] }), [SCENE_FILE, '図 s', '置き場所に入らない', '高さ']);
  });
});

describe('state: 決まった動き', () => {
  const motionOf = (step, extra) => run(extra || {}, { steps: [{ caption: '一', motion: [step] }] }).steps[0];
  const atOf = (s, id) => s.motion.find(m => m.on === id && m.do !== 'ripple').at;

  test('reveal: 開始の丸 → 矢印が伸びて状態が左から順に出る → 戻る線は両端が出たあと', () => {
    const s = motionOf({ do: 'reveal', on: 's', at: 0.2 });
    assert.equal(atOf(s, 's.start'), 0.2);
    assert.ok(atOf(s, 's.start-pending') < atOf(s, 's.pending'));
    assert.ok(atOf(s, 's.pending') < atOf(s, 's.active'));
    assert.ok(atOf(s, 's.pending-active') < atOf(s, 's.active'));
    assert.ok(atOf(s, 's.active') < atOf(s, 's.error'));
    assert.ok(atOf(s, 's.error-active') > atOf(s, 's.error'), '戻る線が先に伸びる');
    assert.equal(s.motion.find(m => m.on === 's.error-active').do, 'grow');
    assert.equal(s.set['s.error-active'], 'plain');
    const j = motionOf({ do: 'reveal', on: 's', at: 0.2 }, JOB);
    assert.equal(atOf(j, 's.start.label'), atOf(j, 's.start'), '開始の札が丸と一緒に出ない');
    assert.ok(atOf(j, 's.running-queued') > atOf(j, 's.running'), '帰りの弧が running より先に伸びる');
    assert.ok(atOf(j, 's.stopped-queued') > atOf(j, 's.stopped'), '斜めの線が stopped より先に伸びる');
  });

  test('trace（to）: 開始から札が進み、通った状態は済み、着いた状態は今ここ（止まる状態は困ったこと）', () => {
    const s = motionOf({ do: 'trace', on: 's', to: 's.active' });
    const pk = s.motion.filter(m => m.do === 'packet');
    assert.deepEqual(pk.map(m => m.on), ['s.start-pending', 's.pending-active']);
    assert.ok(pk[1].at > pk[0].at);
    assert.equal(s.set['s.pending'], 'done');
    assert.equal(s.set['s.active'], 'active');
    assertTracedEdges(s, ['s.start-pending', 's.pending-active']);
    assert.ok(s.delay['s.active'] > s.delay['s.pending']);
    const stop = motionOf({ do: 'trace', on: 's', from: 'active', to: 'error' });
    assert.deepEqual(stop.motion.filter(m => m.do === 'packet').map(m => m.on), ['s.active-error']);
    assert.equal(stop.set['s.active'], 'done');
    assert.equal(stop.set['s.error'], 'problem');
  });

  test('trace（from・to）: 戻る線も札が通る。to を省くと右端の状態まで', () => {
    const back = motionOf({ do: 'trace', on: 's', from: 'error', to: 'active', text: '再認証' });
    const p = back.motion.filter(m => m.do === 'packet');
    assert.deepEqual(p.map(m => m.on), ['s.error-active']);
    assert.equal(p[0].text, '再認証');
    assert.equal(back.set['s.error'], 'problem', '止まった状態（stop）が、通ると ✓（済んだ）になる');
    assert.equal(back.set['s.active'], 'active');
    assertTracedEdges(back, ['s.error-active']);
    const all = motionOf({ do: 'trace', on: 's' });
    assert.deepEqual(all.motion.filter(m => m.do === 'packet').map(m => m.on), ['s.start-pending', 's.pending-active', 's.active-error']);
    assert.equal(all.set['s.error'], 'problem');
    assertTracedEdges(all, ['s.start-pending', 's.pending-active', 's.active-error']);
  });

  test('trace: 止まった状態（stop）は、途中で通っても ✓ にせず困ったことの見た目のまま', () => {
    const via = motionOf({ do: 'trace', on: 's', from: 'active', to: 'disabled' }, {
      states: STATES.concat([{ name: 'disabled', pos: 'bottom' }]), transitions: TRANS.concat([{ from: 'error', to: 'disabled', label: '外す' }]),
    });
    assert.equal(via.set['s.error'], 'problem');
    assert.equal(via.set['s.disabled'], 'active');
  });

  test('trace の間違い: たどれない・知らない状態・札が線に収まらない', () => {
    assertFigureError(() => motionOf({ do: 'trace', on: 's', from: 'error', to: 'pending' }), [SCENE_FILE, '図 s', 'trace', 'error', 'pending', 'たどれない']);
    assertFigureError(() => motionOf({ do: 'trace', on: 's', to: 'nowhere' }), [SCENE_FILE, '図 s', 'trace', 'nowhere']);
    assertFigureError(() => motionOf({ do: 'trace', on: 's', to: 'active', text: 'とても長い札の字をここに書く' }), [SCENE_FILE, '図 s', '札']);
    // 縦の線の横の札（26px 離れる）には、字の札（幅の半分が 26px を超える）が重なる。縦の線を通る trace はアイコンだけ
    assertFigureError(() => motionOf({ do: 'trace', on: 's', from: 'running', to: 'stopped', text: '止める' }, JOB), [SCENE_FILE, '図 s', 'running-stopped', 'アイコンだけ']);
    motionOf({ do: 'trace', on: 's', from: 'running', to: 'stopped' }, JOB);
  });

  test('trace: 弧と斜めの線も札が通る（点線の線も）', () => {
    const s = motionOf({ do: 'trace', on: 's', from: 'stopped', to: 'running' }, JOB);
    assert.deepEqual(s.motion.filter(m => m.do === 'packet').map(m => m.on), ['s.stopped-queued', 's.queued-running']);
    assert.equal(s.set['s.stopped'], 'problem');
    assert.equal(s.set['s.running'], 'active');
    assertTracedEdges(s, ['s.stopped-queued', 's.queued-running']);
  });

  // 状態の名前は利用者が付ける。toString・constructor のような名前でも、元（prototype）の値と取り違えずに道を探す
  test('trace: 状態の名前が toString・constructor でも、道をたどれる', () => {
    const fig = { states: [{ name: 'a' }, { name: 'toString' }, { name: 'constructor' }], transitions: [{ from: 'a', to: 'toString' }, { from: 'toString', to: 'constructor' }], start: undefined };
    const s = motionOf({ do: 'trace', on: 's', from: 'a', to: 'constructor' }, fig);
    assert.deepEqual(s.motion.filter(m => m.do === 'packet').map(m => m.on), ['s.a-toString', 's.toString-constructor']);
    const mid = motionOf({ do: 'trace', on: 's', from: 'a', to: 'toString' }, fig);
    assert.equal(mid.set['s.toString'], 'active');
  });

  test('trace の text（札の字）は文字（数などはエラー）', () => {
    assertFigureError(() => motionOf({ do: 'trace', on: 's', to: 'active', text: 5 }), [SCENE_FILE, '図 s', 'trace の text', '文字']);
  });

  test('build と同じ検証の通る部品だけになる（normalizeScene で秒数が決まる）', () => {
    const raw = { no: 1, title: '見出し', figures: [{ ...ST }], steps: [{ caption: '一', motion: [{ do: 'reveal', on: 's' }] }, { caption: '二', motion: [{ do: 'trace', on: 's', to: 'error' }] }] };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do))));
    assert.ok(sc.dur > 5 && sc.dur < 25, `場面 ${sc.dur} 秒`);
  });
});
