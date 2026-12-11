#!/usr/bin/env node
// テーマのパターン集（gallery/）を作る（開発用。Mac で実行する。@napi-rs/canvas は Codex に同梱のものを使う）。
//   node scripts/dev/make-gallery.mjs <theme> <deck.json> [--from <番号>]
// - deck.json を build したあとに実行する。deck の build/slides/NN.png を、パターンの番号 from, from+1, … として取り込む。
// - --from を省くと 1 から（パターン集を作り直す）。37 などを指定すると、既存のパターン集に追記する（pop・sunrise に図の型を足すとき）。
// 出力: gallery/thumbs/<番号>-<名前>.jpg（960×540）、gallery/pattern-index.jpg（6 列の一覧）、gallery/pattern-book.pdf（1 パターン 1 ページ・説明つき）。
// パターンの番号・名前・説明は dev/patterns.json。
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadModule } from '../lib/deps.mjs';

const DEV = dirname(fileURLToPath(import.meta.url));
const SKILL = resolve(DEV, '../..');
const PATTERNS = JSON.parse(readFileSync(join(DEV, 'patterns.json'), 'utf8'));
const THUMB = { w: 960, h: 540 };
const INDEX = { cols: 6, cell: 470, gap: 24, margin: 30, label: 56 };
const BOOK = { w: 1600, slideH: 900, caption: 96 };
const FONT = 'Hiragino Sans';

function args() {
  const [theme, deck, ...rest] = process.argv.slice(2);
  if (!theme || !deck) throw new Error('使い方: make-gallery.mjs <theme> <deck.json> [--from <番号>]');
  const i = rest.indexOf('--from');
  const from = i >= 0 ? Number(rest[i + 1]) : 1;
  if (!Number.isInteger(from) || from < 1) throw new Error(`--from は 1 以上の整数です（${rest[i + 1]}）`);
  return { theme, deck: resolve(deck), from };
}

function slidesOf(deckPath, from) {
  const deck = JSON.parse(readFileSync(deckPath, 'utf8'));
  return deck.slides.map((_, i) => {
    const file = join(dirname(deckPath), 'build', 'slides', `${String(i + 1).padStart(2, '0')}.png`);
    if (!existsSync(file)) throw new Error(`${file} がありません（先に deck.mjs build を実行してください）`);
    const pattern = PATTERNS.find((p) => p.no === from + i);
    if (!pattern) throw new Error(`パターン ${from + i} が dev/patterns.json にありません`);
    return { file, pattern };
  });
}

async function writeThumbs(sharp, dir, slides, from) {
  // 作り直すときは古い縮小画像を消す（一覧に、パターン集に無い枚が残らないように）
  if (from === 1) rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const { file, pattern } of slides) {
    await sharp(file).resize(THUMB.w, THUMB.h).jpeg({ quality: 88 }).toFile(join(dir, `${pattern.slug}.jpg`));
  }
}

async function writeIndex(canvasMod, thumbsDir, out) {
  const { createCanvas, loadImage } = canvasMod;
  const files = readdirSync(thumbsDir).filter((f) => /^\d{2}-.+\.jpg$/.test(f)).sort();
  const { cols, cell, gap, margin, label } = INDEX;
  const th = Math.round((cell * 9) / 16);
  const rows = Math.ceil(files.length / cols);
  const c = createCanvas(margin * 2 + cols * cell + (cols - 1) * gap, margin * 2 + rows * (th + label) + (rows - 1) * gap);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, c.width, c.height);
  for (const [i, f] of files.entries()) {
    const x = margin + (i % cols) * (cell + gap);
    const y = margin + Math.floor(i / cols) * (th + label + gap);
    ctx.drawImage(await loadImage(join(thumbsDir, f)), x, y, cell, th);
    ctx.strokeStyle = '#D9DEE3';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, cell, th);
    const p = PATTERNS.find((q) => q.slug === f.replace(/\.jpg$/, ''));
    ctx.fillStyle = '#15181E';
    ctx.font = `bold 28px "${FONT}"`;
    ctx.textAlign = 'center';
    ctx.fillText(p ? `${String(p.no).padStart(2, '0')} ${p.name}` : f, x + cell / 2, y + th + 40);
  }
  writeFileSync(out, await c.encode('jpeg', 90));
  return files.length;
}

async function bookPage(canvasMod, { file, pattern }) {
  const { createCanvas, loadImage } = canvasMod;
  const c = createCanvas(BOOK.w, BOOK.slideH + BOOK.caption);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(await loadImage(file), 0, 0, BOOK.w, BOOK.slideH);
  ctx.fillStyle = '#F3F4F6';
  ctx.fillRect(0, BOOK.slideH, BOOK.w, BOOK.caption);
  const y = BOOK.slideH + 60;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#E8A33D';
  ctx.font = `bold 34px "${FONT}"`;
  ctx.fillText(String(pattern.no).padStart(2, '0'), 56, y);
  ctx.fillStyle = '#15181E';
  ctx.fillText(pattern.name, 120, y);
  const nameW = ctx.measureText(pattern.name).width;
  ctx.fillStyle = '#6B7280';
  const note = `${pattern.desc}　／　${pattern.use}　／　layout: ${pattern.layout}`;
  const room = BOOK.w - (120 + nameW + 40) - 40;
  let size = 24;
  do {
    ctx.font = `${size}px "${FONT}"`;
    size -= 1;
  } while (ctx.measureText(note).width > room && size > 14);
  ctx.fillText(note, 120 + nameW + 40, y);
  return c.encode('jpeg', 88);
}

async function writeBook(pdfLib, canvasMod, slides, out, from) {
  const { PDFDocument } = pdfLib;
  if (from > 1 && !existsSync(out)) throw new Error(`追記先の ${out} がありません（--from を省いて作り直してください）`);
  const doc = from > 1 ? await PDFDocument.load(readFileSync(out)) : await PDFDocument.create();
  if (doc.getPageCount() < from - 1) throw new Error(`パターン集が ${doc.getPageCount()} ページしかなく、${from} 番から追記すると番号がずれます`);
  // 追記をやり直しても重ならないよう、from 番目以降のページは消してから足す
  while (doc.getPageCount() > from - 1) doc.removePage(doc.getPageCount() - 1);
  const ref = doc.getPageCount() ? doc.getPage(0).getSize() : { width: BOOK.w * 0.75, height: (BOOK.slideH + BOOK.caption) * 0.75 };
  for (const s of slides) {
    const img = await doc.embedJpg(await bookPage(canvasMod, s));
    const scale = ref.width / img.width;
    const page = doc.addPage([ref.width, img.height * scale]);
    page.drawImage(img, { x: 0, y: 0, width: ref.width, height: img.height * scale });
  }
  writeFileSync(out, await doc.save());
  return doc.getPageCount();
}

const { theme, deck, from } = args();
const gallery = join(SKILL, 'themes', theme, 'gallery');
if (!existsSync(join(SKILL, 'themes', theme, 'theme.json'))) throw new Error(`テーマ ${theme} がありません`);
const [sharp, canvasMod, pdfLib] = await Promise.all([loadModule('sharp').then((m) => m.default || m), loadModule('@napi-rs/canvas'), loadModule('pdf-lib')]);
if (!canvasMod.GlobalFonts.families.some((f) => f.family === FONT)) throw new Error(`字体 ${FONT} がありません（Mac で実行してください）`);
const slides = slidesOf(deck, from);
await writeThumbs(sharp, join(gallery, 'thumbs'), slides, from);
const total = await writeIndex(canvasMod, join(gallery, 'thumbs'), join(gallery, 'pattern-index.jpg'));
const pages = await writeBook(pdfLib, canvasMod, slides, join(gallery, 'pattern-book.pdf'), from);
console.error(`${theme}: ${slides.length} パターンを取り込み、一覧 ${total} パターン・パターン集 ${pages} ページにしました（${gallery}）`);
