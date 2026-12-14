// 型 gitgraph（Git のツリー）のテスト。元の tech（slidegen の 04.png）の表し方に合わせた形:
// 段ごとに色の違う太い管（main は灰・枝は水色）、斜めに分かれて斜めに合わさる線、段の色で塗った点・合わさった点は白抜きの太い輪、
// 点の名前は点の下・段の名前は左端の等幅の太字（名前から点への線は無い）、タグは旗の形の札と柄、補足（note）は上の帯の札から点線で点へ。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, assertTracedEdges, lineCrossings, assertLinesClear as linesClear } from '../helpers/figures.mjs';

const E = engine();
const { META, EP } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const CTX_GAP = GAP + DEPTH;       // 型の ctx.gap（箱と箱の座標のすき間の下限）
const PACKET_CLEAR = 24;           // 線の上を進む札（packet。高さ 44px）の半分＋2px。線とほかの箱がこれだけ離れていれば、札が箱に重ならない
const AREA = META.FIGURE_AREA;     // 既定の置き場所 [100, 270, 1720, 600]
const PITCH_MAX = 280;             // 列の間隔の上限 px（元の 04.png の列の間隔 約 276px）
const LANE_SIZE = 40;              // 段の名前の字 px（元の絵では段の名前がいちばん目立つ字）
const LABEL_GAP = 24;              // 段の名前の列と最初の列のもの（点・名前・旗・補足）のあいだ px
// 見本 03 と同じ話: main から fix/login を分けて直し、確かめて（補足「テスト合格」）、main に合わせて（補足「レビュー承認」）札「本番」
const EVENTS = [
  { type: 'commit', branch: 'main', label: 'いま' },                                          // 1
  { type: 'branch', branch: 'fix/login', from: 'main' },                                     // 2（点は足さない）
  { type: 'commit', branch: 'fix/login', label: '直す' },                                     // 3
  { type: 'commit', branch: 'fix/login', label: '確かめる', note: 'テスト合格' },               // 4
  { type: 'merge', branch: 'main', from: 'fix/login', label: 'マージ', note: 'レビュー承認' },  // 5
  { type: 'tag', branch: 'main', label: '本番' },                                             // 6（点 5 の旗）
];
const GIT = { id: 'g', type: 'gitgraph', branches: ['main', 'fix/login'], events: EVENTS };
// 上の段から下の段への取り込み（main を枝へ。GG3）と、取り込んだ点の旗
const PULL = {
  branches: ['main', 'feat'],
  events: [
    { type: 'commit', branch: 'main', label: '一' },                        // 1
    { type: 'branch', branch: 'feat' },                                      // 2
    { type: 'commit', branch: 'feat', label: '二' },                         // 3
    { type: 'commit', branch: 'main', label: '三' },                         // 4
    { type: 'merge', branch: 'feat', from: 'main', label: '取り込む' },       // 5（main の 4 を feat へ。線は下りる）
    { type: 'tag', branch: 'feat', label: 'rc1' },                           // 6（上から下りる線が入る点の旗）
    { type: 'commit', branch: 'feat', label: '四', note: 'テスト合格' },      // 7
    { type: 'merge', branch: 'main', from: 'feat', label: '五' },            // 8（上がる）
  ],
};
// 3 本の段・段をまたぐ分かれとマージ・字の無い点（7）・旗と補足
const BIG = {
  branches: ['main', 'develop', 'feature/search'],
  events: [
    { type: 'commit', branch: 'main', label: '最初' },                    // 1
    { type: 'branch', branch: 'develop' },                                // 2（from を省くと先頭の段から）
    { type: 'commit', branch: 'develop', label: '土台' },                  // 3
    { type: 'branch', branch: 'feature/search', from: 'develop' },        // 4
    { type: 'commit', branch: 'feature/search', label: '検索', note: '確認' }, // 5
    { type: 'commit', branch: 'main', label: '直す' },                     // 6
    { type: 'merge', branch: 'develop', from: 'feature/search' },          // 7
    { type: 'merge', branch: 'main', from: 'develop', label: '出す' },      // 8
    { type: 'tag', branch: 'main', label: 'v1' },                         // 9
  ],
};
// 4 本の段（既定の色が上から muted〈濃いめの灰〉・accent・warn・ink）
const FOUR = {
  branches: ['main', 'dev', 'feat', 'hot'],
  events: [
    { type: 'commit', branch: 'main', label: '一' },
    { type: 'branch', branch: 'dev' }, { type: 'commit', branch: 'dev', label: '二' },
    { type: 'branch', branch: 'feat', from: 'dev' }, { type: 'commit', branch: 'feat', label: '三' },
    { type: 'branch', branch: 'hot', from: 'main' }, { type: 'commit', branch: 'hot', label: '四' },
    { type: 'merge', branch: 'main', from: 'hot', label: '五' },
    { type: 'merge', branch: 'dev', from: 'feat', label: '六' },
    { type: 'merge', branch: 'main', from: 'dev', label: '七' },
  ],
};
// 元の 04.png と同じデータ（main 現行 → feature/form の 3 点〈確認画面に CI合格〉→ マージ〈レビュー承認〉→ main の点に v2.1）
const ORIG = {
  branches: ['main', 'feature/form'],
  events: [
    { type: 'commit', branch: 'main', label: '現行' },
    { type: 'branch', branch: 'feature/form' },
    { type: 'commit', branch: 'feature/form' },
    { type: 'commit', branch: 'feature/form', label: '入力欄' },
    { type: 'commit', branch: 'feature/form', label: '確認画面', note: 'CI合格' },
    { type: 'merge', branch: 'main', from: 'feature/form', note: 'レビュー承認' },
    { type: 'commit', branch: 'main' },
    { type: 'tag', branch: 'main', label: 'v2.1' },
  ],
};
// 子の段の最初の点が、分かれた次の列でない（間の列に main の点がある）
const SKIP = {
  branches: ['main', 'feat'],
  events: [
    { type: 'commit', branch: 'main', label: '一' }, { type: 'branch', branch: 'feat' },
    { type: 'commit', branch: 'main', label: '三' }, { type: 'commit', branch: 'feat', label: '四' },
  ],
};
// 日本語のコミットの字でよくある長さ（全角 9 字）
const LONG = {
  branches: ['main', 'feat'],
  events: [
    { type: 'commit', branch: 'main', label: 'ベクトル検索を足す' },
    { type: 'branch', branch: 'feat' },
    { type: 'commit', branch: 'main', label: '取込みを直した版' },
    { type: 'commit', branch: 'feat', label: '並べ替えを試した' },
    { type: 'merge', branch: 'main', from: 'feat', label: '合わせる版にする' },
  ],
};
// 下から上がる線が入った点（出す。2 段をまたいで上がる）から、すぐ main を枝へ取り込む線が出る（名前のすぐ右を斜めの線が下りる）。3 本の段
const DENSE = {
  branches: ['main', 'feature', 'hotfix'],
  events: [
    { type: 'commit', branch: 'main', label: 'いま' }, { type: 'branch', branch: 'feature' },
    { type: 'commit', branch: 'feature', label: '検索' }, { type: 'commit', branch: 'main', label: '直す' },
    { type: 'branch', branch: 'hotfix' }, { type: 'commit', branch: 'hotfix', label: '急ぎ' },
    { type: 'merge', branch: 'main', from: 'hotfix', label: '出す', note: '本番で確認' },
    { type: 'merge', branch: 'feature', from: 'main', label: '取り込む' },
    { type: 'tag', branch: 'feature', label: 'rc1' },
    { type: 'commit', branch: 'feature', label: '確かめる', note: 'テスト合格' },
    { type: 'merge', branch: 'main', from: 'feature', label: 'マージ' },
  ],
};
// 子の段の最初の点が 2 列あと（間の列の点は、分かれる線がまたぐ段の上）。段の名前が長く列が狭いと、分かれる線が間の点に近い
const OVER = {
  branches: ['main', 'feature/search', 'hotfix'],
  events: [
    { type: 'commit', branch: 'main', label: 'いま' }, { type: 'branch', branch: 'feature/search' },
    { type: 'commit', branch: 'feature/search', label: '検索' }, { type: 'branch', branch: 'hotfix' },
    { type: 'commit', branch: 'hotfix', label: '急ぎ' }, { type: 'merge', branch: 'main', from: 'hotfix', label: '出す' },
    { type: 'merge', branch: 'feature/search', from: 'main', label: '取り込む' }, { type: 'commit', branch: 'feature/search', label: '確かめる' },
    { type: 'merge', branch: 'main', from: 'feature/search', label: 'マージ' },
  ],
};
const run = (extra, sceneExtra) => expandOne(META, { ...GIT, ...extra }, sceneExtra);
const mid = n => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 });
const geoOf = (out, id) => EP.lib.edgeGeometry(byId(out.edges)[id], byId(out.nodes));
// どの線も、つなぐ 2 つの箱のほかの箱（字・札・点。厚みを含む）から clear px 以上離れて通る（横切らない。札が進んでも重ならない）
const assertLinesClear = (out, clear) => linesClear(E, out, { clear });
// 列の間隔（点の真ん中の x の差。点は 1 つの列に 1 つ）
function pitchOf(out) {
  const xs = out.nodes.filter(n => /^g\.\d+$/.test(n.id) && n.shape === 'circle').map(n => mid(n).x).sort((a, b) => a - b);
  return xs[1] - xs[0];
}
// 直角の折れ（横の区間と縦の区間が続く角）
function rightAngles(out) {
  const by = byId(out.nodes), bad = [];
  out.edges.forEach(e => {
    const p = EP.lib.edgeGeometry(e, by).pts;
    for (let i = 1; i + 1 < p.length; i++) {
      const h1 = Math.abs(p[i].y - p[i - 1].y) < 0.5, v1 = Math.abs(p[i].x - p[i - 1].x) < 0.5;
      const h2 = Math.abs(p[i + 1].y - p[i].y) < 0.5, v2 = Math.abs(p[i + 1].x - p[i].x) < 0.5;
      if ((h1 && v2) || (v1 && h2)) bad.push(`${e.id} の ${i} 番目の点`);
    }
  });
  return bad;
}
const ALL = { GIT: {}, PULL, BIG, FOUR, ORIG, SKIP, LONG, DENSE };
// 斜めに入る線の終わりが、点の丸の縁にあり、斜めの線の向きが点の真ん中を向く（真ん中まで引くと trace の札が着く手前で点に重なるので、縁で止める）
function aimsAtCenter(out, id, dotId) {
  const p = geoOf(out, id).pts, end = p[p.length - 1], v = p[p.length - 2], d = byId(out.nodes)[dotId], c = mid(d);
  assert.ok(Math.abs(Math.hypot(end.x - c.x, end.y - c.y) - d.w / 2) < 0.5, `${id} の終わりが ${dotId} の丸の縁にない（${JSON.stringify(end)}）`);
  const cross = (c.x - v.x) * (end.y - v.y) - (c.y - v.y) * (end.x - v.x);
  assert.ok(Math.abs(cross) / Math.hypot(c.x - v.x, c.y - v.y) < 0.5, `${id} が ${dotId} の真ん中を向かない`);
}

describe('gitgraph: 名前と色', () => {
  test('名前が決まる（段の名前・n〈点か旗〉・n.msg・n.note、線 a-b・柄 n-札・補足の点線 n.note-n。根の線は無い）', () => {
    const out = run({});
    assert.deepEqual(out.nodes.map(n => n.id).sort(), [
      'g.1', 'g.1.msg', 'g.3', 'g.3.msg', 'g.4', 'g.4.msg', 'g.4.note', 'g.5', 'g.5.msg', 'g.5.note', 'g.6', 'g.fix/login', 'g.main',
    ]);
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['g.1-3', 'g.1-5', 'g.3-4', 'g.4-5', 'g.4.note-4', 'g.5-6', 'g.5.note-5']);
    out.edges.forEach(e => assert.ok(!['g.main', 'g.fix/login'].includes(e.from), `段の名前から線 ${e.id} が出る`));
  });

  test('段の線は段の色の管（weight lane・矢印なし）。分かれる線は子の段の色、合わさる線は from の段の色', () => {
    const e = byId(run({}).edges);
    [['g.1-5', 'muted'], ['g.3-4', 'accent'], ['g.1-3', 'accent'], ['g.4-5', 'accent']].forEach(([id, tone]) => {
      assert.equal(e[id].tone, tone, `${id} の色`);
      assert.equal(e[id].weight, 'lane', `${id} が管でない`);
      assert.equal(e[id].arrow, 'none', `${id} に矢印がある`);
    });
    const pull = byId(run({ ...PULL }).edges);
    assert.equal(pull['g.4-5'].tone, 'muted', '取り込む線（main → feat）が from の main の色でない');
    assert.equal(pull['g.7-8'].tone, 'accent');
  });

  test('点は段の色の塗り（直径 48）。合わさった点は行き先の段の色の輪（白抜き・直径 58）', () => {
    const n = byId(run({}).nodes);
    [['g.1', 'muted'], ['g.3', 'accent'], ['g.4', 'accent']].forEach(([id, tone]) => {
      assert.equal(n[id].shape, 'circle');
      assert.equal(n[id].fill, tone, `${id} の塗り`);
      assert.deepEqual([n[id].w, n[id].h], [48, 48]);
      assert.equal(n[id].ring, undefined);
    });
    assert.equal(n['g.5'].ring, 'muted', '合わさった点の輪が行き先（main）の色でない');
    assert.equal(n['g.5'].fill, undefined, '合わさった点は塗らない（白抜き）');
    assert.deepEqual([n['g.5'].w, n['g.5'].h], [58, 58]);
    const pull = byId(run({ ...PULL }).nodes);
    assert.equal(pull['g.5'].ring, 'accent', 'main を feat へ取り込んだ点の輪が feat の色でない');
  });

  test('既定の色は上から muted（濃いめの灰）・accent・warn・ink。branches に { name, tone } で選べる（gray〈薄い灰〉も書ける）', () => {
    const n = byId(run({ ...FOUR }).nodes);
    [['g.1', 'muted'], ['g.3', 'accent'], ['g.5', 'warn'], ['g.7', 'ink']].forEach(([id, tone]) => assert.equal(n[id].fill, tone, `${id} の塗り`));
    assert.equal(byId(run({ branches: [{ name: 'main', tone: 'gray' }, 'fix/login'] }).nodes)['g.1'].fill, 'gray');
    const out = run({ branches: [{ name: 'main', tone: 'ink' }, 'fix/login'] });
    assert.equal(byId(out.nodes)['g.1'].fill, 'ink');
    assert.equal(byId(out.edges)['g.1-5'].tone, 'ink');
    assert.equal(byId(out.nodes)['g.main'].label, 'main');
  });

  test('知らない色・知らない項目・名前の無い段はエラー', () => {
    assertFigureError(() => run({ branches: [{ name: 'main', tone: 'blue' }, 'fix/login'] }), [SCENE_FILE, '図 g', 'branches', 'tone', 'blue', 'gray']);
    assertFigureError(() => run({ branches: [{ name: 'main', color: 'gray' }, 'fix/login'] }), [SCENE_FILE, '図 g', 'branches', '知らない項目', 'color']);
    assertFigureError(() => run({ branches: [{ tone: 'gray' }, 'fix/login'] }), [SCENE_FILE, '図 g', 'branches', 'name']);
  });

  test('書かない段の既定の色は、書いた段の色と重ならない（main を濃紺にしても、3 本目が濃紺にならない）', () => {
    const fills = (branches, data = DENSE) => { const n = byId(run({ ...data, branches }).nodes); return ['g.1', 'g.3', 'g.6'].map(id => n[id].fill); };
    assert.deepEqual(fills([{ name: 'main', tone: 'ink' }, 'feature', 'hotfix']), ['ink', 'accent', 'warn']);
    assert.deepEqual(fills(['main', { name: 'feature', tone: 'muted' }, 'hotfix']), ['accent', 'muted', 'warn']);
    assert.deepEqual(fills([{ name: 'main', tone: 'accent' }, 'feature', 'hotfix']), ['accent', 'warn', 'ink']);
    const four = byId(run({ ...FOUR, branches: [{ name: 'main', tone: 'ink' }, 'dev', 'feat', 'hot'] }).nodes);
    const used = ['g.1', 'g.3', 'g.5', 'g.7'].map(id => four[id].fill);
    assert.equal(new Set(used).size, 4, `4 本の段の色が重なる（${used.join('・')}）`);
  });
});

describe('gitgraph: 線の形', () => {
  test('分かれる線は点の右から出て、半列右で斜めに下り、次の列の子の点へ真ん中に向かって入る。合わさる線は半列手前から斜めに上がって点へ入る', () => {
    const out = run({}), n = byId(out.nodes), e = byId(out.edges);
    const P = pitchOf(out), c1 = mid(n['g.1']), c3 = mid(n['g.3']), c4 = mid(n['g.4']), c5 = mid(n['g.5']);
    assert.equal(e['g.1-3'].fromSide, 'r');
    assert.deepEqual(e['g.1-3'].via, [[c1.x + P / 2, c1.y]]);
    aimsAtCenter(out, 'g.1-3', 'g.3');
    assert.equal(e['g.4-5'].fromSide, 'r');
    assert.deepEqual(e['g.4-5'].via, [[c5.x - P / 2, c4.y]]);
    aimsAtCenter(out, 'g.4-5', 'g.5');
    assert.ok(geoOf(out, 'g.4-5').pts.slice(-1)[0].y > c5.y, '合わさる線が下から入らない');
    assert.equal(c3.x - c1.x, P, '子の最初の点が次の列にない');
    ['g.1-5', 'g.3-4'].forEach(id => { assert.equal(e[id].via, undefined, `同じ段の線 ${id} が折れる`); assert.deepEqual([e[id].fromSide, e[id].toSide], ['r', 'l']); });
  });

  test('分かれる線の横の部分（始まりから分かれ目まで）は元の段の色（headTone）。合わさる線・同じ段の線には付けない', () => {
    const e = byId(run({}).edges);
    assert.deepEqual([e['g.1-3'].tone, e['g.1-3'].headTone], ['accent', 'muted'], 'main から分かれる線の横の部分が main の色でない');
    ['g.1-5', 'g.3-4', 'g.4-5'].forEach(id => assert.equal(e[id].headTone, undefined, `${id} に headTone`));
    assert.equal(byId(run({ ...SKIP }).edges)['g.1-4'].headTone, 'muted', '離れた子の段へ分かれる線');
    const big = byId(run({ ...BIG }).edges);
    assert.deepEqual([big['g.3-5'].tone, big['g.3-5'].headTone], ['warn', 'accent'], 'develop から feature/search へ分かれる線');
    const ink = byId(run({ branches: [{ name: 'main', tone: 'ink' }, 'fix/login'] }).edges);
    assert.equal(ink['g.1-3'].headTone, 'ink');
  });

  test('子の段の最初の点が次の列でないときは、次の列で子の段に着いて横に進み、点の左に入る', () => {
    const out = run({ ...SKIP }), n = byId(out.nodes), e = byId(out.edges)['g.1-4'];
    const P = pitchOf(out), c1 = mid(n['g.1']), c4 = mid(n['g.4']);
    assert.deepEqual(e.via, [[c1.x + P / 2, c1.y], [c1.x + P, c4.y]]);
    assert.equal(e.toSide, 'l');
  });

  test('main を枝へ取り込む線（上の段から下の段へ）も描ける。半列手前から斜めに下りて点へ真ん中に向かって入る', () => {
    const out = run({ ...PULL }), n = byId(out.nodes), e = byId(out.edges)['g.4-5'];
    const P = pitchOf(out), c4 = mid(n['g.4']), c5 = mid(n['g.5']);
    assert.deepEqual(e.via, [[c5.x - P / 2, c4.y]]);
    aimsAtCenter(out, 'g.4-5', 'g.5');
    const p = geoOf(out, 'g.4-5').pts;
    assert.ok(p[p.length - 1].y > p[0].y, '取り込む線が下りない');
  });

  test('直角の折れが無い（main と枝が長方形の枠に見えない）', () => {
    Object.entries(ALL).forEach(([k, d]) => assert.deepEqual(rightAngles(run({ ...d })), [], k));
  });

  test('段をまたぐ線（分かれる・合わさる）を、同じ段の線より前に書く（あとの線が上に描かれ、分かれる線の横の部分は段の線の下に重なる）', () => {
    [{}, PULL, BIG, FOUR].forEach(d => {
      const out = run({ ...d }), row = byId(out.nodes);
      const y = id => mid(row[id]).y;
      const tubes = out.edges.filter(e => e.weight === 'lane');
      const cross = tubes.filter(e => y(e.from) !== y(e.to)).map(e => out.edges.indexOf(e));
      const same = tubes.filter(e => y(e.from) === y(e.to)).map(e => out.edges.indexOf(e));
      assert.ok(cross.length && same.length);
      assert.ok(Math.max(...cross) < Math.min(...same), `段をまたぐ線が同じ段の線より後ろにある（${tubes.map(e => e.id).join(', ')}）`);
    });
  });
});

describe('gitgraph: 字・旗・補足', () => {
  test('点の名前は点の下（上の端＝その段のいちばん大きい点の下の端＋ctx.gap で、段ごとにそろう。真ん中を点の列に）。下の段から上がる線が入る点は、名前の左の端を点の真ん中に', () => {
    const n = byId(run({}).nodes);
    const d5 = n['g.5'], m5 = n['g.5.msg'], rowY = d5.y + d5.h + CTX_GAP; // main の段は合わさった点（直径 58）がいちばん大きい
    ['1', '3', '4'].forEach(k => {
      const d = n[`g.${k}`], m = n[`g.${k}.msg`];
      assert.equal(m.y, k === '1' ? rowY : d.y + d.h + CTX_GAP, `名前 ${k} が点の下にない（段でそろわない）`);
      assert.ok(Math.abs(mid(m).x - mid(d).x) <= 1, `名前 ${k} が点の真ん中にそろわない`);
    });
    assert.equal(m5.y, rowY);
    assert.equal(n['g.1.msg'].y, m5.y, '合わさった点の名前だけ低い（同じ段の名前の高さがそろわない）');
    const pull = byId(run({ ...PULL }).nodes); // feat の段: 二（48）・取り込む（58）・四（48）
    assert.deepEqual(['3', '5', '7'].map(k => pull[`g.${k}.msg`].y), Array(3).fill(pull['g.5'].y + pull['g.5'].h + CTX_GAP));
    assert.equal(m5.x, mid(d5).x, '上がる線が入る点の名前の左の端が、点の真ん中にない');
    assert.equal(m5.align, 'left');
  });

  test('段の名前は左寄せの等幅の太字 40px（真ん中を段の線の高さに）。最初の列は名前の列の LABEL_GAP 右から、名前と点をひとまとめに area の真ん中へ', () => {
    const out = run({}), n = byId(out.nodes);
    ['g.main', 'g.fix/login'].forEach(id => {
      assert.equal(n[id].kind, 'text');
      assert.equal(n[id].x, n['g.main'].x);
      assert.equal(n[id].align, 'left');
      assert.equal(n[id].font, 'mono');
      assert.equal(n[id].size, LANE_SIZE);
      assert.equal(n[id].weight, 800);
    });
    // 名前の列の右の端から、最初の列のもの（点・名前・補足・旗）の左の端まで LABEL_GAP（元の絵では名前と最初の点がほとんど接する）
    const laneR = Math.max(n['g.main'].x + n['g.main'].w, n['g.fix/login'].x + n['g.fix/login'].w);
    assert.equal(Math.min(n['g.1'].x, n['g.1.msg'].x) - laneR, LABEL_GAP, '段の名前と最初の点が離れている');
    // 列の間隔が上限で幅が余るときは、名前と点をひとまとめに真ん中へ（左右の余りの差は 1px まで）
    const right = Math.max(...out.nodes.map(x => x.x + x.w + (x.kind === 'text' ? 0 : DEPTH)));
    assert.ok(Math.abs((n['g.main'].x - AREA[0]) - (AREA[0] + AREA[2] - right)) <= 1, `ひとまとめで真ん中にない（左 ${n['g.main'].x - AREA[0]} / 右 ${AREA[0] + AREA[2] - right}）`);
    assert.ok(Math.abs(mid(n['g.main']).y - mid(n['g.1']).y) <= 1);
    assert.ok(Math.abs(mid(n['g.fix/login']).y - mid(n['g.3']).y) <= 1);
    assert.ok(n['g.fix/login'].x + n['g.fix/login'].w < n['g.1'].x, '段の名前が点の左にない');
  });

  test('旗は点の真上の旗の形の札（段の色と違う ink の塗り・字 24px）。柄は点の上から旗の下へ ctx.gap の長さ（ink の細い線）', () => {
    const out = run({}), n = byId(out.nodes), e = byId(out.edges)['g.5-6'];
    const f = n['g.6'], d = n['g.5'];
    assert.equal(f.shape, 'flag');
    assert.equal(f.fill, 'ink', '旗の塗りが ink でない（accent だと水色の枝の印に読める）');
    assert.equal(f.size, 24);
    assert.ok(Math.abs(mid(f).x - mid(d).x) <= 1, '旗が点の真上にない');
    assert.equal(f.y + f.h, d.y - CTX_GAP, '旗の下の端が点の上の端−ctx.gap でない');
    assert.deepEqual([e.from, e.to, e.fromSide, e.toSide, e.arrow], ['g.5', 'g.6', 't', 'b', 'none']);
    assert.equal(e.weight, undefined);
    const p = geoOf(out, 'g.5-6').pts;
    assert.ok(Math.abs(Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y) - CTX_GAP) < 0.5, `柄の長さ ${JSON.stringify(p)}`);
  });

  test('旗の塗りは、どの段の色とも違う（段に ink があれば accentTint）', () => {
    Object.entries(ALL).forEach(([k, d]) => {
      const out = run({ ...d }), n = out.nodes;
      const lanes = new Set(n.filter(x => x.shape === 'circle').map(x => x.fill || x.ring));
      n.filter(x => x.shape === 'flag').forEach(f => assert.ok(!lanes.has(f.fill), `${k} の旗 ${f.id} の塗り ${f.fill} が段の色と同じ`));
    });
    const inked = byId(run({ branches: [{ name: 'main', tone: 'ink' }, 'fix/login'] }).nodes)['g.6'];
    assert.equal(inked.fill, 'accentTint', 'main が ink のとき、旗が段と同じ ink');
  });

  test('上の段から下りる線が入る点の旗は、左の端を点の真ん中＋8px に寄せる（柄はまっすぐ上へ）', () => {
    const out = run({ ...PULL }), n = byId(out.nodes);
    assert.equal(n['g.6'].x, mid(n['g.5']).x + 8);
    const p = geoOf(out, 'g.5-6').pts;
    assert.ok(Math.abs(p[0].x - p[1].x) < 0.5, '柄が斜め');
    assert.ok(p[1].x > n['g.6'].x && p[1].x < n['g.6'].x + n['g.6'].w, '柄が旗の下に着かない');
    const fork = run({ events: [EVENTS[0], EVENTS[1], EVENTS[2], { type: 'tag', branch: 'fix/login', label: 'rc' }] }), m = byId(fork.nodes);
    assert.equal(m['g.4'].x, mid(m['g.3']).x + 8, '分かれる線が入る点の旗が寄らない');
  });

  test('補足（note）は上の帯に横一列（同じ y・真ん中を点の列に）。点線（dotted・thin）で点へ、旗のある点では旗へ', () => {
    const out = run({}), n = byId(out.nodes), e = byId(out.edges);
    const a = n['g.4.note'], b = n['g.5.note'];
    assert.equal(a.y, b.y, '補足の y がそろわない');
    assert.ok(Math.abs(mid(a).x - mid(n['g.4']).x) <= 1 && Math.abs(mid(b).x - mid(n['g.5']).x) <= 1);
    assert.deepEqual([a.kind, a.size, a.label], ['box', 24, 'テスト合格']);
    const top = Math.min(...out.nodes.filter(x => !x.id.endsWith('.note')).map(x => x.y));
    assert.ok(a.y + a.h + DEPTH + GAP <= top + 1e-6, '補足の帯が図のいちばん上にない');
    [['g.4.note-4', 'g.4.note', 'g.4'], ['g.5.note-5', 'g.5.note', 'g.6']].forEach(([id, from, to]) => {
      assert.deepEqual([e[id].from, e[id].to], [from, to], `${id} のつなぎ先`);
      assert.equal(e[id].dotted, true);
      assert.equal(e[id].weight, 'thin');
      assert.equal(e[id].arrow, 'none');
      const p = geoOf(out, id).pts;
      assert.ok(Math.abs(p[0].x - p[p.length - 1].x) < 0.5, `${id} がまっすぐ下りない`);
    });
  });
});

describe('gitgraph: 並べ方と収まり', () => {
  test('既定の置き場所と、決めた置き場所に収まる（厚みを含む）。箱どうしが重ならない', () => {
    Object.entries(ALL).forEach(([k, d]) => {
      const out = run({ ...d });
      assertInArea(out.nodes, AREA, DEPTH);
      assertNoOverlap(out.nodes, GAP, DEPTH);
      assert.ok(out.nodes, k);
    });
    // 狭い置き場所（左の 3 分の 2 ほど）。BIG は段の名前（feature/search）が長く、6 列に約 1184px 要るので 1240px で
    [[{}, [100, 270, 1180, 600]], [PULL, [100, 270, 1180, 600]], [BIG, [100, 270, 1240, 600]]].forEach(([d, area]) => {
      const out = run({ ...d, area });
      assertInArea(out.nodes, area, DEPTH);
      assertNoOverlap(out.nodes, GAP, DEPTH);
      assertLinesClear(out, PACKET_CLEAR);
    });
  });

  test('線が点・字・旗・補足を横切らない（札が進む分も離れて通る。段 2〜4 本・取り込み・旗・補足の組で）', () => {
    Object.entries(ALL).forEach(([k, d]) => {
      const out = run({ ...d });
      assert.deepEqual(lineCrossings(E, out), [], k);
      assertLinesClear(out, PACKET_CLEAR);
    });
    assertLinesClear(run({ area: [100, 270, 1180, 600] }), PACKET_CLEAR);
    assertLinesClear(run({ ...PULL, area: [100, 270, 1180, 600] }), PACKET_CLEAR);
  });

  test('ブランチ＝横の段（上から branches の順）、点は左から時間の順に 1 列ずつ（列の間隔は偶数 px・既定の置き場所で上限 280px まで広がる）', () => {
    const out = run({ ...BIG }), n = byId(out.nodes);
    const rowOf = { main: ['1', '6', '8'], develop: ['3', '7'], 'feature/search': ['5'] };
    const ys = Object.entries(rowOf).map(([b, ids]) => {
      ids.forEach(k => assert.ok(Math.abs(mid(n[`g.${k}`]).y - mid(n[`g.${b}`]).y) <= 1, `点 ${k} が段 ${b} の高さにない`));
      return mid(n[`g.${ids[0]}`]).y;
    });
    assert.ok(ys[0] < ys[1] && ys[1] < ys[2], '段が上から branches の順に並ばない');
    const xs = ['1', '3', '5', '6', '7', '8'].map(k => mid(n[`g.${k}`]).x);
    const P = xs[1] - xs[0];
    xs.forEach((x, i) => { if (i) assert.equal(x - xs[i - 1], P, `列の間隔がそろわない（${xs.join(', ')}）`); });
    assert.equal(P % 2, 0);
    assert.equal(pitchOf(run({})), PITCH_MAX, '点が少なく置き場所が余るのに上限まで広がらない');
  });

  test('area に余りがあるとき、斜めの線の傾き（段のあいだ ÷ 列の半分）が 1.2〜2.2', () => {
    [{}, PULL, BIG, ORIG].forEach(d => {
      const out = run({ ...d }), n = byId(out.nodes), P = pitchOf(out);
      const ys = Array.from(new Set(out.nodes.filter(x => x.kind === 'text' && x.font === 'mono').map(x => mid(x).y))).sort((a, b) => a - b);
      ys.slice(1).forEach((y, i) => {
        const k = (y - ys[i]) / (P / 2);
        assert.ok(k >= 1.2 && k <= 2.2, `傾き ${k.toFixed(2)}（段のあいだ ${y - ys[i]}・列 ${P}）`);
      });
      assert.ok(n);
    });
  });

  test('字が長い（全角 9 字）ときも、字どうしが重ならず、線が字を横切らない', () => {
    const out = run({ ...LONG });
    assertNoOverlap(out.nodes, GAP, DEPTH);
    assert.deepEqual(lineCrossings(E, out), []);
    assertLinesClear(out, PACKET_CLEAR);
  });

  test('箱は字より大きい・字は 24px 以上', () => {
    [{}, BIG, ORIG].forEach(d => run({ ...d }).nodes.filter(x => x.label).forEach(x => {
      const need = META.contentNeed(x, [{ text: x.label, size: x.size }], false, META.MARGIN, META.textUnits);
      assert.ok(need.w <= x.w + 1 && need.h <= x.h + 1, `${x.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${x.w}×${x.h}`);
      assert.ok(x.size >= 24, `${x.id} の字が ${x.size}px`);
    }));
  });

  test('点に label が無ければ字を作らない（7 は字の無い点）', () => {
    const ids = run({ ...BIG }).nodes.map(x => x.id);
    assert.ok(ids.includes('g.7') && !ids.includes('g.7.msg'));
  });

  test('edit・omit が効く（旗を消すと、柄と旗に着く補足の点線も消える）', () => {
    const out = run({ edit: { 'g.3.msg': { label: '直した' } }, omit: ['g.6'] });
    const n = byId(out.nodes), e = byId(out.edges);
    assert.equal(n['g.3.msg'].label, '直した');
    assert.equal(n['g.6'], undefined);
    assert.equal(e['g.5-6'], undefined);
    assert.equal(e['g.5.note-5'], undefined);
  });
});

describe('gitgraph: データの間違い', () => {
  const many = (k, n) => Array.from({ length: n }, (_, i) => ({ type: 'commit', branch: 'main', label: `${k}${i + 1}` }));
  test('数が多すぎる（段は 4 本・出来事は 12 個まで）', () => {
    assertFigureError(() => run({ branches: ['main', 'a', 'b', 'c', 'd'] }), [SCENE_FILE, '図 g', 'branches は 4 個まで', '5 個']);
    assertFigureError(() => run({ events: many('c', 13) }), [SCENE_FILE, '図 g', 'events は 12 個まで', '13 個']);
  });
  test('branches・events が無い・段の名前が重なる', () => {
    assertFigureError(() => run({ branches: undefined }), [SCENE_FILE, '図 g', 'branches']);
    assertFigureError(() => run({ events: [] }), [SCENE_FILE, '図 g', 'events']);
    assertFigureError(() => run({ branches: ['main', 'main'] }), [SCENE_FILE, '図 g', 'branches', 'main', '重なる']);
    assertFigureError(() => run({ branches: ['main', { name: 'main', tone: 'ink' }] }), [SCENE_FILE, '図 g', 'branches', 'main', '重なる']);
    assertFigureError(() => run({ branches: ['main', 'fix login'] }), [SCENE_FILE, '図 g', 'branches', 'fix login']);
  });
  test('出来事の書き方の間違い（type・branch・知らない項目・note は文字で commit と merge だけ）', () => {
    assertFigureError(() => run({ events: [{ type: 'push', branch: 'main' }] }), [SCENE_FILE, '図 g', 'events[0]', 'type', 'push']);
    assertFigureError(() => run({ events: [{ type: 'commit', branch: 'dev' }] }), [SCENE_FILE, '図 g', 'events[0]', 'branch', 'dev']);
    assertFigureError(() => run({ events: [{ type: 'commit', branch: 'main', from: 'x' }] }), [SCENE_FILE, '図 g', 'events[0]', '知らない項目', 'from']);
    assertFigureError(() => run({ events: [{ type: 'commit', branch: 'main', note: 5 }] }), [SCENE_FILE, '図 g', 'events[0]', 'note', '文字']);
    assertFigureError(() => run({ events: [{ type: 'commit', branch: 'main', note: '' }] }), [SCENE_FILE, '図 g', 'events[0]', 'note', '文字']);
    assertFigureError(() => run({ events: [EVENTS[0], { type: 'tag', branch: 'main', label: '札', note: '補足' }] }), [SCENE_FILE, '図 g', 'events[1]', '知らない項目', 'note']);
  });
  test('順の間違い（分ける前の commit・点の無い段から merge・旗を 2 つ・合わせる点が無い）', () => {
    assertFigureError(() => run({ events: [EVENTS[0], EVENTS[2]] }), [SCENE_FILE, '図 g', 'events[1]', 'fix/login', 'branch']);
    assertFigureError(() => run({ events: [EVENTS[0], EVENTS[1], EVENTS[4]] }), [SCENE_FILE, '図 g', 'events[2]', 'from', 'fix/login']);
    assertFigureError(() => run({ events: EVENTS.concat([{ type: 'tag', branch: 'main', label: '二つ目' }]) }), [SCENE_FILE, '図 g', 'events[6]', '札']);
    assertFigureError(() => run({ events: [EVENTS[0], EVENTS[1], { type: 'merge', branch: 'fix/login', from: 'main' }] }), [SCENE_FILE, '図 g', 'events[2]', '新しい点']);
    assertFigureError(() => run({ events: [{ type: 'tag', branch: 'main' }] }), [SCENE_FILE, '図 g', 'events[0]', 'label']);
  });
  test('分かれる段は元の段より下に書く（分かれる線は元の点から下へ出る）', () => {
    assertFigureError(() => run({ branches: ['main', 'b', 'a'], events: [
      { type: 'commit', branch: 'main' }, { type: 'branch', branch: 'a' }, { type: 'commit', branch: 'a' }, { type: 'branch', branch: 'b', from: 'a' },
    ] }), [SCENE_FILE, '図 g', 'events[3]', 'b の段', 'a より下', 'branches']);
  });

  // Git の記法: from の先頭が、もう branch の先頭の祖先（か同じ点）なら、合わせるものが無い（Already up to date。マージの点はできない）
  test('もう合わさっている先頭を merge すると止まる（2 回目の merge・取り込みで main が進んでいない）', () => {
    const twice = [EVENTS[0], EVENTS[1], EVENTS[2], { type: 'merge', branch: 'main', from: 'fix/login' }, { type: 'merge', branch: 'main', from: 'fix/login' }];
    assertFigureError(() => run({ events: twice }), [SCENE_FILE, '図 g', 'events[4]', 'fix/login', 'もう main に合わさっている']);
    run({ events: twice.slice(0, 4).concat([{ type: 'commit', branch: 'fix/login' }, { type: 'merge', branch: 'main', from: 'fix/login' }]) });
    const pull = [EVENTS[0], EVENTS[1], EVENTS[2], { type: 'merge', branch: 'fix/login', from: 'main' }];
    assertFigureError(() => run({ events: pull }), [SCENE_FILE, '図 g', 'events[3]', 'main', 'もう fix/login に合わさっている']);
  });

  // 段の名前は利用者が付ける。constructor・toString のような名前でも、元（prototype）の値と取り違えない
  test('段の名前が constructor・toString でも、点が無い・分かれていないを正しく見る', () => {
    const out = run({ branches: ['constructor', 'toString'], events: [{ type: 'commit', branch: 'constructor', label: '一' }, { type: 'branch', branch: 'toString', from: 'constructor' },
      { type: 'commit', branch: 'toString', label: '二' }, { type: 'merge', branch: 'constructor', from: 'toString', label: '三' }] });
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['g.1-3', 'g.1-4', 'g.3-4']);
    assertFigureError(() => run({ branches: ['main', 'toString'], events: [EVENTS[0], { type: 'tag', branch: 'toString', label: '札' }] }), [SCENE_FILE, '図 g', 'events[1]', 'toString', 'まだ点が無い']);
    assertFigureError(() => run({ branches: ['main', 'toString'], events: [EVENTS[0], { type: 'commit', branch: 'toString' }] }), [SCENE_FILE, '図 g', 'events[1]', 'toString', 'まだ分かれていない']);
  });

  // 段の名前が、型の作る名前（点の字 n.msg・補足 n.note・補足の点線 n.note-n）と同じだと、別のものが同じ名前になる
  test('段の名前が、型の作る名前（1.msg・3.note・1.note-1）と同じになるなら止まる。main-2 のような名前は使える（根の線が無い）', () => {
    ['1.msg', '3.note', '1.note-1', '2-3'].forEach(b => {
      const err = assertFigureError(() => run({ branches: ['main', b] }), [SCENE_FILE, '図 g', 'branches', b, '型の作る名前']);
      assert.ok(!err.message.includes('型の layout'), err.message);
    });
    const out = run({ branches: ['main', 'main-2'], events: [EVENTS[0], { type: 'branch', branch: 'main-2' }, { type: 'commit', branch: 'main-2', label: '二' }] });
    assert.ok(byId(out.nodes)['g.main-2']);
  });

  test('置き場所に入らない（幅・高さ）。斜めの線がまわりに近く、列を広げると入らないときも、重ねて描かずに幅で止める', () => {
    assertFigureError(() => run({ area: [100, 270, 500, 600] }), [SCENE_FILE, '図 g', '置き場所に入らない', '幅', '短くする']);
    assertFigureError(() => run({ ...OVER }), [SCENE_FILE, '図 g', '置き場所に入らない', '幅']);
    // 点が少なく幅が余るときは、列を上限（280px）より広げて、分かれる線を間の点から離す（高さが詰まって段が広がらないと、上限の列では線が間の点に近い）
    const short = run({ ...OVER, events: OVER.events.slice(0, 5), area: [100, 270, 1720, 430] });
    assertLinesClear(short, PACKET_CLEAR);
    assert.ok(pitchOf(short) > PITCH_MAX, `列が広がらない（${pitchOf(short)}px）`);
    assertFigureError(() => run({ area: [100, 270, 1700, 150] }), [SCENE_FILE, '図 g', '置き場所に入らない', '高さ']);
  });
});

describe('gitgraph: 決まった動き', () => {
  const motionOf = (step, extra) => run(extra || {}, { steps: [{ caption: '一', motion: [step] }] }).steps[0];
  const atOf = s => (id, d) => { const m = s.motion.find(x => x.on === id && (d ? x.do === d : x.do !== 'ripple')); assert.ok(m, `${id} の ${d || 'pop'} が無い`); return m.at; };

  test('reveal: 根の段の名前 → 最初の点（入る線は無い）→ 出来事の順に、入る線が伸びて点 → 名前（＋0.15 秒）', () => {
    const s = motionOf({ do: 'reveal', on: 'g', at: 0.3 }), at = atOf(s);
    assert.equal(at('g.main'), 0.3);
    assert.ok(at('g.1') > at('g.main'));
    assert.ok(!s.motion.some(m => m.do === 'grow' && m.on.startsWith('g.main')), '段の名前から線が伸びる');
    ['1', '3', '4', '5', '6'].reduce((prev, k) => { assert.ok(at(`g.${k}`) > prev, `点 ${k} が時間の順に出ない`); return at(`g.${k}`); }, 0);
    assert.ok(at('g.fix/login') < at('g.1-3', 'grow') && at('g.1-3', 'grow') < at('g.3'), '分かれる線が枝の点より先に伸びない');
    assert.ok(at('g.3-4', 'grow') < at('g.4'));
    ['1', '3', '4'].forEach(k => assert.ok(Math.abs(at(`g.${k}.msg`) - at(`g.${k}`) - 0.15) < 1e-6, `名前 ${k} が点の 0.15 秒あとでない`));
    Object.entries(s.set).filter(([k]) => k.includes('-')).forEach(([k, v]) => assert.equal(v, 'plain', `${k} が plain で伸びない`));
  });

  test('reveal: merge は合わさる線と行き先の段の線が同時に伸びる → 輪の点 → 波紋 → 名前 → 補足', () => {
    const s = motionOf({ do: 'reveal', on: 'g' }), at = atOf(s);
    assert.equal(at('g.4-5', 'grow'), at('g.1-5', 'grow'), '2 本の線が同時に伸びない');
    assert.ok(at('g.4-5', 'grow') < at('g.5'));
    assert.ok(at('g.5') < at('g.5', 'ripple') && at('g.5', 'ripple') < at('g.5.msg'), '輪の点 → 波紋 → 名前 の順でない');
  });

  test('reveal: 補足は点のあと（札 → 点線が下へ伸びる → 点に波紋）。旗のある点の補足は旗のあと。旗は柄が上へ伸びて（0.25 秒）から出る', () => {
    const s = motionOf({ do: 'reveal', on: 'g' }), at = atOf(s);
    assert.ok(at('g.4.msg') <= at('g.4.note') && at('g.4.note') < at('g.4.note-4', 'grow') && at('g.4.note-4', 'grow') < at('g.4', 'ripple'));
    const stem = s.motion.find(m => m.do === 'grow' && m.on === 'g.5-6');
    assert.equal(stem.dur, 0.25);
    assert.ok(at('g.5.msg') < stem.at && stem.at < at('g.6'));
    assert.ok(at('g.6') < at('g.5.note') && at('g.5.note') < at('g.5.note-5', 'grow'), '旗のある点の補足が旗より先に出る');
  });

  test('reveal の only: 書いた点と、その点へ入る線だけ（main の最初の点へは線が無い）', () => {
    const s = motionOf({ do: 'reveal', on: 'g', only: ['g.main', 'g.1', 'g.1.msg'] });
    assert.deepEqual([...new Set(s.motion.map(m => m.on))].sort(), ['g.1', 'g.1.msg', 'g.main']);
    const t = motionOf({ do: 'reveal', on: 'g', only: ['g.4', 'g.4.msg', 'g.4.note'] });
    assert.ok(t.motion.some(m => m.on === 'g.4.note-4' && m.do === 'grow'), '補足を書くと点線も伸びる');
  });

  // 点は字が無いので done の ✓ が出ず、tech の done の色は ink と同じ。光った点と通った線は active のまま残す（色は段の色のまま。光で示す）
  test('trace（引数なし）: 時間の順に点を光らせる。入る線を札が進み、通った線と点は光ったまま。旗・補足・柄はたどらない', () => {
    const s = motionOf({ do: 'trace', on: 'g' });
    ['1', '3', '4', '5'].forEach(k => assert.equal(s.set[`g.${k}`], 'active'));
    ['1', '3', '4', '5'].reduce((prev, k) => { assert.ok(s.delay[`g.${k}`] > prev, `点 ${k} が時間の順に光らない`); return s.delay[`g.${k}`]; }, -1);
    assertTracedEdges(s, ['g.1-3', 'g.3-4', 'g.1-5', 'g.4-5']);
    ['g.6', 'g.4.note', 'g.5.note', 'g.5-6', 'g.4.note-4', 'g.5.note-5'].forEach(id => {
      assert.equal(s.set[id], undefined, `${id} をたどる`);
      assert.ok(!s.motion.some(m => m.on === id), `${id} が動く`);
    });
  });

  test('trace: 合わさった点の波紋は、入る 2 本の線を札が進みきってから', () => {
    const s = motionOf({ do: 'trace', on: 'g' });
    const ends = ['g.4-5', 'g.1-5'].map(id => { const p = s.motion.find(m => m.do === 'packet' && m.on === id); return p.at + p.dur; });
    const r = s.motion.find(m => m.do === 'ripple' && m.on === 'g.5');
    assert.ok(r.at >= Math.max(...ends) - 1e-6, `波紋 ${r.at} が線の着く ${Math.max(...ends)} より先`);
  });

  test('trace のあとも線と点の色（tone・fill・ring）は変わらない（状態だけ active）', () => {
    const out = run({}, { steps: [{ caption: '一', motion: [{ do: 'trace', on: 'g' }] }] }), e = byId(out.edges), n = byId(out.nodes);
    assert.equal(e['g.1-3'].tone, 'accent');
    assert.equal(e['g.1-5'].tone, 'muted');
    assert.equal(n['g.1'].fill, 'muted');
    assert.equal(n['g.5'].ring, 'muted');
    Object.values(out.steps[0].set).forEach(v => assert.equal(v, 'active'));
  });

  test('trace（to: g.4）: その点まで。trace（branch）: その段の点だけ', () => {
    const to = motionOf({ do: 'trace', on: 'g', to: 'g.4' });
    assert.deepEqual(Object.keys(to.set).filter(k => !k.includes('-')).sort(), ['g.1', 'g.3', 'g.4']);
    assert.equal(to.set['g.4'], 'active');
    const br = motionOf({ do: 'trace', on: 'g', branch: 'fix/login' });
    assert.deepEqual(Object.keys(br.set).filter(k => !k.includes('-')).sort(), ['g.3', 'g.4']);
    assert.ok(br.motion.every(m => !['g.1', 'g.5', 'g.1-3'].includes(m.on)));
  });

  test('trace は取り込む線（main → 枝）も時間の順にたどる', () => {
    const s = motionOf({ do: 'trace', on: 'g' }, { ...PULL });
    assertTracedEdges(s, ['g.1-3', 'g.1-4', 'g.4-5', 'g.3-5', 'g.5-7', 'g.4-8', 'g.7-8']);
    assert.ok(s.delay['g.4'] < s.delay['g.5']);
  });

  test('trace の札の字（text）が線に収まらないと止まる。点の間隔が上限のときは、area を広げる直し方を出さない。アイコンだけなら通る', () => {
    const err = assertFigureError(() => run({}, { steps: [{ caption: '一', motion: [{ do: 'trace', on: 'g', text: 'コミットした' }] }] }), [SCENE_FILE, '図 g', '札「コミットした」', '収まらない', 'アイコンだけ']);
    assert.ok(!err.message.includes('area を広げる'), err.message);
    Object.values(ALL).forEach(d => run({ ...d }, { steps: [{ caption: '一', motion: [{ do: 'trace', on: 'g' }] }] }));
  });

  // Git の祖先: to の点へは、入る線をさかのぼって着ける点だけが「その点まで」。分かれたあとの main の点（to の祖先でない）は光らない
  test('trace（to）: to の点と、その祖先の点だけを光らせる（時間の列で前でも、祖先でない点は光らない）', () => {
    const s = run({ ...SKIP }, { steps: [{ caption: '一', motion: [{ do: 'trace', on: 'g', to: 'g.4' }] }] }).steps[0];
    assert.deepEqual(Object.keys(s.set).sort(), ['g.1', 'g.1-4', 'g.4']);
    assert.ok(!s.motion.some(m => m.on === 'g.3' || m.on === 'g.1-3'), '祖先でない点 3 が光る');
  });

  test('trace の text（札の字）は文字（数などはエラー）・間違い（to が点でない・branch が無い段）', () => {
    assertFigureError(() => motionOf({ do: 'trace', on: 'g', text: 5 }), [SCENE_FILE, '図 g', 'trace の text', '文字']);
    assertFigureError(() => motionOf({ do: 'trace', on: 'g', text: '' }), [SCENE_FILE, '図 g', 'trace の text', '文字']);
    assertFigureError(() => motionOf({ do: 'trace', on: 'g', to: 'g.6' }), [SCENE_FILE, '図 g', 'to', 'g.6']);
    assertFigureError(() => motionOf({ do: 'trace', on: 'g', branch: 'dev' }), [SCENE_FILE, '図 g', 'branch', 'dev']);
  });

  test('build と同じ検証の通る部品だけになる（normalizeScene で秒数が決まる）', () => {
    [GIT, { ...GIT, ...PULL }, { ...GIT, ...ORIG }].forEach(fig => {
      const raw = { no: 1, title: '見出し', figures: [{ ...fig }], steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'g' }] }, { caption: '二', motion: [{ do: 'trace', on: 'g' }] }] };
      const sc = META.normalizeScene(raw, SCENE_FILE);
      sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do))));
      assert.ok(sc.dur > 5 && sc.dur < 30, `場面 ${sc.dur} 秒`);
    });
  });
});
