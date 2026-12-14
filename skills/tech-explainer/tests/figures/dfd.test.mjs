// 型 dfd（データフロー図）のテスト: 処理は丸、外の人・仕組みは四角、保管所は左右が開いた長方形（左の仕切りに id。円柱にしない）。level 0（文脈図）は丸 1 つを真ん中に、外を四隅に。
// level 1 は外を上の段、処理を真ん中の段に左から右へ、保管所を下の段に（元の tech の試し 02 dfd・slidegen の visual-flow.mjs）。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, assertLinesClear as linesClear, assertPacketClear as packetClear,
  assertTracedEdges, edgeGeometries, PACKET_BOX } from '../helpers/figures.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
// 元の試し 02 と同じ中身（level 0）
const CTX = {
  id: 'd', type: 'dfd',
  processes: [{ label: '申込代行' }],
  externals: ['不動産会社', '入居者', '電力会社', 'ガス会社'],
  flows: [
    { from: '不動産会社', to: '0', label: '入居者の情報' },
    { from: '0', to: '入居者', label: '確認の電話' },
    { from: '入居者', to: '0', label: '希望の会社' },
    { from: '0', to: '電力会社', label: '電気の申込' },
    { from: '0', to: 'ガス会社', label: '開栓の予約' },
  ],
};
// level 1（RAG の取込みと検索）
const RAG = {
  id: 'd', type: 'dfd', level: 1,
  processes: [{ id: '1', label: '切る' }, { id: '2', label: '埋込む' }, { id: '3', label: '探す' }],
  externals: ['資料', 'エンジニア'],
  stores: [{ id: 'D1', label: '索引' }],
  flows: [
    { from: '資料', to: '1', label: '本文' },
    { from: '1', to: '2', label: '断片' },
    { from: '2', to: 'D1', label: 'ベクトル' },
    { from: 'エンジニア', to: '3', label: '問い' },
    { from: 'D1', to: '3', label: '近い断片' },
    { from: '3', to: 'エンジニア', label: '答え' },
  ],
};
const run0 = (extra, sceneExtra) => expandOne(META, { ...CTX, ...extra }, sceneExtra);
const run1 = (extra, sceneExtra) => expandOne(META, { ...RAG, ...extra }, sceneExtra);
const mid = n => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 });
// 線が自分の横の札を横切らない（札の四角の中を線が通らない。札は線から 26px 離して置くが、斜めの線は札の端にかかる）
function assertOwnLabelClear(out) {
  edgeGeometries(E, out).filter(g => g.label && g.e.labelPos && g.e.labelPos !== 'on').forEach(({ e, geo, label }) => {
    for (let i = 1; i < geo.pts.length; i++) {
      const a = geo.pts[i - 1], b = geo.pts[i], k = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2);
      for (let j = 0; j <= k; j++) {
        const x = a.x + (b.x - a.x) * j / k, y = a.y + (b.y - a.y) * j / k;
        assert.ok(!(x > label.x + 2 && x < label.x + label.w - 2 && y > label.y + 2 && y < label.y + label.h - 2), `${e.id} が自分の札「${e.label}」を横切る`);
      }
    }
  });
}

describe('dfd: level 0（文脈図）', () => {
  test('名前が決まる（処理 p.<id>・外 x.<番号>、線 <from>-<to>）', () => {
    const out = run0({});
    assert.deepEqual(out.nodes.map(n => n.id).sort(), ['d.p.0', 'd.x.1', 'd.x.2', 'd.x.3', 'd.x.4']);
    assert.deepEqual(out.edges.map(e => e.id), ['d.x.1-p.0', 'd.p.0-x.2', 'd.x.2-p.0', 'd.p.0-x.3', 'd.p.0-x.4']);
  });

  test('処理は真ん中の大きな丸（水色の塗り）、外は角の無い四角で四隅に', () => {
    const n = byId(run0({}).nodes), p = n['d.p.0'], c = mid(p);
    assert.equal(p.shape, 'circle');
    assert.equal(p.w, p.h);
    assert.equal(p.fill, 'accentTint');
    assert.ok(p.label.startsWith('0\n'), '丸の上に id が無い');
    ['d.x.1', 'd.x.2', 'd.x.3', 'd.x.4'].forEach(id => assert.equal(n[id].radius, 0));
    const at = id => mid(n[id]);
    assert.ok(at('d.x.1').x < c.x && at('d.x.1').y < c.y, '1 つ目が左上にない');
    assert.ok(at('d.x.2').x > c.x && at('d.x.2').y < c.y, '2 つ目が右上にない');
    assert.ok(at('d.x.3').x < c.x && at('d.x.3').y > c.y, '3 つ目が左下にない');
    assert.ok(at('d.x.4').x > c.x && at('d.x.4').y > c.y, '4 つ目が右下にない');
  });

  test('外が 2 つなら左右の真ん中、3 つなら左上・左下・右の真ん中', () => {
    const two = byId(run0({ externals: ['A', 'B'], flows: [{ from: 'A', to: '0' }, { from: '0', to: 'B' }] }).nodes);
    const c = mid(two['d.p.0']);
    assert.ok(Math.abs(mid(two['d.x.1']).y - c.y) < 1 && mid(two['d.x.1']).x < c.x);
    assert.ok(Math.abs(mid(two['d.x.2']).y - c.y) < 1 && mid(two['d.x.2']).x > c.x);
    const three = byId(run0({ externals: ['A', 'B', 'C'], flows: [{ from: 'A', to: '0' }] }).nodes);
    assert.ok(mid(three['d.x.3']).x > c.x && Math.abs(mid(three['d.x.3']).y - c.y) < 1);
  });

  test('置き場所に収まり、箱が重ならない', () => {
    for (const area of [undefined, [140, 262, 1660, 610]]) {
      const out = run0(area ? { area } : {});
      assertInArea(out.nodes, area || META.FIGURE_AREA, DEPTH);
      assertNoOverlap(out.nodes, GAP, DEPTH);
    }
  });

  test('線は横の字の札（above・below）。往復の 2 本は平行に上下へ離す。線が箱・札を横切らない', () => {
    const out = run0({}), e = byId(out.edges);
    assert.equal(e['d.x.1-p.0'].labelPos, 'above');
    assert.equal(e['d.p.0-x.2'].labelPos, 'above');
    assert.equal(e['d.x.2-p.0'].labelPos, 'below');
    const g = byId(edgeGeometries(E, out).map(x => ({ id: x.e.id, pts: x.geo.pts })));
    const y0 = (id, end) => g[id].pts[end ? g[id].pts.length - 1 : 0].y;
    assert.ok(y0('d.p.0-x.2', true) < y0('d.x.2-p.0'), '往復の行き（上）と帰り（下）が離れていない');
    linesClear(E, out);
    assertOwnLabelClear(out);
  });

  test('札（アイコン）が動きの途中で箱に重ならない', () => {
    const out = run0({});
    packetClear(E, out, out.edges.map(e => e.id), PACKET_BOX.icon);
  });

  // 線の横の札は 24px（lib の SIDE_LABEL。2026-12-09 に 21px から上げた）。四隅の外の四角から丸への斜めの線は、傾き×札の幅の半分が
  // 線からの離れ（26px）を超えると札の端が線にかかる。かかるときは、外の四角を丸の側（上の段は下へ・下の段は上へ）に寄せて線を寝かせる
  test('斜めの線の札が線にかからないよう、四隅の外の四角を丸の側へ寄せる（札は横の字のまま。札が入るなら四隅のまま）', () => {
    for (const area of [undefined, [140, 262, 1660, 610]]) {
      const out = run0(area ? { area } : {}), n = byId(out.nodes), c = mid(n['d.p.0']);
      out.edges.forEach(e => assert.ok(['above', 'below'].includes(e.labelPos), `${e.id} の札が線の横でない（${e.labelPos}）`));
      assertOwnLabelClear(out);
      linesClear(E, out);
      packetClear(E, out, out.edges.map(e => e.id), PACKET_BOX.icon);
      ['d.x.1', 'd.x.2'].forEach(id => assert.ok(mid(n[id]).y < c.y, `${id} が丸の上の段にない`));
      ['d.x.3', 'd.x.4'].forEach(id => assert.ok(mid(n[id]).y > c.y, `${id} が丸の下の段にない`));
    }
    const [, ay, , ah] = META.FIGURE_AREA, bare = byId(run0({ flows: CTX.flows.map(({ label, ...f }) => f) }).nodes);
    ['d.x.1', 'd.x.2'].forEach(id => assert.equal(bare[id].y, ay, `${id} が四隅にない`));
    ['d.x.3', 'd.x.4'].forEach(id => assert.equal(bare[id].y + bare[id].h + DEPTH, ay + ah, `${id} が四隅にない`));
  });

  // 上の段と下の段のあいだは ctx.gap（箱と箱の 24px に厚みを足したもの）。上の段の寄せの上限から厚みをさらに引くと、高さぎりぎりの
  // 置き場所（外の四角 2 段＋あいだ。型が通す最小の高さ）で、札のある隅の外の四角が厚みの分だけ置き場所の上に出た（2026-12-10 のレビュー）
  test('高さぎりぎりの置き場所（外の四角 2 段＋あいだ）でも、札のある隅の外の四角は置き場所に収まる', () => {
    const names = ['不動産\n会社\nA', '入居\nする\n人', '電力\n会社\nB', 'ガス\n会社\nC'];
    const fig = { processes: [{ label: '受付' }], externals: names,
      flows: [{ from: names[0], to: '0', label: '情報' }, { from: '0', to: names[1], label: '電話' }, { from: '0', to: names[2], label: '申込' }, { from: '0', to: names[3], label: '予約' }] };
    const h = byId(run0(fig).nodes)['d.x.1'].h, area = [100, 262, 1720, 2 * h + GAP + 2 * DEPTH];
    const out = run0({ ...fig, area });
    assertInArea(out.nodes, area, DEPTH);
    assertNoOverlap(out.nodes, GAP, DEPTH);
  });
});

describe('dfd: level 1', () => {
  test('名前が決まる（保管所 s.<id>）。外は上・処理は真ん中・保管所は下の段', () => {
    const out = run1({}), n = byId(out.nodes);
    assert.deepEqual(out.nodes.map(x => x.id).sort(), ['d.p.1', 'd.p.2', 'd.p.3', 'd.s.D1', 'd.x.1', 'd.x.2']);
    assert.ok(mid(n['d.x.1']).y < mid(n['d.p.1']).y && mid(n['d.s.D1']).y > mid(n['d.p.1']).y);
    assert.ok(mid(n['d.p.1']).x < mid(n['d.p.2']).x && mid(n['d.p.2']).x < mid(n['d.p.3']).x);
    // 元の slidegen（visual-flow.mjs の dfd・visual-common.mjs の openRect）: 上下 2 本の線と左の仕切り。仕切りの左に id、右に名前
    assert.equal(n['d.s.D1'].shape, 'open');
    assert.equal(n['d.s.D1'].head, 'D1');
    assert.equal(n['d.s.D1'].label, '索引');
  });

  test('処理の丸は ✓ の分を取らない（level 1 は下限の 170px）。段のあいだは札が通る広さ（100px 以上）', () => {
    const n = byId(run1({}).nodes);
    assert.equal(n['d.p.2'].w, 170);
    assert.ok(n['d.p.1'].y - (n['d.x.1'].y + n['d.x.1'].h) >= 100);
    assert.ok(n['d.s.D1'].y - (n['d.p.1'].y + n['d.p.1'].h) >= 100);
  });

  test('外と保管所は、つながる処理の上・下に寄る', () => {
    const n = byId(run1({}).nodes);
    assert.ok(Math.abs(mid(n['d.x.1']).x - mid(n['d.p.1']).x) < 1, '資料が「切る」の上にない');
    assert.ok(Math.abs(mid(n['d.x.2']).x - mid(n['d.p.3']).x) < 1, 'エンジニアが「探す」の上にない');
    const s = mid(n['d.s.D1']).x;
    assert.ok(s > mid(n['d.p.2']).x - 1 && s < mid(n['d.p.3']).x + 1, '索引が「埋込む」と「探す」のあいだにない');
  });

  test('隣の処理は横の線、離れた処理は丸の上を越える弧', () => {
    const e = byId(run1({}).edges);
    assert.equal(e['d.p.1-p.2'].fromSide, 'r');
    assert.equal(e['d.p.1-p.2'].toSide, 'l');
    const far = byId(run1({ flows: RAG.flows.concat([{ from: '1', to: '3', label: 'メタ' }]) }).edges)['d.p.1-p.3'];
    assert.ok(far.curve > 0, '左から右の弧が上にふくらまない');
    assert.equal(far.fromSide, 't');
  });

  test('置き場所に収まり、箱が重ならず、線が箱・札・自分の札を横切らない', () => {
    for (const area of [undefined, [100, 270, 1500, 610]]) {
      const out = run1(area ? { area } : {});
      assertInArea(out.nodes, area || META.FIGURE_AREA, DEPTH);
      assertNoOverlap(out.nodes, GAP, DEPTH);
      linesClear(E, out);
      assertOwnLabelClear(out);
    }
  });
});

describe('dfd: データの間違い', () => {
  test('level・処理の数・保管所', () => {
    assertFigureError(() => run0({ level: 2 }), [SCENE_FILE, '図 d', 'level']);
    assertFigureError(() => run0({ processes: [{ label: 'a' }, { label: 'b' }] }), [SCENE_FILE, '図 d', 'level 0', 'processes', '1 個']);
    assertFigureError(() => run1({ processes: [{ id: '1', label: 'a' }] }), [SCENE_FILE, '図 d', 'level 1', 'processes', '2']);
    assertFigureError(() => run0({ stores: [{ id: 'D1', label: 'x' }] }), [SCENE_FILE, '図 d', 'stores', 'level 1']);
    assertFigureError(() => run1({ processes: [{ label: 'a' }, { id: '2', label: 'b' }] }), [SCENE_FILE, '図 d', 'processes[0]', 'id']);
  });
  test('流れの端は処理か保管所か外の名前。どちらかの端は処理', () => {
    assertFigureError(() => run0({ flows: [{ from: '不動産会社', to: '9' }] }), [SCENE_FILE, '図 d', 'flows[0]', '9']);
    assertFigureError(() => run0({ flows: [{ from: '不動産会社', to: '入居者' }] }), [SCENE_FILE, '図 d', 'flows[0]', '処理']);
    assertFigureError(() => run1({ flows: [{ from: '資料', to: 'D1' }] }), [SCENE_FILE, '図 d', 'flows[0]', '処理']);
  });
  // 名前の辞書（byKey）を普通のオブジェクトで引いていたので、外の名前 constructor が「重なる」で止まり、流れの端の toString が
  // 元（prototype）の関数を指した（2026-12-10 のレビューの erd・options と同じ形）
  test('外の名前が constructor・toString でも、ほかの名前と取り違えない', () => {
    const out = run0({ externals: ['constructor', '入居者'], flows: [{ from: 'constructor', to: '0', label: '入居者の情報' }, { from: '0', to: '入居者', label: '確認の電話' }] });
    assert.equal(out.edges.length, 2);
    assertFigureError(() => run0({ externals: ['入居者'], flows: [{ from: 'toString', to: '0' }] }), [SCENE_FILE, '図 d', 'flows[0]', 'toString']);
  });
  test('数の上限と、名前の重なり', () => {
    assertFigureError(() => run0({ externals: ['a', 'b', 'c', 'd', 'e'] }), [SCENE_FILE, '図 d', 'externals は 4 個まで', '5 個']);
    assertFigureError(() => run1({ externals: ['資料', '1'] }), [SCENE_FILE, '図 d', '「1」', '重なる']);
  });
  test('置き場所に入らない', () => {
    assertFigureError(() => run0({ area: [100, 270, 900, 600] }), [SCENE_FILE, '図 d', '置き場所に入らない']);
    assertFigureError(() => run1({ area: [100, 270, 1720, 320] }), [SCENE_FILE, '図 d', '置き場所に入らない', '高さ']);
  });
});

describe('dfd: 決まった動き', () => {
  const stepOf = (m, extra) => run1(extra || {}, { steps: [{ caption: '一', motion: [m] }] }).steps[0];

  test('reveal: 外 → 処理 → 保管所 → 流れが 1 本ずつ伸びる', () => {
    const s = stepOf({ do: 'reveal', on: 'd', at: 0.2 });
    const at = id => s.motion.find(m => m.on === id && m.do !== 'ripple').at;
    assert.equal(at('d.x.1'), 0.2);
    assert.ok(at('d.p.1') > at('d.x.2') && at('d.s.D1') > at('d.p.3'));
    assert.ok(at('d.x.1-p.1') > at('d.s.D1'));
    assert.ok(at('d.p.1-p.2') > at('d.x.1-p.1'));
    assert.equal(s.motion.find(m => m.on === 'd.x.1-p.1').do, 'grow');
    assert.equal(s.set['d.x.1-p.1'], 'plain');
  });

  // 処理の丸には ✓ を付けない（丸の中の ✓ の分で丸が大きくなり、3 段に入らない）。通った丸は波紋だけ、着いた丸は今ここ
  test('trace（from・to）: 流れの向きにたどる。通った四角・保管所は済み、通った丸は波紋だけ、着いた箱は今ここ', () => {
    const s = stepOf({ do: 'trace', on: 'd', from: 'd.x.1', to: 'd.s.D1' });
    assert.equal(s.set['d.x.1'], 'done');
    ['d.p.1', 'd.p.2'].forEach(id => {
      assert.ok(!(id in s.set), `${id} に状態を入れた（${s.set[id]}）`);
      assert.ok(s.motion.some(m => m.do === 'ripple' && m.on === id), `${id} が波打たない`);
    });
    assert.equal(s.set['d.s.D1'], 'active');
    assert.equal(stepOf({ do: 'trace', on: 'd', from: 'd.x.1', to: 'd.p.2' }).set['d.p.2'], 'active');
    assertTracedEdges(s, ['d.x.1-p.1', 'd.p.1-p.2', 'd.p.2-s.D1']);
    assert.ok(!('d.p.3' in s.set));
  });

  test('trace（既定）: 最初の流れの元から、最後の流れの先まで', () => {
    const s = stepOf({ do: 'trace', on: 'd' });
    assert.equal(s.set['d.x.2'], 'active');
    assert.equal(s.set['d.x.1'], 'done');
  });

  test('trace の行き先にたどり着けない・名前が無いと止まる', () => {
    assertFigureError(() => stepOf({ do: 'trace', on: 'd', from: 'd.x.2', to: 'd.x.1' }), [SCENE_FILE, '図 d', 'たどれない']);
    assertFigureError(() => stepOf({ do: 'trace', on: 'd', to: 'd.p.9' }), [SCENE_FILE, '図 d', 'to']);
  });

  test('build と同じ検証の通る部品だけになる', () => {
    const raw = { no: 1, title: '見出し', figures: [{ ...RAG }], steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'd' }] }, { caption: '二', motion: [{ do: 'trace', on: 'd' }] }] };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do))));
  });
});

// ---------------------------------------------------------------- 保管所の形を選ぶ（2026-12-09 user「可変にして資料によるやろ」）
// 保管所は、図ごと（storeShape）と箱ごと（stores[i].shape）に、左右が開いた長方形（DFD の形。既定）か円柱（データベースの形）を選べる。
// 円柱には仕切りが無いので、id は名前の前に 1 行で書く（D1 索引。2 行にすると円柱が開いた長方形より高くなり、段がずれる）。箱ごとの shape が図ごとの storeShape に勝つ
describe('dfd: 保管所の形（storeShape・shape）', () => {
  const parts = out => ({ nodes: out.nodes, edges: out.edges });   // 並べた結果（場面に残る図のデータ〈storeShape〉は外す）
  const need = n => META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
  const TWO = {
    stores: [{ id: 'D1', label: '索引' }, { id: 'D2', label: '記録' }],
    flows: RAG.flows.concat([{ from: '1', to: 'D2', label: '残す' }]),
  };

  test('既定は開いた長方形（仕切りの左に id）。storeShape: open は既定と同じ', () => {
    assert.deepEqual(parts(run1({ storeShape: 'open' })), parts(run1({})));
  });

  test('storeShape: cylinder で保管所が円柱（id は名前の前）。開いた長方形と同じ高さで、並べ方の決まりも保つ', () => {
    for (const area of [undefined, [100, 270, 1500, 610], [100, 262, 1400, 610]]) {
      const out = run1({ storeShape: 'cylinder', ...(area ? { area } : {}) }), s = byId(out.nodes)['d.s.D1'];
      assert.equal(s.shape, 'cylinder');
      assert.equal(s.head, undefined);
      assert.equal(s.label, 'D1 索引');
      const o = byId(run1(area ? { area } : {}).nodes)['d.s.D1'];
      assert.deepEqual([s.x, s.y, s.w, s.h], [o.x, o.y, o.w, o.h], '円柱が開いた長方形と違う所・大きさになった');
      assertInArea(out.nodes, area || META.FIGURE_AREA, DEPTH);
      assertNoOverlap(out.nodes, GAP, DEPTH);
      linesClear(E, out);
      assertOwnLabelClear(out);
      assert.ok(need(s).w <= s.w + 1 && need(s).h <= s.h + 1, `要る ${Math.round(need(s).w)}×${Math.round(need(s).h)} / ${s.w}×${s.h}`);
      packetClear(E, out, out.edges.map(e => e.id), PACKET_BOX.icon);
    }
  });

  test('箱ごとの shape が storeShape に勝つ（同じ図に 2 つの形を混ぜられる）', () => {
    const a = byId(run1({ ...TWO, stores: [{ ...TWO.stores[0], shape: 'cylinder' }, TWO.stores[1]] }).nodes);
    assert.equal(a['d.s.D1'].shape, 'cylinder');
    assert.equal(a['d.s.D2'].shape, 'open');
    assert.equal(a['d.s.D2'].head, 'D2');
    const out = run1({ ...TWO, storeShape: 'cylinder', stores: [{ ...TWO.stores[0], shape: 'open' }, TWO.stores[1]] }), b = byId(out.nodes);
    assert.equal(b['d.s.D1'].shape, 'open');
    assert.equal(b['d.s.D2'].shape, 'cylinder');
    assertInArea(out.nodes, META.FIGURE_AREA, DEPTH);
    assertNoOverlap(out.nodes, GAP, DEPTH);
    linesClear(E, out);
    out.nodes.filter(n => n.id.startsWith('d.s.')).forEach(n => assert.ok(need(n).w <= n.w + 1 && need(n).h <= n.h + 1, n.id));
  });

  test('trace: 円柱の保管所も、通れば済み（✓）、着けば今ここ', () => {
    const step = m => run1({ storeShape: 'cylinder' }, { steps: [{ caption: '一', motion: [m] }] }).steps[0];
    assert.equal(step({ do: 'trace', on: 'd', from: 'd.x.1', to: 'd.s.D1' }).set['d.s.D1'], 'active');
    assert.equal(step({ do: 'trace', on: 'd', from: 'd.p.2', to: 'd.x.2' }).set['d.s.D1'], 'done');
  });

  test('storeShape・shape の間違いで止まる', () => {
    assertFigureError(() => run1({ storeShape: 'box' }), [SCENE_FILE, '図 d', 'storeShape', 'open', 'cylinder']);
    assertFigureError(() => run1({ stores: [{ id: 'D1', label: '索引', shape: 'circle' }] }), [SCENE_FILE, '図 d', 'stores[0]', 'shape', 'open', 'cylinder']);
  });
});
