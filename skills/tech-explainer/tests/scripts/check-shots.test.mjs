// check.mjs の静止画の後始末（scripts/lib/shots.mjs）のテスト。前は --out の先の「<場面>-*.png」を全部消していたので、
// --out ~/Desktop で Desktop の 01-x.png も消えた（2026-12-10 のレビュー）。check が書いた名前の一覧にある静止画だけを消す
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { clearOldShots, saveShots, SHOTS_FILE } from '../../scripts/lib/shots.mjs';

const withDir = fn => { const dir = mkdtempSync(join(tmpdir(), 'te-shots-')); try { fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); } };
const touch = (dir, ...names) => names.forEach(n => writeFileSync(join(dir, n), 'x'));

describe('check の静止画の後始末', () => {
  test('一覧の無い所（--out ~/Desktop など）では何も消さない', () => withDir(dir => {
    touch(dir, '01-x.png', '01-01.png', '02-03.png');
    assert.deepEqual(clearOldShots(dir, new Set(['01', '02'])), []);
    assert.deepEqual(readdirSync(dir).sort(), ['01-01.png', '01-x.png', '02-03.png']);
  }));

  test('前に check が書いた名前のうち、撮り直す場面の分だけを消す（ほかの場面の分と、一覧に無いファイルは残す）', () => withDir(dir => {
    touch(dir, '01-01.png', '01-02.png', '02-01.png', '01-x.png', '01-03.png');
    saveShots(dir, ['01-01.png', '01-02.png', '02-01.png']);
    assert.deepEqual(clearOldShots(dir, new Set(['01'])), ['02-01.png']);
    assert.deepEqual(readdirSync(dir).filter(n => n !== SHOTS_FILE).sort(), ['01-03.png', '01-x.png', '02-01.png']);
  }));

  test('一覧に check の書かない形の名前（フォルダの外・ほかの拡張子）があっても消さない', () => withDir(dir => {
    touch(dir, 'notes.txt', '01-01.png');
    writeFileSync(join(dir, SHOTS_FILE), JSON.stringify(['../01-01.png', 'notes.txt', '/etc/01-01.png', '01-01.png']));
    clearOldShots(dir, new Set(['01']));
    assert.ok(existsSync(join(dir, 'notes.txt')));
    assert.ok(!existsSync(join(dir, '01-01.png')));
  }));

  test('壊れた一覧は空とみなす（何も消さない）', () => withDir(dir => {
    touch(dir, '01-01.png');
    writeFileSync(join(dir, SHOTS_FILE), '{ 壊れた');
    assert.deepEqual(clearOldShots(dir, new Set(['01'])), []);
    assert.ok(existsSync(join(dir, '01-01.png')));
  }));
});
