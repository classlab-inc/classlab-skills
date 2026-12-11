import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAspect, editPrompt, editSourceChanged, externalPrompt, historyAfter, mergeJobs, nextStep, parseIngestPairs, pendingJobs, pickCandidate } from '../lib/external.mjs';
import { better } from '../lib/qa.mjs';

const TARGET = { w: 1920, h: 1080 };
const cand = (raw, status, score = 1, extras = 0) => ({ raw, qa: { status, score, extras } });

test('checkAspect は Codex の 16:9（1672×941）を受け入れる', () => {
  const r = checkAspect({ w: 1672, h: 941 }, TARGET);
  assert.equal(r.ok, true);
  assert.ok(r.diff < 0.001);
});

test('checkAspect は正方形や 3:2 の画像を受け入れない', () => {
  assert.equal(checkAspect({ w: 1254, h: 1254 }, TARGET).ok, false);
  assert.equal(checkAspect({ w: 1536, h: 1024 }, TARGET).ok, false);
});

test('externalPrompt は先頭に横長 16:9 の指示を付け、元のプロンプトを変えずに続ける', () => {
  const p = externalPrompt('16:9 の営業資料のスライドを 1 枚');
  assert.match(p.split('\n')[0], /16:9/);
  assert.ok(p.endsWith('16:9 の営業資料のスライドを 1 枚'));
});

test('editPrompt は指示を入れ、指示以外を変えないよう求める', () => {
  const p = editPrompt('「誤」を「正」に直す');
  assert.match(p, /「誤」を「正」に直す/);
  assert.match(p, /一切変えない/);
});

test('parseIngestPairs は No と画像の組を順に読む', () => {
  assert.deepEqual(parseIngestPairs(['1', 'a.png', '3', 'b.png'], 5), [{ no: 1, image: 'a.png' }, { no: 3, image: 'b.png' }]);
});

test('parseIngestPairs は組が欠けている・No が範囲外なら例外にする', () => {
  assert.throws(() => parseIngestPairs([], 5), /No と画像/);
  assert.throws(() => parseIngestPairs(['1'], 5), /No と画像/);
  assert.throws(() => parseIngestPairs(['6', 'a.png'], 5), /1〜5/);
  assert.throws(() => parseIngestPairs(['a.png', '1'], 5), /1〜5/);
});

test('pickCandidate は生成の 1 回目なら新しい画像を採る（前の資料の版より悪くても）', () => {
  const job = { kind: 'generate', candidates: [] };
  assert.equal(pickCandidate(job, cand('old.png', 'ok'), cand('new.png', 'fail', 0.5), better).raw, 'new.png');
});

test('pickCandidate は同じ依頼の作り直しなら、良い方を採る', () => {
  const job = { kind: 'generate', candidates: ['first.png'] };
  assert.equal(pickCandidate(job, cand('first.png', 'warn', 0.9), cand('second.png', 'fail', 0.4), better).raw, 'first.png');
  assert.equal(pickCandidate(job, cand('first.png', 'fail', 0.4), cand('second.png', 'ok'), better).raw, 'second.png');
});

test('pickCandidate は編集なら、照合の結果にかかわらず新しい画像を採る', () => {
  const job = { kind: 'edit', candidates: ['fix1.png'] };
  assert.equal(pickCandidate(job, cand('fix1.png', 'ok'), cand('fix2.png', 'warn', 0.9), better).raw, 'fix2.png');
});

test('nextStep は生成の 1 回目が不一致なら作り直しを求め、2 回目以降は求めない', () => {
  assert.equal(nextStep({ kind: 'generate', candidates: ['a'] }, 'fail'), 'retry');
  assert.equal(nextStep({ kind: 'generate', candidates: ['a', 'b'] }, 'fail'), 'done');
  assert.equal(nextStep({ kind: 'generate', candidates: ['a'] }, 'warn'), 'done');
  assert.equal(nextStep({ kind: 'edit', candidates: ['a'] }, 'fail'), 'done');
});

test('historyAfter は同じ依頼で採らなかった候補を履歴から外し、採った版を末尾に置く', () => {
  assert.deepEqual(historyAfter(['v1.png', 'first.png'], ['first.png', 'second.png'], 'second.png'), ['v1.png', 'second.png']);
  assert.deepEqual(historyAfter(['v1.png'], ['first.png'], 'first.png'), ['v1.png', 'first.png']);
  assert.deepEqual(historyAfter(undefined, ['first.png'], 'first.png'), ['first.png']);
});

test('pendingJobs はまだ画像を取り込んでいない依頼だけを返す', () => {
  const jobs = [{ no: 1, candidates: ['a'] }, { no: 2, candidates: [] }, { no: 3 }];
  assert.deepEqual(pendingJobs(jobs).map((j) => j.no), [2, 3]);
});

test('mergeJobs は同じ枚の依頼だけを差し替え、ほかの依頼（取り込み前・取り込み済み）を残す', () => {
  const old = [{ no: 1, kind: 'generate', candidates: ['a'] }, { no: 2, kind: 'generate', candidates: [] }, { no: 3, kind: 'generate', candidates: [] }];
  const merged = mergeJobs(old, [{ no: 2, kind: 'edit', candidates: [] }]);
  assert.deepEqual(merged.map((j) => [j.no, j.kind]), [[1, 'generate'], [2, 'edit'], [3, 'generate']]);
  assert.deepEqual(mergeJobs(undefined, [{ no: 4 }]).map((j) => j.no), [4]);
});

test('editSourceChanged は編集の依頼の後で元の版が変わったら true を返す', () => {
  const job = { hash: 'h1', referenced_image_paths: ['A.png'], candidates: [] };
  assert.equal(editSourceChanged(job, { hash: 'h1', raw: 'A.png' }), false);
  assert.equal(editSourceChanged(job, { hash: 'h1', raw: 'B.png' }), true, '引き直しや revert で版が変わった');
  assert.equal(editSourceChanged(job, { hash: 'h2', raw: 'A.png' }), true, '内容が変わった');
  assert.equal(editSourceChanged({ ...job, candidates: ['fix1.png'] }, { hash: 'h1', raw: 'fix1.png' }), false, '同じ依頼の 2 枚目');
});
