import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { binaryMediaTypeFor, buildUserContent, isSensitivePath, toDisplayPath } from '../lib/content.mjs';

test('画像と PDF は拡張子からメディアタイプを判定する', () => {
  assert.equal(binaryMediaTypeFor('shot.PNG'), 'image/png');
  assert.equal(binaryMediaTypeFor('a/b/photo.jpeg'), 'image/jpeg');
  assert.equal(binaryMediaTypeFor('doc.pdf'), 'application/pdf');
  assert.equal(binaryMediaTypeFor('main.ts'), undefined);
});

test('添付なしならテキストパート 1 つだけ', () => {
  assert.deepEqual(buildUserContent({ prompt: '質問' }), [{ type: 'text', text: '質問' }]);
});

test('テキストファイルは path 付きタグで包み、プロンプトは末尾に置く', () => {
  const content = buildUserContent({
    prompt: 'レビューして',
    files: [{ path: 'src/a.ts', data: Buffer.from('const a = 1;') }],
  });
  assert.equal(content.length, 2);
  assert.deepEqual(content[0], {
    type: 'text',
    text: '<file path="src/a.ts">\nconst a = 1;\n</file>',
  });
  assert.deepEqual(content[1], { type: 'text', text: 'レビューして' });
});

test('画像はファイルパートとしてバイナリのまま渡す', () => {
  const data = Buffer.from([0x89, 0x50]);
  const [part] = buildUserContent({ prompt: 'これは何？', files: [{ path: 'x.png', data }] });
  assert.deepEqual(part, { type: 'file', mediaType: 'image/png', data });
});

test('stdin の内容はファイルの後・プロンプトの前に入る', () => {
  const content = buildUserContent({
    prompt: '要約して',
    files: [{ path: 'a.md', data: Buffer.from('A') }],
    stdinText: 'diff --git',
  });
  assert.deepEqual(
    content.map((part) => part.text),
    ['<file path="a.md">\nA\n</file>', '<stdin>\ndiff --git\n</stdin>', '要約して'],
  );
});

test('空の stdin は無視する', () => {
  assert.equal(buildUserContent({ prompt: 'q', stdinText: '  \n' }).length, 1);
});

test('機密ファイルらしいパスを判定する', () => {
  for (const path of ['.env', 'app/.env.local', 'ssh-key.pem', 'server.key', '/Users/x/.ssh/id_ed25519', 'credentials/sf.json', 'gcp-credentials.json', '.netrc']) {
    assert.equal(isSensitivePath(path), true, path);
  }
  for (const path of ['.env.example', 'src/credentials.ts', 'README.md', 'docs/keyboard.md']) {
    assert.equal(isSensitivePath(path), false, path);
  }
});

test('添付のパス表記は cwd 配下なら相対、外なら basename にする', () => {
  assert.equal(toDisplayPath('/repo/src/a.ts', '/repo'), 'src/a.ts');
  assert.equal(toDisplayPath('src/a.ts', '/repo'), 'src/a.ts');
  assert.equal(toDisplayPath('/Users/me/secret/plan.md', '/repo'), 'plan.md');
});
