// エンジンと道具のファイルの大きさ（1 ファイル 800 行まで）。engine.js から章の扉（door.js）と状態の積み上げ（states.js）を分けた。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { SKILL } from '../../scripts/lib/engine-files.mjs';

const MAX_LINES = 800;
const walk = dir => readdirSync(dir).flatMap(f => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : /\.m?js$/.test(f) ? [p] : [];
});

describe('ファイルの大きさ', () => {
  test(`engine/ と scripts/ の .js・.mjs は ${MAX_LINES} 行まで`, () => {
    const over = ['engine', 'scripts'].flatMap(d => walk(join(SKILL, d)))
      .map(p => [p.slice(SKILL.length + 1), readFileSync(p, 'utf8').split('\n').length - 1])
      .filter(([, n]) => n > MAX_LINES);
    assert.deepEqual(over, [], `${MAX_LINES} 行を超える: ${over.map(([f, n]) => `${f}（${n} 行）`).join('・')}`);
  });
});
