import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSlide, LAYOUT_NAMES } from '../lib/layouts.mjs';
import { lintSlide } from '../lib/lint.mjs';
import { loadTheme } from '../lib/theme.mjs';
import { ENGINEERING_SAMPLES } from './fixtures/engineering-samples.mjs';
import { CAPTURE_SAMPLES } from './fixtures/capture-samples.mjs';
import { VISUAL_SAMPLES } from './fixtures/visual-samples.mjs';

// テストでは本物のテーマ（色・言い回し・上書きした型・上限）を使い、背景・予約領域・共通スタイル文だけ目印の文字に置き換える
const STUB = {
  style: '共通スタイル文',
  referenceInstruction: '参照画像の指示',
  backgrounds: { light: '明るい背景', dark: '暗い背景', plain: '無地の背景', yellow: '黄色の背景' },
  zones: { footer: { text: '右下の隅は空ける' }, cover: { text: '表紙のロゴの場所は空ける' }, closing: { text: '中央の上部は空ける' } },
};
const BRAND = { ...(await loadTheme('sunrise')), ...STUB };
const POP = { ...(await loadTheme('pop')), ...STUB };
const TECH = { ...(await loadTheme('tech')), ...STUB };

export const SAMPLES = {
  cover: { layout: 'cover', lead: '働く時間を、もっと価値あるものへ。', emphasis: '価値ある', heading: 'アナログ業務の自動化のご提案', meta: ['株式会社〇〇 御中'] },
  agenda: { layout: 'agenda', items: [{ title: '課題', en: 'PROBLEM' }, '解決'] },
  section: { layout: 'section', number: '01', heading: '課題', sub: 'いま起きていること', en: 'PROBLEM' },
  problem: { layout: 'problem', heading: 'まだアナログです。', issues: [{ icon: 'FAX', title: 'FAX の手入力', desc: ['毎日届く申込書'] }] },
  message: { layout: 'message', heading: '時間を使う。', body: ['定型の入力は自動で処理。'] },
  cards: { layout: 'cards', heading: 'できること', cards: [{ icon: 'FAX', title: 'データ化', desc: ['書類を読み取り、', '自動で登録'] }] },
  closing: { layout: 'closing', heading: '新しい働き方へ。', contact: ['お問い合わせ: 〇〇'] },
  custom: { layout: 'custom', prompt: '自由なプロンプト「見出し」', expect: ['見出し'] },
  hub: { layout: 'hub', heading: 'ひとつに。', inputs: ['FAX', { label: '電話', icon: '受話器' }], center: { title: 'ANACHRO', sub: '読み取り' }, outputs: ['基幹システム'] },
  flow: { layout: 'flow', heading: '3 工程を自動に。', steps: ['受付', '読み取り', '確認', '連絡'], highlight: { from: 2, to: 3, label: 'ANACHROが自動化' }, caption: '人は受付と連絡だけ。' },
  chart: { layout: 'chart', heading: '7割削減。', title: '月あたりの入力時間', bars: [{ label: '導入前', value: 120, display: '120時間' }, { label: '導入後', value: 36, display: '36時間', highlight: true }], kpi: { title: '削減できる時間', value: '84時間', note: '1か月あたり' }, note: '※試算例' },
  numbers: { layout: 'numbers', heading: '数字で見る効果。', kpis: [{ title: '入力ミス', value: '0件' }, { title: '削減時間', value: '84時間', tone: 'accent' }] },
  table: { layout: 'table', heading: 'OCRとも違う。', columns: ['手作業', 'ANACHRO'], rows: [{ label: 'FAXの読み取り', cells: ['✕', '○'] }, { label: '対応日数', cells: ['3日', '即日'] }], highlight: 'ANACHRO' },
  compare: { layout: 'compare', heading: '働き方が変わる。', before: { items: ['紙で受付'] }, after: { items: ['自動で登録'] } },
  steps: { layout: 'steps', heading: '導入の流れ', steps: [{ title: 'ヒアリング', desc: ['業務を伺う'] }, { title: '試験導入' }, { title: '本格導入' }], lastLabel: 'START' },
  timeline: { layout: 'timeline', heading: '3か月で本格導入。', periods: ['1か月目', '2か月目', '3か月目'], tasks: [{ title: '設計', start: 1, end: 1 }, { title: '試験導入', start: 2, end: 3 }] },
  case: { layout: 'case', heading: '転記がなくなった。', company: '管理会社 A 社', quote: ['毎日 2 時間かけていました。'], results: ['入力時間 〇〇%削減'] },
  pricing: { layout: 'pricing', heading: '料金', plans: [{ name: 'ライト', price: '〇〇円', unit: '／月', features: ['書類のデータ化'], highlight: true }] },
  statement: { layout: 'statement', heading: ['入力は、もう', '人の仕事じゃない。'], mark: '人の仕事じゃない', sub: 'ANACHROが変える、これからの働き方' },
  matrix: { layout: 'matrix', heading: '自動化の範囲と手軽さで比べる。', xAxis: { low: '導入が大変', high: '導入が手軽' }, yAxis: { low: '一部だけ', high: '業務全体' }, items: [{ label: 'ANACHRO', quadrant: 'tr', highlight: true }, { label: '一般的なOCR', quadrant: 'br' }] },
  cycle: { layout: 'cycle', heading: '使うほど、賢くなる。', steps: ['読み取り', '確認', '学習'], center: 'ANACHRO' },
  pyramid: { layout: 'pyramid', heading: '3つの層で支える。', levels: [{ label: '提案', desc: '人が担う' }, { label: '判断', desc: 'AIが補助' }, { label: '入力', desc: '自動化' }] },
  funnel: { layout: 'funnel', heading: '取りこぼしを減らす。', stages: [{ label: '問い合わせ', value: '〇〇件' }, { label: '内見', value: '〇〇件' }, { label: '契約', value: '〇〇件' }] },
  venn: { layout: 'venn', heading: '3つが重なる場所。', circles: ['現場の業務', 'AIの技術', '不動産の知識'], center: 'ANACHRO' },
  quote: { layout: 'quote', quote: ['入力に追われる毎日が、', '提案を考える時間に変わった。'], person: '賃貸管理会社 〇〇社 業務部' },
  faq: { layout: 'faq', heading: 'よくあるご質問', items: [{ q: '今のシステムのままで使えますか？', a: 'はい。今のシステムに合わせて連携します。' }] },
  team: { layout: 'team', heading: '専任チームが伴走します。', top: { title: 'ANACHRO 導入チーム', desc: '窓口は 1 つ' }, members: [{ title: '業務設計', desc: '業務を整理' }, { title: '開発', desc: '連携を構築' }] },
  checklist: { layout: 'checklist', heading: 'こんな業務はありませんか？', items: ['FAXを見て手で入力している', '同じ内容を何度も入力している'] },
  roadmap: { layout: 'roadmap', heading: '業務全体の自動化へ。', phases: [{ label: '書類', items: ['FAX'] }, { label: '転記', items: ['連携'] }, { label: '対応', items: ['電話'] }], current: 1 },
  bento: { layout: 'bento', heading: 'ひとつで、ここまで。', tiles: [{ title: '書類の読み取り', desc: '手書きにも対応' }, { title: '転記の自動化' }, { title: '電話の一次対応' }] },
  gallery: { layout: 'gallery', heading: 'こんな場面で使われています。', items: [{ title: '入居申込の受付' }, { title: '管理物件の登録' }] },
  twocol: { layout: 'twocol', heading: 'ANACHROについて', body: ['不動産業界のアナログ業務を、', 'AIで自動化するサービスです。'], facts: [{ label: '対象', value: '不動産会社' }] },
  ...ENGINEERING_SAMPLES,
  ...CAPTURE_SAMPLES,
  ...VISUAL_SAMPLES,
};

test('全ての型にサンプルがある', () => {
  assert.deepEqual([...LAYOUT_NAMES].sort(), Object.keys(SAMPLES).sort());
});

for (const [name, slide] of Object.entries(SAMPLES)) {
  test(`${name}: 指定した文字が全て「」付きでプロンプトに入り、背景と共通スタイル文が付く`, () => {
    const built = buildSlide(slide, BRAND, { index: 2, total: 12 });
    assert.ok(built.expect.length > 0);
    for (const line of [...built.expect, ...built.optional]) assert.ok(built.prompt.includes(`「${line}」`), `「${line}」がない`);
    assert.ok(built.prompt.includes('共通スタイル文'));
    assert.ok(['暗い背景', '明るい背景', '無地の背景'].some((x) => built.prompt.includes(x)), '背景の指示がない');
    assert.equal(lintSlide(slide, BRAND).length, 0, `点検の指摘: ${lintSlide(slide, BRAND).join(' / ')}`);
  });
}

test('既定の英字ラベルが付き、label で変更・空文字で削除できる', () => {
  assert.deepEqual(buildSlide(SAMPLES.hub, BRAND).expect.slice(0, 1), ['SYSTEM']);
  assert.equal(buildSlide({ ...SAMPLES.hub, label: 'ARCHITECTURE' }, BRAND).expect[0], 'ARCHITECTURE');
  assert.ok(!buildSlide({ ...SAMPLES.hub, label: '' }, BRAND).expect.includes('SYSTEM'));
});

test('表紙は明るい無地に朝日の構図で、左上の予約領域を使い、SALES DECK のラベルを付ける', () => {
  const b = buildSlide(SAMPLES.cover, BRAND);
  assert.equal(b.theme, 'light');
  assert.equal(b.zone, 'cover');
  assert.ok(b.prompt.includes('表紙のロゴの場所は空ける'));
  assert.ok(b.prompt.includes('昇る朝日'));
  assert.ok(b.prompt.includes('無地の背景'));
  assert.ok(!b.prompt.includes('明るい背景'), 'にじみの背景を付けない');
  assert.ok(b.prompt.includes('「価値ある」の文字の上にだけ'));
  assert.ok(b.expect.includes('SALES DECK'));
  assert.ok(!buildSlide({ ...SAMPLES.cover, tag: '' }, BRAND).expect.includes('SALES DECK'));
  assert.throws(() => buildSlide({ ...SAMPLES.cover, emphasis: '無い語' }, BRAND), /emphasis/);
});

test('締めも明るい無地に朝日の構図', () => {
  const b = buildSlide(SAMPLES.closing, BRAND);
  assert.equal(b.theme, 'light');
  assert.ok(b.prompt.includes('昇る朝日') && b.prompt.includes('無地の背景'));
});

test('本文の型は右下の予約領域を使う', () => {
  const b = buildSlide(SAMPLES.cards, BRAND);
  assert.equal(b.zone, 'footer');
  assert.ok(b.prompt.includes('右下の隅は空ける'));
});

test('章扉の大きな英字は任意の文字で、照合の必須にしない', () => {
  const b = buildSlide(SAMPLES.section, BRAND);
  assert.ok(b.optional.includes('PROBLEM'));
  assert.ok(!b.expect.includes('PROBLEM'));
});

test('棒グラフは値から高さの比率を計算してプロンプトと確認事項に書く', () => {
  const b = buildSlide(SAMPLES.chart, BRAND);
  assert.ok(b.prompt.includes('ちょうど 100'));
  assert.ok(b.prompt.includes('ちょうど 30'));
  assert.ok(b.review[0].includes('導入後 30'));
  assert.throws(() => buildSlide({ ...SAMPLES.chart, bars: [{ label: 'x', value: 'abc' }] }, BRAND), /value/);
});

test('比較表は記号を照合の対象から外し、文字のセルは照合する。セル数の食い違いは例外', () => {
  const b = buildSlide(SAMPLES.table, BRAND);
  assert.ok(!b.expect.includes('✕') && !b.expect.includes('○'));
  assert.ok(b.expect.includes('3日') && b.expect.includes('即日'));
  assert.ok(b.review.some((r) => r.includes('FAXの読み取り: 手作業=✕ / ANACHRO=○')));
  assert.throws(() => buildSlide({ ...SAMPLES.table, rows: [{ label: 'x', cells: ['○'] }] }, BRAND), /セルの数/);
  assert.throws(() => buildSlide({ ...SAMPLES.table, highlight: '無い列' }, BRAND), /highlight/);
});

test('流れ図と日程表は範囲の誤りを例外にする', () => {
  assert.throws(() => buildSlide({ ...SAMPLES.flow, highlight: { from: 3, to: 9 } }, BRAND), /highlight/);
  assert.throws(() => buildSlide({ ...SAMPLES.timeline, tasks: [{ title: 'x', start: 2, end: 5 }] }, BRAND), /期間/);
});

test('段階は最後のラベルを lastLabel にし、色を濃くしていく', () => {
  const b = buildSlide(SAMPLES.steps, BRAND);
  assert.ok(b.expect.includes('STEP 1') && b.expect.includes('START'));
  assert.ok(!b.expect.includes('STEP 3'));
});

test('写真を使う型でも参照画像は既定で使わず、reference で有効にできる', () => {
  assert.equal(buildSlide(SAMPLES.message, BRAND).reference, false);
  const r = buildSlide({ ...SAMPLES.message, reference: true }, BRAND);
  assert.ok(r.reference && r.prompt.includes('参照画像の指示'));
});

test('visual と extra でプロンプトを上書き・追記できる', () => {
  const b = buildSlide({ ...SAMPLES.message, visual: '倉庫の写真', extra: '人物は 1 人だけ' }, BRAND);
  assert.ok(b.prompt.includes('倉庫の写真') && b.prompt.includes('人物は 1 人だけ'));
});

test('必須の項目が無ければ・tone が不正なら例外を出す。古い書き方の theme: dark も受け付ける', () => {
  assert.throws(() => buildSlide({ layout: 'cards', heading: 'x' }, BRAND), /cards.*cards/);
  assert.throws(() => buildSlide({ layout: 'nope' }, BRAND), /nope/);
  assert.throws(() => buildSlide({ layout: 'custom', prompt: 'p' }, BRAND), /expect/);
  assert.throws(() => buildSlide({ ...SAMPLES.message, tone: 'blue' }, BRAND), /tone/);
  assert.equal(buildSlide({ ...SAMPLES.message, theme: 'dark' }, BRAND).tone, 'dark');
});

test('lint は見出し・ラベルの長さ、禁止表現、図の要素数、マーカーの語句を指摘する', () => {
  const w = lintSlide({ layout: 'message', label: 'A VERY LONG LABEL TEXT', heading: ['一行目がとても長い見出しの文字列ですよ本当に', '二行目', '三行目'], body: ['業界初の仕組みで必ず減らす'], mark: '無い語句' }, BRAND);
  for (const key of ['ラベル', '見出しが 3 行', '字（上限 18', '業界初', '必ず', 'マーカー']) assert.ok(w.some((s) => s.includes(key)), `「${key}」の指摘がない: ${w.join(' / ')}`);
  const h = lintSlide({ ...SAMPLES.hub, inputs: ['a', 'b', 'c', 'd', 'e', 'f'] }, BRAND);
  assert.ok(h.some((s) => s.includes('入口')));
  const f = lintSlide({ ...SAMPLES.flow, steps: ['1', '2', '3', '4', '5', '6', '7'] }, BRAND);
  assert.ok(f.some((s) => s.includes('工程')));
});

test('数字のカードは数字の部分を必ず照合し、単位を含めた全体は任意にする', () => {
  const n = buildSlide(SAMPLES.numbers, BRAND);
  assert.ok(n.expect.includes('84') && n.expect.includes('0'));
  assert.ok(n.optional.includes('84時間') && !n.expect.includes('84時間'));
  const c = buildSlide(SAMPLES.chart, BRAND);
  assert.ok(c.expect.includes('84') && c.optional.includes('84時間'));
});

test('伏せ字「〇」を含むスライドにだけ、数字に置き換えない指示を付ける', () => {
  assert.ok(buildSlide(SAMPLES.case, BRAND).prompt.includes('伏せ字'));
  assert.ok(!buildSlide(SAMPLES.hub, BRAND).prompt.includes('伏せ字'));
});

test('レビュー対応: 入力の欠けや不正な値を例外にする', () => {
  assert.throws(() => buildSlide({ ...SAMPLES.table, rows: [{ label: 'x', cells: [null, '○'] }] }, BRAND), /セル/);
  assert.throws(() => buildSlide({ ...SAMPLES.numbers, kpis: [{ title: 'x' }] }, BRAND), /value/);
  assert.throws(() => buildSlide({ ...SAMPLES.numbers, kpis: [{ value: '1件' }] }, BRAND), /title/);
  assert.throws(() => buildSlide({ ...SAMPLES.chart, kpi: { title: '削減' } }, BRAND), /value/);
  assert.throws(() => buildSlide({ ...SAMPLES.chart, bars: [{ value: 3 }] }, BRAND), /label/);
  assert.throws(() => buildSlide({ ...SAMPLES.flow, highlight: { label: 'z' } }, BRAND), /highlight/);
  assert.throws(() => buildSlide({ ...SAMPLES.flow, highlight: { from: 1.5, to: 2 } }, BRAND), /highlight/);
  assert.throws(() => buildSlide({ ...SAMPLES.timeline, tasks: [{ title: 'x', start: 1.5, end: 2 }] }, BRAND), /期間/);
});

test('レビュー対応: 1 文字の記号（◎ ▲ など）は照合の対象にせず、段階は文字列でも書ける', () => {
  const t = buildSlide({ ...SAMPLES.table, rows: [{ label: '対応', cells: ['◎', '▲'] }] }, BRAND);
  assert.ok(!t.expect.includes('◎') && !t.expect.includes('▲'));
  const s = buildSlide({ ...SAMPLES.steps, steps: ['ヒアリング', '設計'] }, BRAND);
  assert.ok(s.expect.includes('ヒアリング') && s.expect.includes('設計'));
});

test('レビュー対応: 比較の既定ラベルは文字認識が読める BEFORE & AFTER', () => {
  assert.equal(buildSlide(SAMPLES.compare, BRAND).expect[0], 'BEFORE & AFTER');
});

test('レビュー対応: 数字のカードの値と流れ図の範囲ラベルも禁止表現の点検にかける', () => {
  assert.ok(lintSlide({ ...SAMPLES.numbers, kpis: [{ title: '価格', value: 'No.1' }] }, BRAND).some((w) => w.includes('No.1')));
  assert.ok(lintSlide({ ...SAMPLES.flow, highlight: { from: 2, to: 3, label: '業界初の自動化' } }, BRAND).some((w) => w.includes('業界初')));
});

test('バリエーション: 写真を左、カードを 2×2・縦並び、段階を横並び、数字を 1 つ大きく', () => {
  assert.ok(buildSlide({ ...SAMPLES.message, side: 'left' }, BRAND).prompt.includes('左 50% に、角丸の枠'));
  const four = Array.from({ length: 4 }, (_, i) => ({ title: `特長${i + 1}`, desc: ['説明'] }));
  assert.ok(buildSlide({ ...SAMPLES.cards, cards: four, variant: 'grid' }, BRAND).prompt.includes('2 列×2 段'));
  assert.throws(() => buildSlide({ ...SAMPLES.cards, variant: 'grid' }, BRAND), /4 枚/);
  assert.ok(buildSlide({ ...SAMPLES.cards, variant: 'list' }, BRAND).prompt.includes('縦に並べる'));
  assert.ok(buildSlide({ ...SAMPLES.steps, variant: 'horizontal' }, BRAND).prompt.includes('横一列'));
  assert.ok(buildSlide({ ...SAMPLES.numbers, variant: 'hero' }, BRAND).prompt.includes('いちばん大きく'));
  for (const bad of [{ ...SAMPLES.message, side: 'top' }, { ...SAMPLES.cards, variant: 'x' }, { ...SAMPLES.steps, variant: 'x' }, { ...SAMPLES.numbers, variant: 'x' }]) {
    assert.throws(() => buildSlide(bad, BRAND), /side|variant/);
  }
});

test('新しい型: 不正な値を例外にし、目で確かめることを付ける', () => {
  assert.throws(() => buildSlide({ ...SAMPLES.matrix, items: [{ label: 'x', quadrant: 'center' }] }, BRAND), /quadrant/);
  assert.throws(() => buildSlide({ ...SAMPLES.venn, circles: ['a'] }, BRAND), /2〜3/);
  assert.throws(() => buildSlide({ ...SAMPLES.roadmap, current: 9 }, BRAND), /current/);
  assert.throws(() => buildSlide({ ...SAMPLES.bento, tiles: [{ title: 'a' }] }, BRAND), /3〜5/);
  assert.throws(() => buildSlide({ ...SAMPLES.faq, items: [{ q: 'x' }] }, BRAND), /a/);
  for (const k of ['matrix', 'cycle', 'pyramid', 'funnel', 'team', 'roadmap']) assert.ok(buildSlide(SAMPLES[k], BRAND).review.length > 0, k);
  assert.ok(buildSlide(SAMPLES.team, BRAND).expect.includes('ANACHRO 導入チーム'));
  assert.ok(!buildSlide(SAMPLES.team, BRAND).expect.some((x) => x.includes('object')));
});

test('テーマの切り離し: pop で全部の型を組み立てても sunrise 固有の色名・英字ラベル・undefined が残らない', () => {
  const SUNRISE_WORDS = ['アンバー', 'オレンジ', 'ブルー', '濃紺', '写実的な写真', 'undefined', 'null', '[object'];
  for (const [name, slide] of Object.entries(SAMPLES)) {
    const b = buildSlide(slide, POP, { product: '住所照合サービス' });
    for (const w of SUNRISE_WORDS) assert.ok(!b.prompt.includes(w), `${name} に「${w}」が残っている`);
    for (const line of [...b.expect, ...b.optional]) assert.ok(b.prompt.includes(`「${line}」`), `${name}: 「${line}」がない`);
  }
  assert.ok(!buildSlide(SAMPLES.hub, POP).expect.includes('SYSTEM'), 'pop は英字ラベルを使わない');
  assert.ok(buildSlide(SAMPLES.hub, POP).prompt.includes('黄色（#FBD44D）の太い下線'), 'pop の見出しの飾り');
});

test('テーマの切り離し: tech で全部の型を組み立てても pop・sunrise 固有の色名・undefined が残らない', () => {
  const WORDS = ['黄色', 'アンバー', 'オレンジ', 'ブルー', '朝日', '集中線', 'undefined', 'null', '[object'];
  for (const [name, slide] of Object.entries(SAMPLES)) {
    const b = buildSlide(slide, TECH, { product: 'ジョブ制御' });
    for (const w of WORDS) assert.ok(!b.prompt.includes(w), `${name} に「${w}」が残っている`);
    for (const line of [...b.expect, ...b.optional]) assert.ok(b.prompt.includes(`「${line}」`), `${name}: 「${line}」がない`);
  }
});

test('テーマの上書き: pop の表紙・章扉・締めは全面黄色、sunrise の表紙は朝日', () => {
  for (const k of ['cover', 'section', 'closing']) assert.ok(buildSlide(SAMPLES[k], POP).prompt.includes('黄色の背景'), k);
  assert.ok(buildSlide(SAMPLES.cover, BRAND).prompt.includes('昇る朝日'));
  assert.ok(!buildSlide(SAMPLES.cover, POP).prompt.includes('昇る朝日'));
});

test('共通の項目: banner は下部に帯を描き、照合する。product は既定の文言に入る', () => {
  const b = buildSlide({ ...SAMPLES.hub, banner: '検索はAIに任せて、確認に集中' }, POP);
  assert.ok(b.expect.includes('検索はAIに任せて、確認に集中'));
  assert.ok(b.prompt.includes('黄色（#FBD44D）の角丸の横長の帯'));
  assert.ok(buildSlide(SAMPLES.compare, POP, { product: '住所照合サービス' }).expect.includes('住所照合サービス 導入後'));
  assert.ok(buildSlide(SAMPLES.compare, BRAND).expect.includes('ANACHRO 導入後'));
});

test('禁止表現の点検は、打ち消しの但し書きや課金方式の名前を除く', () => {
  assert.deepEqual(lintSlide({ layout: 'statement', heading: '精度は100%ではありません。' }, BRAND), []);
  assert.deepEqual(lintSlide({ layout: 'statement', heading: '完全従量課金です。' }, BRAND), []);
  assert.ok(lintSlide({ layout: 'statement', heading: '精度100%を保証。' }, BRAND).some((w) => w.includes('100%')));
});
