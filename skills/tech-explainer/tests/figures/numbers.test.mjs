// 型 numbers（数字のカード）のテスト: カードを横に 2〜4 枚。左上に項目名、真ん中に大きな数（単位は小さく右）、下に灰の補足。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertFigureError } from '../helpers/figures.mjs';

const { META } = engine();
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const NUMS = {
  id: 'n', type: 'numbers',
  kpis: [
    { title: 'しきい値', value: 80, unit: '％', note: '超えたら Slack へ' },
    { title: '見る間隔', value: 10, unit: '分', note: 'pg_cron で回す' },
    { title: '止めたとき', value: '知らせない', note: 'error は対象外' },
  ],
};
const run = (extra, sceneExtra) => expandOne(META, { ...NUMS, ...extra }, sceneExtra);
const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
const cx = r => r.x + r.w / 2;

describe('numbers: 並べ方', () => {
  test('名前が決まる（カード 1〜n・n.title・n.value・n.unit・n.note。単位の無いカードは unit を作らない）', () => {
    assert.deepEqual(run({}).nodes.map(n => n.id).sort(), [
      'n.1', 'n.1.note', 'n.1.title', 'n.1.unit', 'n.1.value', 'n.2', 'n.2.note', 'n.2.title', 'n.2.unit', 'n.2.value',
      'n.3', 'n.3.note', 'n.3.title', 'n.3.value',
    ]);
  });

  test('既定と決めた置き場所に収まる。カードは横に等間隔で同じ大きさ、中身はカードに収まる', () => {
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
    const area = [100, 300, 1100, 500];
    const out = run({ area }), n = byId(out.nodes);
    assertInArea(out.nodes, area, DEPTH);
    assert.equal(n['n.1'].w, n['n.2'].w);
    assert.equal(n['n.1'].y, n['n.3'].y);
    assert.ok(n['n.2'].x - (n['n.1'].x + n['n.1'].w) >= META.MARGIN.gap);
    [1, 2, 3].forEach(i => ['title', 'value', 'note'].forEach(k => assert.ok(inside(n[`n.${i}.${k}`], n[`n.${i}`]), `n.${i}.${k} がカードの外`)));
  });

  test('項目名は左上、数は真ん中で大きく、単位は数の右で小さく、補足は下で灰', () => {
    const n = byId(run({}).nodes);
    const c = n['n.1'], t = n['n.1.title'], v = n['n.1.value'], u = n['n.1.unit'], note = n['n.1.note'];
    assert.equal(c.kind, 'frame');
    assert.equal(t.align, 'left');
    assert.ok(t.y < v.y && v.y + v.h <= note.y);
    assert.ok(u.x >= v.x + v.w, '単位が数の右にない');
    assert.ok(u.size * 2 <= v.size, '単位が小さくない');
    assert.ok(v.size >= 80);
    assert.equal(note.tone, 'muted');
    assert.ok(Math.abs((v.x + u.x + u.w) / 2 - cx(c)) < 2, '数と単位の組がカードの真ん中にない');
    assert.equal(v.label, '{v}');
    assert.equal(v.value, 80);
    assert.equal(n['n.3.value'].label, '知らせない');
    assert.equal(n['n.3.value'].value, undefined);
  });

  test('omit が効く（補足を消す）', () => {
    assert.ok(!run({ omit: ['n.2.note'] }).nodes.some(x => x.id === 'n.2.note'));
  });
});

describe('numbers: データの間違い', () => {
  test('kpis は 2〜4、title・value が要る、知らない項目はエラー', () => {
    assertFigureError(() => run({ kpis: [NUMS.kpis[0]] }), [SCENE_FILE, '図 n', 'kpis']);
    assertFigureError(() => run({ kpis: [...NUMS.kpis, NUMS.kpis[0], NUMS.kpis[1]] }), [SCENE_FILE, '図 n', 'kpis は 4 個まで']);
    assertFigureError(() => run({ kpis: [{ value: 1 }, NUMS.kpis[1]] }), [SCENE_FILE, '図 n', 'kpis[0]', 'title']);
    assertFigureError(() => run({ kpis: [{ title: 'a' }, NUMS.kpis[1]] }), [SCENE_FILE, '図 n', 'kpis[0]', 'value']);
    assertFigureError(() => run({ kpis: [{ title: 'a', value: 1, color: 'x' }, NUMS.kpis[1]] }), [SCENE_FILE, '図 n', '知らない項目', 'color']);
  });
  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [100, 270, 500, 600] }), [SCENE_FILE, '図 n', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [100, 270, 1700, 200] }), [SCENE_FILE, '図 n', '置き場所に入らない', '高さ']);
  });
});

describe('numbers: 決まった動き', () => {
  const stepOf = (m, extra) => run(extra || {}, { steps: [{ caption: '一', motion: [m] }] }).steps[0];
  test('reveal: カードが左から順に出て、数が 0 から数える（文字の値は数えない）', () => {
    const s = stepOf({ do: 'reveal', on: 'n', at: 0.2 });
    const pop = id => s.motion.find(m => m.on === id && m.do === 'pop').at;
    assert.equal(pop('n.1'), 0.2);
    assert.ok(pop('n.2') > pop('n.1') && pop('n.3') > pop('n.2'));
    assert.ok(pop('n.1.value') > pop('n.1'));
    assert.deepEqual(s.motion.filter(m => m.on === 'n.1.value' && m.do === 'count').map(m => m.to), [0, 80]);
    assert.ok(!s.motion.some(m => m.on === 'n.3.value' && m.do === 'count'));
  });
  test('normalizeScene のあとの motion は今の部品だけ', () => {
    const raw = { no: 1, title: 'x', figures: [NUMS], steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'n' }] }] };
    META.normalizeScene(raw, SCENE_FILE).steps[0].motion.forEach(m => assert.ok(['pop', 'count'].includes(m.do), m.do));
  });
});
