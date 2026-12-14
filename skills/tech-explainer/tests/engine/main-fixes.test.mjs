// 第 2 回のまとめで仕組みの側に入れた直し（型の担当からの依頼）のテスト。
// 1. 行の札の tagTone: 'none'（見えない札。場所だけ取り、札の無い行の高さと字の頭を札のある行にそろえる。erd が使う）
// 2. 表（kind 'table'）の ✓ の場所は、同じ場面のどれかの表が done になるなら全部の表で取る（帯の名前の頭がそろう）
// 3. 1 つのステップで pop した名前の delay が pop より遅いと、delay の時刻まで出なかった（黙って通っていた）。型の reveal の pop には lead を付け、
//    engine が見える側への切り替えを pop の時刻から始める（見た目の切り替えは delay のまま）。lead の無い pop は今のまま
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, scene, plain, SCENE_FILE } from '../helpers/engine.mjs';
import { validateScene } from '../../scripts/build.mjs';

const { META, EP } = engine();
const ND = EP.nodes;
const A = { id: 'a', kind: 'box', x: 200, y: 300, w: 240, h: 160, label: 'A' };
const B = { id: 'b', kind: 'box', x: 800, y: 300, w: 240, h: 120, label: 'B' };
const errsOf = extra => {
  const sc = META.normalizeScene(scene({ nodes: [A, B], ...extra }), SCENE_FILE);
  return validateScene(sc, '', META, new Set()).errors;
};

describe('行の札の tagTone: none（見えない札）', () => {
  const withLine = l => ({ nodes: [{ ...A, lines: [{ id: 'a.1', text: 'id', ...l }] }, B] });

  test('行には none を書ける（知らない値は今どおりエラーで、文に none も出る）', () => {
    assert.ok(META.LINE_TONES.includes('none'));
    assert.deepEqual(errsOf(withLine({ tag: 'PK', tagTone: 'none' })).filter(m => /tagTone/.test(m)), []);
    assert.match(errsOf(withLine({ tag: 'PK', tagTone: 'red' })).join('\n'), /tagTone は dark・lime・light・none/);
  });

  test('箱の枠の札・バッジには none を書けない（見えない札は行の高さをそろえるためだけ）', () => {
    assert.ok(!META.TONES.includes('none'));
    assert.match(errsOf({ nodes: [{ ...A, tag: '追加', tagTone: 'none' }, B] }).join('\n'), /tagTone は dark・lime・light/);
  });
});

describe('表の ✓ の場所（同じ場面の表でそろえる）', () => {
  const T = id => ({ id, kind: 'table', x: 0, y: 0, w: 300, h: 200, label: id });
  const done = new Set(['t1']);

  test('どれかの表が done になるなら、done にならない表も ✓ の場所を取る', () => {
    const nodes = [T('t1'), T('t2'), A];
    assert.equal(ND.reservesCheck(nodes[0], nodes, id => done.has(id)), true);
    assert.equal(ND.reservesCheck(nodes[1], nodes, id => done.has(id)), true);
  });

  test('表でない箱は今どおり自分が done になるときだけ。done になる表が無ければ表も取らない', () => {
    const nodes = [T('t1'), T('t2'), A];
    assert.equal(ND.reservesCheck(A, nodes, id => done.has(id)), false);
    assert.equal(ND.reservesCheck(nodes[1], nodes, () => false), false);
    assert.equal(ND.reservesCheck({ ...A, id: 't1' }, nodes, id => done.has(id)), true);
    assert.equal(ND.reservesCheck({ ...T('t2'), static: true }, nodes, id => done.has(id)), false);
  });
});

describe('pop した名前に、pop より遅い delay がある（delay の時刻まで出なかった）', () => {
  const MO = EP.motion;

  test('lead の pop は、見える側への切り替えを pop の時刻から（見た目の切り替えは delay のまま）', () => {
    assert.equal(MO.visStart({ q: 0, at: 0.3, lead: true }, 1.35), 0.3);
    assert.equal(MO.visStart({ q: 0, at: 1.5, lead: true }, 1.35), 1.35, 'pop が delay より遅いなら delay のまま');
    assert.equal(MO.visStart({ q: 0, at: 0.3, lead: true, out: true }, 1.35), 1.35, '消す pop は今のまま');
  });

  test('lead の無い pop・pop の無い名前は今のまま（書いた作品〈RAG の動画〉の途中のコマを変えない）', () => {
    assert.equal(MO.visStart({ q: 0, at: 0.3 }, 1.35), 1.35);
    assert.equal(MO.visStart(undefined, 0.8), 0.8);
  });

  test('evaluate の pop に時刻（at）と lead が入る。lead は pop に書ける項目', () => {
    assert.ok(MO.KEYS.pop.includes('lead'));
    const sc = META.normalizeScene(scene({ nodes: [A, B], steps: [{ caption: 'x', motion: [{ do: 'pop', on: 'b', at: 0.4, lead: true }] }] }), SCENE_FILE);
    const pp = MO.evaluate(MO.plan(sc), 0, 0.2).pops.b;
    assert.deepEqual([pp.at, pp.lead], [0.4, true]);
  });

  test('型の reveal の pop に、同じステップのより遅い delay（trace の set など）があると、その pop に lead を付ける', () => {
    const raw = scene({
      figures: [{ id: 't', type: 'tree', root: '答え', branches: [{ title: 'A' }, { title: 'B' }] }],
      steps: [{ caption: 'x', motion: [{ do: 'reveal', on: 't' }], set: { 't.2': 'active' }, delay: { 't.2': 9 } }],
    });
    const out = META.expandFigures(raw, SCENE_FILE);
    const pops = out.steps[0].motion.filter(m => m.do === 'pop');
    assert.deepEqual(plain(pops.filter(m => m.lead).map(m => m.on)), ['t.2']);
  });
});

// 4. packet が自分の線の丸札の近くで消える動き（札の字を隠さない）が、型を使わない場面の packet にも効いていた（2026-12-10 のレビュー）。
//    型の trace が出す packet だけに印 labelFade: true を付け、engine はその packet だけを札の手前で消す（自分で書いた packet は消さず、
//    札に重なれば check の「動きの途中の重なり」に出る）。今の見本と RAG の動画で、自分で書いた packet が丸札の線を通る所は 0 件
describe('packet が線の丸札の手前で消えるのは、型の trace の packet だけ', () => {
  const SH = EP.shapes;
  const fakeEl = () => ({ style: {}, offsetWidth: 80, offsetHeight: 44 });
  // 線の真ん中（札の所）を通る時刻の不透明度
  const opacityAtLabel = it => {
    const fx = { u: { kind: 'packet', el: fakeEl() } };
    SH.applyFx(fx, [{ it: { uid: 'u', on: 'e', dur: 1, ease: 'linear', ...it }, t: 0.5 }], () => null,
      () => ({ pts: [{ x: 0, y: 500 }, { x: 1000, y: 500 }] }), () => ({ x: 500, y: 500, w: 100, h: 38 }));
    return Number(fx.u.el.style.opacity);
  };

  test('印の無い packet（自分で書いたもの）は札の所でも消えない。印のある packet は消える', () => {
    assert.equal(opacityAtLabel({}), 1);
    assert.equal(opacityAtLabel({ labelFade: true }), 0);
  });

  test('型の trace の packet に印が付き、自分で書いた packet と型の reveal には付かない。印は packet に書ける項目', () => {
    assert.ok(EP.motion.KEYS.packet.includes('labelFade'));
    const raw = scene({
      figures: [{ id: 't', type: 'tree', root: '答え', branches: [{ title: 'A' }, { title: 'B' }] }],
      edges: [{ id: 'mine', from: 't.1', to: 't.2', label: '読む' }],
      steps: [{ caption: 'x', motion: [{ do: 'reveal', on: 't' }] }, { caption: 'y', motion: [{ do: 'trace', on: 't' }, { do: 'packet', on: 'mine', text: '自分', at: 2 }] }],
    });
    const out = plain(META.expandFigures(raw, SCENE_FILE));
    const pk = out.steps[1].motion.filter(m => m.do === 'packet');
    assert.ok(pk.some(m => m.on !== 'mine'), '型の trace が packet を出していない');
    pk.forEach(m => assert.equal(m.labelFade, m.on === 'mine' ? undefined : true, `${m.on} の印`));
    assert.ok(!out.steps[0].motion.some(m => 'labelFade' in m), 'reveal に印が付いた');
  });
});
