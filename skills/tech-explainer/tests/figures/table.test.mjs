// 型 table（比較表）のテスト: 左に行の名前の箱（水色）、上に列の見出し、右にセルの箱の格子（まとめの場面の比較表の並べ方）。
// 元の tech（pattern-gallery 26）から: 注目の列（highlight）は薄い水色の帯、セルの ○ △ ✕ は大きな記号で ✕ は灰に沈む。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError } from '../helpers/figures.mjs';

const { META } = engine();
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const INSET = META.MARGIN.inset;
const COLUMNS = ['足すもの', '得意な質問', '速さ', 'portal の今'];
const ROWS = [
  { label: 'RAG', cells: ['近さで探す', '「何％で送る？」', '速い', '○'] },
  { label: 'rerank', cells: ['並べ直す', '「どこで変える？」', '少し遅い', '△'] },
  { label: 'GraphRAG', cells: ['つながりをたどる', '「影響は？」', '準備が重い', '△'] },
  { label: 'Agent RAG', cells: ['考えて探し直す', '「なぜ来ない？」', 'いちばん遅い', '✕'] },
];
const TABLE = { id: 'tb', type: 'table', columns: COLUMNS, rows: ROWS };
const run = (extra, sceneExtra) => expandOne(META, { ...TABLE, ...extra }, sceneExtra);
const frameless = n => ['text', 'frame'].includes(n.kind);

describe('table: 並べ方', () => {
  test('名前が決まる（見出し head.1〜n・行の名前 1〜m・セル r.c・帯 band）', () => {
    const out = run({ highlight: 'portal の今' });
    const ids = out.nodes.map(n => n.id);
    ['tb.head.1', 'tb.head.4', 'tb.1', 'tb.4', 'tb.1.1', 'tb.4.4', 'tb.band'].forEach(id => assert.ok(ids.includes(id), `${id} が無い`));
    assert.equal(ids.length, 4 + 4 + 16 + 1);
    assert.equal(out.edges.length, 0);
  });

  test('既定と決めた置き場所に収まる（厚みを含む）', () => {
    assertInArea(run({ highlight: 1 }).nodes, META.FIGURE_AREA, DEPTH);
    const area = [120, 280, 1700, 560];
    assertInArea(run({ area, highlight: 0 }).nodes, area, DEPTH);
  });

  test('箱どうしが重ならない（帯の中のセルは帯と重なってよい）', () => {
    const out = run({ highlight: 3 });
    assertNoOverlap(out.nodes.filter(n => n.kind !== 'frame'), GAP, DEPTH);
    const band = byId(out.nodes)['tb.band'];
    const others = out.nodes.filter(n => n.kind !== 'text' && n.kind !== 'frame' && !n.id.endsWith('.4'));
    assertNoOverlap([band, ...others], GAP, DEPTH);
  });

  test('左に名前の列、上に見出し、セルは行と列の格子（同じ行は同じ y、同じ列は同じ x）', () => {
    const n = byId(run({}).nodes);
    for (let r = 1; r <= 4; r++) {
      for (let c = 1; c <= 4; c++) {
        const cell = n[`tb.${r}.${c}`];
        assert.equal(cell.y, n[`tb.${r}`].y);
        assert.equal(cell.x, n[`tb.1.${c}`].x);
        assert.ok(cell.x > n[`tb.${r}`].x + n[`tb.${r}`].w, 'セルが名前の右にない');
        assert.ok(n[`tb.head.${c}`].y + n[`tb.head.${c}`].h + GAP <= n[`tb.1.${c}`].y, '見出しがセルの上 24px にない');
      }
      if (r > 1) assert.ok(n[`tb.${r}`].y > n[`tb.${r - 1}`].y);
    }
  });

  test('見た目: 名前の箱は水色（fill accent）、見出しは字だけの太字、セルは白い箱', () => {
    const n = byId(run({}).nodes);
    assert.equal(n['tb.1'].fill, 'accent');
    assert.equal(n['tb.head.1'].kind, 'text');
    assert.equal(n['tb.head.1'].weight, 800);
    assert.equal(n['tb.1.1'].kind, 'box');
    assert.equal(n['tb.1.1'].fill, undefined);
  });

  test('記号のセル: ○ △ ✕ は大きな字。✕ は灰に沈む（fill grayTint・tone gray）、△ は灰の輪郭', () => {
    const n = byId(run({}).nodes);
    assert.ok(n['tb.1.4'].size > n['tb.1.1'].size, '記号が大きくない');
    assert.equal(n['tb.4.4'].fill, 'grayTint');
    assert.equal(n['tb.4.4'].tone, 'gray');
    assert.equal(n['tb.2.4'].tone, 'gray');
    assert.equal(n['tb.1.4'].tone, undefined);
  });

  test('highlight: 列名か 0 始まりの番号。その列（見出しとセル）を帯（frame・fill accentTint）が内側の余白 16px で囲む', () => {
    [3, 'portal の今'].forEach(h => {
      const n = byId(run({ highlight: h }).nodes), b = n['tb.band'];
      assert.equal(b.kind, 'frame');
      assert.equal(b.fill, 'accentTint');
      const inner = [n['tb.head.4'], ...[1, 2, 3, 4].map(r => n[`tb.${r}.4`])];
      inner.forEach(c => {
        const d = c.kind === 'text' ? 0 : DEPTH;
        assert.ok(c.x - b.x >= INSET && b.x + b.w - (c.x + c.w + d) >= INSET, `${c.id} が帯の左右に収まらない`);
        assert.ok(c.y - b.y >= INSET && b.y + b.h - (c.y + c.h + d) >= INSET, `${c.id} が帯の上下に収まらない`);
      });
    });
    assert.ok(!run({}).nodes.some(n => n.id === 'tb.band'), 'highlight が無いのに帯がある');
  });

  test('箱は字（と ✓ の分）より大きい', () => {
    run({ highlight: 3 }).nodes.filter(n => !frameless(n)).forEach(n => {
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
      assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `${n.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    });
  });
});

describe('table: データの間違い', () => {
  test('列・行が多すぎる（列 5・行 6 まで）', () => {
    assertFigureError(() => run({ columns: ['a', 'b', 'c', 'd', 'e', 'f'] }), [SCENE_FILE, '図 tb', 'columns は 5 個まで']);
    const seven = Array.from({ length: 7 }, (_, i) => ({ label: `r${i}`, cells: ['a', 'b', 'c', 'd'] }));
    assertFigureError(() => run({ rows: seven }), [SCENE_FILE, '図 tb', 'rows は 6 個まで', '7 個']);
  });
  test('columns・rows・label が無い／セルの数が列の数と違う', () => {
    assertFigureError(() => run({ columns: [] }), [SCENE_FILE, '図 tb', 'columns']);
    assertFigureError(() => run({ rows: [] }), [SCENE_FILE, '図 tb', 'rows']);
    assertFigureError(() => run({ rows: [{ cells: ['a', 'b', 'c', 'd'] }] }), [SCENE_FILE, '図 tb', 'rows[0]', 'label']);
    assertFigureError(() => run({ rows: [{ label: 'x', cells: ['a', 'b'] }] }), [SCENE_FILE, '図 tb', 'rows[0].cells', '4 個', '2 個']);
  });
  test('highlight が列名でも番号でもない', () => {
    assertFigureError(() => run({ highlight: '無い列' }), [SCENE_FILE, '図 tb', 'highlight', '無い列']);
    assertFigureError(() => run({ highlight: 4 }), [SCENE_FILE, '図 tb', 'highlight']);
  });
  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [100, 270, 700, 600] }), [SCENE_FILE, '図 tb', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [100, 270, 1700, 240] }), [SCENE_FILE, '図 tb', '置き場所に入らない', '高さ']);
  });
});

describe('table: 決まった動き', () => {
  const motionOf = (step, extra) => run(extra || { highlight: 3 }, { steps: [{ caption: '一', motion: [step] }] }).steps[0];

  test('reveal: 見出し（と帯）が出る → 行が上から順に、名前 → セルが左から出る', () => {
    const s = motionOf({ do: 'reveal', on: 'tb', at: 0.2 });
    const at = id => s.motion.find(m => m.on === id && m.do === 'pop').at;
    assert.equal(at('tb.head.1'), 0.2);
    assert.equal(at('tb.band'), 0.2);
    for (let r = 1; r <= 4; r++) {
      assert.ok(at(`tb.${r}`) > at('tb.head.4'), `行 ${r} が見出しより先に出る`);
      assert.ok(at(`tb.${r}.1`) > at(`tb.${r}`), `行 ${r} のセルが名前より先に出る`);
      assert.ok(at(`tb.${r}.4`) > at(`tb.${r}.1`));
      if (r > 1) assert.ok(at(`tb.${r}`) > at(`tb.${r - 1}.4`), `行 ${r} が前の行より先に出る`);
    }
  });

  test('trace（col）: 列の見出しに波紋、セルが上から順に光る（active）', () => {
    const s = motionOf({ do: 'trace', on: 'tb', col: '速さ' });
    for (let r = 1; r <= 4; r++) {
      assert.equal(s.set[`tb.${r}.3`], 'active');
      if (r > 1) assert.ok(s.delay[`tb.${r}.3`] > s.delay[`tb.${r - 1}.3`]);
    }
    assert.ok(s.motion.some(m => m.do === 'ripple' && m.on === 'tb.head.3') || s.motion.some(m => m.do === 'ripple' && m.on === 'tb.1.3'));
    assert.ok(!Object.keys(s.set).some(k => /^tb\.\d\.(1|2|4)$/.test(k)), 'ほかの列まで光る');
    assert.equal(motionOf({ do: 'trace', on: 'tb', col: 0 }).set['tb.1.1'], 'active');
  });

  test('trace（row）: 行の名前に波紋、セルが左から順に光る。col と row はどちらか 1 つ', () => {
    const s = motionOf({ do: 'trace', on: 'tb', row: 'rerank' });
    for (let c = 1; c <= 4; c++) assert.equal(s.set[`tb.2.${c}`], 'active');
    assert.ok(s.delay['tb.2.4'] > s.delay['tb.2.1']);
    assertFigureError(() => motionOf({ do: 'trace', on: 'tb' }), [SCENE_FILE, '図 tb', 'col', 'row']);
    assertFigureError(() => motionOf({ do: 'trace', on: 'tb', col: '無い' }), [SCENE_FILE, '図 tb', 'col', '無い']);
  });

  test('build と同じ検証の通る部品だけになる', () => {
    const raw = { no: 1, title: '見出し', figures: [{ ...TABLE, highlight: 3 }], steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'tb' }] }, { caption: '二', motion: [{ do: 'trace', on: 'tb', col: 3 }] }] };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do))));
    assert.ok(sc.dur > 4 && sc.dur < 25, `場面 ${sc.dur} 秒`);
  });
});
