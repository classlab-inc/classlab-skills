// build と fix が、OpenAI のモデルのとき Codex（gen の仕組み）で生成・編集することの通し確認。
// 本物の codex の代わりに、用意した画像のパスを返すだけの偽の codex を AI_SLIDE_CODEX で渡す。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadModule } from '../lib/deps.mjs';

const DECK_MJS = resolve(dirname(fileURLToPath(import.meta.url)), '../deck.mjs');
const sharp = await loadModule('sharp');
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

async function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'ai-slide-codex-'));
  const deck = join(dir, 'deck.json');
  writeFileSync(deck, JSON.stringify({ title: 'Codex の試験', theme: 'pop', slides: [{ layout: 'message', heading: '転記をなくす' }] }));
  const image = join(dir, 'generated.png');
  await sharp({ create: { width: 2048, height: 1152, channels: 3, background: '#F7F8F8' } }).png().toFile(image);
  const log = join(dir, 'codex.log');
  const codex = join(dir, 'fake-codex');
  writeFileSync(codex, [
    '#!/bin/sh',
    'if [ "$1" = "--version" ]; then echo "codex-cli 0.0.0-fake"; exit 0; fi',
    'cat >> "$FAKE_CODEX_LOG"',
    'echo "---" >> "$FAKE_CODEX_LOG"',
    'echo "$FAKE_CODEX_IMAGE"',
    '',
  ].join('\n'));
  chmodSync(codex, 0o755);
  const env = { ...process.env, AI_SLIDE_CODEX: codex, FAKE_CODEX_IMAGE: image, FAKE_CODEX_LOG: log };
  delete env.AI_SLIDE_VIA;
  const cli = (...args) => spawnSync(process.execPath, [DECK_MJS, ...args], { encoding: 'utf8', env });
  return { dir, deck, build: join(dir, 'build'), log, cli };
}

test('build は OpenAI のモデルなら API を呼ばず、Codex で生成して取り込む', async () => {
  const { deck, build, log, cli } = await setup();
  const r = cli('build', deck);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /Codex の image_gen で並列に生成します/);
  const state = readJson(join(build, 'state.json'));
  assert.equal(state.slides[1].model, 'codex-image_gen');
  assert.ok(existsSync(state.slides[1].final), '仕上がりができている');
  assert.ok(readFileSync(log, 'utf8').includes('image_gen ツールを 1 回だけ呼んで'), '子の codex に生成を頼んでいる');

  const again = cli('build', deck);
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stderr, /生成する依頼はありません/, '内容が同じなら作り直さない');
});

test('fix は OpenAI のモデルなら、生成済みの画像を参照画像にして Codex で直す', async () => {
  const { deck, build, log, cli } = await setup();
  assert.equal(cli('build', deck).status, 0);
  const before = readJson(join(build, 'state.json')).slides[1].raw;
  const r = cli('fix', deck, '1', '見出しを大きくする');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /Codex の image_gen で直します/);
  const edit = readJson(join(build, 'jobs.json')).jobs.find((j) => j.kind === 'edit');
  assert.ok(edit, '編集の依頼がある');
  assert.deepEqual(edit.referenced_image_paths, [before]);
  assert.ok(edit.candidates.length >= 1, '編集の結果を取り込んでいる');
  assert.ok(readFileSync(log, 'utf8').includes(before), '子の codex に元の画像を渡している');
});

test('--via に知らない値を入れると止める', async () => {
  const { deck, cli } = await setup();
  const r = cli('build', deck, '--via', 'api');
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /--via は codex か gateway/);
});
