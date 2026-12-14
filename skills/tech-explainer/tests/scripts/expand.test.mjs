// scripts/expand.mjs（型から抜ける出口）のテスト: 書き出した場面は、型を使わずに同じ箱・線・動きになる。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, mkdtempSync, rmSync, existsSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { SKILL } from '../../scripts/lib/engine-files.mjs';
import { loadExplainer } from '../../scripts/build.mjs';
import { engine } from '../helpers/engine.mjs';

const EXPAND = join(SKILL, 'scripts', 'expand.mjs');
const SRC = join(SKILL, 'examples', 'figures', 'scenes', '01-tree.js');
const loadRaw = file => { const sink = []; vm.runInNewContext(readFileSync(file, 'utf8'), { SCENES: sink }); return sink[0]; };
const core = sc => JSON.stringify({ nodes: sc.nodes, edges: sc.edges, steps: sc.steps, dur: sc.dur });

describe('expand.mjs', () => {
  test('型を普通の nodes・edges・motion に書き出し、その場面は元と同じ箱・線・動き・秒数になる', () => {
    const dir = mkdtempSync(join(tmpdir(), 'te-expand-'));
    const out = join(dir, '01-tree.js');
    const r = spawnSync(process.execPath, [EXPAND, SRC, '--out', out], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const raw = loadRaw(out);
    rmSync(dir, { recursive: true, force: true });
    assert.equal(raw.figures, undefined);
    raw.steps.forEach(s => (s.motion || []).forEach(m => assert.ok(!['reveal', 'trace'].includes(m.do))));
    const { META } = engine();
    const a = META.normalizeScene(loadRaw(SRC), '01-tree.js'), b = META.normalizeScene(raw, '01-tree.js');
    assert.equal(core(b), core(a));
  });

  // 並べ方はテーマの厚み（tech 8・dark 10・podcast 0）で変わる。build の --theme と同じく、expand も --theme で並べるテーマを選べ、
  // 書き出したファイルの頭に、どのテーマ・厚みで並べたかを書く（ほかのテーマで build すると箱のすき間がずれるため）
  test('--theme のテーマで並べ、頭のコメントにテーマと厚みを書く', () => {
    const dir = mkdtempSync(join(tmpdir(), 'te-expand-'));
    try {
      const out = join(dir, '01-tree.js');
      const r = spawnSync(process.execPath, [EXPAND, SRC, '--theme', 'dark', '--out', out], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      const text = readFileSync(out, 'utf8');
      assert.match(text.split('SCENES.push')[0], /テーマ dark（疑似 3D の厚み 10px）/);
      const { META } = engine(loadExplainer(join(SKILL, 'examples', 'figures'), 'dark'));
      assert.equal(core(META.normalizeScene(loadRaw(out), '01-tree.js')), core(META.normalizeScene(loadRaw(SRC), '01-tree.js')));
      const plainRun = spawnSync(process.execPath, [EXPAND, SRC, '--out', out, '--force'], { encoding: 'utf8' }); // 書き出す先が既にあるので --force
      assert.equal(plainRun.status, 0, plainRun.stderr);
      assert.match(readFileSync(out, 'utf8').split('SCENES.push')[0], /テーマ tech（疑似 3D の厚み 8px）/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  // 別名を通るパス（シンボリックリンク・macOS の /tmp → /private/tmp）で呼んでも main を動かす（build.mjs と同じ見分け方）
  test('別名のパス（シンボリックリンク）を通して呼んでも、書き出して exit 0', () => {
    const dir = mkdtempSync(join(tmpdir(), 'te-expand-'));
    try {
      const link = join(dir, 'skill');
      symlinkSync(SKILL, link);
      const out = join(dir, '01-tree.js');
      const r = spawnSync(process.execPath, [join(link, 'scripts', 'expand.mjs'), SRC, '--out', out], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /^wrote /m);
      assert.ok(existsSync(out), '場面のファイルができていない');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  // 書き出す先を確かめずに上書きしていた（--out が元の場面でも止まらず、型のデータが消えた。2026-12-10 のレビュー）
  test('書き出す先が既にあるとき・元の場面と同じときは、--force なしでは上書きせずに止まる', () => {
    const dir = mkdtempSync(join(tmpdir(), 'te-expand-'));
    try {
      const out = join(dir, 'out.js');
      writeFileSync(out, '// 前からあるファイル\n');
      const r = spawnSync(process.execPath, [EXPAND, SRC, '--out', out], { encoding: 'utf8' });
      assert.equal(r.status, 1, r.stdout);
      assert.match(r.stderr, /既にある.*--force/);
      assert.equal(readFileSync(out, 'utf8'), '// 前からあるファイル\n');
      const forced = spawnSync(process.execPath, [EXPAND, SRC, '--out', out, '--force'], { encoding: 'utf8' });
      assert.equal(forced.status, 0, forced.stderr);
      assert.match(readFileSync(out, 'utf8'), /SCENES\.push/);
      // 元の場面（作品の写し）を書き出す先にすると、型のデータを消さずに止まる
      mkdirSync(join(dir, 'work', 'scenes'), { recursive: true });
      const src = join(dir, 'work', 'scenes', '01-tree.js');
      copyFileSync(SRC, src);
      const self = spawnSync(process.execPath, [EXPAND, src, '--out', src], { encoding: 'utf8' });
      assert.equal(self.status, 1, self.stdout);
      assert.match(self.stderr, /元の場面/);
      assert.equal(readFileSync(src, 'utf8'), readFileSync(SRC, 'utf8'));
      // 既定の書き出す先（<作品>/expanded/）も、既にあれば止まる
      assert.equal(spawnSync(process.execPath, [EXPAND, src], { encoding: 'utf8' }).status, 0);
      const again = spawnSync(process.execPath, [EXPAND, src], { encoding: 'utf8' });
      assert.equal(again.status, 1, again.stdout);
      assert.match(again.stderr, /既にある/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('型の無い場面は、書き出すものが無いと言って止まる', () => {
    const r = spawnSync(process.execPath, [EXPAND, join(SKILL, 'examples', 'demo', 'scenes', '01-motion.js'), '--out', join(tmpdir(), 'te-x.js')], { encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /型（figures）が無い/);
  });
});
