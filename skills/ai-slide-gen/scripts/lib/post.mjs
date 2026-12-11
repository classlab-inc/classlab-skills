// 仕上げ（縮小・ロゴとページ番号の合成・予約領域の測定・一覧画像・PDF）。
// sharp と pdf-lib で行うので、Mac・Windows で同じに動く（ImageMagick などの導入が要らない）。
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadModule } from './deps.mjs';
import { captureInputs, sourcesInputs } from './compose.mjs';
import { annotateLinks } from './links.mjs';

const PDF_PAGE = { w: 960, h: 540 }; // 13.333×7.5 インチ（PowerPoint の 16:9 と同じ大きさ）を pt で
// ページ番号と一覧画像の数字は、同梱の字形（lib/glyphs/。dev/make-assets.mjs で Avenir Next Bold から作る）を並べて描く。
// 実行時に字体を使わないので、Mac と Windows で同じ見た目になる
const GLYPH_DIR = join(dirname(fileURLToPath(import.meta.url)), 'glyphs');
const GLYPHS = JSON.parse(readFileSync(join(GLYPH_DIR, 'glyphs.json'), 'utf8'));
const WHITE = '#ffffff';
const SHEET = { cols: 4, tileW: 480, tileH: 270, pad: 12, label: 30, size: 18, bg: '#1A1F26', fg: '#B8BCC2' };
const NO_LAYERS = { logos: [], rects: [], texts: [] };

const sharp = () => loadModule('sharp');

export function parseSize(s) {
  const m = String(s).match(/^(\d+)x(\d+)$/);
  if (!m) throw new Error(`サイズの形式が不正です: ${s}`);
  return { w: Number(m[1]), h: Number(m[2]) };
}

export async function imageSize(path) {
  const m = await (await sharp())(path).metadata();
  return { w: m.width, h: m.height };
}

function pageLabel(o, index, total) {
  const fmt = o.pageFormat || '{n} / {total}';
  return fmt.replace('{n}', String(index).padStart(2, '0')).replace('{total}', String(total).padStart(2, '0'));
}

// ロゴの色違いを選ぶ。地の色ごとの指定（bg）＞固定の色（color）＞明暗ごとの指定（light / dark）＞明るい地は濃紺・暗い地は白
function logoPath(theme, item, { tone, bg }) {
  const set = theme.logos[item.logo];
  if (!set) throw new Error(`ロゴ ${item.logo} がブランドにありません（使えるロゴ: ${Object.keys(theme.logos).join(', ')}）`);
  const variant = item.bg?.[bg] || item.color || item[tone] || (tone === 'light' ? 'navy' : 'white');
  if (!set[variant]) throw new Error(`ロゴ ${item.logo} の ${variant} がありません（使える色: ${Object.keys(set).join(', ')}）`);
  return set[variant];
}

// 色の指定（#RRGGBB か rgba(r,g,b,a)）を SVG の塗りにする
export function svgFill(color) {
  const m = String(color).match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/);
  return m ? `fill="rgb(${m[1]},${m[2]},${m[3]})" fill-opacity="${m[4]}"` : `fill="${color}"`;
}

// ロゴの並び。logos（左から順に、間に余白と区切り線）か、logo 1 つ。位置はまとまりの左上からの相対で、高さの違うロゴは上下中央にそろえる
// テーマの既定と違うブランドを選んだときは、ブランドに無い種類のロゴは飛ばす（ロゴの無い none や、ロゴが 1 種類だけの自社ブランドでも
// 使えるように。2026-11-29）。テーマの既定のブランドでは、書き間違いに気づけるよう今までどおり止める
export async function logoLockup(o, { theme, tone, bg }) {
  const s = await sharp();
  const requested = o.logos || [{ logo: o.logo, height: o.height, color: o.color }];
  const wanted = theme.brandOverridden ? requested.filter((item) => theme.logos[item.logo]) : requested;
  if (!wanted.length) return { logos: [], rects: [], w: 0, h: Math.max(0, ...requested.map((it) => it.height || 0)) };
  const items = await Promise.all(wanted.map(async (item) => {
    const path = logoPath(theme, item, { tone, bg });
    const m = await s(path).metadata();
    return { path, h: item.height, w: Math.round((m.width * item.height) / m.height) };
  }));
  const h = Math.max(...items.map((it) => it.h));
  const gap = o.logoGap ?? 20;
  const div = o.divider;
  const logos = [];
  const rects = [];
  let x = 0;
  items.forEach((it, i) => {
    if (i > 0) {
      x += gap;
      if (div) {
        const dh = Math.round(h * (div.ratio || 0.8));
        rects.push({ x, y: Math.round((h - dh) / 2), w: div.width || 2, h: dh, color: div.color?.[tone] || '#15181E' });
        x += (div.width || 2) + gap;
      }
    }
    logos.push({ path: it.path, x, y: Math.round((h - it.h) / 2), w: it.w, h: it.h });
    x += it.w;
  });
  return { logos, rects, w: x, h };
}

const place = (lock, x, y) => ({
  logos: lock.logos.map((l) => ({ ...l, x: l.x + x, y: l.y + y })),
  rects: lock.rects.map((r) => ({ ...r, x: r.x + x, y: r.y + y })),
});

// フッター。layout: right（右下にページ番号・区切り線・ロゴ）／ split（左下にロゴ、右下にページ番号、上に細い線）
async function footerLayers({ theme, tone, bg, index, total, final }) {
  const o = theme.overlay.footer;
  const lock = await logoLockup(o, { theme, tone, bg });
  const top = final.h - o.bottom - lock.h;
  const text = { text: pageLabel(o, index, total), size: o.pageSize, color: o.pageColor?.[tone] || '#6B7280', midY: top + lock.h / 2 };
  const rects = [];
  if (o.rule) {
    const width = o.rule.width || 2;
    rects.push({ x: o.side, y: final.h - o.rule.bottom - width / 2, w: final.w - o.side * 2, h: width, color: o.rule.color });
  }
  // ロゴが 1 つも無いブランドは、ページ番号だけを右下に置く（区切り線は引かない）
  if (!lock.logos.length) return { logos: [], rects, texts: [{ ...text, right: final.w - o.side }] };
  if (o.layout === 'split') {
    const placed = place(lock, o.side, top);
    return { logos: placed.logos, rects: [...rects, ...placed.rects], texts: [{ ...text, right: final.w - o.side }] };
  }
  const logoX = final.w - o.side - lock.w;
  const lineX = logoX - o.gap;
  const placed = place(lock, logoX, top);
  rects.push({ x: lineX - 0.75, y: top + 3, w: 1.5, h: lock.h - 6, color: o.lineColor?.[tone] || 'rgba(13,22,31,0.3)' });
  return { logos: placed.logos, rects: [...rects, ...placed.rects], texts: [{ ...text, right: lineX - o.gap }] };
}

// 表紙と締めのロゴ。left があれば左寄せ、無ければ中央。
async function placedLayers(o, ctx) {
  const lock = await logoLockup(o, ctx);
  const x = o.left ?? Math.round((ctx.final.w - lock.w) / 2);
  return { ...place(lock, x, o.top), texts: [] };
}

// 字形を並べて文字列の画像にする（size は字体の大きさ px。高さは字体の行の高さ）
export async function renderText({ text, size, color }) {
  const s = await sharp();
  const scale = size / GLYPHS.size;
  const h = Math.round(GLYPHS.height * scale);
  const parts = [];
  let x = 0;
  for (const ch of String(text)) {
    const g = GLYPHS.glyphs[ch];
    if (!g) throw new Error(`ページ番号に使えない文字です: 「${ch}」（使えるのは ${Object.keys(GLYPHS.glyphs).join('')}）`);
    if (g.file) parts.push({ input: await s(join(GLYPH_DIR, g.file)).resize({ height: h }).png().toBuffer(), left: Math.round(x), top: 0 });
    x += g.advance * scale;
  }
  const w = Math.max(1, Math.ceil(x));
  const clear = { r: 0, g: 0, b: 0, alpha: 0 };
  const mask = await s({ create: { width: w, height: h, channels: 4, background: clear } }).composite(parts).png().toBuffer();
  const input = await s({ create: { width: w, height: h, channels: 4, background: color } }).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  return { input, w, h };
}

// 重ねるもの（線・ロゴ・文字）を sharp の composite の入力にする
async function compositeInputs({ logos, rects, texts }, final) {
  const s = await sharp();
  const inputs = [];
  if (rects.length) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${final.w}" height="${final.h}">${rects.map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" ${svgFill(r.color)}/>`).join('')}</svg>`;
    inputs.push({ input: Buffer.from(svg), left: 0, top: 0 });
  }
  for (const l of logos) inputs.push({ input: await s(l.path).resize({ height: l.h }).png().toBuffer(), left: Math.round(l.x), top: Math.round(l.y) });
  for (const t of texts) {
    const img = await renderText(t);
    inputs.push({ input: img.input, left: Math.round(t.right - img.w), top: Math.round(t.midY - img.h / 2) });
  }
  return inputs;
}

async function overlayLayers(overlay, ctx) {
  if (overlay === 'footer') return footerLayers(ctx);
  if (overlay === 'cover') return placedLayers(ctx.theme.overlay.cover, ctx);
  if (overlay === 'closing') return placedLayers(ctx.theme.overlay.closing, ctx);
  return NO_LAYERS;
}

// raw（生成画像）→ final（仕上がり PNG）。overlay: footer | cover | closing | none。bg は地の色（ロゴの色違いの選択に使う）
// compose（capture 型の画面の写し。image は絶対パス）と sources（出典）は、ロゴとページ番号より下に重ねる
export async function finalize({ raw, out, theme, tone, bg, overlay, index, total, compose = null, sources = [] }) {
  const final = parseSize(theme.canvas.final);
  const layers = await overlayLayers(overlay, { theme, tone, bg: bg || tone, index, total, final });
  const below = compose ? await captureInputs(compose, { theme, final }) : [];
  const inputs = [...below, ...sourcesInputs(sources, { theme, final, overlay }), ...(await compositeInputs(layers, final))];
  await (await sharp())(raw).flatten({ background: WHITE }).resize(final.w, final.h, { fit: 'fill', kernel: 'lanczos3' }).composite(inputs).png().toFile(out);
  return out;
}

// 予約領域（割合で指定）の明るさの平均とばらつき（0〜1）
export async function zoneStats(raw, zone) {
  const { w, h } = await imageSize(raw);
  const left = Math.round(w * zone.x);
  const top = Math.round(h * zone.y);
  const width = Math.min(Math.round(w * zone.w), w - left);
  const height = Math.min(Math.round(h * zone.h), h - top);
  // sharp の stats() は切り出しを反映せず画像全体で計算するので、切り出した画素から求める
  const data = await (await sharp())(raw).extract({ left, top, width, height }).greyscale().raw().toBuffer();
  let sum = 0;
  for (const v of data) sum += v;
  const mean = sum / data.length;
  let sq = 0;
  for (const v of data) sq += (v - mean) ** 2;
  return { mean: mean / 255, std: Math.sqrt(sq / data.length) / 255 };
}

// スクリプトの外で生成した画像を取り込む。透過があれば白で埋めて PNG にする
export async function importImage(src, out) {
  await (await sharp())(src).flatten({ background: WHITE }).png().toFile(out);
  return out;
}

// 文字認識の読み直し用に、拡大・縮小した画像を書き出す
export async function scaleImage(src, out, percent) {
  const { w } = await imageSize(src);
  await (await sharp())(src).resize({ width: Math.round((w * percent) / 100) }).png().toFile(out);
  return out;
}

export async function toPdfJpeg(finalPng, outJpg) {
  await (await sharp())(finalPng).flatten({ background: WHITE }).jpeg({ quality: 90, chromaSubsampling: '4:2:0' }).toFile(outJpg);
  return outJpg;
}

export async function contactSheet(files, out) {
  const s = await sharp();
  const cellW = SHEET.tileW + SHEET.pad * 2;
  const cellH = SHEET.tileH + SHEET.pad * 2 + SHEET.label;
  const inputs = [];
  for (const [i, f] of files.entries()) {
    const x = (i % SHEET.cols) * cellW + SHEET.pad;
    const y = Math.floor(i / SHEET.cols) * cellH + SHEET.pad;
    inputs.push({ input: await s(f).resize(SHEET.tileW, SHEET.tileH, { fit: 'inside' }).png().toBuffer(), left: x, top: y });
    const label = await renderText({ text: basename(f, extname(f)), size: SHEET.size, color: SHEET.fg });
    inputs.push({ input: label.input, left: Math.round(x + (SHEET.tileW - label.w) / 2), top: y + SHEET.tileH + 4 });
  }
  const width = Math.min(SHEET.cols, files.length) * cellW;
  const height = Math.ceil(files.length / SHEET.cols) * cellH;
  await s({ create: { width, height, channels: 3, background: SHEET.bg } }).composite(inputs).png().toFile(out);
  return out;
}

// pages: jpg のパスか { jpg, links }（links は [{ url, rect }]。rect は画面に対する 0〜1）の配列
export async function makePdf(pages, out, { title, author }) {
  const lib = await loadModule('pdf-lib');
  const pdf = await lib.PDFDocument.create();
  pdf.setTitle(title);
  pdf.setAuthor(author);
  pdf.setCreator('ai-slide-gen');
  pdf.setProducer('ai-slide-gen');
  for (const p of pages) {
    const { jpg, links = [] } = typeof p === 'string' ? { jpg: p } : p;
    const image = await pdf.embedJpg(readFileSync(jpg));
    const page = pdf.addPage([PDF_PAGE.w, PDF_PAGE.h]);
    page.drawImage(image, { x: 0, y: 0, width: PDF_PAGE.w, height: PDF_PAGE.h });
    if (links.length) annotateLinks(lib, pdf, page, links);
  }
  writeFileSync(out, await pdf.save());
  return out;
}
