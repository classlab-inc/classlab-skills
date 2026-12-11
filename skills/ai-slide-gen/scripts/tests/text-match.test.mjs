import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, bestSubstring, matchSlide, placeholderReplaced } from '../lib/text-match.mjs';

test('normalize は空白と箇条書きの記号を消す', () => {
  assert.equal(normalize('■ FAX と電話での受発注'), 'FAXと電話での受発注');
});

test('normalize は見分けにくい字（ロ／口、ー／一、〇／○）を同じ字にそろえる', () => {
  assert.equal(normalize('アナログ'), normalize('アナ口グ'));
  assert.equal(normalize('データ'), normalize('デ一タ'));
  assert.equal(normalize('株式会社〇〇'), normalize('株式会社○○'));
});

test('normalize は全角英数字を半角にする', () => {
  assert.equal(normalize('ＡＩが２４時間'), normalize('AIが24時間'));
  assert.ok(normalize('ＡＩが２４時間').includes('24'));
});

test('bestSubstring は完全一致で 1 を返す', () => {
  const r = bestSubstring('転記を自動化', 'ANACHROでできること転記を自動化複数の');
  assert.equal(r.score, 1);
  assert.equal(r.match, '転記を自動化');
});

test('bestSubstring は 1 字違いで (n-1)/n を返す', () => {
  const r = bestSubstring('転記を自動化', '転記を自働化');
  assert.ok(Math.abs(r.score - 5 / 6) < 1e-9);
});

test('matchSlide は記号や空白の違いを許して ok にする', () => {
  const r = matchSlide(
    ['不動産会社の業務は、', 'まだアナログです。', 'FAX と電話での受発注'],
    [{ text: '不動産会社の業務は、', conf: 1 }, { text: 'まだアナログです。', conf: 1 }, { text: '■ FAXと電話での受発注', conf: 1 }],
  );
  assert.equal(r.status, 'ok');
  assert.equal(r.extras.length, 0);
});

test('matchSlide は 1 行が 2 行に折れて読まれても ok にする', () => {
  const r = matchSlide(
    ['定型の入力や転記は ANACHRO が自動で処理。'],
    [{ text: '定型の入力や転記は', conf: 1 }, { text: 'ANACHRO が自動で処理。', conf: 1 }],
  );
  assert.equal(r.status, 'ok');
});

test('matchSlide は 1 字違いを warn、大きく違えば fail にする', () => {
  const warn = matchSlide(['複数システムへの手入力・転記'], [{ text: '複数システムへの手入力・転紀', conf: 1 }]);
  assert.equal(warn.status, 'warn');
  const fail = matchSlide(['複数システムへの手入力・転記'], [{ text: '複数の画面', conf: 1 }]);
  assert.equal(fail.status, 'fail');
});

test('matchSlide は指定に無い文字を extras に入れ、warn にする', () => {
  const r = matchSlide(['転記を自動化'], [{ text: '転記を自動化', conf: 1 }, { text: 'OFFICE SALE', conf: 1 }]);
  assert.deepEqual(r.extras, ['OFFICE SALE']);
  assert.equal(r.status, 'warn');
});

test('matchSlide は信頼度の低い読み取りや記号だけの行を extras にしない', () => {
  const r = matchSlide(['転記を自動化'], [{ text: '転記を自動化', conf: 1 }, { text: 'ｴｴｴ', conf: 0.3 }, { text: '“', conf: 1 }]);
  assert.equal(r.extras.length, 0);
  assert.equal(r.status, 'ok');
});

test('matchSlide は同じ行を 2 回指定して 1 回しか描かれていなければ warn にする', () => {
  const r = matchSlide(['月 〇〇件まで', 'ライト', '月 〇〇件まで'], [{ text: 'ライト', conf: 1 }, { text: '月 〇〇件まで', conf: 1 }]);
  assert.equal(r.status, 'warn');
  assert.ok(r.lines.some((l) => l.status === 'warn' && l.note.includes('1 回')));
  const ok = matchSlide(['月 〇〇件まで', '月 〇〇件まで'], [{ text: '月 〇〇件まで', conf: 1 }, { text: '月 〇〇件まで', conf: 1 }]);
  assert.equal(ok.status, 'ok');
});

test('matchSlide は任意の文字（optional）を照合の必須にせず、余計な文字にも数えない', () => {
  const r = matchSlide(['課題'], [{ text: '課題', conf: 1 }, { text: 'PROBLEM', conf: 1 }], ['PROBLEM']);
  assert.equal(r.status, 'ok');
  const missing = matchSlide(['課題'], [{ text: '課題', conf: 1 }], ['PROBLEM']);
  assert.equal(missing.status, 'ok');
});

test('combineMatches は行ごとに最も良い読み取りを採り、読み誤りから出た余計な文字は捨てる', async () => {
  const { combineMatches } = await import('../lib/text-match.mjs');
  const exp = ['物件管理', '会計'];
  const a = matchSlide(exp, [{ text: '牣件管理', conf: 1 }, { text: '会計', conf: 1 }, { text: 'NOISE', conf: 1 }]);
  const b = matchSlide(exp, [{ text: '物件管理', conf: 1 }, { text: '会言', conf: 1 }]);
  const c = matchSlide(exp, [{ text: '物件管理', conf: 1 }, { text: '会計', conf: 1 }]);
  assert.equal(a.status, 'fail'); // 4 字中 1 字違い = 0.75
  const m = combineMatches([a, b, c]);
  assert.equal(m.status, 'ok');
  assert.equal(m.score, 1);
  assert.deepEqual(m.extras, []);
});

test('combineMatches はどの読み取りでも違う行を残す', async () => {
  const { combineMatches } = await import('../lib/text-match.mjs');
  const exp = ['転記を自動化'];
  const a = matchSlide(exp, [{ text: '転記を自働化', conf: 1 }]);
  const b = matchSlide(exp, [{ text: '転記を自働化', conf: 1 }]);
  assert.equal(combineMatches([a, b]).status, 'fail'); // 6 字中 1 字違い = 0.83
});

test('combineMatches はどの読み取りにも出る余計な文字を残す', async () => {
  const { combineMatches } = await import('../lib/text-match.mjs');
  const a = matchSlide(['会計'], [{ text: '会計', conf: 1 }, { text: 'OFFICE SALE', conf: 1 }]);
  const b = matchSlide(['会計'], [{ text: '会計', conf: 1 }, { text: 'OFFICE SALE', conf: 1 }]);
  assert.deepEqual(combineMatches([a, b]).extras, ['OFFICE SALE']);
});

test('placeholderReplaced は伏せ字が数字に置き換わった行を見つける', async () => {
  const { placeholderReplaced } = await import('../lib/text-match.mjs');
  const r = matchSlide(['入力時間 〇〇%削減', '会計'], [{ text: '入力時間80%削減', conf: 1 }, { text: '会計', conf: 1 }]);
  assert.deepEqual(placeholderReplaced(r), ['入力時間 〇〇%削減']);
});

test('レビュー対応: 「/」は同じ字にしない（1/2 と 112 を区別する）。1・I・l はそろえる', () => {
  assert.notEqual(normalize('1/2'), normalize('112'));
  assert.equal(normalize('STEP 1'), normalize('STEP I'));
});

test('レビュー対応: 余計な文字は過半数の読み取りに出れば残す', async () => {
  const { combineMatches } = await import('../lib/text-match.mjs');
  const withX = matchSlide(['会計'], [{ text: '会計', conf: 1 }, { text: 'OFFICE SALE', conf: 1 }]);
  const without = matchSlide(['会計'], [{ text: '会計', conf: 1 }]);
  assert.deepEqual(combineMatches([withX, withX, without]).extras, ['OFFICE SALE']);
  assert.deepEqual(combineMatches([withX, without, without]).extras, []);
});

test('レビュー対応: 伏せ字が漢数字に置き換わっても検出し、元からある漢数字では誤検出しない', async () => {
  const { placeholderReplaced } = await import('../lib/text-match.mjs');
  const r = matchSlide(['〇〇件'], [{ text: '十件', conf: 1 }]);
  assert.deepEqual(placeholderReplaced(r), ['〇〇件']);
  const ok = matchSlide(['一度に〇〇件'], [{ text: '一度に件', conf: 1 }]);
  assert.deepEqual(placeholderReplaced(ok), []);
});

test('1 字だけの行が読めなくても、不一致ではなく要確認にする', () => {
  const r = matchSlide(['導入までの流れ', '4'], [{ text: '導入までの流れ', conf: 1 }, { text: '不', conf: 0.3 }]);
  assert.equal(r.lines[1].status, 'warn');
  assert.equal(r.status, 'warn');
});

test('同じ行を何度も指定して足りないときの注記は、伏せ字の捏造として数えない', () => {
  const r = matchSlide(['売上〇〇件', '売上〇〇件', '売上〇〇件'], [{ text: '売上〇〇件', conf: 1 }]);
  assert.ok(r.lines.some((l) => l.note), '足りない回数の注記が付く');
  assert.deepEqual(placeholderReplaced(r), []);
});
