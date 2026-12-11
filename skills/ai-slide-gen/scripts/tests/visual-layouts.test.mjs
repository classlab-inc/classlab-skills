import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSlide } from '../lib/layouts.mjs';
import { VISUAL } from '../lib/layouts/visual.mjs';
import { loadTheme } from '../lib/theme.mjs';
import { VISUAL_SAMPLES as S } from './fixtures/visual-samples.mjs';

const STUB = {
  style: '共通スタイル文',
  referenceInstruction: '参照画像の指示',
  backgrounds: { light: '明るい背景', dark: '暗い背景', plain: '無地の背景', yellow: '黄色の背景' },
  zones: { footer: { text: '右下の隅は空ける' }, cover: { text: '表紙のロゴの場所は空ける' }, closing: { text: '中央の上部は空ける' } },
};
const POP = { ...(await loadTheme('pop')), ...STUB };
const TECH = { ...(await loadTheme('tech')), ...STUB };

const count = (list, x) => list.filter((l) => l === x).length;
const LABELS = { swimlane: 'SWIMLANE', dfd: 'DFD', overview: 'OVERVIEW', gitgraph: 'GIT', erd: 'ER DIAGRAM', hierarchy: 'TREE', journey: 'JOURNEY', screen: 'SCREEN' };

test('図の型（visual）: 8 型があり、既定の英字ラベル・人物と余計な矢印の禁止・目で確かめることを付ける', () => {
  assert.deepEqual(Object.keys(VISUAL).sort(), Object.keys(LABELS).sort());
  for (const [name, slide] of Object.entries(S)) {
    const b = buildSlide(slide, TECH);
    assert.equal(b.expect[0], LABELS[name], `${name}: 既定ラベル`);
    assert.ok(b.prompt.includes('人物のイラストは描かない'), `${name}: 人物の禁止がない`);
    assert.ok(b.prompt.includes('指定した矢印のほかに矢印を描かない'), `${name}: 矢印の禁止がない`);
    assert.ok(b.review.length > 0, `${name}: 目で確かめることがない`);
  }
});

test('図の型（visual）: 図は上から 22%〜88% の間に置く（見出しと予約領域を空ける）', () => {
  for (const [name, slide] of Object.entries(S)) {
    for (const theme of [POP, TECH]) {
      const b = buildSlide(slide, theme);
      for (const m of b.prompt.matchAll(/上から (\d+)〜(\d+)%/g)) {
        assert.ok(Number(m[1]) >= 22 && Number(m[2]) <= 88, `${name}: ${m[0]}`);
      }
      for (const m of b.prompt.matchAll(/上から (\d+)%）/g)) assert.ok(Number(m[1]) >= 22 && Number(m[1]) <= 88, `${name}: ${m[0]}`);
    }
  }
});

// ---- swimlane ----
test('swimlane: レーンを等分し、左端 12% にレーン名、最下段はデータのレーン', () => {
  const b = buildSlide(S.swimlane, TECH);
  assert.match(b.prompt, /横長の 4 本のレーンに等分/);
  assert.match(b.prompt, /レーン 1（上から 22〜39%）[^。]*横幅の 2〜14%[^。]*「不動産会社」/);
  assert.match(b.prompt, /レーン 4（上から 72〜88%）[^。]*「CRM」[^。]*ごく薄い灰色/);
  for (const l of [...S.swimlane.lanes, 'CRM']) assert.equal(count(b.expect, l), 1, `レーン名「${l}」`);
  assert.match(b.prompt, /⑤（レーン 4、[^）]*）: 左右が開いた横長の長方形/);
  assert.match(b.prompt, /③（レーン 2、[^）]*）: ひし形/);
  assert.ok(b.prompt.includes('番号は説明のため'));
});

test('swimlane: 矢印を列挙し、戻りの矢印はレーンの上側か下側を通す', () => {
  const b = buildSlide(S.swimlane, TECH);
  assert.match(b.prompt, /① から ② へ[^。]*矢印/);
  assert.match(b.prompt, /④ から ⑤ へ[^。]*下向き/);
  assert.match(b.prompt, /③ から ② へ[^。]*上側を通/);
  assert.match(b.prompt, /③ から ④ へ[^。]*「はい」/);
  assert.doesNotMatch(b.prompt, /② から ③ へ[^。]*逆向きの矢印と重ならない/, '逆向きが上側を回るなら離す指示は要らない');
  const plain = buildSlide({ ...S.swimlane, edges: [{ from: 'call', to: 'ok' }, { from: 'ok', to: 'call' }] }, TECH);
  assert.match(plain.prompt, /② から ③ へ[^。]*逆向きの矢印と重ならない/);
  assert.equal(count(b.expect, 'いいえ'), 1);
  assert.ok(b.review.some((r) => r.includes('「申込書をFAX」') && r.includes('「不動産会社」')), 'レーンの割り当て');
  assert.ok(b.review.some((r) => r.includes('「つながった？」→「入居者へ架電」')), '矢印の一覧');
});

test('swimlane: As-Is / To-Be の札と「変わる」札', () => {
  const asis = buildSlide(S.swimlane, TECH);
  assert.ok(asis.expect.includes('As-Is'));
  assert.ok(asis.prompt.includes(TECH.v.p.beforeTag));
  assert.equal(count(asis.expect, '変わる'), 1);
  assert.match(asis.prompt, /④[^。]*右上に[^。]*「変わる」/);
  const tobe = buildSlide({ ...S.swimlane, variant: 'tobe' }, TECH);
  assert.ok(tobe.expect.includes('To-Be'));
  assert.ok(tobe.prompt.includes(TECH.v.p.afterTag));
  assert.throws(() => buildSlide({ ...S.swimlane, variant: 'now' }, TECH), /variant/);
});

test('swimlane: 不正な入力を例外にする', () => {
  const sl = S.swimlane;
  assert.throws(() => buildSlide({ ...sl, lanes: ['A'] }, TECH), /2〜5/);
  assert.throws(() => buildSlide({ ...sl, lanes: ['A', 'A'] }, TECH), /重複/);
  assert.throws(() => buildSlide({ ...sl, nodes: [...sl.nodes, { id: 'fax', label: 'x', lane: '事務', col: 2 }] }, TECH), /重複/);
  assert.throws(() => buildSlide({ ...sl, nodes: [...sl.nodes, { id: 'x', label: 'x', lane: '営業', col: 2 }] }, TECH), /lane/);
  assert.throws(() => buildSlide({ ...sl, nodes: [...sl.nodes, { id: 'x', label: 'x', lane: '事務', col: 4 }] }, TECH), /重な/);
  assert.throws(() => buildSlide({ ...sl, cols: 3 }, TECH), /col/);
  assert.throws(() => buildSlide({ ...sl, nodes: [...sl.nodes, { id: 'x', label: 'x', lane: '事務', col: 2, type: 'box' }] }, TECH), /type/);
  assert.throws(() => buildSlide({ ...sl, edges: [{ from: 'fax', to: '無い' }] }, TECH), /無い/);
  assert.throws(() => buildSlide({ ...sl, edges: [{ from: 'fax', to: 'fax' }] }, TECH), /同じ/);
  assert.throws(() => buildSlide({ ...sl, edges: [{ from: 'fax', to: 'call' }, { from: 'fax', to: 'call' }] }, TECH), /重複/);
  assert.throws(() => buildSlide({ ...sl, edges: [{ from: 'fax', to: 'call', route: 'left' }] }, TECH), /route/);
  const many = Array.from({ length: 15 }, (_, i) => ({ id: `n${i}`, label: `箱${i}`, lane: '事務', col: i + 1 }));
  assert.throws(() => buildSlide({ ...sl, nodes: many, edges: [{ from: 'n0', to: 'n1' }] }, TECH), /2〜14/);
});

// ---- dfd ----
test('dfd: レベル 0 はプロセスを中央、外部実体を四隅に置き、往復の 2 本を上下に離す', () => {
  const b = buildSlide(S.dfd, TECH);
  assert.match(b.prompt, /円 1（横幅の 40〜60%、上から \d+〜\d+%）[^。]*円/);
  assert.match(b.prompt, /四角 1（横幅の 4〜24%[^）]*）/);
  assert.match(b.prompt, /四角 4（横幅の 76〜96%[^）]*）/);
  assert.match(b.prompt, /四角 1 から円 1 へ[^。]*「入居者の情報」/);
  assert.match(b.prompt, /往復[^。]*上下に離/);
  assert.ok(b.optional.includes('0'), '1 文字の id は任意の照合');
  assert.ok(!b.expect.includes('0'));
  for (const l of S.dfd.externals) assert.equal(count(b.expect, l), 1, l);
  assert.ok(b.review.some((r) => r.includes('「不動産会社」→「申込代行」')));
});

const DFD1 = {
  layout: 'dfd',
  heading: '申込代行の処理',
  level: 1,
  processes: [{ id: '1', label: '受け付ける' }, { id: '2', label: '確認する' }, { id: '3', label: '申し込む' }],
  externals: ['不動産会社', '電力会社'],
  stores: [{ id: 'D1', label: '申込台帳' }, { id: 'D2', label: '会社の一覧' }],
  flows: [
    { from: '不動産会社', to: '1', label: '申込書' },
    { from: '1', to: 'D1', label: '入居者の情報' },
    { from: 'D1', to: '2', dashed: true },
    { from: '2', to: '3', label: '希望' },
    { from: 'D2', to: '3' },
    { from: '3', to: '電力会社', label: '申込' },
    { from: '3', to: '1', label: '不備の差し戻し' },
  ],
};

test('dfd: レベル 1 は外部実体を上段、プロセスを中段に一列、データストアを下段に置く', () => {
  const b = buildSlide(DFD1, TECH);
  assert.match(b.prompt, /四角 1（横幅の [\d〜]+%、上から 2[2-9]〜3\d%）/);
  assert.match(b.prompt, /円 2（横幅の [\d〜]+%、上から [4-5]\d〜[5-6]\d%）/);
  assert.match(b.prompt, /保管 1（横幅の [\d〜]+%、上から [7-8]\d〜[7-8]\d%）: 左右が開いた横長の長方形/);
  assert.ok(b.expect.includes('D1') && b.expect.includes('申込台帳'));
  assert.match(b.prompt, /保管 1 から円 2 へ点線の/);
  assert.match(b.prompt, /円 3 から円 1 へ[^。]*弧/);
  assert.match(b.prompt, /円 2 から円 3 へ[^。]*右向き/);
});

test('dfd: 不正な入力を例外にする', () => {
  assert.throws(() => buildSlide({ ...S.dfd, processes: DFD1.processes }, TECH), /1 個/);
  assert.throws(() => buildSlide({ ...DFD1, processes: [DFD1.processes[0]] }, TECH), /2〜7/);
  assert.throws(() => buildSlide({ ...S.dfd, stores: DFD1.stores }, TECH), /stores/);
  assert.throws(() => buildSlide({ ...S.dfd, level: 2 }, TECH), /level/);
  assert.throws(() => buildSlide({ ...S.dfd, flows: [{ from: '入居者', to: '電力会社' }] }, TECH), /プロセス/);
  assert.throws(() => buildSlide({ ...S.dfd, flows: [{ from: '0', to: '銀行' }] }, TECH), /銀行/);
  assert.throws(() => buildSlide({ ...S.dfd, externals: ['入居者', '入居者'] }, TECH), /重複/);
  assert.throws(() => buildSlide({ ...DFD1, stores: [{ id: '1', label: 'x' }] }, TECH), /重複/);
});

// ---- overview ----
test('overview: 箱に左から通し番号を付け、隣どうしを自動で矢印でつなぎ、グループを帯で囲む', () => {
  const b = buildSlide(S.overview, TECH);
  assert.match(b.prompt, /帯 1（[^）]*）[^。]*「受付」/);
  assert.match(b.prompt, /箱 1（横幅の [\d〜]+%、上から [\d〜]+%）[^。]*「申込書を受取」/);
  assert.match(b.prompt, /箱 1 → 箱 2 → 箱 3 → 箱 4 → 箱 5 → 箱 6/);
  assert.ok(b.optional.includes('1') && b.optional.includes('6'), '箱の番号は任意の照合');
  assert.equal(count(b.expect, 'CC'), 2, 'who は箱ごとに書く');
  assert.doesNotMatch(b.prompt, /2 段目/);
});

test('overview: url は小さなリンクの印だけを描き、links に返す', () => {
  const b = buildSlide(S.overview, TECH);
  assert.match(b.prompt, /箱 5[^。]*リンクの印/);
  assert.ok(!b.prompt.includes('https://'), 'URL の文字はプロンプトに入れない');
  assert.deepEqual(VISUAL.overview.links(S.overview), [{ label: '各社へ申込', url: 'https://example.com/manual/apply' }]);
  assert.deepEqual(VISUAL.overview.links({ ...S.overview, groups: [{ label: 'a', steps: ['1', '2', '3', '4'] }] }), []);
});

test('overview: 11 個以上は 2 段で折り返し、2 段目も左から', () => {
  const groups = ['受付', '確認', '申込', '開通'].map((g) => ({ label: g, steps: [1, 2, 3].map((i) => `${g}${i}`) }));
  const b = buildSlide({ ...S.overview, groups }, TECH);
  assert.match(b.prompt, /2 段目/);
  assert.match(b.prompt, /左端/);
  assert.match(b.prompt, /箱 6 から箱 7 へは[^。]*折り返す/);
});

test('overview: mode map は章を帯、中身を札にして、章から章だけを矢印でつなぐ', () => {
  const b = buildSlide({ ...S.overview, mode: 'map' }, TECH);
  assert.match(b.prompt, /帯 1 から帯 2 へ/);
  assert.match(b.prompt, /帯 2 から帯 3 へ/);
  assert.doesNotMatch(b.prompt, /箱 1 → 箱 2/);
  assert.throws(() => buildSlide({ ...S.overview, mode: 'tree' }, TECH), /mode/);
});

test('overview: 不正な入力を例外にする', () => {
  assert.throws(() => buildSlide({ ...S.overview, groups: [{ label: 'a', steps: ['1', '2', '3'] }] }, TECH), /4〜20/);
  assert.throws(() => buildSlide({ ...S.overview, groups: [{ label: 'a', steps: [] }, { label: 'b', steps: ['1', '2', '3', '4'] }] }, TECH), /steps/);
  assert.throws(() => buildSlide({ ...S.overview, groups: Array.from({ length: 6 }, (_, i) => ({ label: `g${i}`, steps: ['x'] })) }, TECH), /1〜5/);
  assert.throws(() => buildSlide({ ...S.overview, groups: [{ label: 'a', steps: ['1', '2', '3', { label: '4', url: 'javascript:alert(1)' }] }] }, TECH), /url/);
});

// ---- gitgraph ----
test('gitgraph: ブランチを横の線、出来事を等間隔の点で描き、分岐・合流・タグ・札を書く', () => {
  const b = buildSlide(S.gitgraph, TECH);
  assert.match(b.prompt, /線 1（上から 38%）[^。]*「main」/);
  assert.match(b.prompt, /線 2（上から 78%）[^。]*「feature\/form」/);
  assert.match(b.prompt, /点 1（横幅の 22%/);
  assert.match(b.prompt, /点 6（横幅の 94%/);
  assert.match(b.prompt, /点 2（[^）]*）[^。]*線 1 から線 2 へ[^。]*分かれる/);
  assert.match(b.prompt, /点 5（[^）]*）[^。]*線 2 から線 1 へ[^。]*合流/);
  assert.match(b.prompt, /点 6[^。]*タグ[^。]*「v2\.1」/);
  assert.match(b.prompt, /点 4 の上[^。]*「CI合格」/);
  for (const n of ['main', 'feature/form']) assert.equal(count(b.expect, n), 1, n);
  assert.ok(b.review.some((r) => r.includes('「feature/form」') && r.includes('「main」')));
});

test('gitgraph: 不正な入力を例外にする', () => {
  const g = S.gitgraph;
  assert.throws(() => buildSlide({ ...g, branches: ['main'] }, TECH), /2〜5/);
  assert.throws(() => buildSlide({ ...g, branches: ['main', 'main'] }, TECH), /重複/);
  assert.throws(() => buildSlide({ ...g, events: [...g.events, { type: 'commit', branch: 'hotfix' }] }, TECH), /hotfix/);
  assert.throws(() => buildSlide({ ...g, events: [{ type: 'commit', branch: 'feature/form' }, ...g.events] }, TECH), /分かれる前/);
  assert.throws(() => buildSlide({ ...g, events: [...g.events, { type: 'merge', branch: 'main', from: 'main' }] }, TECH), /同じ/);
  assert.throws(() => buildSlide({ ...g, events: [...g.events, { type: 'push', branch: 'main' }] }, TECH), /type/);
  assert.throws(() => buildSlide({ ...g, notes: [{ at: 9, text: 'x' }] }, TECH), /at/);
});

// ---- erd ----
test('erd: 表を 3 列×2 段の位置に置き、関係の線に鳥の足の記法を描く', () => {
  const b = buildSlide(S.erd, TECH);
  assert.match(b.prompt, /表 1（横幅の 4〜30%、上から 24〜\d+%）[^。]*「入居者」/);
  assert.match(b.prompt, /表 3（横幅の 70〜96%/);
  assert.match(b.prompt, /表 1 と表 2 を結ぶ線[^。]*表 1 側の端に[^。]*1 本[^。]*表 2 側の端に鳥の足/);
  assert.match(b.prompt, /表 2 と表 3 を結ぶ線[^。]*「会社ごと」/);
  assert.equal(count(b.expect, '追加'), 1);
  assert.equal(count(b.expect, 'id'), 2, '列の名前は表ごとに書く');
  assert.ok(b.review.some((r) => r.includes('「入居者」') && r.includes('「申込」') && r.includes('1:N')));
});

test('erd: pos で位置を決め、間に表があれば避けて結ぶ。N:N は両端が鳥の足', () => {
  const e = { ...S.erd, entities: [{ ...S.erd.entities[0], pos: 'r1c1' }, { ...S.erd.entities[1], pos: 'r1c2' }, { ...S.erd.entities[2], pos: 'r1c3' }], relations: [{ from: '入居者', to: '申込先', card: 'N:N' }] };
  const b = buildSlide(e, TECH);
  assert.match(b.prompt, /表 1 と表 3 を結ぶ線[^。]*避け/);
  assert.match(b.prompt, /表 1 側の端に鳥の足[^。]*表 3 側の端に鳥の足/);
  const r2 = buildSlide({ ...S.erd, entities: [{ ...S.erd.entities[0], pos: 'r2c2' }, S.erd.entities[1], S.erd.entities[2]] }, TECH);
  assert.match(r2.prompt, /表 1（横幅の 37〜63%、上から 58〜/);
});

test('erd: 不正な入力を例外にする', () => {
  const e = S.erd;
  assert.throws(() => buildSlide({ ...e, entities: [e.entities[0]] }, TECH), /2〜6/);
  assert.throws(() => buildSlide({ ...e, entities: [{ ...e.entities[0], columns: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }, e.entities[1]] }, TECH), /columns/);
  assert.throws(() => buildSlide({ ...e, entities: [{ ...e.entities[0], pos: 'r1c1' }, { ...e.entities[1], pos: 'r1c1' }] }, TECH), /pos/);
  assert.throws(() => buildSlide({ ...e, entities: [{ ...e.entities[0], pos: 'r3c1' }, e.entities[1]] }, TECH), /pos/);
  assert.throws(() => buildSlide({ ...e, entities: [e.entities[0], { ...e.entities[1], name: '入居者' }] }, TECH), /重複/);
  assert.throws(() => buildSlide({ ...e, relations: [{ from: '入居者', to: '契約', card: '1:N' }] }, TECH), /契約/);
  assert.throws(() => buildSlide({ ...e, relations: [{ from: '入居者', to: '申込', card: '1:2' }] }, TECH), /card/);
  assert.throws(() => buildSlide({ ...e, entities: [{ ...e.entities[0], change: 'old' }, e.entities[1]] }, TECH), /change/);
});

// ---- hierarchy ----
test('hierarchy: 根から下へ枝分かれし、親子を線でつなぐ（right は左から右へ）', () => {
  const b = buildSlide(S.hierarchy, TECH);
  assert.match(b.prompt, /箱 1（[^）]*）[^。]*「ライフライン事業」/);
  assert.match(b.prompt, /箱 1 の下辺から[^。]*箱 2・箱 5・箱 8/);
  assert.match(b.prompt, /箱 2 の下辺から[^。]*箱 3・箱 4/);
  assert.ok(b.prompt.includes('矢印の先端は付けない'));
  const r = buildSlide({ ...S.hierarchy, direction: 'right' }, TECH);
  assert.match(r.prompt, /箱 1 の右辺から[^。]*箱 2・箱 5・箱 8/);
  assert.ok(b.review.some((x) => x.includes('「営業」') && x.includes('「不動産会社」')));
});

test('hierarchy: 深さ・個数・向きの不正を例外にする', () => {
  const h = S.hierarchy;
  assert.throws(() => buildSlide({ ...h, children: ['営業'] }, TECH), /2〜6/);
  const deep = [{ label: 'a', children: [{ label: 'b', children: [{ label: 'c', children: ['d'] }] }] }, 'e'];
  assert.throws(() => buildSlide({ ...h, children: deep }, TECH), /3 段/);
  const many = Array.from({ length: 5 }, (_, i) => ({ label: `部${i}`, children: [`課${i}a`, `課${i}b`, `課${i}c`, `課${i}d`] }));
  assert.throws(() => buildSlide({ ...h, children: many }, TECH), /20/);
  assert.throws(() => buildSlide({ ...h, direction: 'up' }, TECH), /direction/);
});

// ---- journey ----
test('journey: 段を左から右へ、行ごとにセルを並べ、強調の段と空のセルを描き分ける', () => {
  const b = buildSlide(S.journey, TECH);
  assert.match(b.prompt, /段 1（横幅の [\d〜]+%）[^。]*「物件を契約」/);
  assert.match(b.prompt, /行 2（上から [\d〜]+%）[^。]*「困りごと」/);
  assert.match(b.prompt, /段 3[^。]*強調/);
  assert.ok(b.prompt.includes('何も描かない'), '空のセル');
  assert.ok(!b.expect.includes(''));
  assert.ok(b.expect.includes('知らない番号'));
  assert.match(b.prompt, /段 3[^。]*リンクの印/);
  assert.ok(!b.prompt.includes('https://'));
  assert.deepEqual(VISUAL.journey.links(S.journey), [{ label: '会社を選ぶ', url: 'https://example.com/compare' }]);
});

test('journey: 不正な入力を例外にする', () => {
  const j = S.journey;
  assert.throws(() => buildSlide({ ...j, stages: ['a', 'b'] }, TECH), /3〜6/);
  assert.throws(() => buildSlide({ ...j, rows: [j.rows[0]] }, TECH), /2〜4/);
  assert.throws(() => buildSlide({ ...j, rows: [j.rows[0], { label: 'x', cells: ['a'] }] }, TECH), /cells/);
  assert.throws(() => buildSlide({ ...j, highlight: 9 }, TECH), /highlight/);
  assert.throws(() => buildSlide({ ...j, urls: ['https://example.com'] }, TECH), /urls/);
  assert.throws(() => buildSlide({ ...j, urls: ['', '', 'ftp://x', ''] }, TECH), /url/);
});

// ---- screen ----
test('screen: 画面の中は文字を描かず、番号の丸で領域を指し、右に番号付きの説明', () => {
  const b = buildSlide(S.screen, TECH);
  assert.match(b.prompt, /ブラウザ/);
  assert.match(b.prompt, /領域 3（横幅の [\d〜]+%、上から [\d〜]+%）[^。]*表/);
  assert.ok(b.prompt.includes('文字は描かない'));
  for (const a of S.screen.areas) assert.ok(!b.expect.includes(a.label), `領域の名前「${a.label}」は描かない`);
  assert.match(b.prompt, /番号の丸 1[^。]*領域 2/);
  assert.match(b.prompt, /説明 1[^。]*「状態で絞り込む」/);
  assert.ok(b.optional.includes('1'));
  assert.ok(b.review.some((r) => r.includes('「絞り込み」')));
  const phone = buildSlide({ ...S.screen, device: 'phone', areas: [...S.screen.areas, { label: '自由', pos: '10,20,30,40', kind: 'button' }] }, TECH);
  assert.match(phone.prompt, /スマートフォン/);
  assert.match(phone.prompt, /領域 4（横幅の [\d〜]+%/);
});

test('screen: 不正な入力を例外にする', () => {
  const sc = S.screen;
  assert.throws(() => buildSlide({ ...sc, device: 'tablet' }, TECH), /device/);
  assert.throws(() => buildSlide({ ...sc, areas: [sc.areas[0]] }, TECH), /2〜8/);
  assert.throws(() => buildSlide({ ...sc, areas: [...sc.areas, { label: 'x', pos: 'top', kind: 'nav' }] }, TECH), /pos/);
  assert.throws(() => buildSlide({ ...sc, areas: [...sc.areas, { label: 'x', pos: '80,80,30,30', kind: 'nav' }] }, TECH), /pos/);
  assert.throws(() => buildSlide({ ...sc, areas: [...sc.areas, { label: 'x', pos: 'footer', kind: 'video' }] }, TECH), /kind/);
  assert.throws(() => buildSlide({ ...sc, areas: [...sc.areas, { label: '一覧', pos: 'footer', kind: 'nav' }] }, TECH), /重複/);
  assert.throws(() => buildSlide({ ...sc, callouts: [{ n: 1, text: 'a', area: '無い' }] }, TECH), /無い/);
  assert.throws(() => buildSlide({ ...sc, callouts: [{ n: 1, text: 'a', area: '一覧' }, { n: 1, text: 'b', area: '一覧' }] }, TECH), /重複/);
});

test('レビュー対応: 配列でない値・文字でないラベル・空の数値・不正な tone を例外にする', () => {
  assert.throws(() => buildSlide({ ...DFD1, stores: {} }, TECH), /配列/);
  assert.throws(() => buildSlide({ ...S.dfd, stores: {} }, TECH), /配列/);
  assert.throws(() => buildSlide({ ...S.gitgraph, notes: 'abc' }, TECH), /配列/);
  assert.throws(() => buildSlide({ ...S.hierarchy, children: [{ label: '営業', children: 'abc' }, '事務'] }, TECH), /配列/);
  assert.throws(() => buildSlide({ ...S.swimlane, nodes: [...S.swimlane.nodes, { id: 'x', label: 'x', lane: '事務', col: 2, type: 'decision', tone: 'zzz' }] }, TECH), /tone/);
  assert.throws(() => buildSlide({ ...S.swimlane, edges: [{ from: 'fax', to: 'call', label: { a: 1 } }] }, TECH), /label/);
  assert.throws(() => buildSlide({ ...S.dfd, flows: [{ from: '0', to: '入居者', label: 3 }] }, TECH), /label/);
  assert.throws(() => buildSlide({ ...S.gitgraph, events: [{ type: 'commit', branch: 'main', label: ['a'] }, ...S.gitgraph.events.slice(1)] }, TECH), /label/);
  assert.throws(() => buildSlide({ ...S.screen, areas: [...S.screen.areas, { label: 'x', pos: ',,50,50', kind: 'nav' }] }, TECH), /pos/);
});

test('レビュー対応: 1 文字のデータストアの id は任意の照合、overview の空の url は印なし', () => {
  const b = buildSlide({ ...DFD1, stores: [{ id: 'D', label: '申込台帳' }], flows: [{ from: '1', to: 'D' }] }, TECH);
  assert.ok(b.optional.includes('D') && !b.expect.includes('D'));
  const groups = [{ label: 'a', steps: ['1', '2', '3', { label: '4', url: '' }] }];
  assert.doesNotMatch(buildSlide({ ...S.overview, groups }, TECH).prompt, /リンクの印/);
  assert.deepEqual(VISUAL.overview.links({ ...S.overview, groups }), []);
});

test('レビュー対応: overview の折り返しは 1 段に 1 個だけの偏った分け方をしない', () => {
  const groups = [{ label: 'a', steps: ['a1'] }, { label: 'b', steps: Array.from({ length: 10 }, (_, i) => `b${i}`) }];
  const b = buildSlide({ ...S.overview, groups }, TECH);
  assert.match(b.prompt, /箱 6 から箱 7 へは/);
});
