// jobs → ingest → edit-job → ingest の通し確認。生成はせず、ImageMagick で作った画像を「生成された画像」として取り込む。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadModule } from '../lib/deps.mjs';

const DECK_MJS = resolve(dirname(fileURLToPath(import.meta.url)), '../deck.mjs');

const sharp = await loadModule('sharp');
const deckCli = (...args) => spawnSync(process.execPath, [DECK_MJS, ...args], { encoding: 'utf8' });
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

async function makeImage(dir, name, size) {
  const p = join(dir, name);
  const [width, height] = size.split('x').map(Number);
  await sharp({ create: { width, height, channels: 3, background: '#F7F8F8' } }).png().toFile(p);
  return p;
}

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'ai-slide-ext-'));
  const deck = join(dir, 'deck.json');
  writeFileSync(deck, JSON.stringify({ title: '取り込みの試験', theme: 'pop', slides: [{ layout: 'message', heading: '転記をなくす' }] }));
  return { dir, deck, build: join(dir, 'build') };
}

test('jobs は依頼とプロンプトを書き出し、ingest は取り込んで仕上げと照合まで行う', async () => {
  const { dir, deck, build } = setup();
  const jobs = deckCli('jobs', deck);
  assert.equal(jobs.status, 0, jobs.stderr);
  const data = readJson(join(build, 'jobs.json'));
  assert.equal(data.jobs.length, 1);
  const [job] = data.jobs;
  assert.equal(job.kind, 'generate');
  assert.match(job.prompt.split('\n')[0], /16:9/);
  assert.equal(readFileSync(job.promptFile, 'utf8').trim(), job.prompt.trim());
  assert.ok(job.referenced_image_paths.length > 0, 'pop は参照画像を渡す');

  const first = deckCli('ingest', deck, '1', await makeImage(dir, 'gen1.png', '1672x941'));
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stderr, /もう 1 回/, '文字の無い画像は不一致なので作り直しを求める');
  const state = readJson(join(build, 'state.json'));
  assert.equal(state.slides[1].model, 'codex-image_gen');
  assert.equal(state.slides[1].hash, job.hash);
  assert.ok(existsSync(join(build, 'slides/01.png')));
  assert.ok(existsSync(join(build, 'qa.md')));

  const second = deckCli('ingest', deck, '1', await makeImage(dir, 'gen2.png', '1672x941'));
  assert.equal(second.status, 0, second.stderr);
  assert.doesNotMatch(second.stderr, /もう 1 回/);
  assert.equal(readJson(join(build, 'jobs.json')).jobs[0].candidates.length, 2);

  const again = deckCli('jobs', deck);
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stderr, /生成の依頼: 0 枚/, '内容が同じ枚は依頼に入れない');
  assert.equal(readJson(join(build, 'jobs.json')).jobs[0].candidates.length, 2, '取り込み済みの依頼の記録は残す');
});

test('ingest は 16:9 でない画像と、依頼に無い枚を取り込まない', async () => {
  const { dir, deck, build } = setup();
  deckCli('jobs', deck);
  const square = deckCli('ingest', deck, '1', await makeImage(dir, 'square.png', '1254x1254'));
  assert.equal(square.status, 1);
  assert.match(square.stderr, /16:9/);
  assert.equal(existsSync(join(build, 'state.json')), false);

  writeFileSync(join(build, 'jobs.json'), JSON.stringify({ jobs: [] }));
  const none = deckCli('ingest', deck, '1', await makeImage(dir, 'gen.png', '1672x941'));
  assert.equal(none.status, 1);
  assert.match(none.stderr, /依頼がありません/);
});

test('ingest は jobs の後で deck.json が変わったら取り込まない', async () => {
  const { dir, deck } = setup();
  deckCli('jobs', deck);
  writeFileSync(deck, JSON.stringify({ title: '取り込みの試験', theme: 'pop', slides: [{ layout: 'message', heading: '見出しを変えた' }] }));
  const r = deckCli('ingest', deck, '1', await makeImage(dir, 'gen.png', '1672x941'));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /jobs をやり直して/);
});

test('edit-job は今の版を参照画像にした編集の依頼を書き、ingest は内容の印（hash）を保ったまま版を進める', async () => {
  const { dir, deck, build } = setup();
  deckCli('jobs', deck);
  deckCli('ingest', deck, '1', await makeImage(dir, 'gen.png', '1672x941'));
  const before = readJson(join(build, 'state.json')).slides[1];

  const edit = deckCli('edit-job', deck, '1', '「誤」を「正」に直す');
  assert.equal(edit.status, 0, edit.stderr);
  const [job] = readJson(join(build, 'jobs.json')).jobs;
  assert.equal(job.kind, 'edit');
  assert.deepEqual(job.referenced_image_paths, [before.raw]);
  assert.match(job.prompt, /「誤」を「正」に直す/);

  const r = deckCli('ingest', deck, '1', await makeImage(dir, 'fixed.png', '1672x941'));
  assert.equal(r.status, 0, r.stderr);
  const after = readJson(join(build, 'state.json')).slides[1];
  assert.equal(after.hash, before.hash);
  assert.notEqual(after.raw, before.raw);
  assert.equal(after.history.length, before.history.length + 1);

  const back = deckCli('revert', deck, '1');
  assert.equal(back.status, 0, back.stderr);
  assert.equal(readJson(join(build, 'state.json')).slides[1].raw, before.raw);
});

test('edit-job は取り込み前の生成の依頼を消さない', async () => {
  const { dir, deck, build } = setup();
  writeFileSync(deck, JSON.stringify({ title: '取り込みの試験', theme: 'pop', slides: [{ layout: 'message', heading: '転記をなくす' }, { layout: 'message', heading: '入力をなくす' }] }));
  deckCli('jobs', deck);
  deckCli('ingest', deck, '1', await makeImage(dir, 'gen1.png', '1672x941'));
  const edit = deckCli('edit-job', deck, '1', '「誤」を「正」に直す');
  assert.equal(edit.status, 0, edit.stderr);
  const jobs = readJson(join(build, 'jobs.json')).jobs;
  assert.deepEqual(jobs.map((j) => [j.no, j.kind]), [[1, 'edit'], [2, 'generate']]);
  const r = deckCli('ingest', deck, '2', await makeImage(dir, 'gen2.png', '1672x941'));
  assert.equal(r.status, 0, r.stderr);
});

test('ingest は、編集の依頼の後で元の版が変わったら取り込まない', async () => {
  const { dir, deck, build } = setup();
  deckCli('jobs', deck);
  deckCli('ingest', deck, '1', await makeImage(dir, 'gen1.png', '1672x941'));
  deckCli('edit-job', deck, '1', '「誤」を「正」に直す');
  const state = readJson(join(build, 'state.json'));
  state.slides[1].raw = await makeImage(dir, 'other.png', '1672x941');
  writeFileSync(join(build, 'state.json'), JSON.stringify(state));
  const r = deckCli('ingest', deck, '1', await makeImage(dir, 'fixed.png', '1672x941'));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /元の版が変わりました/);
});

test('ingest は [ ] % や日本語を含むパスの画像も取り込める', async () => {
  const { dir, deck, build } = setup();
  deckCli('jobs', deck);
  const r = deckCli('ingest', deck, '1', await makeImage(dir, '生成[1]_100%.png', '1672x941'));
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(build, 'slides/01.png')));
});
