import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKAGE = resolve(dirname(fileURLToPath(import.meta.url)), '../dev/package.mjs');

// 2026-12-09: 配布 zip に references/ の layouts.md しか入っておらず、SKILL.md が読むよう指示する
// deck-types.md（資料の種類ごとの章立て）・themes.md・lint-deck.md が配布先に無かった。
test('配布 zip には、SKILL.md が参照する references の資料がすべて入る', (t) => {
  const out = mkdtempSync(join(tmpdir(), 'ai-slide-package-'));
  t.after(() => rmSync(out, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  const r = spawnSync(process.execPath, [PACKAGE, join(out, 'dist')], { encoding: 'utf8', timeout: 600_000 });
  assert.equal(r.status, 0, r.stderr);
  const stage = join(out, 'dist', 'ai-slide-gen');
  const refs = [...new Set(readFileSync(join(stage, 'SKILL.md'), 'utf8').match(/references\/[\w.-]+\.md/g) || [])];
  assert.ok(refs.length > 0, 'SKILL.md に references の参照がある');
  const missing = refs.filter((ref) => !existsSync(join(stage, ref)));
  assert.deepEqual(missing, [], `zip に入っていない: ${missing.join(', ')}`);
});
