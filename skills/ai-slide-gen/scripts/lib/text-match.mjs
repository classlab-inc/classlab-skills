// 生成画像の文字認識結果と、指定した文字を照合する（純粋関数のみ）。
import { CJK_VARIANTS } from './cjk-variants.mjs';
import { ZH_HANS } from './zh-hans.mjs';

// 見出しの先頭などに付く記号。照合では消す（「・」は意味を持つので残す）。
const DECORATIONS = /[■□●◆◇▪▫•◼◻✓✔☑▶▷►※「」『』“”"'‘’]/gu;

// 句読点。文字認識が行末で落としやすいので、照合では比べない（NFKC の後なので全角の「，．」も半角になっている）
const PUNCTUATION = /[、。,.]/gu;

// 文字認識が取り違えやすく、見た目でも区別できない字。両側を同じ字にそろえて比べる。
const CONFUSABLES = new Map([
  ['一', 'ー'], ['―', 'ー'], ['‐', 'ー'], ['-', 'ー'], ['−', 'ー'], ['–', 'ー'], ['—', 'ー'],
  ['口', 'ロ'], ['力', 'カ'], ['工', 'エ'], ['夕', 'タ'], ['二', 'ニ'],
  ['ヘ', 'へ'], ['ベ', 'べ'], ['ペ', 'ぺ'],
  ['○', '〇'], ['◯', '〇'], ['O', '〇'],
  ['･', '・'], ['·', '・'], ['～', '〜'],
  ['1', '|'], ['I', '|'], ['l', '|'], ['｜', '|'],
]);

const STATUS_OK = 1;
const WARN_THRESHOLD = 0.85;
const EXTRA_THRESHOLD = 0.8;
const EXTRA_MIN_CONF = 0.5;
const EXTRA_MIN_CHARS = 2;

export function normalize(text) {
  const base = String(text ?? '').normalize('NFKC').replace(DECORATIONS, '').replace(PUNCTUATION, '').replace(/\s+/gu, '');
  const mapped = Array.from(base, (ch) => {
    const jp = CJK_VARIANTS.get(ch) ?? ch;
    return CONFUSABLES.get(jp) ?? jp;
  }).join('');
  // 同じ字の連続は 1 字にそろえる（文字認識は「〇〇」を「〇」と読むことがある）
  return mapped.replace(/(.)\1+/gu, '$1');
}

// needle に最も近い haystack の部分文字列を探す（編集距離による部分一致）。
export function bestSubstring(needle, haystack) {
  const p = Array.from(needle);
  const t = Array.from(haystack);
  const n = p.length;
  if (n === 0) return { score: 1, match: '' };
  if (t.length === 0) return { score: 0, match: '' };
  // dist[j], start[j]: p の先頭 i 字を t[..j] で終わる部分文字列に合わせたときの最小距離と開始位置
  let dist = new Array(t.length + 1).fill(0);
  let start = Array.from({ length: t.length + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const nd = new Array(t.length + 1);
    const ns = new Array(t.length + 1);
    nd[0] = i;
    ns[0] = 0;
    for (let j = 1; j <= t.length; j++) {
      const sub = dist[j - 1] + (p[i - 1] === t[j - 1] ? 0 : 1);
      const del = dist[j] + 1;
      const ins = nd[j - 1] + 1;
      if (sub <= del && sub <= ins) { nd[j] = sub; ns[j] = start[j - 1]; }
      else if (del <= ins) { nd[j] = del; ns[j] = start[j]; }
      else { nd[j] = ins; ns[j] = ns[j - 1]; }
    }
    dist = nd;
    start = ns;
  }
  let bestJ = 1;
  for (let j = 1; j <= t.length; j++) if (dist[j] < dist[bestJ]) bestJ = j;
  const score = Math.max(0, 1 - dist[bestJ] / n);
  return { score, match: t.slice(start[bestJ], bestJ).join('') };
}

function lineStatus(score) {
  if (score >= STATUS_OK) return 'ok';
  return score >= WARN_THRESHOLD ? 'warn' : 'fail';
}

function isMeaningful(text) {
  const letters = normalize(text).replace(/[、。・:;!?！？()（）［］\[\]]/gu, '');
  return Array.from(letters).length >= EXTRA_MIN_CHARS;
}

function countOccurrences(needle, hay) {
  return needle ? hay.split(needle).length - 1 : 0;
}

// 同じ行を複数回指定したとき、描かれた回数が足りなければ足りない分を warn にする。
function markMissingRepeats(lines, hay) {
  const groups = new Map();
  lines.forEach((l, i) => {
    const n = normalize(l.text);
    if (n) groups.set(n, [...(groups.get(n) || []), i]);
  });
  for (const [n, idxs] of groups) {
    // 1 字の行（伏せ字の「〇〇」など）は、隣り合うと 1 つに読まれるので数えない
    if (idxs.length < 2 || Array.from(n).length < 2 || idxs.some((i) => lines[i].status !== 'ok')) continue;
    const found = countOccurrences(n, hay);
    idxs.slice(found).forEach((i) => {
      lines[i] = { ...lines[i], score: 0.99, status: 'warn', note: `（${idxs.length} 回指定、見つかったのは ${found} 回）` };
    });
  }
}

// expectedLines: 指定した文字（1 行ずつ）、ocrItems: [{ text, conf }]、optionalLines: 描かれなくてもよい文字
export function matchSlide(expectedLines, ocrItems, optionalLines = []) {
  const items = (ocrItems || []).filter((o) => o && typeof o.text === 'string');
  const hay = normalize(items.map((o) => o.text).join(''));
  const lines = expectedLines.map((text) => {
    const n = normalize(text);
    if (!n) return { text, score: 1, found: '', status: 'ok' };
    const r = bestSubstring(n, hay);
    const score = Math.round(r.score * 1000) / 1000;
    // 1 字だけの行（番号など）は文字認識が読み誤りやすいので、合わなくても要確認までにする
    const status = Array.from(n).length <= 1 && score < STATUS_OK ? 'warn' : lineStatus(score);
    return { text, score, found: r.match, status };
  });
  markMissingRepeats(lines, hay);
  const expHay = normalize([...expectedLines, ...optionalLines].join(''));
  const extras = items
    .filter((o) => (o.conf ?? 1) >= EXTRA_MIN_CONF && isMeaningful(o.text))
    .filter((o) => bestSubstring(normalize(o.text), expHay).score < EXTRA_THRESHOLD)
    .map((o) => o.text);
  const score = lines.reduce((m, l) => Math.min(m, l.score), 1);
  const hasFail = lines.some((l) => l.status === 'fail');
  const hasWarn = lines.some((l) => l.status === 'warn') || extras.length > 0;
  const status = hasFail ? 'fail' : hasWarn ? 'warn' : 'ok';
  return { status, score, lines, extras };
}

// 同じ画像を別の大きさで読み直した結果をまとめる（読み取り側の誤りで作り直すのを防ぐ）。
// 行ごとに最も良い読み取りを採る。余計な文字は、すべての読み取りに共通して出たものだけを残す
// （読み誤りは読み直すたびに変わるが、本当に描かれた文字はどの大きさでも読まれる）。
export function combineMatches(results) {
  const valid = results.filter(Boolean);
  if (valid.length === 1) return valid[0];
  if (valid.some((r) => r.lines.length !== valid[0].lines.length)) throw new Error('combineMatches: 照合した行の数がそろっていません');
  const lines = valid[0].lines.map((_, i) => valid.map((r) => r.lines[i]).reduce((a, b) => (b.score > a.score ? b : a)));
  // 余計な文字は、過半数の読み取りに出たものだけを残す（小さな文字は縮小すると読めないことがあるため、全員一致にはしない）
  const hays = valid.map((r) => normalize(r.extras.join('')));
  const need = Math.ceil(valid.length / 2);
  const candidates = [...new Set(valid.flatMap((r) => r.extras))];
  const extras = candidates.filter((e) => hays.filter((hay) => bestSubstring(normalize(e), hay).score >= EXTRA_THRESHOLD).length >= need);
  const score = lines.reduce((m, l) => Math.min(m, l.score), 1);
  const hasFail = lines.some((l) => l.status === 'fail');
  const hasWarn = lines.some((l) => l.status === 'warn') || extras.length > 0;
  return { status: hasFail ? 'fail' : hasWarn ? 'warn' : 'ok', score, lines, extras };
}

const NUMERALS = /[0-9０-９一二三四五六七八九十百千万億]/gu;

// 伏せ字「〇」を含む行が、数字（算用数字・漢数字）に置き換わって描かれていないか（数値の捏造の検出）。
// 指定に元からある数字は除いて数える。
export function placeholderReplaced(match) {
  return match.lines.filter((l) => {
    if (l.status === 'ok' || l.note || !l.text.includes('〇')) return false;
    const base = [...l.text.normalize('NFKC').matchAll(NUMERALS)].map((m) => m[0]);
    const extra = [...String(l.found).normalize('NFKC').matchAll(NUMERALS)].map((m) => m[0]);
    for (const d of base) {
      const k = extra.indexOf(d);
      if (k >= 0) extra.splice(k, 1);
    }
    return extra.length > 0;
  }).map((l) => l.text);
}

// 日本語で使わない中国語の簡体字が、指定外で読み取られたか（生成画像に中国語の字体が混ざった印）。
// normalize は簡体字を日本の字体にそろえてしまうので、そろえる前の読み取りを見る。
// ただし指定どおりの行（日本の字体にそろえると指定と合う行）の中の、cjk-variants にある字は数えない。
// 文字認識は正しく描いた太字の「単」「換」も「单」「换」と読むため（長栄-段階導入の予算 8 枚目などで確認）。
// 確からしさの低い読み取りと 1 字だけの読み取り（アイコンの読み誤り）は、余計な文字と同じく数えない。
// 返り値: [{ char, text }]（同じ読み取りに 2 字あれば 2 件。同じ字は最初の 1 件だけ）
export function findChineseGlyphs(ocrItems, expectedLines = [], optionalLines = []) {
  const allowed = new Set(Array.from([...expectedLines, ...optionalLines].join('')));
  const expHay = normalize([...expectedLines, ...optionalLines].join(''));
  const found = new Map();
  for (const o of ocrItems || []) {
    if (!o || typeof o.text !== 'string' || (o.conf ?? 1) < EXTRA_MIN_CONF || !isMeaningful(o.text)) continue;
    const isSpecified = expHay.length > 0 && bestSubstring(normalize(o.text), expHay).score >= EXTRA_THRESHOLD;
    for (const char of Array.from(o.text)) {
      if (!ZH_HANS.has(char) || allowed.has(char) || found.has(char)) continue;
      if (isSpecified && CJK_VARIANTS.has(char)) continue;
      found.set(char, { char, text: o.text });
    }
  }
  return [...found.values()];
}
