// 声の設定の読み方（scripts/lib/voice-presets.mjs）。スキルに同梱した既定（voices.json）に、~/.config/tech-explainer/voices.json の
// 同じ名前の声だけを丸ごと重ねる。ほかの人が設定を置かなくても、同梱の声（同じ voiceId・モデル・設定）で同じ声になるように
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readVoices, pickVoice, sameVoice, BUNDLED_VOICES } from '../../scripts/lib/voice-presets.mjs';
import { voiceHash } from '../../scripts/lib/voice-plan.mjs';

const A = { engine: 'elevenlabs', voiceId: 'bundled-a', model: 'eleven_v4', languageCode: 'ja', settings: { stability: 0.5, similarity_boost: 0.75 } };
const B = { ...A, voiceId: 'bundled-b' };
function inTmp(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'te-voices-'));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}
const write = (dir, name, value) => { const f = join(dir, name); writeFileSync(f, typeof value === 'string' ? value : JSON.stringify(value)); return f; };

describe('readVoices', () => {
  test('手元の設定が無ければ、同梱の既定だけを使う（どの声も「同梱」）', () => inTmp(dir => {
    const r = readVoices({ bundled: write(dir, 'b.json', { harune: A, yusuke: B }), user: join(dir, 'none.json') });
    assert.deepEqual(r.presets, { harune: A, yusuke: B });
    assert.deepEqual(r.sources, { harune: 'bundled', yusuke: 'bundled' });
  }));

  test('手元の設定の同じ名前の声は、項目ごとではなく丸ごと置き換える（ハッシュが手元の値だけで決まる）', () => inTmp(dir => {
    const mine = { engine: 'elevenlabs', voiceId: 'mine', model: 'eleven_v4', settings: { stability: 0.9 } };
    const r = readVoices({ bundled: write(dir, 'b.json', { harune: A, yusuke: B }), user: write(dir, 'u.json', { harune: mine }) });
    assert.deepEqual(r.presets.harune, mine);
    assert.deepEqual(r.presets.yusuke, B);
    assert.deepEqual(r.sources, { harune: 'user', yusuke: 'bundled' });
  }));

  test('手元の設定だけにある声も使える', () => inTmp(dir => {
    const r = readVoices({ bundled: write(dir, 'b.json', { harune: A }), user: write(dir, 'u.json', { mine: B }) });
    assert.deepEqual(Object.keys(r.presets).sort(), ['harune', 'mine']);
    assert.equal(r.sources.mine, 'user');
  }));

  test('JSON として読めない設定は、ファイルの場所を出して止まる（中身は出さない）', () => inTmp(dir => {
    const user = write(dir, 'u.json', '{ "harune": { "voiceId": "secret-ish" ');
    assert.throws(() => readVoices({ bundled: write(dir, 'b.json', { harune: A }), user }), e => {
      assert.match(e.message, /声の設定が JSON として読めません/);
      assert.ok(e.message.includes(user));
      assert.ok(!e.message.includes('secret-ish'));
      return true;
    });
  }));

  test('声の形が違う（voiceId・model・settings が無い、engine が elevenlabs でない）と、声の名前と足りない項目を出して止まる', () => inTmp(dir => {
    const bundled = write(dir, 'b.json', { harune: A });
    for (const [bad, word] of [[{ ...A, voiceId: '' }, 'voiceId'], [{ ...A, model: undefined }, 'model'], [{ ...A, settings: 'x' }, 'settings'], [{ ...A, engine: 'say' }, 'engine']]) {
      const user = write(dir, 'u.json', { harune: bad });
      assert.throws(() => readVoices({ bundled, user }), e => (assert.match(e.message, /harune/), assert.ok(e.message.includes(word), e.message), true));
    }
  }));
});

describe('pickVoice', () => {
  test('名前の声を返す。無ければ使える名前を並べて止まる', () => {
    const voices = { presets: { harune: A, yusuke: B }, sources: { harune: 'bundled', yusuke: 'bundled' } };
    assert.deepEqual(pickVoice(voices, 'yusuke'), B);
    assert.throws(() => pickVoice(voices, 'nobody'), /声 nobody がありません（harune・yusuke）/);
  });
  test('Object の元からある名前（constructor・toString・__proto__）を声として返さない', () => {
    const voices = { presets: { harune: A }, sources: { harune: 'bundled' } };
    for (const name of ['constructor', 'toString', '__proto__']) assert.throws(() => pickVoice(voices, name), /がありません/);
  });
});

describe('sameVoice', () => {
  test('声が同じになる値（voiceId・model・languageCode・settings・context）だけを比べる', () => {
    assert.equal(sameVoice(A, { ...A }), true);
    assert.equal(sameVoice(A, { ...A, note: 'メモ' }), true);
    assert.equal(sameVoice(A, { ...A, voiceId: 'x' }), false);
    assert.equal(sameVoice(A, { ...A, settings: { stability: 0.5, similarity_boost: 0.7 } }), false);
    assert.equal(sameVoice(A, { ...A, context: true }), false);
  });
  test('settings の項目の順が違うと、ハッシュ（作った声の名前）が変わるので「違う」とする', () => {
    const swapped = { ...A, settings: { similarity_boost: 0.75, stability: 0.5 } };
    assert.notEqual(voiceHash(A, 'よみ'), voiceHash(swapped, 'よみ'));
    assert.equal(sameVoice(A, swapped), false);
  });
});

describe('同梱の既定（voices.json）', () => {
  test('harune と yusuke があり、どちらも ElevenLabs の声の形（voiceId・model・languageCode ja・settings）', () => {
    const presets = JSON.parse(readFileSync(BUNDLED_VOICES, 'utf8'));
    assert.deepEqual(Object.keys(presets).sort(), ['harune', 'yusuke']);
    for (const p of Object.values(presets)) {
      assert.equal(p.engine, 'elevenlabs');
      assert.match(p.voiceId, /^[A-Za-z0-9]{20}$/);
      assert.equal(p.model, 'eleven_v4');
      assert.equal(p.languageCode, 'ja');
      assert.deepEqual(Object.keys(p.settings), ['stability', 'similarity_boost']);
    }
  });
});
