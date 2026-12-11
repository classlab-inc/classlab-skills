// 照合: 日本語で使わない中国語の簡体字が、指定外で読み取られたら「不一致」にする。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadModule } from '../lib/deps.mjs';
import { ensureOcr } from '../lib/ocr.mjs';
import { qaSlide } from '../lib/qa.mjs';
import { findChineseGlyphs } from '../lib/text-match.mjs';
import { ZH_HANS } from '../lib/zh-hans.mjs';

const item = (text, conf = 0.95) => ({ text, conf, x: 0.1, y: 0.1, w: 0.3, h: 0.05 });

test('ZH_HANS は指定の簡体字を含み、日本語でも同じ形で使う字は含まない', () => {
  for (const ch of '证须说这们个为时对发开关门见实现问题') assert.ok(ZH_HANS.has(ch), ch);
  for (const ch of '会国学体点来写号区内数当担条称画面黄将機機準説証須見時対発開関門実現問題') assert.ok(!ZH_HANS.has(ch), ch);
});

test('ZH_HANS は「个」を除いて Shift_JIS で表せない字だけ（日本語で使いうる字を入れない）', () => {
  const decoder = new TextDecoder('shift_jis', { fatal: true });
  const jis = new Set();
  for (let a = 0x81; a <= 0xfc; a++) {
    if (a > 0x9f && a < 0xe0) continue;
    for (let b = 0x40; b <= 0xfc; b++) {
      try {
        for (const c of decoder.decode(new Uint8Array([a, b]))) jis.add(c);
      } catch {
        // 割り当ての無い符号は飛ばす
      }
    }
  }
  assert.ok(jis.has('説') && jis.has('随'), 'Shift_JIS の表を作れている');
  assert.deepEqual([...ZH_HANS].filter((c) => jis.has(c)), ['个']);
});

test('findChineseGlyphs は読み取りに出た簡体字を返す（指定外の保证・指定の中の必须・这个）', () => {
  const found = findChineseGlyphs([item('保证協会の名称'), item('氏名必须'), item('这个'), item('転記をなくす')], ['氏名必須', '転記をなくす']);
  assert.deepEqual(found.map((f) => f.char), ['证', '须', '这', '个']);
  assert.deepEqual(found.map((f) => f.text), ['保证協会の名称', '氏名必须', '这个', '这个']);
});

test('findChineseGlyphs は指定どおりの行の中の、cjk-variants にある字（文字認識の読み誤り）は数えない', () => {
  // 実例: 太字の「単位：万円」を「单位：万円」と読んだ（長栄-段階導入の予算 8 枚目、確からしさ 0.94）
  assert.deepEqual(findChineseGlyphs([item('单位：万円'), item('本番と同じ変换')], ['単位：万円', '本番と同じ変換']), []);
  // 指定に無い行なら、cjk-variants にある字でも数える
  assert.deepEqual(findChineseGlyphs([item('单位：万円')], ['転記をなくす']).map((f) => f.char), ['单']);
});

test('findChineseGlyphs は指定（expect・optional）に元からある字は数えない', () => {
  assert.deepEqual(findChineseGlyphs([item('简体字の这')], ['简体字の这']), []);
  assert.deepEqual(findChineseGlyphs([item('中文: 这个')], [], ['中文: 这个']), []);
});

test('findChineseGlyphs は確からしさの低い読み取りと 1 字だけの読み取り（アイコンの読み誤り）を数えない', () => {
  assert.deepEqual(findChineseGlyphs([item('保证協会', 0.3)], []), []);
  assert.deepEqual(findChineseGlyphs([item('园'), item('图“')], []), []);
});

test('findChineseGlyphs は繁体字（說）と日本の字体は数えない（太字の「説」を「說」と読むことがあるため）', () => {
  assert.deepEqual(findChineseGlyphs([item('AI重說'), item('AI重説の説明')], ['AI重説']), []);
});

// 実際の文字認識で確かめる（日本の字体で描いた枚は ok のまま、簡体字で描いた枚は不一致）
const sharp = await loadModule('sharp');
const ocr = await ensureOcr();
const THEME = { zones: {} };

async function slideImage(lines) {
  const dir = mkdtempSync(join(tmpdir(), 'ai-slide-zh-'));
  const p = join(dir, 'raw.png');
  const body = lines.map((l, i) => `<text x="120" y="${260 + i * 160}" font-family="Hiragino Sans, Yu Gothic, Noto Sans JP, sans-serif" font-size="96" font-weight="700" fill="#15181E">${l}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><rect width="100%" height="100%" fill="#FFFFFF"/>${body}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(p);
  return p;
}

test('qaSlide: 日本の字体で描いた枚は、簡体字の指摘を出さない', async () => {
  const raw = await slideImage(['申込書の項目は必須です', '保証協会の名前を入れる']);
  const built = { expect: ['申込書の項目は必須です', '保証協会の名前を入れる'], zone: 'none' };
  const qa = await qaSlide({ ocr, raw, built, theme: THEME });
  assert.ok(!qa.issues.some((i) => i.includes('中国語')), qa.issues.join('\n'));
  assert.equal(qa.status, 'ok', qa.issues.join('\n'));
});

test('qaSlide: 簡体字が混ざった枚は「不一致」にし、「中国語の字体が混ざっている」を出す', async () => {
  const raw = await slideImage(['申込書の項目は必须です', '这个保证协会的名称']);
  const built = { expect: ['申込書の項目は必須です'], zone: 'none' };
  const qa = await qaSlide({ ocr, raw, built, theme: THEME });
  assert.equal(qa.status, 'fail', qa.issues.join('\n'));
  const issue = qa.issues.find((i) => i.includes('中国語の字体が混ざっている'));
  assert.ok(issue, qa.issues.join('\n'));
  assert.match(issue, /须/);
  assert.match(issue, /这/);
});
