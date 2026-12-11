import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { BUNDLED_CODEX, childArgs, childInstruction, codexCandidates, codexCommand, codexSpawn, isLimitError, parseImagePath, quoteForCmd, runCodexJob, whereCodexExe } from '../lib/codex-gen.mjs';

const job = (extra = {}) => ({ no: 3, prompt: '出力する画像は横長 16:9 の 1 枚。\n見出し「顧客番号を 90% 以上で特定」', referenced_image_paths: [], ...extra });

test('子への依頼は prompt をそのまま入れ、参照画像の有無で引数の指示を変える', () => {
  const plain = childInstruction(job());
  assert.ok(plain.includes(`<prompt>\n${job().prompt}\n</prompt>`));
  assert.match(plain, /一字も変えずに/);
  assert.match(plain, /referenced_image_paths 引数と num_last_images_to_include 引数: 渡さない/);
  const withRef = childInstruction(job({ referenced_image_paths: ['/a/ref 1.png'] }));
  assert.match(withRef, /referenced_image_paths 引数: \["\/a\/ref 1\.png"\]/);
});

test('子の引数は読み取り専用・git 不要・最後の発言をファイルに書き、本文は標準入力（-）で渡す', () => {
  const args = childArgs({ cwd: '/w', outFile: '/w/o.txt' });
  assert.deepEqual(args.slice(0, 8), ['exec', '--skip-git-repo-check', '-s', 'read-only', '-C', '/w', '-o', '/w/o.txt']);
  assert.equal(args.at(-1), '-');
  assert.ok(args.every((a) => !/[\n<>]/.test(a)), '引数に改行や < > を含めない');
});

test('Windows では拡張子なし・.cmd の codex を cmd.exe 経由で、空白のあるパスを引用して起動する', () => {
  const args = childArgs({ cwd: 'C:\\Users\\Taro Yamada\\deck\\build', outFile: 'C:\\Users\\Taro Yamada\\o.txt' });
  const win = codexSpawn('codex', args, 'win32');
  assert.equal(win.shell, true);
  assert.ok(win.args.includes('"C:\\Users\\Taro Yamada\\deck\\build"'));
  assert.equal(codexSpawn('C:\\tools\\codex.exe', args, 'win32').shell, false);
  assert.equal(codexSpawn('C:\\npm\\codex.cmd', args, 'win32').shell, true);
  assert.equal(codexSpawn('codex', args, 'darwin').shell, false);
  assert.equal(quoteForCmd('a"b c'), '"a""b c"');
  assert.equal(quoteForCmd('read-only'), 'read-only');
});

test('画像のパスは generated_images の存在するファイルを優先して取る', () => {
  const have = new Set(['/u/.codex/generated_images/t/exec-1.png', '/tmp/other.png']);
  const text = 'ref: /tmp/other.png\n生成: /u/.codex/generated_images/t/exec-1.png';
  assert.equal(parseImagePath(text, (p) => have.has(p)), '/u/.codex/generated_images/t/exec-1.png');
  assert.equal(parseImagePath('パス: /nowhere/x.png', () => false), null);
  assert.equal(parseImagePath('', () => true), null);
  const winPath = 'C:\\Users\\Taro Yamada\\.codex\\generated_images\\t\\exec-1.png';
  assert.equal(parseImagePath(`生成しました。\n${winPath}\n`, (p) => p === winPath), winPath);
  assert.equal(parseImagePath(`\`${winPath}\``, (p) => p === winPath), winPath);
});

test('利用枠・混雑のエラーを見分ける', () => {
  assert.ok(isLimitError('error: usage_limit_reached'));
  assert.ok(isLimitError('TooManyRequests'));
  assert.ok(isLimitError('HTTP 429'));
  assert.ok(!isLimitError('exit code 1: network error'));
});

test('codex の場所は AI_SLIDE_CODEX → PATH → アプリ同梱の順に試す', () => {
  assert.equal(codexCommand({}), 'codex');
  assert.deepEqual(codexCandidates({ AI_SLIDE_CODEX: '/opt/codex' }), ['/opt/codex']);
  assert.deepEqual(codexCandidates({}, () => true, []), ['codex', ...BUNDLED_CODEX]);
  assert.deepEqual(codexCandidates({}, () => false, []), ['codex']);
  const win = codexCandidates({ LOCALAPPDATA: 'C:/Users/t/AppData/Local', CODEX_CLI_PATH: '/x/codex' }, () => true, []);
  assert.equal(win[1], '/x/codex');
  assert.ok(win.some((p) => /OpenAI[\\/]Codex[\\/]bin[\\/]codex\.exe$/.test(p)));
});

const spawned = [];
function fakeSpawn({ code = 0, writeOut, stderr = '' }) {
  return (cmd, args) => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = () => {};
    child.stdin = { received: '', on() {}, end(s) { this.received = s; } };
    spawned.push(child);
    setImmediate(() => {
      const outFile = args[args.indexOf('-o') + 1];
      if (writeOut) writeFileSync(outFile, writeOut);
      if (stderr) child.stderr.emit('data', stderr);
      child.emit('close', code);
    });
    return child;
  };
}

test('runCodexJob は最後の発言から画像のパスを返す', async () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'codex-gen-'));
  const img = resolve(dir, 'generated_images', 'exec-9.png');
  const { mkdirSync } = await import('node:fs');
  mkdirSync(resolve(dir, 'generated_images'), { recursive: true });
  writeFileSync(img, 'png');
  const r = await runCodexJob({ job: job(), cwd: dir, workDir: resolve(dir, 'w'), spawnFn: fakeSpawn({ writeOut: `${img}\n` }) });
  assert.equal(r.path, img);
  assert.ok(r.seconds >= 0);
  assert.ok(spawned.at(-1).stdin.received.includes(job().prompt), '本文は標準入力で渡す');
});

test('runCodexJob は画像が無ければ失敗し、利用枠のエラーなら止める印を付ける', async () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'codex-gen-'));
  await assert.rejects(
    runCodexJob({ job: job(), cwd: dir, workDir: resolve(dir, 'w'), spawnFn: fakeSpawn({ code: 1, stderr: 'usage_limit_reached' }) }),
    (err) => err.limit === true && err.fatal === true && /画像ができませんでした/.test(err.message),
  );
  await assert.rejects(
    runCodexJob({ job: job(), cwd: dir, workDir: resolve(dir, 'w'), spawnFn: fakeSpawn({ code: 1, stderr: 'boom' }) }),
    (err) => !err.fatal,
  );
});

test('Windows では where.exe で見つけた codex.exe を最初に試し、cmd.exe を経由せず起動する', () => {
  const exe = 'C:\\Program Files\\WindowsApps\\OpenAI.Codex_26.1106.6628.0_x64__2p2nqsd0c76g0\\app\\resources\\codex.exe';
  const stdout = `${exe.replace(/\.exe$/, '')}\r\n${exe}\r\n`;
  const found = whereCodexExe('win32', () => ({ status: 0, stdout }));
  assert.deepEqual(found, [exe]);
  assert.deepEqual(whereCodexExe('win32', () => ({ status: 1, stdout: '' })), []);
  assert.deepEqual(whereCodexExe('darwin', () => { throw new Error('呼ばない'); }), []);
  const list = codexCandidates({}, () => false, found);
  assert.deepEqual(list, [exe, 'codex']);
  const run = codexSpawn(exe, ['exec', '-C', 'C:\\Users\\Taro Yamada\\build', '-'], 'win32');
  assert.equal(run.shell, false);
  assert.equal(run.file, exe);
  assert.equal(run.args[2], 'C:\\Users\\Taro Yamada\\build');
});
