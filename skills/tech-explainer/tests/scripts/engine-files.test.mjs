// scripts/lib/engine-files.mjs（engine/ のどのファイルを、どの順で読むか）のテスト。
// engine/figures/ に紛れたファイル（Finder の複製「tree copy.js」・macOS の「._tree.js」）は読まない。
// 書きかけの型の構文の誤り・ファイル名と違う型の登録は、ファイル名を含む文で止める（build は「エラー engine/figures/x.js: …」・exit 2）
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SKILL, engineFiles, readEngine, loadEngine } from '../../scripts/lib/engine-files.mjs';

const EXPL = { name: 'テスト', total: 9 };
const dirs = [];
after(() => dirs.forEach(d => rmSync(d, { recursive: true, force: true })));
// スキルの写し（engine/・scripts/・themes/）を一時のフォルダに作る。figures に足すファイルを { 名前: 中身 } で渡す
// 一時のフォルダは本当の場所にする（macOS の /var・/tmp は別名で、build の「直接呼ばれたときだけ動く」の見分けが外れるため）
function copySkill(extra = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'te-skill-')));
  dirs.push(dir);
  ['engine', 'scripts', 'themes'].forEach(d => cpSync(join(SKILL, d), join(dir, d), { recursive: true }));
  Object.entries(extra).forEach(([name, src]) => writeFileSync(join(dir, 'engine', 'figures', name), src));
  return dir;
}
const TREE = readFileSync(join(SKILL, 'engine', 'figures', 'tree.js'), 'utf8');
const errorOf = fn => { try { fn(); } catch (e) { return e; } return null; };

describe('engine-files: 読むファイル', () => {
  test('図の型は、型の名前の形（英小文字・数字・-）の .js だけを読む（複製・._ のファイル・ほかの拡張子は読まない）', () => {
    const dir = copySkill({ 'tree copy.js': TREE, '._tree.js': '\u0000\u0005', 'MyTree.js': TREE, 'notes.txt': 'x' });
    const figs = engineFiles(dir).filter(f => f.startsWith('figures/'));
    assert.deepEqual(figs, engineFiles().filter(f => f.startsWith('figures/')));
    assert.ok(figs.includes('figures/tree.js'));
    loadEngine(EXPL, dir); // 紛れたファイルがあっても、エンジンは読める（図を使わない作品の build も止まらない）
  });

  test('章の扉と状態の積み上げ（engine.js から分けたファイル）は engine.js より先に読み、build の HTML にも入る', () => {
    const files = engineFiles();
    ['states.js', 'door.js'].forEach(f => {
      assert.ok(files.includes(f), `${f} を読まない`);
      assert.ok(files.indexOf(f) < files.indexOf('engine.js'), `${f} が engine.js より後`);
      assert.ok(readEngine().includes(`// ===== engine/${f} =====`), `${f} が HTML に入らない`);
    });
  });
});

describe('engine-files: 読めないときはファイル名を含む文で止める', () => {
  test('書きかけの型の構文の誤り: ファイル名と行', () => {
    const dir = copySkill({ 'zz.js': '(function () {\n  const a = ;\n})();\n' });
    const e = errorOf(() => loadEngine(EXPL, dir));
    assert.ok(e, '止まらない');
    assert.match(e.message, /^engine\/figures\/zz\.js:2: /);
  });

  test('ファイル名と違う型を登録すると、ファイル名と型の名前を含む文で止める', () => {
    const dir = copySkill({ 'leaf.js': TREE.replace("register('tree'", "register('leaf2'") });
    const e = errorOf(() => loadEngine(EXPL, dir));
    assert.ok(e, '止まらない');
    assert.match(e.message, /^engine\/figures\/leaf\.js: /);
    assert.match(e.message, /leaf2/);
  });

  test('同じ型を 2 つのファイルで登録すると、後のファイル名を含む文で止める', () => {
    const dir = copySkill({ 'tree2.js': TREE });
    const e = errorOf(() => loadEngine(EXPL, dir));
    assert.ok(e, '止まらない');
    assert.match(e.message, /^engine\/figures\/tree2\.js(:\d+)?: /);
  });

  test('build は「エラー engine/figures/x.js: …」を 1 行出して exit 2（素のスタックを出さない）', () => {
    const dir = copySkill({ 'zz.js': '(function () {\n  const a = ;\n})();\n' });
    const out = join(dir, 'out.html');
    const r = spawnSync(process.execPath, [join(dir, 'scripts', 'build.mjs'), join(SKILL, 'examples', 'demo'), '--out', out], { encoding: 'utf8' });
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /^エラー engine\/figures\/zz\.js:2: /m);
    assert.doesNotMatch(r.stderr, /\n\s+at /, '素のスタックが出る');
  });
});
