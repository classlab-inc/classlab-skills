// 実際の画面の合成（capture 型）・出典の脚注（sources）・PDF のリンク（built.links）の確認。
// 画像の生成はせず、手元で作った無地の画像を「生成された画像」と「画面の写し」として使う。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadModule } from '../lib/deps.mjs';
import { buildSlide } from '../lib/layouts.mjs';
import { linkListPages, locateLink, placeLinks, resolveDeckLinks } from '../lib/links.mjs';
import { calloutRect, placeCapture } from '../lib/compose.mjs';
import { finalize, makePdf, toPdfJpeg } from '../lib/post.mjs';
import { visibleItems } from '../lib/qa.mjs';
import { matchSlide } from '../lib/text-match.mjs';
import { loadTheme } from '../lib/theme.mjs';
import { CAPTURE_SAMPLES as S } from './fixtures/capture-samples.mjs';

const DECK_MJS = resolve(dirname(fileURLToPath(import.meta.url)), '../deck.mjs');
const POP = await loadTheme('pop');
const TECH = await loadTheme('tech');
const sharp = await loadModule('sharp');
const { PDFDocument, PDFName, PDFArray, PDFDict } = await loadModule('pdf-lib');
const FINAL = { w: 1920, h: 1080 };
const RED = '#FF0000';
const BLUE = '#3366CC';

const tmp = () => mkdtempSync(join(tmpdir(), 'ai-slide-capture-'));
const deckCli = (...args) => spawnSync(process.execPath, [DECK_MJS, ...args], { encoding: 'utf8' });

async function plain(path, w, h, color) {
  await sharp({ create: { width: w, height: h, channels: 3, background: color } }).png().toFile(path);
  return path;
}

async function pixels(path) {
  const { data, info } = await sharp(path).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { at: (x, y) => { const i = (Math.round(y) * info.width + Math.round(x)) * 3; return [data[i], data[i + 1], data[i + 2]]; }, w: info.width, h: info.height };
}

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const near = (rgb, color, tol = 8) => hex(color).every((v, i) => Math.abs(v - rgb[i]) <= tol);

function countIn(px, { x0, y0, x1, y1 }, pred) {
  let n = 0;
  for (let y = Math.round(y0); y < Math.round(y1); y++) for (let x = Math.round(x0); x < Math.round(x1); x++) if (pred(px.at(x, y))) n++;
  return n;
}

async function pdfLinks(file) {
  const doc = await PDFDocument.load(readFileSync(file));
  return doc.getPages().map((page) => {
    const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (!annots) return [];
    return Array.from({ length: annots.size() }, (_, k) => {
      const a = annots.lookup(k, PDFDict);
      const action = a.lookup(PDFName.of('A'), PDFDict);
      const rect = a.lookup(PDFName.of('Rect'), PDFArray).asArray().map((n) => n.asNumber());
      return { uri: action.lookup(PDFName.of('URI')).decodeText(), rect };
    });
  });
}

// ---- 型（プロンプト・照合する文字・合成の指示） ----

test('capture: 枠の範囲には薄い灰色の無地の四角だけを置かせ、見出し・右の説明・番号付きの説明を描かせる', () => {
  const b = buildSlide(S.capture, POP);
  assert.ok(b.prompt.includes('横幅の 4〜66%、上から 22〜88%'), '既定の枠の位置');
  assert.ok(b.prompt.includes(`${POP.v.ghost}の無地の四角`));
  assert.ok(b.prompt.includes('中に何も描かない'));
  for (const l of ['書類を入れるだけ', 'PDFも写真も読める', '書類をここに置く', '読み取りを始める', '1', '2']) assert.ok(b.expect.includes(l), `「${l}」を照合する`);
  assert.ok(b.prompt.includes('人物のイラストは描かない'));
  assert.ok(b.prompt.includes('指定した矢印のほかに矢印を描かない'));
  assert.ok(b.review.length > 0);
  assert.ok(!b.expect.includes('captures/upload.png'), '画像のパスは描かせない');
  assert.ok(!buildSlide(S.capture, TECH).prompt.includes('黄色'), 'テーマ固有の色名を書かない');
});

test('capture: 合成の指示（画像・枠・番号の枠）を built.compose に返す。枠は指定で変えられる', () => {
  const b = buildSlide(S.capture, POP);
  assert.deepEqual(b.compose, {
    image: 'captures/upload.png',
    frame: { x: 4, y: 22, w: 62, h: 66 },
    callouts: [{ n: 1, box: { x: 10, y: 20, w: 50, h: 40 } }, { n: 2, box: { x: 70, y: 80, w: 25, h: 12 } }],
  });
  const left = buildSlide({ ...S.capture, frame: { x: 34, y: 24, w: 62, h: 60 } }, POP);
  assert.deepEqual(left.compose.frame, { x: 34, y: 24, w: 62, h: 60 });
  assert.ok(left.prompt.includes('横幅の 4〜31%'), '枠が右なら説明は左に置く');
  assert.equal(buildSlide({ layout: 'message', heading: '見出し' }, POP).compose, null, 'ほかの型は合成しない');
});

test('capture: link を付けると、枠の範囲をリンクにする（built.links）', () => {
  const b = buildSlide({ ...S.capture, link: { label: 'デモ画面', url: 'https://example.com/demo' } }, POP);
  assert.deepEqual(b.links, [{ label: 'デモ画面', url: 'https://example.com/demo', rect: { x: 0.04, y: 0.22, w: 0.62, h: 0.66 } }]);
  assert.deepEqual(buildSlide({ ...S.capture, link: 'https://example.com/a' }, POP).links[0].url, 'https://example.com/a');
  assert.deepEqual(buildSlide(S.capture, POP).links, []);
});

test('capture: 不正な入力を例外にする', () => {
  const bad = (patch, re) => assert.throws(() => buildSlide({ ...S.capture, ...patch }, POP), re);
  bad({ image: 'captures/upload.gif' }, /png.*jpg/);
  bad({ frame: { x: 4, y: 10, w: 62, h: 66 } }, /frame/);
  bad({ frame: { x: 4, y: 22, w: 62, h: 70 } }, /frame/);
  bad({ frame: { x: 50, y: 22, w: 62, h: 60 } }, /frame/);
  bad({ callouts: Array.from({ length: 7 }, (_, i) => ({ n: i + 1, text: `説明${i}`, box: { x: 0, y: 0, w: 10, h: 10 } })) }, /0〜6/);
  bad({ callouts: [{ n: 1, text: 'a', box: { x: 0, y: 0, w: 10, h: 10 } }, { n: 1, text: 'b', box: { x: 0, y: 0, w: 10, h: 10 } }] }, /重複/);
  bad({ callouts: [{ n: 1, text: 'a', box: { x: 95, y: 0, w: 10, h: 10 } }] }, /box/);
  bad({ callouts: [{ n: 1, text: '', box: { x: 0, y: 0, w: 10, h: 10 } }] }, /text/);
  bad({ link: { label: '危ない', url: 'javascript:alert(1)' } }, /http/);
  bad({ frame: { x: 4, y: 22, w: 92, h: 66 } }, /説明を置く場所/);
  assert.ok(buildSlide({ ...S.capture, frame: { x: 4, y: 22, w: 92, h: 66 }, side: undefined, callouts: [] }, POP), '説明が無ければ枠を広げてよい');
});

// ---- 出典の脚注 ----

test('sources: どの型でも、下から 9%〜13% の帯を空けさせ、照合する文字には入れない', () => {
  const b = buildSlide({ layout: 'message', heading: '見出し', sources: ['総務省「通信利用動向調査」2025'] }, POP);
  assert.ok(b.prompt.includes('下から 9%〜13%'));
  assert.deepEqual(b.sources, ['総務省「通信利用動向調査」2025']);
  assert.ok(!b.expect.some((l) => l.includes('総務省')), 'AI には描かせない');
  const none = buildSlide({ layout: 'message', heading: '見出し' }, POP);
  assert.ok(!none.prompt.includes('下から 9%〜13%'), 'sources が無ければ足さない');
  assert.deepEqual(none.sources, []);
  assert.throws(() => buildSlide({ layout: 'message', heading: '見出し', banner: '帯', sources: ['出典'] }, POP), /banner/);
});

// ---- 照合 ----

test('照合: 枠の中で読めた文字は、指定外として数えない（合成で隠れる）', () => {
  const b = buildSlide(S.capture, POP);
  const items = [
    { text: '書類を入れるだけ', conf: 0.9, x: 0.04, y: 0.05, w: 0.3, h: 0.06 },
    { text: 'ログイン画面のボタン', conf: 0.9, x: 0.2, y: 0.4, w: 0.2, h: 0.04 },
    { text: '関係のない文字', conf: 0.9, x: 0.7, y: 0.8, w: 0.2, h: 0.04 },
  ];
  const shown = visibleItems(items, b);
  assert.deepEqual(shown.map((o) => o.text), ['書類を入れるだけ', '関係のない文字']);
  assert.deepEqual(matchSlide(b.expect, shown, b.optional).extras, ['関係のない文字']);
  assert.equal(visibleItems(items, buildSlide({ layout: 'message', heading: '見出し' }, POP)).length, 3, '合成しない型はそのまま');
});

// ---- 合成（画素の検査） ----

test('合成: 写しを枠に収まるよう縮小して中央に置き、拡大はしない', () => {
  const frame = { x: 76.8, y: 237.6, w: 1190.4, h: 712.8 };
  const p = placeCapture(frame, { w: 1600, h: 1000 });
  assert.ok(Math.abs(p.h - 712.8) < 1 && p.w < frame.w, '縦で決まる');
  assert.ok(Math.abs(p.x - (frame.x + (frame.w - p.w) / 2)) < 1, '左右の中央');
  const small = placeCapture(frame, { w: 400, h: 300 });
  assert.deepEqual([small.w, small.h], [400, 300], '小さい写しは拡大しない（ぼけるため）');
  const r = calloutRect(p, { x: 10, y: 20, w: 50, h: 40 });
  const want = { x: p.x + p.w * 0.1, y: p.y + p.h * 0.2, w: p.w * 0.5, h: p.h * 0.4 };
  for (const k of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(r[k] - want[k]) < 1e-6, `${k}: ${r[k]} / ${want[k]}`);
});

test('合成: 仕上げで枠を無地で埋めて写しを重ね、番号の枠（強調の色）と番号の丸を描く。やり直しても消えない', async () => {
  const dir = tmp();
  const raw = await plain(join(dir, 'raw.png'), 1672, 941, RED);
  const shot = await plain(join(dir, 'shot.png'), 1600, 1000, BLUE);
  const b = buildSlide(S.capture, POP);
  const out = join(dir, 'final.png');
  for (let round = 0; round < 2; round++) {
    await finalize({ raw, out, theme: POP, tone: 'light', bg: 'light', overlay: 'footer', index: 3, total: 9, compose: { ...b.compose, image: shot } });
  }
  const px = await pixels(out);
  const frame = { x: 0.04 * FINAL.w, y: 0.22 * FINAL.h, w: 0.62 * FINAL.w, h: 0.66 * FINAL.h };
  const p = placeCapture(frame, { w: 1600, h: 1000 });
  assert.ok(near(px.at(p.x + p.w / 2, p.y + p.h / 2), BLUE), '写しが中央にある');
  assert.ok(near(px.at(frame.x + 4, frame.y + frame.h / 2), POP.v.c.ghost), '写しの左右の余りは無地（AI が描いたものを隠す）');
  assert.ok(near(px.at(1850, 120), RED), '枠の外は生成した画像のまま');
  const box = calloutRect(p, S.capture.callouts[1].box);
  assert.ok(near(px.at(box.x + box.w / 2, box.y), POP.v.c.hi), '番号の枠の上辺が強調の色');
  const hiInBadge = countIn(px, { x0: box.x - 24, y0: box.y - 24, x1: box.x + 24, y1: box.y + 24 }, (c) => near(c, POP.v.c.hi));
  assert.ok(hiInBadge > 300, `枠の左上に番号の丸（強調の色の画素 ${hiInBadge}）`);
  const dark = countIn(px, { x0: box.x - 12, y0: box.y - 14, x1: box.x + 12, y1: box.y + 14 }, (c) => near(c, POP.v.c.text, 40));
  assert.ok(dark > 20, `丸の中に番号の字（濃い画素 ${dark}）`);
});

test('合成: 写しの画像が無ければ、パスを添えて分かりやすく止める', async () => {
  const dir = tmp();
  const raw = await plain(join(dir, 'raw.png'), 1672, 941, RED);
  const b = buildSlide(S.capture, POP);
  await assert.rejects(
    finalize({ raw, out: join(dir, 'o.png'), theme: POP, tone: 'light', bg: 'light', overlay: 'footer', index: 1, total: 1, compose: { ...b.compose, image: join(dir, 'none.png') } }),
    /画面の写しの画像が見つかりません.*none\.png/,
  );
});

test('出典: 仕上げで、下から 9%〜13% の帯に小さな灰色の文字を重ねる', async () => {
  const dir = tmp();
  const raw = await plain(join(dir, 'raw.png'), 1672, 941, RED);
  const base = { raw, theme: POP, tone: 'light', bg: 'light', overlay: 'footer', index: 2, total: 5 };
  const withSrc = join(dir, 'with.png');
  const without = join(dir, 'without.png');
  await finalize({ ...base, out: withSrc, sources: ['総務省「通信利用動向調査」2025', '自社調べ'] });
  await finalize({ ...base, out: without });
  const band = { x0: 0, y0: 0.87 * FINAL.h, x1: FINAL.w, y1: 0.91 * FINAL.h };
  const notRed = (c) => !near(c, RED, 30);
  const a = countIn(await pixels(withSrc), band, notRed);
  const z = countIn(await pixels(without), band, notRed);
  assert.ok(a > z + 500, `帯に文字がある（${a} / 出典なし ${z}）`);
  const above = { x0: 0, y0: 0.80 * FINAL.h, x1: FINAL.w, y1: 0.865 * FINAL.h };
  assert.equal(countIn(await pixels(withSrc), above, notRed), countIn(await pixels(without), above, notRed), '帯の上にははみ出さない');
});

// ---- リンク ----

test('リンクの位置: 文字認識の結果から label の行を探し、行の中の位置に縮める', () => {
  const items = [
    { text: '受付', x: 0.1, y: 0.3, w: 0.1, h: 0.05 },
    { text: '確認する作業', x: 0.5, y: 0.3, w: 0.3, h: 0.05 },
  ];
  assert.deepEqual(locateLink('受付', items), { x: 0.1, y: 0.3, w: 0.1, h: 0.05 });
  const r = locateLink('作業', items);
  assert.ok(Math.abs(r.x - (0.5 + 0.3 * (4 / 6))) < 1e-9 && Math.abs(r.w - 0.3 * (2 / 6)) < 1e-9, JSON.stringify(r));
  assert.equal(locateLink('見つからない語', items), null);
  const { placed, missing } = placeLinks([{ label: '受付', url: 'https://a.example/' }, { label: '無い', url: 'https://b.example/' }, { label: '枠', url: 'https://c.example/', rect: { x: 0, y: 0, w: 1, h: 1 } }], items);
  assert.deepEqual(placed.map((l) => l.url), ['https://a.example/', 'https://c.example/']);
  assert.deepEqual(missing.map((l) => l.url), ['https://b.example/']);
  assert.throws(() => placeLinks([{ label: '受付', url: 'file:///etc/passwd' }], items), /http/);
});

test('リンクの位置: 資料全体では、位置の無いリンクだけ生成した画像を読み、読めなければ一覧へ回す', async () => {
  const built = [
    { links: [{ label: '受付', url: 'https://a.example/' }, { label: '無い', url: 'https://b.example/' }] },
    { links: [] },
    { links: [{ label: '枠', url: 'https://c.example/', rect: { x: 0.1, y: 0.1, w: 0.2, h: 0.2 } }] },
  ];
  const state = { slides: { 1: { raw: '/r1.png' }, 2: { raw: '/r2.png' }, 3: { raw: '/r3.png' } } };
  const read = [];
  const r = await resolveDeckLinks({ built, state, read: async (p) => { read.push(p); return [{ text: '受付', x: 0.1, y: 0.3, w: 0.1, h: 0.05 }]; } });
  assert.deepEqual(read, ['/r1.png'], '位置の分かっている枚と、リンクの無い枚は読まない');
  assert.deepEqual(r.perPage.map((l) => l.map((x) => x.url)), [['https://a.example/'], [], ['https://c.example/']]);
  assert.deepEqual(r.missing, [{ page: 1, label: '無い', url: 'https://b.example/' }]);
});

test('PDF: リンクを注釈にし、位置の取れないリンクは最後の「リンク一覧」のページに載せる', async () => {
  const dir = tmp();
  const jpg = await toPdfJpeg(await plain(join(dir, '01.png'), 1920, 1080, '#FFFFFF'), join(dir, '01.jpg'));
  const list = await linkListPages({ entries: [{ page: 1, label: '申込の画面', url: 'https://example.com/apply' }], dir, theme: POP });
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].links.map((l) => l.url), ['https://example.com/apply']);
  const out = await makePdf([{ jpg, links: [{ url: 'https://example.com/a', rect: { x: 0.1, y: 0.2, w: 0.3, h: 0.1 } }] }, ...list], join(dir, 'd.pdf'), { title: 't', author: 'a' });
  const links = await pdfLinks(out);
  assert.equal(links.length, 2, 'リンク一覧のページが足される');
  assert.equal(links[0][0].uri, 'https://example.com/a');
  assert.deepEqual(links[0][0].rect.map((n) => Math.round(n)), [96, 378, 384, 432], '左下原点の pt');
  assert.equal(links[1][0].uri, 'https://example.com/apply');
  const page = await pixels(list[0].jpg);
  assert.equal(page.w, 1920);
  assert.ok(countIn(page, { x0: 0, y0: 0, x1: 1920, y1: 400 }, (c) => c[0] < 128) > 500, '一覧のページに文字がある');
  const plainPdf = await makePdf([jpg], join(dir, 'p.pdf'), { title: 't', author: 'a' });
  assert.deepEqual(await pdfLinks(plainPdf), [[]], '今までの呼び方（jpg のパスの配列）も使える');
});

// ---- 通し（deck.mjs check・qa・pdf） ----

function setupDeck(dir, slide) {
  mkdirSync(join(dir, 'captures'), { recursive: true });
  mkdirSync(join(dir, 'build', 'raw'), { recursive: true });
  const deck = join(dir, 'deck.json');
  writeFileSync(deck, JSON.stringify({ title: '合成の試験', theme: 'pop', slides: [slide] }));
  return deck;
}

test('通し: qa と pdf を流しても合成は消えず、PDF に枠のリンクが付く。画像が無ければ check と qa で止める', async () => {
  const dir = tmp();
  const slide = { ...S.capture, sources: ['自社調べ'], link: { label: 'デモ画面', url: 'https://example.com/demo' } };
  const deck = setupDeck(dir, slide);
  await plain(join(dir, 'captures', 'upload.png'), 1600, 1000, BLUE);
  const raw = await plain(join(dir, 'build', 'raw', '01-capture-x.png'), 1672, 941, RED);
  writeFileSync(join(dir, 'build', 'state.json'), JSON.stringify({ slides: { 1: { hash: 'x', layout: 'capture', raw, qa: { status: 'ok', score: 1, extras: 0, issues: [] }, history: [raw] } }, totalCost: 0 }));
  const check = deckCli('check', deck);
  assert.equal(check.status, 0, check.stderr);
  for (const cmd of [['qa', deck], ['pdf', deck, '--allow-issues', '--out', join(dir, 'out.pdf')], ['qa', deck]]) {
    const r = deckCli(...cmd);
    assert.equal(r.status, 0, `${cmd[0]}: ${r.stderr}`);
    const px = await pixels(join(dir, 'build', 'slides', '01.png'));
    const frame = { x: 0.04 * FINAL.w, y: 0.22 * FINAL.h, w: 0.62 * FINAL.w, h: 0.66 * FINAL.h };
    const p = placeCapture(frame, { w: 1600, h: 1000 });
    assert.ok(near(px.at(p.x + p.w / 2, p.y + p.h / 2), BLUE), `${cmd[0]} の後も写しがある`);
  }
  const links = await pdfLinks(join(dir, 'out.pdf'));
  assert.equal(links.length, 1, 'リンクの位置が分かっているので一覧のページは無い');
  assert.equal(links[0][0].uri, 'https://example.com/demo');

  renameSync(join(dir, 'captures', 'upload.png'), join(dir, 'captures', 'moved.png'));
  const checkMissing = deckCli('check', deck);
  assert.equal(checkMissing.status, 1);
  assert.match(checkMissing.stderr, /画面の写しの画像が見つかりません/);
  const qaMissing = deckCli('qa', deck);
  assert.equal(qaMissing.status, 1);
  assert.match(qaMissing.stderr, /画面の写しの画像が見つかりません.*upload\.png/);
  assert.ok(existsSync(raw));
  copyFileSync(join(dir, 'captures', 'moved.png'), join(dir, 'captures', 'upload.png'));
});

// ---- レビューの指摘（2026-12-04） ----

test('出典・リンク一覧: XML で使えない制御文字が入っても止まらない', async () => {
  const dir = tmp();
  const raw = await plain(join(dir, 'raw.png'), 1672, 941, RED);
  await finalize({ raw, out: join(dir, 'o.png'), theme: POP, tone: 'light', bg: 'light', overlay: 'footer', index: 1, total: 1, sources: ['a\u0001b'] });
  const list = await linkListPages({ entries: [{ page: 1, label: 'x\u0002y', url: 'https://example.com/' }], dir, theme: POP });
  assert.equal(list.length, 1);
});

test('sources: 長すぎる出典は 1 行に収まらないので止める', () => {
  assert.throws(() => buildSlide({ layout: 'message', heading: '見出し', sources: ['あ'.repeat(200)] }, POP), /sources/);
});

test('capture: URL として読めない link と、利用者名・パスワード入りの link は型の段階で止める', () => {
  assert.throws(() => buildSlide({ ...S.capture, link: 'http://:' }, POP), /url/);
  assert.throws(() => buildSlide({ ...S.capture, link: 'https://user:pass@example.com/' }, POP), /url/);
});

test('合成: 向き（EXIF）の付いた写真は、向きを直してから置く', async () => {
  const dir = tmp();
  const raw = await plain(join(dir, 'raw.png'), 1672, 941, RED);
  const shot = join(dir, 'rot.jpg');
  // 保存上は横長 1000×600、向き 6（右へ 90 度）なので、見た目は縦長 600×1000
  await sharp({ create: { width: 1000, height: 600, channels: 3, background: BLUE } }).withMetadata({ orientation: 6 }).jpeg().toFile(shot);
  const b = buildSlide(S.capture, POP);
  const out = join(dir, 'o.png');
  await finalize({ raw, out, theme: POP, tone: 'light', bg: 'light', overlay: 'footer', index: 1, total: 1, compose: { ...b.compose, image: shot } });
  const frame = { x: 0.04 * FINAL.w, y: 0.22 * FINAL.h, w: 0.62 * FINAL.w, h: 0.66 * FINAL.h };
  const p = placeCapture(frame, { w: 600, h: 1000 });
  const px = await pixels(out);
  assert.ok(near(px.at(p.x + 6, p.y + p.h / 2), BLUE, 20), '縦長として置かれる（左端の内側が写し）');
  assert.ok(near(px.at(p.x - 6, p.y + p.h / 2), POP.v.c.ghost), '縦長の左の外は無地');
});
