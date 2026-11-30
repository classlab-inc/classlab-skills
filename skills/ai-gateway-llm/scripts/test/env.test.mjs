import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEnvText, resolveApiKey } from '../lib/env.mjs';

test('parseEnvText はコメント・空行を無視し引用符を外す', () => {
  const parsed = parseEnvText('# comment\n\nAI_GATEWAY_API_KEY="vck_abc"\nOTHER=1\n');
  assert.deepEqual(parsed, { AI_GATEWAY_API_KEY: 'vck_abc', OTHER: '1' });
});

test('環境変数が最優先される', () => {
  const result = resolveApiKey({
    env: { AI_GATEWAY_API_KEY: 'from-env' },
    envFiles: ['/a/.env'],
    readFile: () => 'AI_GATEWAY_API_KEY=from-file',
  });
  assert.deepEqual(result, { apiKey: 'from-env', source: 'process.env' });
});

test('.env ファイルは列挙順に探し、最初に見つかったものを使う', () => {
  const files = { '/own/.env': 'X=1', '/image-gen/.env': 'AI_GATEWAY_API_KEY=shared' };
  const result = resolveApiKey({
    env: {},
    envFiles: ['/own/.env', '/image-gen/.env'],
    readFile: (path) => files[path],
  });
  assert.deepEqual(result, { apiKey: 'shared', source: '/image-gen/.env' });
});

test('存在しないファイルは読み飛ばす', () => {
  const result = resolveApiKey({
    env: {},
    envFiles: ['/missing/.env', '/ok/.env'],
    readFile: (path) => (path === '/ok/.env' ? 'AI_GATEWAY_API_KEY=ok' : undefined),
  });
  assert.equal(result?.apiKey, 'ok');
});

test('どこにもキーが無ければ null', () => {
  const result = resolveApiKey({ env: {}, envFiles: ['/a/.env'], readFile: () => undefined });
  assert.equal(result, null);
});

test('export 接頭辞と行末コメントを扱える', () => {
  const parsed = parseEnvText('export AI_GATEWAY_API_KEY=vck_abc # 本番キー\nQUOTED="a # b"\n');
  assert.deepEqual(parsed, { AI_GATEWAY_API_KEY: 'vck_abc', QUOTED: 'a # b' });
});
