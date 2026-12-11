import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codexRoot, installPaths } from '../lib/codex-root.mjs';

const INSTALL = resolve(dirname(fileURLToPath(import.meta.url)), '../install.mjs');

test('codexRoot は Codex と同じく CODEX_HOME を優先し、無ければホームの .codex にする', () => {
  assert.equal(codexRoot({ env: { CODEX_HOME: '/opt/codex' }, home: '/home/u' }), resolve('/opt/codex'));
  assert.equal(codexRoot({ env: {}, home: '/home/u' }), join('/home/u', '.codex'));
});

test('installPaths は skills の中に入れ、前の版の退避先は skills の外にする', () => {
  const p = installPaths('/r', new Date(2026, 9, 27, 9, 8, 7));
  assert.equal(p.target, join('/r', 'skills', 'ai-slide-gen'));
  assert.equal(p.backup, join('/r', 'ai-slide-gen-backups', '20261027-090807'));
});

test('install は CODEX_HOME の skills に入れ、2 回目は前の版を退避して入れ替え、doctor まで通す', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'ai-slide-codex-home-'));
  // スキルを 2 回入れるので 1 回 約 676MB になる。失敗しても必ず消す
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  const run = () => spawnSync(process.execPath, [INSTALL], { encoding: 'utf8', env: { ...process.env, CODEX_HOME: root } });
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  const target = join(root, 'skills', 'ai-slide-gen');
  assert.equal(first.stdout.trim(), target);
  assert.ok(existsSync(join(target, 'SKILL.md')) || existsSync(join(target, 'scripts', 'deck.mjs')));
  assert.match(first.stderr, /すべて使えます/);
  const second = run();
  assert.equal(second.status, 0, second.stderr);
  assert.equal(readdirSync(join(root, 'ai-slide-gen-backups')).length, 1);
});
