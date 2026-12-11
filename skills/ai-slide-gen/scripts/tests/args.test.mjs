import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, parseOnly, parseConcurrency } from '../lib/args.mjs';
import { parseEnv } from '../lib/env.mjs';

test('parseArgs は真偽のフラグの後ろの位置引数を飲み込まない', () => {
  const r = parseArgs(['--draft', 'deck.json', '--only', '3']);
  assert.deepEqual(r.pos, ['deck.json']);
  assert.equal(r.flags.draft, true);
  assert.equal(r.flags.only, '3');
});

test('parseArgs は値の要るフラグに値が無ければ例外を出す', () => {
  assert.throws(() => parseArgs(['deck.json', '--only']), /--only/);
  assert.throws(() => parseArgs(['deck.json', '--only', '--force']), /--only/);
});

test('parseArgs は知らないフラグを例外にする', () => {
  assert.throws(() => parseArgs(['deck.json', '--forse']), /--forse/);
});

test('parseOnly は範囲と列挙を解釈し、範囲外を拒む', () => {
  assert.equal(parseOnly(undefined, 10), null);
  assert.deepEqual([...parseOnly('1,3-5', 10)], [1, 3, 4, 5]);
  assert.throws(() => parseOnly('0', 10));
  assert.throws(() => parseOnly('11', 10));
  assert.throws(() => parseOnly('5-3', 10));
  assert.throws(() => parseOnly('a', 10));
});

test('parseConcurrency は 1 以上の整数だけを受け付ける', () => {
  assert.equal(parseConcurrency(undefined, 4), 4);
  assert.equal(parseConcurrency('2', 4), 2);
  for (const bad of ['0', '-1', 'abc', '1.5']) assert.throws(() => parseConcurrency(bad, 4), /concurrency/);
});

test('parseEnv は引用符と行末のコメントを外す', () => {
  const env = parseEnv('A=plain # comment\nB="quoted # not comment"\n# whole line\nC=\'x\'\n');
  assert.equal(env.A, 'plain');
  assert.equal(env.B, 'quoted # not comment');
  assert.equal(env.C, 'x');
});
