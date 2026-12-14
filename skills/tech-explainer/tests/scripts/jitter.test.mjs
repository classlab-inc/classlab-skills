// same-frame の「ラスタの揺れ」の見分け（scripts/lib/jitter.mjs）。差 2/255 以下で 0.05% 以下の画素は今どおり揺れ。
// 差 1/255 だけなら、半透明の大きな面が出る途中（スイムレーンのデータの帯）で 0.05% を少し超えることがある（1199 画素・0.058%）ので、
// 0.5% まで揺れに数える（1/255 は目で見分けられない。それより広い・濃い差は今どおり「一致しない」）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isJitter, JITTER } from '../../scripts/lib/jitter.mjs';

const total = 1920 * 1080;
const d = (max, count) => ({ max, count, total });

test('差 2/255 以下で 0.05% 以下の画素は揺れ（今のまま）', () => {
  assert.equal(isJitter(d(2, Math.floor(total * 0.0005))), true);
  assert.equal(isJitter(d(2, Math.floor(total * 0.0005) + 50)), false);
  assert.equal(isJitter(d(3, 10)), false);
});

test('差 1/255 だけなら 0.5% まで揺れ（帯が出る途中の 1199 画素）', () => {
  assert.equal(isJitter(d(1, 1199)), true);
  assert.equal(isJitter(d(1, Math.floor(total * 0.005))), true);
  assert.equal(isJitter(d(1, Math.floor(total * 0.005) + 50)), false);
});

test('上限の表は文に出せる形（差・画素の割合）', () => {
  assert.ok(JITTER.every(j => Number.isInteger(j.maxDiff) && j.maxRatio > 0));
});
