// 型 sequence（UML のシーケンス図）のテスト: 上に参加者の箱、下へ点線のライフライン、横の矢印のメッセージ（呼び出しは実線、戻りは点線）、
// 活性の細い箱（呼ばれてから戻すまで）。trace は札が上から順にメッセージを渡る。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import {
  expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, assertLinesClear, assertPacketClear, assertTracedEdges, PACKET_BOX,
} from '../helpers/figures.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const SEQ = {
  id: 's', type: 'sequence',
  participants: [{ label: 'Claude Code', icon: 'terminal' }, { label: 'MCP サーバー', icon: 'server' }, { label: 'portal API', icon: 'api' }, { label: 'DB', icon: 'database' }],
  messages: [
    { from: 'Claude Code', to: 'MCP サーバー', label: 'search_docs' },
    { from: 2, to: 3, label: 'GET /search' },
    { from: 3, to: 4, label: 'SELECT' },
    { from: 4, to: 3, label: '3 行', reply: true },
    { from: 3, to: 2, label: 'JSON', reply: true },
    { from: 2, to: 1, label: '結果 3 件', reply: true },
  ],
};
const run = (extra, sceneExtra) => expandOne(META, { ...SEQ, ...extra }, sceneExtra);
const boxes = out => out.nodes.filter(n => n.kind !== 'text');
const mid = n => n.x + n.w / 2;

describe('sequence: 並べ方', () => {
  test('名前が決まる（参加者 1〜n・活性 n.a1…・足 n.end、線 m1…・ライフライン n.l1…）', () => {
    const out = run({});
    assert.deepEqual(out.nodes.map(n => n.id).sort(), [
      's.1', 's.1.a1', 's.1.end', 's.2', 's.2.a1', 's.2.end', 's.3', 's.3.a1', 's.3.end', 's.4', 's.4.a1', 's.4.end',
    ]);
    const ids = out.edges.map(e => e.id);
    ['s.m1', 's.m2', 's.m3', 's.m4', 's.m5', 's.m6', 's.1.l1', 's.1.l2', 's.4.l1', 's.4.l2'].forEach(id => assert.ok(ids.includes(id), `${id} が無い`));
  });

  test('既定と決めた置き場所に収まり、箱どうしが重ならない（厚みを含む）', () => {
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
    const area = [100, 270, 1500, 600];
    assertInArea(run({ area }).nodes, area, DEPTH);
    assertNoOverlap(boxes(run({})), GAP, DEPTH);
  });

  test('参加者は上に横一列。ライフラインは参加者の真ん中から下へ点線で、活性の箱と足を通る', () => {
    const out = run({}), n = byId(out.nodes), e = byId(out.edges);
    [2, 3, 4].forEach(i => {
      assert.equal(n[`s.${i}`].y, n['s.1'].y);
      assert.ok(n[`s.${i}`].x > n[`s.${i - 1}`].x + n[`s.${i - 1}`].w);
    });
    [1, 2, 3, 4].forEach(i => {
      const p = n[`s.${i}`], a = n[`s.${i}.a1`], foot = n[`s.${i}.end`];
      assert.ok(Math.abs(mid(a) - mid(p)) < 1, `活性 ${i} が参加者の真ん中の下にない`);
      assert.ok(Math.abs(mid(foot) - mid(p)) < 1);
      assert.ok(a.y > p.y + p.h && foot.y > a.y + a.h);
      assert.equal(e[`s.${i}.l1`].from, `s.${i}`);
      assert.equal(e[`s.${i}.l1`].to, `s.${i}.a1`);
      assert.equal(e[`s.${i}.l2`].to, `s.${i}.end`);
      assert.equal(e[`s.${i}.l1`].dotted, true);
      assert.equal(e[`s.${i}.l1`].arrow, 'none');
    });
  });

  test('メッセージは上から順に横の矢印。呼び出しは実線、戻り（reply）は点線。札は線の上の枠の無い字', () => {
    const out = run({}), e = byId(out.edges), G = byId(out.edges.map(x => ({ id: x.id, geo: E.EP.lib.edgeGeometry(x, byId(out.nodes)) })));
    let prevY = -Infinity;
    [1, 2, 3, 4, 5, 6].forEach(i => {
      const pts = G[`s.m${i}`].geo.pts, y = pts[0].y;
      assert.ok(pts.every(p => Math.abs(p.y - y) < 0.5), `m${i} が水平でない`);
      assert.ok(y > prevY, `m${i} が上から順でない`);
      prevY = y;
      assert.equal(e[`s.m${i}`].labelPos, 'above');
    });
    assert.ok(!e['s.m1'].dotted);
    assert.equal(e['s.m4'].dotted, true);
    // 向き: m1 は右へ、m6（戻り）は左へ
    assert.ok(G['s.m1'].geo.pts.at(-1).x > G['s.m1'].geo.pts[0].x);
    assert.ok(G['s.m6'].geo.pts.at(-1).x < G['s.m6'].geo.pts[0].x);
  });

  test('活性の箱は呼ばれてから戻すまで（DB は m3〜m4、Claude Code は m1〜m6）', () => {
    const out = run({}), n = byId(out.nodes), N = byId(out.nodes);
    const yOf = id => E.EP.lib.edgeGeometry(out.edges.find(x => x.id === id), N).pts[0].y;
    const db = n['s.4.a1'], cc = n['s.1.a1'];
    assert.ok(db.y < yOf('s.m3') && db.y + db.h > yOf('s.m4'));
    assert.ok(db.y > yOf('s.m2'));
    assert.ok(cc.y < yOf('s.m1') && cc.y + cc.h > yOf('s.m6'));
    assert.ok(db.w < 40, '活性の箱は細い');
  });

  // 戻り（reply）を送ると、送った側の活性が終わる。同じ相手を 2 回呼ぶと、呼ばれた側の活性の箱は 2 つに分かれる
  // （閉じなければ 1 つの長い箱になり、2 回目の呼び出しまで「ずっと処理中」に見える。見本は入れ子の 1 回だけなので、ここで押さえる）
  test('同じ相手への 2 回の呼び出しは、活性の箱が 2 つに分かれる（戻りで閉じる）', () => {
    const twice = [
      { from: 1, to: 2, label: '1 回目' }, { from: 2, to: 1, label: '結果', reply: true },
      { from: 1, to: 2, label: '2 回目' }, { from: 2, to: 1, label: '結果', reply: true },
    ];
    const out = run({ participants: ['ブラウザ', 'API'], messages: twice }), n = byId(out.nodes);
    const yOf = id => E.EP.lib.edgeGeometry(out.edges.find(x => x.id === id), n).pts[0].y;
    const a1 = n['s.2.a1'], a2 = n['s.2.a2'];
    assert.ok(a1 && a2, 'API の活性の箱が 2 つない');
    assert.equal(n['s.2.a3'], undefined);
    assert.ok(a1.y < yOf('s.m1') && a1.y + a1.h > yOf('s.m2') && a1.y + a1.h < yOf('s.m3'), '1 つ目は m1〜m2 だけ');
    assert.ok(a2.y > yOf('s.m2') && a2.y < yOf('s.m3') && a2.y + a2.h > yOf('s.m4'), '2 つ目は m3〜m4');
  });

  test('線が箱と札を横切らない・札どうしが離れる・trace の札（アイコン）が箱に重ならない', () => {
    const out = run({});
    assertLinesClear(E, out);
    assertPacketClear(E, out, out.edges.filter(x => /^s\.m\d+$/.test(x.id)).map(x => x.id), PACKET_BOX.icon);
  });

  test('参加者を飛ばすメッセージは、途中のライフラインをまたぐ（札は送る側の隣のすき間に置く）', () => {
    const out = run({ messages: [{ from: 1, to: 3, label: 'GET' }, { from: 3, to: 1, label: '200', reply: true }] });
    assertLinesClear(E, out);
    const n = byId(out.nodes), e = out.edges.find(x => x.id === 's.m1');
    const lab = E.EP.lib.labelBox(E.EP.lib.edgeGeometry(e, n), e, { w: 40, h: 28 });
    assert.ok(lab.x + lab.w < mid(n['s.2']), '札が送る側の隣のすき間にない');
  });

  test('箱は字より大きい', () => {
    const out = run({});
    out.nodes.filter(x => x.kind === 'box' && x.label).forEach(x => {
      const need = META.contentNeed(x, [{ text: x.label, size: x.size }], true, META.MARGIN, META.textUnits);
      assert.ok(need.w <= x.w + 1 && need.h <= x.h + 1, `${x.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${x.w}×${x.h}`);
    });
  });

  test('edit・omit が効く（メッセージの札を直す・ライフラインを消す）', () => {
    const out = run({ edit: { 's.m2': { label: 'GET /api/v1/search' } }, omit: ['s.4.l2'] });
    assert.equal(byId(out.edges)['s.m2'].label, 'GET /api/v1/search');
    assert.ok(!out.edges.some(x => x.id === 's.4.l2'));
  });
});

describe('sequence: データの間違い', () => {
  test('参加者は 2〜5、メッセージは 1〜6', () => {
    assertFigureError(() => run({ participants: ['A'] }), [SCENE_FILE, '図 s', 'participants']);
    assertFigureError(() => run({ participants: ['A', 'B', 'C', 'D', 'E', 'F'] }), [SCENE_FILE, '図 s', 'participants は 5 個まで']);
    const seven = Array.from({ length: 7 }, () => ({ from: 1, to: 2, label: 'x' }));
    assertFigureError(() => run({ messages: seven }), [SCENE_FILE, '図 s', 'messages は 6 個まで']);
    assertFigureError(() => run({ messages: [] }), [SCENE_FILE, '図 s', 'messages']);
  });
  test('from・to が参加者に無い・自分あて', () => {
    assertFigureError(() => run({ messages: [{ from: 'X', to: 2, label: 'a' }] }), [SCENE_FILE, '図 s', 'messages[0].from', 'X']);
    assertFigureError(() => run({ messages: [{ from: 1, to: 9, label: 'a' }] }), [SCENE_FILE, '図 s', 'messages[0].to']);
    assertFigureError(() => run({ messages: [{ from: 1, to: 1, label: 'a' }] }), [SCENE_FILE, '図 s', '自分']);
  });
  test('メッセージの札が無い・知らない項目', () => {
    assertFigureError(() => run({ messages: [{ from: 1, to: 2 }] }), [SCENE_FILE, '図 s', 'messages[0]', 'label']);
    assertFigureError(() => run({ messages: [{ from: 1, to: 2, label: 'a', async: true }] }), [SCENE_FILE, '図 s', '知らない項目', 'async']);
  });
  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [100, 270, 500, 600] }), [SCENE_FILE, '図 s', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [100, 270, 1700, 300] }), [SCENE_FILE, '図 s', '置き場所に入らない', '高さ']);
  });
  test('途中の参加者が活性のときに飛ばすメッセージは、活性の箱を横切るのでエラー', () => {
    const msgs = [{ from: 1, to: 2, label: 'a' }, { from: 1, to: 3, label: 'b' }, { from: 2, to: 1, label: 'c', reply: true }];
    assertFigureError(() => run({ messages: msgs }), [SCENE_FILE, '図 s', 'm2', '活性']);
  });
});

describe('sequence: 決まった動き', () => {
  const stepOf = (m, extra) => run(extra || {}, { steps: [{ caption: '一', motion: [m] }] }).steps[0];
  test('reveal: 参加者 → ライフラインと活性 → メッセージが上から順に伸びる', () => {
    const s = stepOf({ do: 'reveal', on: 's', at: 0.2 });
    const at = id => s.motion.find(m => m.on === id && m.do !== 'ripple').at;
    assert.equal(at('s.1'), 0.2);
    assert.ok(at('s.1.l1') > at('s.4'), 'ライフラインが参加者の前に伸びる');
    assert.ok(at('s.m1') > at('s.4.l2'), 'メッセージがライフラインの前に伸びる');
    for (let i = 2; i <= 6; i++) assert.ok(at(`s.m${i}`) > at(`s.m${i - 1}`));
    assert.equal(s.motion.find(m => m.on === 's.m1').do, 'grow');
    assert.equal(s.set['s.m1'], 'plain');
  });
  test('trace（to: s.m3）: 札が上から順に m1〜m3 を渡り、受けた活性の箱が光る', () => {
    const s = stepOf({ do: 'trace', on: 's', to: 's.m3' });
    assertTracedEdges(s, ['s.m1', 's.m2', 's.m3']);
    assert.ok(!s.motion.some(m => m.on === 's.m4'));
    const pk = id => s.motion.find(m => m.do === 'packet' && m.on === id).at;
    assert.ok(pk('s.m2') > pk('s.m1') && pk('s.m3') > pk('s.m2'));
    ['s.1.a1', 's.2.a1', 's.3.a1', 's.4.a1'].forEach(id => assert.equal(s.set[id], 'active'));
    assert.ok(s.delay['s.4.a1'] > s.delay['s.3.a1']);
  });
  test('trace（to なし）: 全部のメッセージ。to が無い名前ならエラー', () => {
    const s = stepOf({ do: 'trace', on: 's' });
    assertTracedEdges(s, ['s.m1', 's.m2', 's.m3', 's.m4', 's.m5', 's.m6']);
    assertFigureError(() => stepOf({ do: 'trace', on: 's', to: 's.2' }), [SCENE_FILE, 's.2', 'メッセージ']);
  });
  test('normalizeScene のあとの motion は今の部品だけ', () => {
    const raw = { no: 1, title: 'x', figures: [SEQ], steps: [{ caption: '一', motion: [{ do: 'reveal', on: 's' }] }, { caption: '二', motion: [{ do: 'trace', on: 's' }] }] };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(['pop', 'grow', 'packet', 'ripple', 'count'].includes(m.do), m.do)));
  });
});
