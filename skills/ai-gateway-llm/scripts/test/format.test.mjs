import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterLanguageModels, formatAnswer, formatModelList, summarizeResult } from '../lib/format.mjs';

const MODELS = [
  { id: 'openai/gpt-6-luna', type: 'language', released: 300, tags: ['vision', 'web-search'], context_window: 1_050_000, pricing: { input: '0.0000001', output: '0.0000005' } },
  { id: 'openai/gpt-6-sol', type: 'language', released: 200, tags: ['reasoning'], pricing: { input: '0.000002', output: '0.00001' } },
  { id: 'openai/old', type: 'language', released: 100, tags: [] },
  { id: 'google/gemini-3.8-flash', type: 'language', released: 250, tags: ['vision'] },
  { id: 'bfl/flux-2-pro', type: 'image', released: 999, tags: [] },
];

test('言語モデルだけを新しい順に返す', () => {
  const ids = filterLanguageModels(MODELS, {}).map((m) => m.id);
  assert.deepEqual(ids, ['openai/gpt-6-luna', 'google/gemini-3.8-flash', 'openai/gpt-6-sol', 'openai/old']);
});

test('provider・tag・latest で絞り込む', () => {
  assert.deepEqual(
    filterLanguageModels(MODELS, { provider: 'openai', latest: 2 }).map((m) => m.id),
    ['openai/gpt-6-luna', 'openai/gpt-6-sol'],
  );
  assert.deepEqual(
    filterLanguageModels(MODELS, { tag: 'vision' }).map((m) => m.id),
    ['openai/gpt-6-luna', 'google/gemini-3.8-flash'],
  );
});

test('latest はプロバイダごとの件数として効く', () => {
  const ids = filterLanguageModels(MODELS, { latest: 1 }).map((m) => m.id);
  assert.deepEqual(ids, ['openai/gpt-6-luna', 'google/gemini-3.8-flash']);
});

test('モデル一覧は 1M トークンあたりの価格を表示する', () => {
  const out = formatModelList([MODELS[0]]);
  assert.match(out, /## openai/);
  assert.match(out, /openai\/gpt-6-luna/);
  assert.match(out, /\$0\.10 \/ \$0\.50 per 1M/);
  assert.match(out, /ctx 1\.05M/);
  assert.match(out, /vision,web-search/);
});

test('summarizeResult は全ステップの cost を合算する', () => {
  const summary = summarizeResult({
    text: '答え',
    totalUsage: { inputTokens: 10, outputTokens: 20, outputTokenDetails: { reasoningTokens: 5 } },
    steps: [
      { providerMetadata: { gateway: { cost: '0.001', generationId: 'gen_1', routing: { finalProvider: 'openai' } } } },
      { providerMetadata: { gateway: { cost: '0.0005', generationId: 'gen_2', routing: { finalProvider: 'azure' } } } },
    ],
  });
  assert.deepEqual(summary, {
    text: '答え',
    inputTokens: 10,
    outputTokens: 20,
    reasoningTokens: 5,
    costUsd: 0.0015,
    provider: 'azure',
    generationIds: ['gen_1', 'gen_2'],
  });
});

test('summarizeResult は metadata 欠落時に cost を null にする', () => {
  const summary = summarizeResult({ text: 'x', totalUsage: {}, steps: [{}] });
  assert.equal(summary.costUsd, null);
  assert.equal(summary.provider, null);
  assert.deepEqual(summary.generationIds, []);
});

test('formatAnswer は見出し・本文・フッターを出力する', () => {
  const out = formatAnswer({
    modelId: 'openai/gpt-6-luna',
    elapsedMs: 3210,
    summary: { text: '本文', inputTokens: 10, outputTokens: 20, reasoningTokens: 5, costUsd: 0.0015, provider: 'openai', generationIds: [] },
  });
  assert.match(out, /^## openai\/gpt-6-luna\n\n本文\n/);
  assert.match(out, /in 10 \/ out 20 \(reasoning 5\)/);
  assert.match(out, /\$0\.001500/);
  assert.match(out, /3\.2s/);
  assert.match(out, /via openai/);
});

test('数値にならない cost は無視する', () => {
  const summary = summarizeResult({ text: 'x', totalUsage: {}, steps: [{ providerMetadata: { gateway: { cost: 'n/a' } } }] });
  assert.equal(summary.costUsd, null);
});
