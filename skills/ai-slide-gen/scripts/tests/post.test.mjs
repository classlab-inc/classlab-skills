import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { loadModule } from '../lib/deps.mjs';
import { contactSheet, finalize, imageSize, importImage, logoLockup, makePdf, svgFill, toPdfJpeg, zoneStats } from '../lib/post.mjs';
import { buildSlide } from '../lib/layouts.mjs';
import { loadTheme } from '../lib/theme.mjs';

const POP = await loadTheme('pop');
const SUNRISE = await loadTheme('sunrise');
const sharp = await loadModule('sharp');

const PAIR = {
  logos: [
    { logo: 'classlab', height: 30, light: 'color', dark: 'white', bg: { yellow: 'black' } },
    { logo: 'horizontal', height: 36 },
  ],
  logoGap: 18,
  divider: { width: 2, color: { light: '#15181E', dark: '#FFFFFF' } },
};

const logoFiles = (lock) => lock.logos.map((l) => basename(l.path));
const tmp = () => mkdtempSync(join(tmpdir(), 'ai-slide-gen-post-'));

async function plain(dir, name, size, color = '#F7F8F8') {
  const p = join(dir, name);
  const [width, height] = size.split('x').map(Number);
  await sharp({ create: { width, height, channels: 3, background: color } }).png().toFile(p);
  return p;
}

// 2 枚の画像で色が変わった画素の数
async function changedPixels(a, b) {
  const [x, y] = await Promise.all([sharp(a).raw().toBuffer(), sharp(b).removeAlpha().raw().toBuffer()]);
  let n = 0;
  for (let i = 0; i < x.length; i += 3) if (x[i] !== y[i] || x[i + 1] !== y[i + 1] || x[i + 2] !== y[i + 2]) n++;
  return n;
}

test('ロゴを 1 つだけ指定した書き方でも、明暗に合う色のロゴを置ける', async () => {
  const r = await logoLockup({ logo: 'horizontal', height: 40 }, { theme: POP, tone: 'light', bg: 'light' });
  assert.deepEqual(logoFiles(r), ['anachro-horizontal-navy.png']);
  assert.equal(r.h, 40);
  assert.equal(r.w, Math.round((1994 * 40) / 385));
  const fixed = await logoLockup({ logo: 'horizontal', height: 40, color: 'navy' }, { theme: POP, tone: 'dark', bg: 'dark' });
  assert.deepEqual(logoFiles(fixed), ['anachro-horizontal-navy.png']);
});

test('ClassLab と ANACHRO を区切り線つきで並べ、幅は各ロゴと余白の合計、高さは大きい方', async () => {
  const r = await logoLockup(PAIR, { theme: POP, tone: 'light', bg: 'light' });
  assert.deepEqual(logoFiles(r), ['classlab-horizontal-color.png', 'anachro-horizontal-navy.png']);
  assert.equal(r.rects[0].color, '#15181E');
  const classlabW = Math.round((2534 * 30) / 400);
  assert.equal(r.w, classlabW + 18 + 2 + 18 + Math.round((1994 * 36) / 385));
  assert.equal(r.h, 36);
  assert.equal(r.logos[0].y, 3, '低いロゴは上下中央にそろえる');
  assert.equal(r.logos[1].x, classlabW + 18 + 2 + 18);
});

test('地の色ごとの指定（黄色の地は黒の ClassLab）と、暗い地の白抜きを選び分ける', async () => {
  const yellow = await logoLockup(PAIR, { theme: POP, tone: 'light', bg: 'yellow' });
  assert.deepEqual(logoFiles(yellow), ['classlab-horizontal-black.png', 'anachro-horizontal-navy.png']);
  const dark = await logoLockup(PAIR, { theme: SUNRISE, tone: 'dark', bg: 'dark' });
  assert.deepEqual(logoFiles(dark), ['classlab-horizontal-white.png', 'anachro-horizontal-white.png']);
  assert.equal(dark.rects[0].color, '#FFFFFF');
});

test('ブランドに無いロゴ・色違いを指定したら、使える名前を添えて例外にする', async () => {
  await assert.rejects(logoLockup({ logo: 'nothing', height: 30 }, { theme: POP, tone: 'light', bg: 'light' }), /ロゴ nothing.*horizontal/);
  await assert.rejects(logoLockup({ logo: 'classlab', height: 30, color: 'navy' }, { theme: POP, tone: 'light', bg: 'light' }), /classlab の navy.*color/);
});

test('組み立て結果に地の色（bg）が入る。型の bg が無ければ明暗と同じ', () => {
  assert.equal(buildSlide({ layout: 'cover', heading: '題名' }, POP).bg, 'yellow');
  assert.equal(buildSlide({ layout: 'message', heading: '見出し' }, POP).bg, 'light');
  assert.equal(buildSlide({ layout: 'message', heading: '見出し', tone: 'dark' }, SUNRISE).bg, 'dark');
});

test('テーマ設定: 両テーマの表紙・本文・締めに ClassLab と ANACHRO が並び、黄色の地では ClassLab を黒にする', async () => {
  for (const theme of [POP, SUNRISE]) {
    for (const overlay of ['cover', 'footer', 'closing']) {
      const r = await logoLockup(theme.overlay[overlay], { theme, tone: 'light', bg: 'light' });
      assert.deepEqual(logoFiles(r), ['classlab-horizontal-color.png', 'anachro-horizontal-navy.png'], `${theme.id} ${overlay}`);
    }
  }
  const yellowCover = await logoLockup(POP.overlay.cover, { theme: POP, tone: 'light', bg: 'yellow' });
  assert.deepEqual(logoFiles(yellowCover), ['classlab-horizontal-black.png', 'anachro-horizontal-navy.png']);
});

test('svgFill は rgba を塗りと透明度に分ける', () => {
  assert.equal(svgFill('#15181E'), 'fill="#15181E"');
  assert.equal(svgFill('rgba(13,22,31,0.3)'), 'fill="rgb(13,22,31)" fill-opacity="0.3"');
});

test('仕上げ: 両テーマとも、表紙・本文・締めのロゴを重ねた 1920×1080 の画像を書き出せる', async () => {
  const dir = tmp();
  const raw = await plain(dir, 'raw.png', '1672x941');
  const base = await plain(dir, 'base.png', '1920x1080');
  for (const theme of [POP, SUNRISE]) {
    for (const overlay of ['cover', 'footer', 'closing']) {
      const out = join(dir, `${theme.id}-${overlay}.png`);
      await finalize({ raw, out, theme, tone: 'light', bg: 'light', overlay, index: 2, total: 10 });
      assert.deepEqual(await imageSize(out), { w: 1920, h: 1080 });
      const changed = await changedPixels(base, out);
      assert.ok(changed > 1000, `${theme.id} ${overlay} にロゴが載っていない（変わった画素 ${changed}）`);
    }
  }
});

test('予約領域の測定: 無地はばらつき 0、半分ずつ白黒ならばらつきが大きい', async () => {
  const dir = tmp();
  const flat = await plain(dir, 'flat.png', '200x100', '#FFFFFF');
  const half = join(dir, 'half.png');
  await sharp({ create: { width: 200, height: 100, channels: 3, background: '#FFFFFF' } })
    .composite([{ input: { create: { width: 100, height: 100, channels: 3, background: '#000000' } }, left: 0, top: 0 }]).png().toFile(half);
  const a = await zoneStats(flat, { x: 0, y: 0, w: 1, h: 1 });
  assert.equal(a.std, 0);
  assert.ok(Math.abs(a.mean - 1) < 1e-9);
  const b = await zoneStats(half, { x: 0, y: 0, w: 1, h: 1 });
  assert.ok(b.std > 0.4, `ばらつき ${b.std}`);
  const right = await zoneStats(half, { x: 0.5, y: 0, w: 0.5, h: 1 });
  assert.equal(right.std, 0, '指定した範囲（右半分の白）だけを測る');
  assert.ok(Math.abs(right.mean - 1) < 1e-9);
});

test('取り込みは透過を白で埋め、一覧画像と PDF を作れる', async () => {
  const dir = tmp();
  const clear = join(dir, 'clear.png');
  await sharp({ create: { width: 160, height: 90, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toFile(clear);
  const imported = await importImage(clear, join(dir, 'imported.png'));
  const meta = await sharp(imported).metadata();
  assert.equal(meta.hasAlpha, false);
  const finals = [await plain(dir, '01.png', '1920x1080'), await plain(dir, '02.png', '1920x1080', '#FBD44D')];
  const sheet = await contactSheet(finals, join(dir, 'sheet.png'));
  assert.deepEqual(await imageSize(sheet), { w: 2 * (480 + 24), h: 270 + 24 + 30 });
  const jpegs = [];
  for (const f of finals) jpegs.push(await toPdfJpeg(f, f.replace('.png', '.jpg')));
  const pdf = await makePdf(jpegs, join(dir, 'deck.pdf'), { title: '試験の資料', author: '株式会社ClassLab.' });
  const { PDFDocument } = await loadModule('pdf-lib');
  const doc = await PDFDocument.load((await import('node:fs')).readFileSync(pdf));
  assert.equal(doc.getPageCount(), 2);
  assert.deepEqual(doc.getPage(0).getSize(), { width: 960, height: 540 });
  assert.equal(doc.getTitle(), '試験の資料');
});

test('ロゴの無いブランド（none）は、ロゴを置かずに高さだけ保つ', async () => {
  const NONE = await loadTheme('pop', { brand: 'none' });
  const lock = await logoLockup(PAIR, { theme: NONE, tone: 'light', bg: 'white' });
  assert.deepEqual(lock.logos, []);
  assert.equal(lock.w, 0);
  assert.equal(lock.h, 36, 'ページ番号の位置がずれないよう、指定の高さを保つ');
  assert.equal(NONE.product, 'このサービス', 'ブランド名が無いときの製品名');
});

test('テーマの既定と違うブランドでは、ブランドに無い種類のロゴは飛ばし、あるロゴだけを並べる', async () => {
  const onlyHorizontal = { ...POP, brandOverridden: true, logos: { horizontal: POP.logos.horizontal } };
  const lock = await logoLockup(PAIR, { theme: onlyHorizontal, tone: 'light', bg: 'white' });
  assert.deepEqual(logoFiles(lock), [basename(POP.logos.horizontal.navy)]);
  assert.deepEqual(lock.rects, [], 'ロゴが 1 つなら区切り線は無い');
});

test('ブランドは deck の brand → AI_SLIDE_BRAND → config → テーマの順で決まる', async () => {
  assert.equal((await loadTheme('pop')).name, 'ANACHRO');
  assert.equal((await loadTheme('pop', { brand: 'none' })).name, '');
  process.env.AI_SLIDE_BRAND = 'none';
  try {
    assert.equal((await loadTheme('pop')).name, '');
    assert.equal((await loadTheme('pop', { brand: 'anachro' })).name, 'ANACHRO');
  } finally {
    delete process.env.AI_SLIDE_BRAND;
  }
  await assert.rejects(loadTheme('pop', { brand: 'no-such-brand' }), /使えるブランド/);
});
