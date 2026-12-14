// 型 delta（いま → 変えた後。compare〈Before / After〉もこれで書く）のテスト。元の tech（pattern-gallery 42）:
// 上に「いま」（灰の丸い札）・「変えた後」（水色の丸い札）、行ごとに横長の枠の中に 名前 → いまの箱 → 矢印 → 変えた後の箱。
// 変える行は太い輪郭と「変える」の札、警告（warn）の行は赤の輪郭と字、変えない行は灰の輪郭。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, assertLinesClear } from '../helpers/figures.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const INSET = META.MARGIN.inset;
const ROWS = [
  { label: 'しきい値', before: '90％で送る', after: '80％で送る', change: true },
  { label: '見る間隔', before: '10 分ごと', after: '変えない', change: false },
  { label: '送り先', before: '#alert', after: '届かなくなった', change: 'warn' },
];
const DELTA = { id: 'd', type: 'delta', rows: ROWS };
const run = (extra, sceneExtra) => expandOne(META, { ...DELTA, ...extra }, sceneExtra);
const TAG_UP = 23; // 枠の札（engine.css の .nd .tag。高さ 46px・top −23px）が箱の上に出る分

describe('delta: 並べ方', () => {
  test('名前が決まる（見出し head.before・head.after、行 k・k.label・k.before・k.after、線 k.before-after）', () => {
    const out = run({});
    assert.deepEqual(out.nodes.map(n => n.id).sort(), [
      'd.1', 'd.1.after', 'd.1.before', 'd.1.label', 'd.2', 'd.2.after', 'd.2.before', 'd.2.label',
      'd.3', 'd.3.after', 'd.3.before', 'd.3.label', 'd.head.after', 'd.head.before',
    ]);
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['d.1.before-after', 'd.2.before-after', 'd.3.before-after']);
  });

  test('既定と決めた置き場所に収まる（厚みと、変える札の出っ張りを含む）', () => {
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
    const area = [200, 280, 1400, 580];
    const out = run({ area });
    assertInArea(out.nodes, area, DEPTH);
  });

  test('箱どうしが重ならない（行の枠の中の箱は、枠の内側から 16px 以上。変える札は枠の中）', () => {
    const out = run({}), n = byId(out.nodes);
    assertNoOverlap(out.nodes.filter(x => x.kind !== 'frame'), GAP, DEPTH);
    assertNoOverlap(out.nodes.filter(x => x.kind === 'frame' || x.id.startsWith('d.head')), GAP, DEPTH);
    [1, 2, 3].forEach(k => {
      const f = n[`d.${k}`];
      assert.equal(f.kind, 'frame');
      ['before', 'after'].forEach(s => {
        const b = n[`d.${k}.${s}`];
        assert.ok(b.x - f.x >= INSET && f.x + f.w - (b.x + b.w + DEPTH) >= INSET, `${b.id} が枠の左右に収まらない`);
        const up = ROWS[k - 1].change === true ? TAG_UP : 0; // 札のある行だけ、札の出っ張りの分を上に空ける
        assert.ok(b.y - f.y >= INSET + up && f.y + f.h - (b.y + b.h + DEPTH) >= INSET, `${b.id} が枠の上下に収まらない`);
      });
    });
  });

  test('左から 名前 → いま → 変えた後。いまと変えた後は同じ高さで、同じ幅の列。見出しはその列の上', () => {
    const n = byId(run({}).nodes);
    [1, 2, 3].forEach(k => {
      assert.ok(n[`d.${k}.before`].x > n[`d.${k}.label`].x + n[`d.${k}.label`].w);
      assert.ok(n[`d.${k}.after`].x > n[`d.${k}.before`].x + n[`d.${k}.before`].w + 80, '矢印の場所が無い');
      assert.equal(n[`d.${k}.after`].y, n[`d.${k}.before`].y);
      assert.equal(n[`d.${k}.after`].w, n[`d.${k}.before`].w);
    });
    const mid = b => b.x + b.w / 2;
    assert.ok(Math.abs(mid(n['d.head.before']) - mid(n['d.1.before'])) < 1);
    assert.ok(Math.abs(mid(n['d.head.after']) - mid(n['d.1.after'])) < 1);
    assert.ok(n['d.head.before'].y + n['d.head.before'].h + GAP <= n['d.1'].y);
  });

  test('見た目: 見出しは丸い札（いま＝灰の塗り・変えた後＝水色の塗り）、行の枠は灰、名前は字だけの太字', () => {
    const n = byId(run({}).nodes);
    assert.equal(n['d.head.before'].fill, 'gray');
    assert.equal(n['d.head.after'].fill, 'accent');
    assert.equal(n['d.head.before'].radius, n['d.head.before'].h / 2);
    assert.equal(n['d.head.before'].label, 'いま');
    assert.equal(n['d.head.after'].label, '変えた後');
    assert.equal(n['d.1'].tone, 'gray');
    assert.equal(n['d.1.label'].kind, 'text');
    assert.equal(n['d.1.label'].weight, 800);
  });

  test('change: true は太い輪郭と「変える」の札（右・lime）、warn は赤の輪郭（tone warn・太い）、false は灰の輪郭', () => {
    const n = byId(run({}).nodes);
    assert.equal(n['d.1.after'].thick, true);
    assert.equal(n['d.1.after'].tag, '変える');
    assert.equal(n['d.1.after'].tagPos, 'right');
    assert.equal(n['d.1.after'].tagTone, 'lime');
    assert.equal(n['d.3.after'].tone, 'warn');
    assert.equal(n['d.3.after'].thick, true);
    assert.equal(n['d.3.after'].tag, undefined);
    assert.equal(n['d.2.after'].tone, 'muted');
    assert.equal(n['d.2.after'].tag, undefined);
    const custom = byId(run({ changeTag: '足す', beforeLabel: '外した当時', afterLabel: 'いま' }).nodes);
    assert.equal(custom['d.1.after'].tag, '足す');
    assert.equal(custom['d.head.before'].label, '外した当時');
  });

  test('矢印は いま の右から 変えた後 の左へまっすぐ。線は箱を横切らない', () => {
    const out = run({}), e = byId(out.edges);
    assert.equal(e['d.1.before-after'].from, 'd.1.before');
    assert.equal(e['d.1.before-after'].to, 'd.1.after');
    assert.equal(e['d.1.before-after'].fromSide, 'r');
    assertLinesClear(E, out, { skip: n => n.kind === 'frame' });
  });

  test('compare の形: 名前（label）を書かない行だけなら、名前の列を作らず、いま・変えた後の列が広がる', () => {
    const rows = [{ before: '住所を 1 件ずつ検索', after: '住所リストを登録', change: true }, { before: '件数に応じた人手', after: 'AI がまとめて検索', change: true }];
    const out = run({ rows, beforeLabel: 'これまで', afterLabel: '導入後' }), n = byId(out.nodes);
    assert.ok(!out.nodes.some(x => x.id.endsWith('.label')));
    assert.ok(n['d.1.before'].w > byId(run({}).nodes)['d.1.before'].w);
    assertInArea(out.nodes, META.FIGURE_AREA, DEPTH);
  });

  test('箱は字（と ✓ の分）より大きい', () => {
    run({}).nodes.filter(n => n.kind === 'box').forEach(n => {
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
      assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `${n.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    });
  });
});

describe('delta: データの間違い', () => {
  test('行の数（1〜5）', () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ label: `r${i}`, before: 'a', after: 'b' }));
    assertFigureError(() => run({ rows: six }), [SCENE_FILE, '図 d', 'rows は 5 個まで', '6 個']);
    assertFigureError(() => run({ rows: [] }), [SCENE_FILE, '図 d', 'rows']);
  });
  test('before・after が無い／change の値が違う／名前を書く行と書かない行が混ざる', () => {
    assertFigureError(() => run({ rows: [{ label: 'a', after: 'b' }] }), [SCENE_FILE, '図 d', 'rows[0]', 'before']);
    assertFigureError(() => run({ rows: [{ label: 'a', before: 'b', after: 'c', change: 'yes' }] }), [SCENE_FILE, '図 d', 'rows[0].change']);
    assertFigureError(() => run({ rows: [{ label: 'a', before: 'b', after: 'c' }, { before: 'd', after: 'e' }] }), [SCENE_FILE, '図 d', 'label']);
  });
  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [100, 270, 640, 600] }), [SCENE_FILE, '図 d', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [100, 270, 1700, 300] }), [SCENE_FILE, '図 d', '置き場所に入らない', '高さ']);
  });
});

describe('delta: 決まった動き', () => {
  const motionOf = (step, extra) => run(extra || {}, { steps: [{ caption: '一', motion: [step] }] }).steps[0];

  test('reveal: 見出しと行の枠・名前・いま が上から出る → 行ごとに矢印が伸びて 変えた後 が出る。変える行は光る（active）', () => {
    const s = motionOf({ do: 'reveal', on: 'd', at: 0.2 });
    const at = (id, d = 'pop') => s.motion.find(m => m.on === id && m.do === d).at;
    assert.equal(at('d.head.before'), 0.2);
    [1, 2, 3].forEach(k => {
      assert.ok(at(`d.${k}.before-after`, 'grow') > at('d.3.before'), '矢印が いま を全部出す前に伸びる');
      assert.ok(at(`d.${k}.after`) > at(`d.${k}.before-after`, 'grow'));
      if (k > 1) assert.ok(at(`d.${k}.after`) > at(`d.${k - 1}.after`));
    });
    assert.equal(s.set['d.1.after'], 'active');
    assert.notEqual(s.set['d.2.after'], 'active');
    assert.notEqual(s.set['d.3.after'], 'active');
    assert.equal(s.set['d.1.before-after'], 'plain');
  });

  test('trace（to: d.1）: いまの箱が済み → 矢印を札が進む → 変えた後が今ここ。to を省くと変える行（change true・warn）全部', () => {
    const s = motionOf({ do: 'trace', on: 'd', to: 'd.1' });
    assert.equal(s.set['d.1.before'], 'done');
    assert.equal(s.set['d.1.after'], 'active');
    assert.equal(s.set['d.1.before-after'], 'active');
    assert.ok(s.motion.some(m => m.do === 'packet' && m.on === 'd.1.before-after'));
    const all = motionOf({ do: 'trace', on: 'd' });
    assert.equal(all.set['d.3.after'], 'problem');
    assert.equal(all.set['d.2.after'], undefined);
    assertFigureError(() => motionOf({ do: 'trace', on: 'd', to: 'd.9' }), [SCENE_FILE, '図 d', 'to']);
  });

  test('build と同じ検証の通る部品だけになる', () => {
    const raw = { no: 1, title: '見出し', figures: [{ ...DELTA }], steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'd' }] }, { caption: '二', motion: [{ do: 'trace', on: 'd' }] }] };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do))));
    assert.ok(sc.dur > 4 && sc.dur < 25, `場面 ${sc.dur} 秒`);
  });
});
