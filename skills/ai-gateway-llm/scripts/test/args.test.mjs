import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, toCallOptions } from '../lib/args.mjs';

test('positional と値付きフラグを分離する', () => {
  const { positional, flags } = parseArgs(['ask', 'こんにちは', '--model', 'openai/gpt-6-luna']);
  assert.deepEqual(positional, ['ask', 'こんにちは']);
  assert.equal(flags.model, 'openai/gpt-6-luna');
});

test('真偽フラグは直後の positional を値として食わない', () => {
  const { positional, flags } = parseArgs(['ask', '--json', 'プロンプト', '--web']);
  assert.deepEqual(positional, ['ask', 'プロンプト']);
  assert.equal(flags.json, true);
  assert.equal(flags.web, true);
});

test('--file は繰り返し指定で配列に蓄積する', () => {
  const { flags } = parseArgs(['ask', 'q', '--file', 'a.ts', '--file', 'b.png']);
  assert.deepEqual(flags.file, ['a.ts', 'b.png']);
});

test('値が欠けた値付きフラグはエラーにする', () => {
  assert.throws(() => parseArgs(['ask', 'q', '--model']), /--model/);
  assert.throws(() => parseArgs(['ask', 'q', '--model', '--json']), /--model/);
});

test('toCallOptions は既定値を持たず指定されたものだけ返す', () => {
  assert.deepEqual(toCallOptions({}), { timeoutMs: 540_000 });
});

test('toCallOptions は数値と reasoning を変換する', () => {
  const opts = toCallOptions({
    reasoning: 'high',
    'max-tokens': '2000',
    temperature: '0.2',
    system: 'あなたはレビュアー',
    timeout: '30',
  });
  assert.deepEqual(opts, {
    reasoning: 'high',
    maxOutputTokens: 2000,
    temperature: 0.2,
    instructions: 'あなたはレビュアー',
    timeoutMs: 30_000,
  });
});

test('toCallOptions は不正な値を拒否する', () => {
  assert.throws(() => toCallOptions({ reasoning: 'ultra' }), /reasoning/);
  assert.throws(() => toCallOptions({ 'max-tokens': '-1' }), /max-tokens/);
  assert.throws(() => toCallOptions({ 'max-tokens': '1.5' }), /max-tokens/);
  assert.throws(() => toCallOptions({ temperature: 'hot' }), /temperature/);
  assert.throws(() => toCallOptions({ timeout: '0' }), /timeout/);
});

test('toCallOptions は入力オブジェクトを変更しない', () => {
  const flags = Object.freeze({ reasoning: 'low' });
  assert.doesNotThrow(() => toCallOptions(flags));
});

test('未知のフラグは拒否する（次のトークンを値として飲み込まない）', () => {
  assert.throws(() => parseArgs(['ask', 'q', '--modle', 'x']), /--modle/);
});

test('--key=value 形式で -- 始まりの値も渡せる', () => {
  const { flags } = parseArgs(['ask', 'q', '--system=--strict モード', '--file=a.ts']);
  assert.equal(flags.system, '--strict モード');
  assert.deepEqual(flags.file, ['a.ts']);
});

test('-h は --help として扱う', () => {
  assert.equal(parseArgs(['-h']).flags.help, true);
});
