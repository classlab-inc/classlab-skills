// PDF のリンク: 型が返す built.links（{ label, url, rect? }）を、ページの上のリンク注釈にする。
// rect（画面に対する 0〜1）が無いリンクは、生成した画像の文字認識の結果から label の位置を探す。
// 位置が取れないリンクは、PDF の最後に足す「リンク一覧」のページに載せる（リンクを落とさない）。
import { join } from 'node:path';
import { loadModule } from './deps.mjs';
import { FONT_FAMILY, xmlText as esc } from './compose.mjs';
import { bestSubstring, normalize } from './text-match.mjs';
import { safeUrl } from './url.mjs';

export { safeUrl };

const MIN_SCORE = 0.8; // label と読み取りの近さ（これ未満は見つからない扱い）
const PAGE = { w: 1920, h: 1080 };
const LIST = { perPage: 12, top: 250, row: 62, left: 120, urlX: 700, right: 1800, title: 56, label: 28, url: 24, urlChars: 80 };
const PDF_BORDER_NONE = [0, 0, 0];

const pad2 = (n) => String(n).padStart(2, '0');

// label を含む読み取りの行を探し、行の中の位置に縮めた箱（0〜1）を返す。見つからなければ null
export function locateLink(label, items, used = new Set()) {
  const needle = normalize(label);
  if (!needle) return null;
  let best = null;
  items.forEach((it, k) => {
    if (used.has(k)) return;
    const hay = normalize(it.text);
    const r = bestSubstring(needle, hay);
    if (r.score >= MIN_SCORE && (!best || r.score > best.score)) best = { k, it, hay, match: r.match, score: r.score };
  });
  if (!best) return null;
  used.add(best.k);
  const chars = Array.from(best.hay);
  const at = best.hay.indexOf(best.match);
  if (at < 0 || chars.length === 0) return { x: best.it.x, y: best.it.y, w: best.it.w, h: best.it.h };
  const start = Array.from(best.hay.slice(0, at)).length;
  const len = Array.from(best.match).length;
  return { x: best.it.x + (best.it.w * start) / chars.length, y: best.it.y, w: (best.it.w * len) / chars.length, h: best.it.h };
}

// 1 枚分: 位置の分かっているリンクはそのまま、ほかは読み取りから探す
export function placeLinks(links, items) {
  const used = new Set();
  const placed = [];
  const missing = [];
  for (const l of links) {
    const url = safeUrl(l.url);
    const rect = l.rect ?? locateLink(l.label ?? '', items, used);
    if (rect) placed.push({ label: l.label, url, rect });
    else missing.push({ label: l.label, url });
  }
  return { placed, missing };
}

// 資料全体。read(raw) は生成した画像の文字認識の結果（[{ text, x, y, w, h }]）を返す。位置の分かっていない枚だけ読む
export async function resolveDeckLinks({ built, state, read }) {
  const perPage = [];
  const missing = [];
  const warnings = [];
  for (const [i, b] of built.entries()) {
    const links = b.links || [];
    const raw = state.slides[i + 1]?.raw;
    let items = [];
    if (links.some((l) => !l.rect) && raw) {
      try {
        items = await read(raw);
      } catch (err) {
        warnings.push(`${pad2(i + 1)} 枚目の文字を読めず、リンクの位置を探せませんでした（リンク一覧に載せます）: ${err.message}`);
      }
    }
    const r = placeLinks(links, items);
    perPage.push(r.placed.map(({ url, rect }) => ({ url, rect })));
    missing.push(...r.missing.map((m) => ({ page: i + 1, label: m.label, url: m.url })));
  }
  return { perPage, missing, warnings };
}

const shorten = (s, n) => (Array.from(s).length > n ? `${Array.from(s).slice(0, n - 1).join('')}…` : s);

function listSvg(rows, { theme, pageNo, pages }) {
  const c = theme.v.c;
  const title = pages > 1 ? `リンク一覧（${pageNo}/${pages}）` : 'リンク一覧';
  const body = rows.map((r, k) => {
    const y = LIST.top + k * LIST.row;
    return `<text x="${LIST.left}" y="${y}" font-size="${LIST.label}" fill="${c.text}">${esc(`p.${pad2(r.page)}  ${shorten(r.label || '', 18)}`)}</text>`
      + `<text x="${LIST.urlX}" y="${y}" font-size="${LIST.url}" fill="${c.sol}" text-decoration="underline">${esc(shorten(r.url, LIST.urlChars))}</text>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE.w}" height="${PAGE.h}" font-family="${FONT_FAMILY}">`
    + `<text x="${LIST.left}" y="130" font-size="${LIST.title}" font-weight="bold" fill="${c.text}">${esc(title)}</text>`
    + `<text x="${LIST.left}" y="175" font-size="22" fill="${c.muted}">${esc('資料の中で位置を特定できなかったリンクです（p. はページ番号）')}</text>${body}</svg>`;
}

// 位置の取れなかったリンクの一覧のページ（画像）と、各行の URL の上のリンク。entries: [{ page, label, url }]
export async function linkListPages({ entries, dir, theme }) {
  if (!entries.length) return [];
  const sharp = await loadModule('sharp');
  const pages = Math.ceil(entries.length / LIST.perPage);
  const out = [];
  for (let p = 0; p < pages; p++) {
    const rows = entries.slice(p * LIST.perPage, (p + 1) * LIST.perPage);
    const jpg = join(dir, `links-${pad2(p + 1)}.jpg`);
    const svg = listSvg(rows, { theme, pageNo: p + 1, pages });
    await sharp({ create: { width: PAGE.w, height: PAGE.h, channels: 3, background: '#FFFFFF' } }).composite([{ input: Buffer.from(svg), left: 0, top: 0 }]).jpeg({ quality: 90 }).toFile(jpg);
    const links = rows.map((r, k) => {
      const base = LIST.top + k * LIST.row;
      return { url: safeUrl(r.url), rect: { x: LIST.urlX / PAGE.w, y: (base - LIST.url) / PAGE.h, w: (LIST.right - LIST.urlX) / PAGE.w, h: (LIST.url * 1.5) / PAGE.h } };
    });
    out.push({ jpg, links });
  }
  return out;
}

// pdf-lib のページにリンク注釈を足す。rect は画面に対する 0〜1（左上原点）→ PDF の pt（左下原点）
export function annotateLinks(lib, pdf, page, links) {
  const { width, height } = page.getSize();
  for (const l of links) {
    const { x, y, w, h } = l.rect;
    const annot = pdf.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [x * width, height - (y + h) * height, (x + w) * width, height - y * height],
      Border: PDF_BORDER_NONE,
      A: { Type: 'Action', S: 'URI', URI: lib.PDFString.of(safeUrl(l.url)) },
    });
    page.node.addAnnot(pdf.context.register(annot));
  }
}
