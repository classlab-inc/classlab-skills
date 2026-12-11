// 資料全体の点検（lintDeck）と、deck.mjs check の「資料全体」の出力。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintDeck, parseDecisions } from '../lib/lint.mjs';
import { loadTheme } from '../lib/theme.mjs';

const DECK_MJS = resolve(dirname(fileURLToPath(import.meta.url)), '../deck.mjs');
const POP = await loadTheme('pop');
const ANACHRO = await loadTheme('pop', { brand: 'anachro' });

const msg = (s, heading = '見出し') => ({ layout: 'message', heading, ...s });
const deckOf = (slides, extra = {}) => ({ title: '試験', theme: 'pop', slides, ...extra });
const texts = (r) => r.map((x) => x.message);
const has = (r, word) => texts(r).some((m) => m.includes(word));
const filler = (n) => Array.from({ length: n }, (_, i) => msg({}, `中身 ${i + 1}`));

test('略語: 許可の一覧にも用語集にも無い英大文字の語を警告する', () => {
  const r = lintDeck(deckOf([msg({ body: 'WF案件は手で直す' })]), POP);
  const w = r.find((x) => x.message.includes('「WF」'));
  assert.ok(w, texts(r).join('\n'));
  assert.equal(w.level, 'warn');
  assert.match(w.message, /相手が知らないかもしれない略語/);
  assert.match(w.message, /1 枚目/);
});

test('略語: 許可の一覧（config.json の knownAbbreviations）と用語集の語は警告しない', () => {
  assert.ok(POP.knownAbbreviations.includes('API'));
  const slides = [msg({ body: ['AI が API と CSV で PDF を作る', 'KPI と CRM と OCR', 'TL が承認する'] })];
  const r = lintDeck(deckOf(slides, { glossary: [{ term: 'TL', def: 'チームの技術の責任者' }] }), POP);
  assert.equal(r.filter((x) => x.message.includes('略語')).length, 0, texts(r).join('\n'));
});

test('略語: 5 字以上の英大文字や英字ラベルは略語として数えない', () => {
  const r = lintDeck(deckOf([msg({ label: 'WHY', body: 'ANACHRO の説明' })]), POP);
  assert.equal(r.filter((x) => x.message.includes('略語')).length, 0, texts(r).join('\n'));
});

test('略語: 英語の普通の語（config.json の notAbbreviations）と、飾りの英字（lastLabel）は数えない', () => {
  assert.ok(POP.notAbbreviations.includes('STEP'));
  const slides = [{ layout: 'steps', heading: '進め方', lastLabel: 'GOAL', steps: [{ title: 'STEP 1 合っていればOK' }] }];
  const r = lintDeck(deckOf(slides), POP);
  assert.equal(r.filter((x) => x.message.includes('略語')).length, 0, texts(r).join('\n'));
});

test('略語: 同じ語は 1 件にまとめ、出てくる枚を並べる', () => {
  const r = lintDeck(deckOf([msg({ body: 'WF の件' }), msg({}), msg({ body: 'WF をなくす' })]), POP);
  const ws = r.filter((x) => x.message.includes('「WF」'));
  assert.equal(ws.length, 1);
  assert.match(ws[0].message, /1, 3 枚目/);
});

test('用語集: avoid の語が文中にあれば警告し、正しい語（term）の一部としての出現は数えない', () => {
  const glossary = [{ term: 'イレギュラー案件', def: '通常の流れに乗らない案件', avoid: ['WF案件', '案件'] }];
  const r = lintDeck(deckOf([msg({ body: 'WF案件を直す' }), msg({ body: 'イレギュラー案件を直す' })], { glossary }), POP);
  const ws = r.filter((x) => x.message.includes('用語集'));
  assert.equal(ws.length, 2, texts(r).join('\n'));
  assert.ok(ws.every((w) => w.message.includes('1 枚目') && !w.message.includes('2 枚目')), texts(ws).join('\n'));
  assert.ok(ws.some((w) => w.message.includes('「WF案件」') && w.message.includes('「イレギュラー案件」')));
});

test('用語集: term の無い項目は警告し、avoid の語が無ければ何も出さない', () => {
  const r = lintDeck(deckOf([msg({ body: '普通の文' })], { glossary: [{ def: '説明だけ' }, { term: 'TL', avoid: ['リーダー'] }] }), POP);
  assert.ok(has(r, 'glossary の 1 番目に term'), texts(r).join('\n'));
  assert.ok(!has(r, '「リーダー」'));
});

test('表記: brand.json の spellings に当たる表記ゆれを警告する（ANACHRO）', () => {
  assert.ok(ANACHRO.brand.spellings?.ANACHRO?.includes('Anachro'));
  const r = lintDeck(deckOf([msg({ heading: 'Anachro AI重説' }), msg({ heading: 'ANACHRO AI重説' })]), ANACHRO);
  const ws = r.filter((x) => x.message.includes('表記'));
  assert.equal(ws.length, 1, texts(r).join('\n'));
  assert.match(ws[0].message, /「Anachro」.*「ANACHRO」/);
  assert.match(ws[0].message, /1 枚目/);
  assert.doesNotMatch(ws[0].message, /2 枚目/);
});

test('表記: URL の中の表記は数えない', () => {
  const r = lintDeck(deckOf([msg({ body: 'https://anachro.example.com/ を開く' })]), ANACHRO);
  assert.ok(!has(r, '表記'), texts(r).join('\n'));
});

test('言い切り: 「納品済」などを含む文を「事実か確認」で警告する', () => {
  const r = lintDeck(deckOf([msg({ body: 'ステップ1 納品済み' }), msg({ body: '確認済みの行' })]), POP);
  const ws = r.filter((x) => x.message.includes('事実か確認'));
  assert.equal(ws.length, 1, texts(r).join('\n'));
  assert.match(ws[0].message, /「納品済」/);
  assert.match(ws[0].message, /ステップ1 納品済み/);
  for (const word of ['完了済', '確定済', '実装済', '対応済']) assert.ok(has(lintDeck(deckOf([msg({ body: `機能は${word}` })]), POP), '事実か確認'), word);
});

test('構成: 11 枚以上で 2〜3 枚目に全体像の枚が無ければ警告する', () => {
  const slides = [msg({}, '表紙'), ...filler(10)];
  const r = lintDeck(deckOf(slides), POP);
  const w = r.find((x) => x.message.includes('全体像の枚が無い'));
  assert.ok(w, texts(r).join('\n'));
  assert.equal(w.level, 'warn');
  assert.ok(!has(lintDeck(deckOf(slides.slice(0, 10)), POP), '全体像の枚が無い'), '10 枚なら出さない');
});

test('構成: 2〜3 枚目が agenda・overview、または英字ラベルか見出しが全体像なら警告しない', () => {
  const rest = filler(9);
  const variants = [
    { layout: 'agenda', heading: '目次', items: [{ title: 'はじめに' }, { title: 'まとめ' }] },
    { layout: 'overview', heading: '全体の流れ' },
    msg({ label: 'OVERVIEW' }, '6 つの段を通る'),
    msg({}, '研修の全体像'),
  ];
  for (const v of variants) {
    assert.ok(!has(lintDeck(deckOf([msg({}, '表紙'), v, ...rest]), POP), '全体像の枚が無い'), JSON.stringify(v));
    assert.ok(!has(lintDeck(deckOf([msg({}, '表紙'), msg({}), v, ...rest.slice(1)]), POP), '全体像の枚が無い'), `3 枚目: ${JSON.stringify(v)}`);
  }
});

test('構成: 13 枚以上で section が 1 枚も無ければ情報「章扉の検討」を出す', () => {
  const slides = [msg({}, '表紙'), { layout: 'agenda', heading: '目次', items: [{ title: 'a' }] }, ...filler(11)];
  const r = lintDeck(deckOf(slides), POP);
  const i = r.find((x) => x.message.includes('章扉の検討'));
  assert.ok(i, texts(r).join('\n'));
  assert.equal(i.level, 'info');
  const withSection = [...slides.slice(0, 3), { layout: 'section', number: '01', heading: '章' }, ...slides.slice(3)];
  assert.ok(!has(lintDeck(deckOf(withSection), POP), '章扉の検討'));
  assert.ok(!has(lintDeck(deckOf(slides.slice(0, 12)), POP), '章扉の検討'), '12 枚なら出さない');
});

test('custom の要素数: expect が 20 を超えたら警告する', () => {
  const custom = (n) => ({ layout: 'custom', prompt: '図', expect: Array.from({ length: n }, (_, i) => `項目${i + 1}`) });
  const r = lintDeck(deckOf([msg({}), custom(21)]), POP);
  const w = r.find((x) => x.message.includes('型に分けるか 2 枚に'));
  assert.ok(w, texts(r).join('\n'));
  assert.match(w.message, /2 枚目/);
  assert.match(w.message, /21/);
  assert.ok(!has(lintDeck(deckOf([custom(20)]), POP), '型に分けるか 2 枚に'));
});

test('parseDecisions は「- 却下:」の行から語句を取り出す（「」があればその中だけ）', () => {
  const md = [
    '# 決定と却下',
    '- 決定: TL が設計を承認する',
    '- 却下: 「設計をマージして承認」（11-29 ユーザー。承認は PR の上で）',
    '- 却下：ロボットの絵',
    '* 却下: 「納品済」「完了」',
    '  - 却下: ',
    '却下: 行頭に - が無いものは数えない',
  ].join('\n');
  assert.deepEqual(parseDecisions(md), ['設計をマージして承認', 'ロボットの絵', '納品済', '完了']);
});

test('決定事項: decisions.md の却下した語句がスライドにあれば警告する', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-slide-lint-'));
  writeFileSync(join(dir, 'decisions.md'), '- 却下: 「設計をマージして承認」\n- 却下: 「AI が承認する」\n');
  const slides = [msg({ body: ['設計を マージして', '承認する'] }), msg({ body: 'TL が承認する' })];
  const r = lintDeck(deckOf(slides), POP, { deckDir: dir });
  const ws = r.filter((x) => x.message.includes('却下'));
  assert.equal(ws.length, 1, texts(r).join('\n'));
  assert.match(ws[0].message, /「設計をマージして承認」/);
  assert.match(ws[0].message, /1 枚目/);
  assert.ok(!has(lintDeck(deckOf(slides), POP, { deckDir: mkdtempSync(join(tmpdir(), 'ai-slide-lint-')) }), '却下'), 'decisions.md が無ければ何もしない');
});

test('決定事項: decisions.md が読めなくても止めずに警告する', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-slide-lint-'));
  mkdirSync(join(dir, 'decisions.md'));
  const r = lintDeck(deckOf([msg({})]), POP, { deckDir: dir });
  assert.ok(has(r, 'decisions.md を読めません'), texts(r).join('\n'));
});

test('parseDecisions は「」の無い行の末尾の（理由）を語句に含めない', () => {
  assert.deepEqual(parseDecisions('- 却下: 全面刷新（理由: コスト）'), ['全面刷新']);
});

test('構成: deck.defaults の英字ラベルも全体像の印として見る', () => {
  const slides = [msg({}, '表紙'), msg({}), ...filler(9)];
  const r = lintDeck(deckOf(slides, { defaults: { label: 'OVERVIEW' } }), POP);
  assert.ok(!has(r, '全体像の枚が無い'), texts(r).join('\n'));
});

test('指摘の無い資料は空の配列を返す', () => {
  assert.deepEqual(lintDeck(deckOf([msg({ body: '転記をなくす' })]), POP), []);
});

test('deck.mjs check は 1 枚ずつの点検の後に「資料全体」を出す', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-slide-check-'));
  const deck = join(dir, 'deck.json');
  const slides = [msg({}, '表紙'), msg({ body: 'WF案件を直す' }), ...filler(9)];
  writeFileSync(deck, JSON.stringify(deckOf(slides, { brand: 'anachro' })));
  writeFileSync(join(dir, 'decisions.md'), '- 却下: 「WF案件を直す」\n');
  const r = spawnSync(process.execPath, [DECK_MJS, 'check', deck], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const [perSlide, whole] = r.stderr.split('資料全体');
  assert.ok(whole, r.stderr);
  assert.match(perSlide, /^11 /m, '1 枚ずつの点検が先');
  assert.match(whole, /略語「WF」/);
  assert.match(whole, /全体像の枚が無い/);
  assert.match(whole, /却下/);
  assert.match(whole, /警告/);
});

test('deck.mjs check は資料全体の指摘が無ければ「指摘なし」と出す', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-slide-check-'));
  const deck = join(dir, 'deck.json');
  writeFileSync(deck, JSON.stringify(deckOf([msg({ body: '転記をなくす' })])));
  const r = spawnSync(process.execPath, [DECK_MJS, 'check', deck], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /資料全体: 指摘なし/);
});

// 2026-12-09: tech の資料は図が主役。表が 5 枚続き、図が 1 枚だけの資料が配布先で作られた（使う AI によって構成がぶれる）。
// 決まりを説明文だけでなく点検で止める（tech のときだけ）。
const TECH = await loadTheme('tech');
const cover = { layout: 'cover', heading: ['水道宛先マスタ', '修正方針'] };
const table = (h) => ({ layout: 'table', heading: h, columns: ['いま', '直す'], rows: [{ label: '行', cells: ['○', '✕'] }] });
const fig = (layout, h) => ({ layout, heading: h });
const techDeck = (slides, extra = {}) => ({ title: '試験', theme: 'tech', slides, ...extra });
const errorsOf = (r) => r.filter((x) => x.level === 'error');
// 中島さんの資料と同じ並び（表紙・手順・2 つの流れ・表・カード・表 5 枚）
const nakashima = [cover, fig('steps', '手順'), fig('contrast', '止める'), table('問題'), fig('cards', '直す'), table('町名'), table('送信先'), table('書式'), table('補足1'), table('補足2')];

test('tech: 同じ型が 3 枚続いたらエラーにする', () => {
  const r = lintDeck(techDeck([cover, fig('arch', '構成'), table('A'), table('B'), table('C'), fig('flowchart', '流れ'), fig('tree', 'なぜ')]), TECH);
  const e = errorsOf(r).find((x) => x.message.includes('同じ型'));
  assert.ok(e, texts(r).join('\n'));
  assert.match(e.message, /「table」が 3 枚続いている（3〜5 枚目）/);
});

test('tech: 同じ型が 2 枚までならエラーにしない', () => {
  const r = lintDeck(techDeck([cover, fig('arch', '構成'), table('A'), table('B'), fig('flowchart', '流れ'), fig('tree', 'なぜ')]), TECH);
  assert.ok(!errorsOf(r).some((x) => x.message.includes('同じ型')), texts(r).join('\n'));
});

test('tech: 本文の 4 割に図の型が無ければエラーにする（表紙・章扉・締め・目次は本文に数えない）', () => {
  const r = lintDeck(techDeck(nakashima), TECH);
  const e = errorsOf(r).find((x) => x.message.includes('図の型'));
  assert.ok(e, texts(r).join('\n'));
  assert.match(e.message, /本文 9 枚中 1 枚/);
  assert.match(e.message, /4 枚/);
  assert.ok(errorsOf(r).some((x) => x.message.includes('5 枚続いている')), '表の 5 枚連続も出す');
});

test('tech: 図が足りていればエラーにしない', () => {
  const slides = [cover, fig('tree', 'なぜ'), table('一覧'), fig('flowchart', '振り分け'), fig('delta', '変える'), fig('arch', '同期'), table('町名'), { layout: 'closing', heading: ['まとめ'] }];
  assert.deepEqual(errorsOf(lintDeck(techDeck(slides), TECH)), []);
});

test('tech の決まりは tech だけ。pop とパターン集（gallery: true）では止めない', () => {
  assert.deepEqual(errorsOf(lintDeck({ ...techDeck(nakashima), theme: 'pop' }, POP)), []);
  assert.deepEqual(errorsOf(lintDeck(techDeck(nakashima, { gallery: true }), TECH)), []);
});

test('deck.mjs check は tech の決まりを破った資料を失敗で終える', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-slide-check-'));
  const deck = join(dir, 'deck.json');
  writeFileSync(deck, JSON.stringify(techDeck([cover, table('A'), table('B'), table('C')])));
  const r = spawnSync(process.execPath, [DECK_MJS, 'check', deck], { encoding: 'utf8' });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /\[エラー\] 同じ型「table」が 3 枚続いている/);
});

test('deck.mjs jobs は tech の決まりを破った資料の生成に入らない', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-slide-check-'));
  const deck = join(dir, 'deck.json');
  writeFileSync(deck, JSON.stringify(techDeck([cover, table('A'), table('B'), table('C')])));
  const r = spawnSync(process.execPath, [DECK_MJS, 'jobs', deck], { encoding: 'utf8' });
  assert.notEqual(r.status, 0, r.stderr);
  assert.match(r.stderr, /tech の決まり/);
  assert.ok(!existsSync(join(dir, 'build', 'jobs.json')), '依頼を書き出さない');
});

test('tech: 4 枚続けば 1 件で 4 枚と出し、最後の連続も拾う', () => {
  const r = lintDeck(techDeck([cover, fig('arch', '構成'), fig('tree', 'なぜ'), table('A'), table('B'), table('C'), table('D')]), TECH);
  const runs = errorsOf(r).filter((x) => x.message.includes('同じ型'));
  assert.equal(runs.length, 1, texts(r).join('\n'));
  assert.match(runs[0].message, /4 枚続いている（4〜7 枚目）/);
});

test('tech: 章扉を挟めば連続にならず、defaults の layout も数える', () => {
  const split = [cover, table('A'), table('B'), { layout: 'section', number: '01', heading: '章' }, table('C'), fig('arch', '構成'), fig('tree', 'なぜ'), fig('flowchart', '流れ')];
  assert.ok(!errorsOf(lintDeck(techDeck(split), TECH)).some((x) => x.message.includes('同じ型')));
  const viaDefaults = techDeck([{ heading: 'A' }, { heading: 'B' }, { heading: 'C' }], { defaults: { layout: 'table' } });
  assert.ok(errorsOf(lintDeck(viaDefaults, TECH)).some((x) => x.message.includes('「table」が 3 枚')));
});

test('tech: 図の割合は本文 3 枚以上で見る（2 枚は見ない、3 枚は 2 枚の図が要る）', () => {
  const two = [cover, table('A'), fig('cards', 'B')];
  assert.ok(!errorsOf(lintDeck(techDeck(two), TECH)).some((x) => x.message.includes('図の型が本文')));
  const three1 = [cover, table('A'), fig('cards', 'B'), fig('arch', 'C')];
  const e = errorsOf(lintDeck(techDeck(three1), TECH)).find((x) => x.message.includes('図の型が本文'));
  assert.ok(e);
  assert.match(e.message, /本文 3 枚中 1 枚/);
  assert.match(e.message, /図にする候補: 2, 3 枚目/);
  const three2 = [cover, table('A'), fig('tree', 'B'), fig('arch', 'C')];
  assert.ok(!errorsOf(lintDeck(techDeck(three2), TECH)).some((x) => x.message.includes('図の型が本文')));
});

test('tech: 図の型が続いたときは「別の図の型を混ぜる」と言い、表の差し替えのヒントは出さない', () => {
  const r = lintDeck(techDeck([cover, fig('arch', 'A'), fig('arch', 'B'), fig('arch', 'C'), fig('tree', 'なぜ')]), TECH);
  const e = errorsOf(r).find((x) => x.message.includes('同じ型'));
  assert.ok(e, texts(r).join('\n'));
  assert.match(e.message, /別の図の型/);
  assert.doesNotMatch(e.message, /表の比較/);
});

test('tech: 型の無い枚は数えない', () => {
  const r = lintDeck(techDeck([cover, { heading: 'A' }, { heading: 'B' }, { heading: 'C' }]), TECH);
  assert.ok(!texts(r).some((m) => m.includes('undefined')), texts(r).join('\n'));
});

test('tech: gallery: true で点検を外したら、外したことを知らせる', () => {
  const r = lintDeck(techDeck(nakashima, { gallery: true }), TECH);
  assert.deepEqual(errorsOf(r), []);
  assert.ok(r.some((x) => x.level === 'warn' && x.message.includes('gallery')), texts(r).join('\n'));
});

test('deck.mjs jobs は、作った枚がある資料の --only なら警告して進める（途中からの再開を止めない）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-slide-check-'));
  const deck = join(dir, 'deck.json');
  writeFileSync(deck, JSON.stringify(techDeck([cover, table('A'), table('B'), table('C')])));
  mkdirSync(join(dir, 'build'), { recursive: true });
  writeFileSync(join(dir, 'build', 'state.json'), JSON.stringify({ slides: { 1: { hash: 'x' } }, totalCost: 0 }));
  const r = spawnSync(process.execPath, [DECK_MJS, 'jobs', deck, '--only', '2'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /\[警告\] 同じ型「table」/);
  assert.match(r.stderr, /止めずに進める/);
  assert.ok(existsSync(join(dir, 'build', 'jobs.json')), '依頼を書き出す');
});
