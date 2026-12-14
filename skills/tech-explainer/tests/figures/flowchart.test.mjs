// 型 flowchart（フローチャート）のテスト: 上から下へ 1 列。判断はひし形、戻りの線（loops）は列の左右に分け、出口（exit）は右へ。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, edgeGeometries, lineCrossings, assertLinesClear, assertTracedEdges, wideLabelW } from '../helpers/figures.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
// Slack への通知の送信に失敗したら、3 回までやり直す
const NODES = [
  { label: 'アラート', type: 'start' },
  { label: 'Slack に送る', sub: '回数を 1 足す' },
  { label: '失敗した？', type: 'decision', yes: 'はい' },
  { label: '3 回目？', type: 'decision' },
];
const EXIT = [{ from: 3, label: 'いいえ', box: '終わり', type: 'end' }, { from: 4, label: 'はい', box: 'Sentry に記録' }];
const LOOPS = [{ from: 4, to: 2, label: 'いいえ' }];
const FLOW = { id: 'f', type: 'flowchart', nodes: NODES, exit: EXIT, loops: LOOPS };
const AREA = [100, 270, 1100, 600];
const run = (extra, sceneExtra) => expandOne(META, { ...FLOW, area: AREA, ...extra }, sceneExtra);
const boxes = out => out.nodes;

// ---------------------------------------------------------------- 線の確かめ（check の「線が … を横切る」と同じ見方を、座標で。tests/helpers/figures.mjs）
// 線の札: 線に乗る丸札は engine.css の .elabel に英大文字の分の余裕を足す。線の横の札（labelPos）は .elabel.side（字＋縁取り 8px）に同じ余裕
const labelW = (s, e) => (E.EP.lib.isSideLabel(e) ? Math.ceil(META.textUnits(s) * 21 + 8 + 2) : wideLabelW(META)(s));
const crossings = out => lineCrossings(E, out, { labelW });
// 線が箱・ほかの線の札を横切らず、札は箱（厚みを含む）と札から 8px 以上（what は落ちたときにどの形かを出す）
const linesClear = (out, what) => assert.doesNotThrow(() => assertLinesClear(E, out, { labelW }), what);

describe('flowchart: 並べ方', () => {
  test('名前が決まる（1〜n・n.exit、線 i-(i+1)・n-exit・戻り from-to）', () => {
    const out = run({});
    assert.deepEqual(out.nodes.map(n => n.id).sort(), ['f.1', 'f.2', 'f.3', 'f.3.exit', 'f.4', 'f.4.exit']);
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['f.1-2', 'f.2-3', 'f.3-4', 'f.3-exit', 'f.4-2', 'f.4-exit']);
  });

  test('既定の置き場所と、決めた置き場所に収まる（厚みを含む）', () => {
    assertInArea(boxes(expandOne(META, FLOW)), META.FIGURE_AREA, DEPTH);
    assertInArea(boxes(run({})), AREA, DEPTH);
  });

  test('箱どうしが重ならない（24px 以上）', () => {
    assertNoOverlap(boxes(run({})), GAP, DEPTH);
    assertNoOverlap(boxes(expandOne(META, FLOW)), GAP, DEPTH);
    const six = Array.from({ length: 6 }, (_, i) => ({ label: `手順 ${i + 1}` }));
    assertNoOverlap(boxes(expandOne(META, { id: 'f', type: 'flowchart', nodes: six })), GAP, DEPTH);
  });

  test('上から下へ 1 列（真ん中がそろう）。出口は判断の右（同じ高さ）', () => {
    const n = byId(run({}).nodes), cx = id => n[id].x + n[id].w / 2, cy = id => n[id].y + n[id].h / 2;
    ['f.2', 'f.3', 'f.4'].forEach((id, i) => {
      assert.equal(cx(id), cx('f.1'), `${id} の真ん中がそろわない`);
      assert.ok(n[id].y > n[`f.${i + 1}`].y + n[`f.${i + 1}`].h, `${id} が上の箱の下にない`);
    });
    ['f.3', 'f.4'].forEach(id => {
      assert.ok(n[`${id}.exit`].x > n[id].x + n[id].w, `${id} の出口が右にない`);
      assert.equal(cy(`${id}.exit`), cy(id), `${id} の出口の高さがそろわない`);
    });
  });

  test('形: 開始・終わり＝丸（終わりは太い）・判断＝ひし形（問いの字が中）・処理＝角丸の箱（sub は箱の中の小さい字）', () => {
    const n = byId(run({}).nodes);
    assert.equal(n['f.1'].shape, 'circle');
    assert.ok(!n['f.1'].thick);
    assert.equal(n['f.3'].shape, 'diamond');
    assert.equal(n['f.3'].label, '失敗した？');
    assert.equal(n['f.2'].shape, undefined);
    assert.equal(n['f.2'].sub, '回数を 1 足す');
    assert.equal(n['f.3.exit'].shape, 'circle');
    assert.equal(n['f.3.exit'].thick, true);
    assert.equal(n['f.4.exit'].shape, undefined);
    assert.equal(n['f.4.exit'].label, 'Sentry に記録');
  });

  test('線: 下へは縦、出口へは右へ横、戻りは列の左右に分けて回す（札: yes・exit・loops の label）', () => {
    const e = byId(run({}).edges);
    assert.equal(e['f.2-3'].fromSide, 'b');
    assert.equal(e['f.2-3'].toSide, 't');
    assert.equal(e['f.3-4'].label, 'はい');
    assert.equal(e['f.3-exit'].fromSide, 'r');
    assert.equal(e['f.3-exit'].label, 'いいえ');
    assert.equal(e['f.4-2'].fromSide, 'l');
    assert.equal(e['f.4-2'].toSide, 'l');
    assert.equal(e['f.4-2'].label, 'いいえ');
    // 2 本目の戻りは右（出口の無い段だけをまたぐとき）
    const two = expandOne(META, { id: 'f', type: 'flowchart', area: AREA, nodes: NODES.slice(0, 3).concat([{ label: '記録' }]), loops: [{ from: 3, to: 2, label: 'もう一度' }, { from: 4, to: 2 }] });
    const t = byId(two.edges), n = byId(two.nodes);
    assert.equal(t['f.3-2'].fromSide, 'l');
    assert.equal(t['f.4-2'].fromSide, 'r');
    assert.ok(t['f.4-2'].via[0][0] > n['f.4'].x + n['f.4'].w, '右の戻りが列の右を通らない');
    assert.deepEqual(crossings(two), []);
  });

  test('線が箱・ほかの線の札を横切らない。札は箱から 8px 以上', () => {
    [run({}), expandOne(META, FLOW)].forEach(out => {
      linesClear(out);
    });
  });

  test('半角の字（数字・英字・空白）は実際の幅で見積もる（「3 回目？」のひし形の余白が 16px 以上）', () => {
    // units（半角 1 字＝0.5 字）より 1 字 0.1 字ずつ広く見積もる（check で「3 回目？」が左右 15px になった）。ひし形は外の幅が内側の 2 倍
    const n = byId(run({}).nodes), d = n['f.4'];
    const half = Array.from('3 回目？').filter(ch => ch.codePointAt(0) <= 0x7e).length;
    const need = Math.ceil(((META.textUnits('3 回目？') + half * 0.1) * 26 + 2 * META.MARGIN.padX) * 2);
    assert.ok(d.w >= need, `「3 回目？」のひし形の幅 ${d.w} / 要る ${need}`);
  });

  test('箱は字より大きい（処理と開始は ✓ の分も）', () => {
    run({}).nodes.forEach(n => {
      const check = !(n.shape === 'diamond' || n.thick);
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], check, META.MARGIN, META.textUnits);
      assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `${n.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    });
  });

  test('edit・omit が効く（出口を消すと、その線も消える）', () => {
    const out = run({ edit: { 'f.2': { sub: '直した' } }, omit: ['f.4.exit'] });
    const n = byId(out.nodes);
    assert.equal(n['f.2'].sub, '直した');
    assert.equal(n['f.4.exit'], undefined);
    assert.ok(!out.edges.some(e => e.id === 'f.4-exit'));
  });
});

describe('flowchart: データの間違い', () => {
  test('数が多すぎる（箱 6・戻り 3・出口 2 まで）', () => {
    const seven = Array.from({ length: 7 }, (_, i) => ({ label: `手順 ${i + 1}` }));
    assertFigureError(() => run({ nodes: seven, exit: undefined, loops: undefined }), [SCENE_FILE, '図 f', 'nodes は 6 個まで', '7 個', '2 つの図に分ける']);
    const four = [{ from: 4, to: 1 }, { from: 4, to: 2 }, { from: 3, to: 1 }, { from: 3, to: 2 }];
    assertFigureError(() => run({ loops: four }), [SCENE_FILE, '図 f', 'loops は 3 本まで', '4 本']);
    assertFigureError(() => run({ exit: EXIT.concat([{ from: 2, label: 'x', box: 'y' }]) }), [SCENE_FILE, '図 f', 'exit は 2 個まで', '3 個']);
  });
  test('nodes が無い・label が無い・type が違う・yes は判断だけ', () => {
    assertFigureError(() => run({ nodes: [] }), [SCENE_FILE, '図 f', 'nodes']);
    assertFigureError(() => run({ nodes: [{ type: 'start' }, { label: 'b' }] }), [SCENE_FILE, '図 f', 'nodes[0]', 'label']);
    assertFigureError(() => run({ nodes: [{ label: 'a', type: 'loop' }, { label: 'b' }] }), [SCENE_FILE, '図 f', 'nodes[0]', 'type「loop」']);
    assertFigureError(() => run({ nodes: [{ label: 'a', yes: 'はい' }, { label: 'b' }] }), [SCENE_FILE, '図 f', 'nodes[0]', 'yes', '判断']);
    assertFigureError(() => run({ nodes: [{ label: 'a', color: 'red' }, { label: 'b' }] }), [SCENE_FILE, '図 f', 'nodes[0]', '知らない項目「color」']);
  });
  // 5 つの箱に戻りの線 3 本（3→1 と 4→2 は範囲が一部だけ重なる。5→1 は両方を中に含む）。戻りの線が出る途中の箱は判断（分かれるのは判断だけ）
  const FIVE = ['答える', 'API', '足りた？', '合う？', '答える'].map((label, i) => (i === 2 || i === 3 ? { label, type: 'decision' } : { label }));
  const TALL = [100, 250, 1720, 630];
  test('同じ側に回す戻りの線の範囲が一部だけ重なるなら、反対の側へ回す（外の線の横の部分が内の線の札を横切らない）', () => {
    const out = expandOne(META, { id: 'f', type: 'flowchart', area: TALL, nodes: FIVE, loops: [{ from: 3, to: 1, label: 'いいえ' }, { from: 5, to: 1 }, { from: 4, to: 2, label: 'いいえ' }] });
    linesClear(out);
    const e = byId(out.edges);
    assert.notEqual(e['f.3-1'].fromSide, e['f.4-2'].fromSide, '一部だけ重なる 2 本が同じ側にある');
  });

  test('loops の間違い（side を書いた 2 本が同じ側で範囲が一部だけ重なる・どちらの側にも回せない）', () => {
    assertFigureError(() => expandOne(META, { id: 'f', type: 'flowchart', area: TALL, nodes: FIVE, loops: [{ from: 3, to: 1, side: 'left' }, { from: 4, to: 2, side: 'left' }] }),
      [SCENE_FILE, '図 f', 'loops[0]', 'loops[1]', '一部だけ重なる', 'side']);
    assertFigureError(() => expandOne(META, { id: 'f', type: 'flowchart', area: TALL, nodes: FIVE, loops: [{ from: 3, to: 1, side: 'left' }, { from: 5, to: 3, side: 'right' }, { from: 4, to: 2 }] }),
      [SCENE_FILE, '図 f', 'loops[2]', '一部だけ重なる']);
  });

  // 端の箱を共有する戻りの線（4→2 と 2→1・3→1 と 2→1）が同じ側に回っても、同じ点・同じ線分を使わない（つなぐ所を上下にずらす）
  test('同じ側に回る戻りの線が端の箱を共有しても、同じ点・同じ線分を使わず、交わらない', () => {
    // 戻りの線を出す途中の箱は判断（分かれるのは判断だけ）
    const fiveFor = loops => ['受ける', '足りた？', '合う？', 'まだ？', '終わる'].map((label, i) => (i < 4 && loops.some(l => l.from === i + 1) ? { label, type: 'decision' } : { label }));
    const cases = [
      [{ from: 4, to: 2 }, { from: 3, to: 1 }, { from: 2, to: 1 }],
      [{ from: 4, to: 2, side: 'left' }, { from: 2, to: 1, side: 'left' }],
      [{ from: 3, to: 1, side: 'left' }, { from: 2, to: 1, side: 'left' }],
      [{ from: 4, to: 2, side: 'left', label: 'いいえ' }, { from: 4, to: 1, side: 'left' }],
    ];
    cases.forEach(loops => {
      const out = expandOne(META, { id: 'f', type: 'flowchart', area: [100, 250, 1720, 630], nodes: fiveFor(loops), loops });
      const geo = edgeGeometries(E, out).filter(g => g.e.via);
      const ends = geo.flatMap(g => [g.geo.pts[0], g.geo.pts[g.geo.pts.length - 1]].map(p => `${Math.round(p.x)},${Math.round(p.y)}`));
      assert.equal(new Set(ends).size, ends.length, `${JSON.stringify(loops)}: 2 本の戻りの線が同じ点につながる（${ends.join(' ')}）`);
      geo.forEach((a, i) => geo.slice(i + 1).forEach(b => {
        const seg = g => g.geo.pts.slice(1).map((q, k) => [g.geo.pts[k], q]);
        seg(a).forEach(([p, q]) => seg(b).forEach(([r, t]) => {
          const hor = Math.abs(p.y - q.y) < 0.5 && Math.abs(r.y - t.y) < 0.5 && Math.abs(p.y - r.y) < 1;
          const lap = Math.min(Math.max(p.x, q.x), Math.max(r.x, t.x)) - Math.max(Math.min(p.x, q.x), Math.min(r.x, t.x));
          assert.ok(!(hor && lap > 1), `${JSON.stringify(loops)}: ${a.e.id} と ${b.e.id} の横の部分が重なる`);
        }));
      }));
      linesClear(out, JSON.stringify(loops));
    });
  });

  // フローチャートの記法: 開始は先頭だけ（戻る先にしない）・終わりは最後だけ（線を出さない）・判断は 2 本以上出す・分かれるのは判断だけ
  test('記法の間違い（途中の終わり・途中の開始・開始へ戻る・終わりから出る・1 本しか出ない判断・処理から 2 本）', () => {
    const P = label => ({ label }), D = label => ({ label, type: 'decision' });
    const err = (fig, words) => assertFigureError(() => expandOne(META, { id: 'f', type: 'flowchart', ...fig }), [SCENE_FILE, '図 f', ...words]);
    err({ nodes: [{ label: '始め', type: 'start' }, { label: '終わり', type: 'end' }, P('する')] }, ['nodes[1]', '終わり', '最後']);
    err({ nodes: [P('する'), { label: '始め', type: 'start' }, P('終える')] }, ['nodes[1]', '開始', '最初']);
    err({ nodes: [{ label: '始め', type: 'start' }, D('いい？'), P('終える')], loops: [{ from: 2, to: 1 }] }, ['loops[0]', '開始']);
    err({ nodes: [P('する'), { label: '終わり', type: 'end' }], loops: [{ from: 2, to: 1 }] }, ['nodes[1]', '終わり', '線']);
    err({ nodes: [P('する'), { label: '終わり', type: 'end' }], exit: { from: 2, box: '外' } }, ['nodes[1]', '終わり', '線']);
    err({ nodes: [P('する'), { label: 'OK？', type: 'decision', yes: 'はい' }] }, ['nodes[1]', '判断', '2 本']);
    err({ nodes: [P('a'), P('b'), P('c'), P('d')], loops: [{ from: 3, to: 1, label: 'いいえ' }] }, ['nodes[2]', '分かれるのは判断']);
    err({ nodes: [P('a'), P('b'), P('c')], exit: { from: 2, box: '外' } }, ['nodes[1]', '分かれるのは判断']);
    // 正しい形は通る（開始→処理→判断〈下と出口〉→終わり。戻りは判断から）
    expandOne(META, { id: 'f', type: 'flowchart', nodes: [{ label: '始め', type: 'start' }, P('する'), D('いい？'), { label: '終わり', type: 'end' }],
      exit: { from: 3, box: '外' }, loops: [] });
  });

  test('loops の間違い（無い番号・下へ戻る・右に回すと出口と交わる）', () => {
    assertFigureError(() => run({ loops: [{ from: 9, to: 2 }] }), [SCENE_FILE, '図 f', 'loops[0]', 'from', '1〜4']);
    assertFigureError(() => run({ loops: [{ from: 2, to: 4 }] }), [SCENE_FILE, '図 f', 'loops[0]', 'to は from より上']);
    assertFigureError(() => run({ loops: [{ from: 4, to: 2, side: 'right' }] }), [SCENE_FILE, '図 f', 'loops[0]', '右', '出口']);
    assertFigureError(() => run({ loops: [{ from: 4, to: 2, side: 'up' }] }), [SCENE_FILE, '図 f', 'loops[0]', 'side']);
  });
  // 戻りの線の名前は <from>-<to>。同じ from・to の 2 本は同じ名前になり、同じ所を通る
  test('同じ from・to の戻りの線が 2 本あると止まる（label が違っても）', () => {
    const err = assertFigureError(() => run({ loops: [{ from: 4, to: 2 }, { from: 4, to: 2, label: 'もう一度' }], exit: [EXIT[0]] }),
      [SCENE_FILE, '図 f', 'loops[1]', '4 → 2', '2 本']);
    assert.ok(!err.message.includes('型の layout'), err.message);
  });
  test('note・sub・label・box の sub は文字（数などはエラー）', () => {
    assertFigureError(() => run({ nodes: NODES.map((x, i) => (i === 1 ? { ...x, note: 5 } : x)) }), [SCENE_FILE, '図 f', 'nodes[1]', 'note', '文字']);
    assertFigureError(() => run({ nodes: NODES.map((x, i) => (i === 1 ? { ...x, sub: 5 } : x)) }), [SCENE_FILE, '図 f', 'nodes[1]', 'sub', '文字']);
    assertFigureError(() => run({ exit: [EXIT[0], { ...EXIT[1], box: { label: 'Sentry', sub: 5 } }] }), [SCENE_FILE, '図 f', 'exit[1]', 'sub', '文字']);
  });
  test('exit の間違い（無い番号・box が無い・同じ箱から 2 つ）', () => {
    assertFigureError(() => run({ exit: [{ from: 7, label: 'x', box: 'y' }] }), [SCENE_FILE, '図 f', 'exit[0]', 'from']);
    assertFigureError(() => run({ exit: [{ from: 3, label: 'x' }] }), [SCENE_FILE, '図 f', 'exit[0]', 'box']);
    assertFigureError(() => run({ exit: [{ from: 3, box: 'a' }, { from: 3, box: 'b' }] }), [SCENE_FILE, '図 f', 'exit', '3', '1 つ']);
  });
  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [100, 270, 500, 600] }), [SCENE_FILE, '図 f', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [100, 270, 1100, 300] }), [SCENE_FILE, '図 f', '置き場所に入らない', '高さ']);
  });
});

describe('flowchart: 決まった動き', () => {
  const stepOf = (motion, fig) => expandOne(META, fig || { ...FLOW, area: AREA }, { steps: [{ caption: '一', motion: [motion] }] }).steps[0];
  const atOf = (s, id, kind) => s.motion.find(m => m.on === id && (!kind || m.do === kind)).at;

  test('reveal: 上から順に、線が伸びて箱が出る（出口と戻りの線は、その判断のすぐあと）', () => {
    const s = stepOf({ do: 'reveal', on: 'f', at: 0.2 });
    assert.equal(atOf(s, 'f.1'), 0.2);
    ['f.1', 'f.2', 'f.3', 'f.4'].reduce((a, b) => { assert.ok(atOf(s, b, 'pop') > atOf(s, a, 'pop'), `${b} が ${a} より先に出る`); return b; });
    assert.ok(atOf(s, 'f.2-3', 'grow') < atOf(s, 'f.3', 'pop'));
    assert.ok(atOf(s, 'f.3.exit', 'pop') > atOf(s, 'f.3', 'pop') && atOf(s, 'f.3.exit', 'pop') < atOf(s, 'f.4', 'pop'), '出口が判断のすぐあとに出ない');
    assert.ok(atOf(s, 'f.4-2', 'grow') > atOf(s, 'f.4', 'pop'), '戻りの線が判断より先に伸びる');
    assert.equal(s.set['f.4-2'], 'plain');
  });

  test('trace（既定）: 上から印が進み、判断は下へ。下が無い判断は先に書いた出口へ。ひし形で波紋', () => {
    const s = stepOf({ do: 'trace', on: 'f' });
    // 通った線は全部（札のある「はい」も）印が進み、印と一緒に光って伸びて active で残る（印は札の所では消える〈engine〉）
    assertTracedEdges(s, ['f.1-2', 'f.2-3', 'f.3-4', 'f.4-exit']);
    assert.equal(s.set['f.1'], 'done');
    assert.equal(s.set['f.2'], 'done');
    assert.equal(s.set['f.3'], undefined, 'ひし形に ✓ が付く');
    assert.ok(s.motion.some(m => m.do === 'ripple' && m.on === 'f.3'));
    assert.equal(s.set['f.4.exit'], 'active');
    // 印は速く出て、着く箱の手前でゆっくり止まる（短い線でも、動きの途中で出た箱に重ならない）
    s.motion.filter(m => m.do === 'packet').forEach(m => assert.equal(m.ease, 'out', m.on));
  });

  test('trace（choose で戻る）: 「いいえ」なら戻りの線を通り、前に通った箱で止まって今ここ', () => {
    const s = stepOf({ do: 'trace', on: 'f', choose: { 'f.4': 'f.2' } });
    assertTracedEdges(s, ['f.1-2', 'f.2-3', 'f.3-4', 'f.4-2']);
    assert.equal(s.set['f.2'], 'active');
    assert.equal(s.set['f.4.exit'], undefined);
    assert.ok(s.delay['f.2'] > s.delay['f.4-2']);
    const again = stepOf({ do: 'trace', on: 'f', from: 'f.2', choose: { 'f.3': 'f.3.exit' } });
    assert.equal(again.set['f.1'], undefined);
    assertTracedEdges(again, ['f.2-3', 'f.3-exit']);
    assert.equal(again.set['f.3.exit'], 'active');
    assert.equal(again.set['f.4'], undefined);
  });

  test('trace の text（札の字）は文字（数などはエラー）', () => {
    assertFigureError(() => stepOf({ do: 'trace', on: 'f', text: 5 }), [SCENE_FILE, '図 f', 'trace の text', '文字']);
  });

  test('trace のデータの間違い（choose の先がつながっていない・判断でない・無い名前）', () => {
    assertFigureError(() => stepOf({ do: 'trace', on: 'f', choose: { 'f.3': 'f.1' } }), [SCENE_FILE, '図 f', 'choose', 'f.3', 'f.1']);
    assertFigureError(() => stepOf({ do: 'trace', on: 'f', choose: { 'f.2': 'f.3' } }), [SCENE_FILE, '図 f', 'choose', '判断']);
    assertFigureError(() => stepOf({ do: 'trace', on: 'f', to: 'f.9' }), [SCENE_FILE, '図 f', 'to']);
  });

  test('build と同じ検証の通る部品だけになる（normalizeScene で秒数が決まる）', () => {
    const raw = {
      no: 1, title: '見出し', figures: [{ ...FLOW, area: AREA }],
      steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'f' }] }, { caption: '二', motion: [{ do: 'trace', on: 'f', choose: { 'f.4': 'f.2' } }] }],
    };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do), m.do)));
    assert.ok(sc.dur > 6 && sc.dur < 20, `場面 ${sc.dur} 秒`);
  });
});

// ---------------------------------------------------------------- 元の tech（slidegen の flowchart・pattern-gallery/38.png）に合わせる（第 2 回）
// 札は線の横の字（線を切らない）・note は箱の外の灰の等幅の注記（箱の中の 2 行目は sub）・処理の箱の幅をそろえる・段のあいだが詰まる
const SIDES = ['above', 'below', 'left', 'right'];
const byE = out => byId(out.edges);
// 線の札の四角が、自分の線を切らない（線の点が札の四角〈縁 2px を除く〉に入らない）
function labelCutsOwnLine(out) {
  return edgeGeometries(E, out, { labelW }).filter(g => g.label).filter(({ geo, label: r }) => {
    const pts = geo.pts;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], k = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2));
      for (let j = 0; j <= k; j++) {
        const x = a.x + (b.x - a.x) * j / k, y = a.y + (b.y - a.y) * j / k;
        if (x > r.x + 2 && x < r.x + r.w - 2 && y > r.y + 2 && y < r.y + r.h - 2) return true;
      }
    }
    return false;
  }).map(g => g.e.id);
}
const gapBelow = (n, a, b) => n[b].y - (n[a].y + n[a].h);   // 段のあいだ（上の箱の下の端から下の箱の上の端）

describe('flowchart: 元の tech に合わせた表し方', () => {
  test('FC1: 札は線の横の字（yes は右・戻りは縦の部分の外側・出口は上）。線を切らず、箱と札から 8px 以上', () => {
    const out = run({}), e = byE(out);
    assert.equal(e['f.3-4'].labelPos, 'right', 'yes の札が線の右でない');
    assert.equal(e['f.3-exit'].labelPos, 'above', '出口の札が線の上でない');
    assert.equal(e['f.4-exit'].labelPos, 'above');
    assert.equal(e['f.4-2'].labelPos, 'left', '左の戻りの線の札が左でない');
    assert.equal(e['f.4-2'].labelSeg, 1, '戻りの線の札が縦の部分にない');
    [run({}), expandOne(META, FLOW)].forEach(o => {
      o.edges.filter(x => x.label).forEach(x => assert.ok(SIDES.includes(x.labelPos), `${x.id} の札が線の横でない`));
      assert.deepEqual(labelCutsOwnLine(o), []);
      linesClear(o);
    });
  });

  test('FC1: 右に回す戻りの線の札は線の右。入れ子の戻りの線は、内の線の札の外を外の線が通る', () => {
    const FIVE = ['受ける', '足りた？', '合う？', 'まだ？', '終わる'].map((label, i) => (i > 0 && i < 4 ? { label, type: 'decision' } : { label }));
    const out = expandOne(META, { id: 'f', type: 'flowchart', area: [100, 250, 1720, 630], nodes: FIVE,
      loops: [{ from: 3, to: 2, label: 'いいえ', side: 'left' }, { from: 4, to: 1, label: 'もう一度', side: 'left' }, { from: 2, to: 1, label: 'やり直す', side: 'right' }] });
    const e = byE(out);
    assert.equal(e['f.2-1'].labelPos, 'right');
    const G = edgeGeometries(E, out, { labelW }), inner = G.find(g => g.e.id === 'f.3-2'), outer = G.find(g => g.e.id === 'f.4-1');
    assert.ok(outer.geo.pts[1].x <= inner.label.x - 8 + 0.5, `外の線（x ${outer.geo.pts[1].x}）が内の線の札（x ${inner.label.x}〜）に近い`);
    assert.deepEqual(labelCutsOwnLine(out), []);
    linesClear(out);
  });

  test('FC1: 段のあいだが詰まる（札の無い段は 44px〈＋広げる分〉、yes の札のある段は丸札のとき〈92px〉まで）', () => {
    const LINE = { ...FLOW, nodes: NODES.slice(0, 3).concat([{ label: '記録する' }]), exit: [EXIT[0]], loops: [] };
    const tight = expandOne(META, { ...LINE, area: [100, 270, 1100, 600] });
    const n = byId(tight.nodes);
    const plain = gapBelow(n, 'f.2', 'f.3'), yes = gapBelow(n, 'f.3', 'f.4');
    assert.ok(plain <= 44 + 28, `札の無い段のあいだ ${plain}px`);
    // 線の横の札を 24px（高さ 32）にしてから、yes の札のある段は丸札のときと同じ 92px（21px・高さ 28 のころは 88px）
    assert.ok(yes <= 92 && yes > plain, `yes の札のある段のあいだ ${yes}px`);
    linesClear(tight);
    // 丸札のときは入らなかった高さ（4 段・yes 1 つで 92＋44×2＋箱）に入る
    const low = expandOne(META, { ...LINE, area: [100, 270, 1100, 500] }); // 丸札のときは約 524px 要った
    assertInArea(low.nodes, [100, 270, 1100, 500], DEPTH);
  });

  test('FC1: 出口の横のあいだは「矢印の見える長さ」と「札の幅＋箱からの 8px と厚み・矢印」の大きいほう（丸札のときより狭い）', () => {
    const n = byId(run({}).nodes);
    const gap = n['f.3.exit'].x - (n['f.3'].x + n['f.3'].w), old = labelW('いいえ', {}) + 2 * 20 + DEPTH + 14;
    assert.ok(gap < old, `出口までのあいだ ${gap}px（丸札のときは ${old}px 以上）`);
  });

  test('FC2: note は箱の外の注記（灰の等幅の 24px・右寄せ・箱の左に 16px）。sub は箱の中の 2 行目', () => {
    const nodes = NODES.map((x, i) => (i === 0 ? { ...x, note: 'on_alert()' } : x));
    const out = run({ nodes }), n = byId(out.nodes), t = n['f.1.note'], b = n['f.1'];
    assert.equal(t.kind, 'text');
    assert.equal(t.label, 'on_alert()');
    assert.equal(t.font, 'mono');
    assert.equal(t.tone, 'muted');
    assert.equal(t.size, 24);
    assert.equal(t.align, 'right');
    assert.equal(b.x - (t.x + t.w), 16);
    assert.equal(t.y + t.h / 2, b.y + b.h / 2, '注記が箱の高さの真ん中にない');
    assert.equal(b.sub, undefined, 'note が箱の中に入る');
    assert.equal(n['f.2'].sub, '回数を 1 足す');
    assertNoOverlap(out.nodes.filter(x => x.kind !== 'text'), GAP, DEPTH);
    linesClear(out);
    assertInArea(out.nodes, AREA, DEPTH);
  });

  test('FC2: 左の戻りの線が通る段の note は箱の右（左寄せ）。右にも出口か戻りの線があると止まる', () => {
    const out = run({ nodes: NODES.map((x, i) => (i === 1 ? { ...x, note: 'chat.postMessage' } : x)) }), n = byId(out.nodes);
    const t = n['f.2.note'], b = n['f.2'];
    assert.equal(t.align, 'left');
    assert.equal(t.x - (b.x + b.w + DEPTH), 16);
    linesClear(out);
    assertFigureError(() => run({ nodes: NODES.map((x, i) => (i === 3 ? { ...x, note: 'retry' } : x)) }),
      [SCENE_FILE, '図 f', 'nodes[3]', 'note を置く場所が無い', '左に戻りの線', '右に出口']);
  });

  test('FC3: 処理・開始・終わりの箱の幅をそろえる（ひし形はそれ以上、出口の箱は字の幅）', () => {
    const n = byId(run({}).nodes);
    assert.equal(n['f.1'].w, n['f.2'].w, '開始と処理の幅がそろわない');
    assert.ok(n['f.3'].w >= n['f.2'].w && n['f.4'].w >= n['f.2'].w, 'ひし形が処理の箱より細い');
    assert.ok(n['f.4.exit'].w < n['f.2'].w + 200);
    const six = Array.from({ length: 5 }, (_, i) => ({ label: ['受ける', 'ジョブと錠を取る', 'OCCTO にログイン', '待つ', '返す'][i] }));
    const s = byId(expandOne(META, { id: 'f', type: 'flowchart', nodes: six }).nodes);
    assert.equal(new Set(['f.1', 'f.2', 'f.3', 'f.4', 'f.5'].map(id => s[id].w)).size, 1, '処理の箱の幅がばらばら');
  });
});

describe('flowchart: 元の tech に合わせた動き', () => {
  test('reveal: note は箱と同じ拍の 0.15 秒あとに出る', () => {
    const s = expandOne(META, { ...FLOW, area: AREA, nodes: NODES.map((x, i) => (i === 0 ? { ...x, note: 'on_alert()' } : x)) },
      { steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'f', at: 0.2 }] }] }).steps[0];
    const at = id => s.motion.find(m => m.on === id && m.do === 'pop').at;
    assert.ok(Math.abs(at('f.1.note') - at('f.1') - 0.15) < 1e-9, `注記 ${at('f.1.note')}・箱 ${at('f.1')}`);
  });
});
