// ElevenLabs の鍵の探し方（scripts/lib/voice-key.mjs）。classlab-skills のほかのスキルと同じ順（環境変数 → .env のファイル → 保存済み）で探す。
// doctor は findKey（ダイアログを出さない）、voice.mjs は getVoiceKey（どこにも無ければ OS のダイアログ。keys.mjs）を使う
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findKey, keyFiles, KEY_NAME } from '../../scripts/lib/voice-key.mjs';
import { SKILL } from '../../scripts/lib/engine-files.mjs';

// 外の道具（security・osascript）を呼んだ記録を残す偽物
function fakeDeps({ files = {}, keychain } = {}) {
  const ran = [];
  return {
    ran,
    deps: {
      platform: 'darwin',
      readFile: p => files[p],
      run: (cmd, args) => {
        ran.push(cmd);
        if (cmd === 'security' && args[0] === 'find-generic-password' && keychain) return { status: 0, stdout: `${keychain}\n` };
        return { status: 44, stdout: '' };
      },
    },
  };
}

describe('keyFiles', () => {
  test('ELEVENLABS_ENV_FILE（指したとき）→ スキルの .env の順。手元だけの決まった場所は見ない', () => {
    assert.deepEqual(keyFiles({ ELEVENLABS_ENV_FILE: '/x/eleven.env' }), ['/x/eleven.env', join(SKILL, '.env')]);
    assert.deepEqual(keyFiles({}), [join(SKILL, '.env')]);
  });
});

describe('findKey（ダイアログを出さない）', () => {
  test('環境変数があればそれを使う（保存済みは見ない）', () => {
    const { deps, ran } = fakeDeps({ keychain: 'from-keychain' });
    assert.deepEqual(findKey({ [KEY_NAME]: 'from-env' }, deps), { value: 'from-env', where: '環境変数 ELEVENLABS_API_KEY' });
    assert.deepEqual(ran, []);
  });

  test('環境変数が空なら、ELEVENLABS_ENV_FILE のファイルの行を読む', () => {
    const { deps } = fakeDeps({ files: { '/x/eleven.env': `export ${KEY_NAME}="from-file"\n` } });
    assert.deepEqual(findKey({ [KEY_NAME]: '', ELEVENLABS_ENV_FILE: '/x/eleven.env' }, deps), { value: 'from-file', where: 'ファイル /x/eleven.env' });
  });

  test('ファイルにも無ければ、保存済み（macOS のキーチェーン classlab-skills）を読む', () => {
    const { deps } = fakeDeps({ keychain: 'from-keychain' });
    assert.deepEqual(findKey({}, deps), { value: 'from-keychain', where: '保存済み（キーチェーン classlab-skills か ~/.config/classlab-skills/keys.env）' });
  });

  test('どこにも無ければ null。ダイアログ（osascript）は出さない', () => {
    const { deps, ran } = fakeDeps();
    assert.equal(findKey({}, deps), null);
    assert.ok(!ran.includes('osascript'), ran.join(','));
  });
});
