import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const INSTALL_TEST = resolve(dirname(fileURLToPath(import.meta.url)), 'install.test.mjs');
const TARGET = 'install は CODEX_HOME の skills に入れ';
const TIMEOUT_MS = 600_000;

// install.test.mjs は CODEX_HOME 用の一時フォルダにスキルを 2 回入れる（1 回 約 676MB）。
// 後で消さないと、テストを流すたびに一時フォルダが膨らむ（2026-12-05 に 23 個・15GB 残っていた）。
test('install のテストは、作った CODEX_HOME の一時フォルダを後で消す', (t) => {
  const scratch = mkdtempSync(join(tmpdir(), 'ai-slide-install-cleanup-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

  // os.tmpdir() は POSIX では TMPDIR、Windows では TEMP・TMP を見るので、3 つとも scratch に向ける。
  // テストランナーが付ける NODE_TEST_CONTEXT を外さないと、子の node --test がテストを流さずに終わる。
  const env = { ...process.env, TMPDIR: scratch, TEMP: scratch, TMP: scratch };
  delete env.NODE_TEST_CONTEXT;

  // 前提: 子の一時フォルダが本当に scratch になる（ならないと、残っていても見つけられずに通ってしまう）
  const probe = spawnSync(process.execPath, ['-p', "require('node:os').tmpdir()"], { encoding: 'utf8', env });
  assert.equal(realpathSync(probe.stdout.trim()), realpathSync(scratch), '子の一時フォルダが scratch を向いていない');

  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', INSTALL_TEST], { encoding: 'utf8', env, timeout: TIMEOUT_MS });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(r.stdout.split('\n').some((line) => /^ok \d+ - /.test(line) && line.includes(TARGET)), `対象のテストが通っていない:\n${r.stdout}`);
  assert.match(r.stdout, /^# skipped 0$/m);
  assert.match(r.stdout, /^# cancelled 0$/m);

  const left = readdirSync(scratch).filter((name) => name.startsWith('ai-slide-codex-home-'));
  assert.deepEqual(left, [], `一時フォルダが残っている: ${left.join(', ')}`);
});
