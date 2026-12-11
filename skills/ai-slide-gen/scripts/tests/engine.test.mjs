import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isCurrent, viaCodex } from '../lib/engine.mjs';

test('OpenAI のモデルは Codex で生成し、ほかのモデルは API で生成する', () => {
  const codexOk = { AI_CODEX_AVAILABLE: '1' };
  assert.equal(viaCodex('openai/gpt-image-2.5-sunburst', {}, codexOk), true);
  assert.equal(viaCodex('openai/gpt-image-2.5-flare', {}, codexOk), true);
  assert.equal(viaCodex('google/imagen-5', {}, codexOk), false);
  assert.equal(viaCodex(undefined, {}, codexOk), false);
});

test('Codex が無いか未ログインなら、OpenAI のモデルも API で生成する', () => {
  assert.equal(viaCodex('openai/gpt-image-2.5-sunburst', {}, { AI_CODEX_AVAILABLE: '0' }), false);
});

test('--via と AI_SLIDE_VIA で手段を選べ、--via が優先する', () => {
  assert.equal(viaCodex('openai/gpt-image-2.5-sunburst', { via: 'gateway' }, {}), false);
  assert.equal(viaCodex('openai/gpt-image-2.5-sunburst', {}, { AI_SLIDE_VIA: 'gateway' }), false);
  assert.equal(viaCodex('openai/gpt-image-2.5-sunburst', { via: 'codex' }, { AI_SLIDE_VIA: 'gateway' }), true);
  assert.equal(viaCodex('google/imagen-5', { via: 'CODEX' }, {}), true);
});

test('--via に知らない値を入れると止める', () => {
  assert.throws(() => viaCodex('openai/gpt-image-2.5-sunburst', { via: 'api' }, {}), /--via は codex か gateway/);
});

test('前の版は、どちらかの手段の印と同じなら使い回す', () => {
  assert.equal(isCurrent('aaa', ['bbb', 'aaa']), true);
  assert.equal(isCurrent('ccc', ['bbb', 'aaa']), false);
  assert.equal(isCurrent(undefined, ['bbb']), false);
});
