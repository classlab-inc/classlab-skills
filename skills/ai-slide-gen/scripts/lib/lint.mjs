// 文字量・要素数の上限と、禁止表現の点検（references/design-guideline.md §4.4・§9）。
// lintSlide は 1 枚ずつ、lintDeck は資料全体（略語・用語集・表記・言い切り・構成・却下した内容）を見る。
// ファイルを読むのは lintDeck の decisions.md だけで、ほかは純粋関数。
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { asLines } from './layouts.mjs';

const chars = (s) => Array.from(String(s).replace(/\s/gu, '')).length;
const label = (it) => (typeof it === 'string' ? it : it?.label ?? it?.title ?? '');
const SKIP_KEYS = new Set(['visual', 'icon', 'extra', 'prompt', 'layout', 'theme', 'zone', 'overlay', 'id', 'reference', 'tone', 'variant', 'end', 'mark', 'emphasis', 'en', 'optional', 'from', 'to', 'type', 'pos', 'style', 'shape', 'of', 'dashed', 'inside', 'good', 'change', 'stack', 'url', 'urls', 'link', 'image']);
// 2026-12-04: 新しい図の型の、位置・参照の値（描く文字ではない）。名前が一般的なので、その型のときだけ飛ばす
const SKIP_BY_LAYOUT = {
  swimlane: ['lane', 'route', 'dataLane'],
  erd: ['card'],
  screen: ['kind', 'area', 'device'],
  gitgraph: ['branch'],
  hierarchy: ['direction'],
  overview: ['mode'],
  capture: ['frame'],
};
// message の side: left や timeline の start: 1 は飛ばし、図の型の { label } のような表示する文字は数える
const SKIP_IF_PLAIN = new Set(['side', 'start']);
const skipKey = (k, x, layoutSkip) => (SKIP_IF_PLAIN.has(k) ? typeof x !== 'object' : SKIP_KEYS.has(k) || layoutSkip.has(k)) || (k === 'highlight' && typeof x === 'string');
// 技術資料の図の型。箱の名前やラベルが多いので、文字の合計の目安を diagramChars に広げる
const DIAGRAM_LAYOUTS = new Set(['arch', 'flowchart', 'state', 'gantt', 'tree', 'delta', 'contrast', 'options', 'swimlane', 'dfd', 'overview', 'gitgraph', 'erd', 'hierarchy', 'journey', 'screen', 'capture']);

function checkLines(w, name, value, maxLines, maxChars) {
  const lines = asLines(value);
  if (maxLines && lines.length > maxLines) w.push(`${name}が ${lines.length} 行（上限 ${maxLines} 行）`);
  for (const l of lines) if (maxChars && chars(l) > maxChars) w.push(`${name}「${l}」が ${chars(l)} 字（上限 ${maxChars} 字）`);
}

function checkCount(w, name, list, max) {
  if (Array.isArray(list) && max && list.length > max) w.push(`${name}が ${list.length} 個（上限 ${max} 個。多いと誤りが増える）`);
}

function checkBoxes(w, name, list, max, maxChars) {
  if (!Array.isArray(list)) return;
  checkCount(w, name, list, max);
  for (const it of list) if (chars(label(it)) > maxChars) w.push(`${name}「${label(it)}」が ${chars(label(it))} 字（上限 ${maxChars} 字）`);
}

function allTexts(slide) {
  const out = [];
  const layoutSkip = new Set(SKIP_BY_LAYOUT[slide?.layout] || []);
  const walk = (v) => {
    if (v == null || typeof v === 'number' || typeof v === 'boolean') return;
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (typeof v === 'object') Object.entries(v).forEach(([k, x]) => { if (!skipKey(k, x, layoutSkip)) walk(x); });
  };
  walk(slide);
  return out;
}

function checkCards(w, name, cards, L) {
  checkCount(w, name, cards, L.items);
  for (const cd of cards || []) {
    checkLines(w, `${name}の小見出し`, cd.title, 1, L.cardTitleChars);
    checkLines(w, `${name}の説明`, cd.desc, L.cardDescLines, L.cardDescChars);
  }
}

export function lintSlide(slide, theme) {
  const L = theme.limits || {};
  const w = [];
  if (slide.label) checkLines(w, '英字ラベル', slide.label, 1, L.labelChars);
  checkLines(w, '見出し', slide.heading, L.headingLines, L.headingChars);
  checkLines(w, '本文', slide.body, L.bodyLines, L.bodyChars);
  checkLines(w, '箇条書き', slide.bullets, L.bullets, L.bulletChars);
  if (slide.mark && !asLines(slide.heading).join('').includes(slide.mark)) w.push(`マーカーの語句「${slide.mark}」が見出しにありません`);
  checkCards(w, 'カード', slide.cards, L);
  checkCards(w, '課題のカード', slide.issues, L);
  checkBoxes(w, '入口', slide.inputs, L.hubItems, L.boxChars);
  checkBoxes(w, 'つながる先', slide.outputs, L.hubItems, L.boxChars);
  if (slide.layout === 'flow') checkBoxes(w, '工程', slide.steps, L.flowSteps, L.boxChars);
  if (slide.layout === 'steps') checkCount(w, '段階', slide.steps, 5);
  checkCount(w, '数字のカード', slide.kpis, L.numbers);
  if (['faq'].includes(slide.layout)) checkCount(w, '質問', slide.items, 4);
  if (slide.layout === 'checklist') checkCount(w, 'チェック項目', slide.items, 6);
  if (slide.layout === 'agenda') checkCount(w, '目次の項目', slide.items, 6);
  checkCount(w, '段', slide.levels, 5);
  checkCount(w, '段', slide.stages, 5);
  checkCount(w, '段階', slide.phases, 5);
  checkCount(w, '体制のカード', slide.members, 4);
  if (slide.layout === 'cycle') checkCount(w, '循環の段階', slide.steps, 6);
  checkCount(w, '棒', slide.bars, 5);
  if (slide.layout === 'arch') checkCount(w, '矢印', slide.edges, 10);
  const SIDE_NAMES = { before: '導入前の箇条書き', middle: '案の箇条書き', after: '導入後の箇条書き' };
  for (const side of ['before', 'middle', 'after']) if (slide[side]) checkLines(w, SIDE_NAMES[side], slide[side].items, L.bullets, L.bulletChars);
  const texts = allTexts(slide);
  const total = texts.reduce((n, t) => n + chars(t), 0);
  const maxChars = DIAGRAM_LAYOUTS.has(slide.layout) ? L.diagramChars ?? L.slideChars : L.slideChars;
  if (maxChars && total > maxChars) w.push(`文字の合計が ${total} 字（目安 ${maxChars} 字）。2 枚に分けることを検討`);
  // 打ち消しの但し書き（100%ではありません）や名前の一部（完全従量課金）は除いて調べる
  const allow = (theme.forbiddenAllow || []).map((a) => a.normalize('NFKC'));
  const strip = (t) => allow.reduce((s, a) => s.split(a).join(' '), t.normalize('NFKC'));
  for (const word of theme.forbiddenWords || []) {
    const hit = texts.find((t) => strip(t).includes(word.normalize('NFKC')));
    if (hit) w.push(`根拠の要る表現「${word}」がある: 「${hit}」（景品表示法の不当表示のおそれ。出典があるか確認）`);
  }
  return w;
}

// ---- 資料全体の点検（2026-12） ----

// 略語とみなす語: 前後が英字でない英大文字 2〜4 字（WF・TL など）。5 字以上（ANACHRO）は製品名とみなして数えない
const ABBREVIATION = /(?<![A-Za-z])[A-Z]{2,4}(?![A-Za-z])/gu;
const URL_LIKE = /(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+/giu;
// 全体像の枚の印（2〜3 枚目）
const OVERVIEW_LAYOUTS = new Set(['overview', 'agenda']);
const OVERVIEW_LABEL = /OVERVIEW|AGENDA/u;
const OVERVIEW_HEADING = /全体像|目次/u;
const OVERVIEW_SLOTS = [1, 2]; // 0 始まりの番号（2・3 枚目）
const OVERVIEW_MIN_SLIDES = 11;
const SECTION_MIN_SLIDES = 13;
const DEFAULT_CUSTOM_EXPECT = 20;
const REJECTED = /^\s*[-*]\s*却下\s*[:：]\s*(.*)$/u;

const squash = (t) => String(t).normalize('NFKC').replace(/\s/gu, '');
const slideNos = (nos) => `${[...nos].sort((a, b) => a - b).join(', ')} 枚目`;
const warn = (message) => ({ level: 'warn', message });
// 生成に入らせない指摘（deck.mjs の check は失敗で終わり、build・gen・jobs は止まる）
const error = (message) => ({ level: 'error', message });
const info = (message) => ({ level: 'info', message });

// 飾りの英字ラベル。略語の点検では数えない（WHY・GOAL など英語の語が入る）
const DECORATIVE_KEYS = ['label', 'lastLabel'];

// 1 枚ずつの文字（deck の defaults を重ねたうえで。custom は expect。URL とメールアドレスは除く）
function slideTexts(deck, { withLabels = true } = {}) {
  return deck.slides.map((s) => {
    const slide = { ...(deck.defaults || {}), ...s };
    const shown = withLabels ? slide : Object.fromEntries(Object.entries(slide).filter(([k]) => !DECORATIVE_KEYS.includes(k)));
    return allTexts(shown).map((t) => t.replace(URL_LIKE, ' '));
  });
}

// word が出てくる枚の番号（1 始まり）。ignore の語の中の出現は数えない
function slidesWith(perSlide, word, ignore = []) {
  const nos = new Set();
  perSlide.forEach((texts, i) => {
    const hit = texts.some((t) => ignore.reduce((x, g) => (g ? x.split(g).join(' ') : x), t).includes(word));
    if (hit) nos.add(i + 1);
  });
  return nos;
}

function checkAbbreviations(out, perSlide, theme, glossary) {
  const known = new Set([...(theme.knownAbbreviations || []), ...(theme.notAbbreviations || []), ...glossary.map((g) => g.term).filter(Boolean)]);
  const found = new Map();
  perSlide.forEach((texts, i) => {
    for (const t of texts) for (const [w] of t.normalize('NFKC').matchAll(ABBREVIATION)) {
      if (!known.has(w)) found.set(w, new Set([...(found.get(w) || []), i + 1]));
    }
  });
  for (const [w, nos] of found) out.push(warn(`相手が知らないかもしれない略語「${w}」（${slideNos(nos)}）。言い換えるか、deck.json の glossary に足す`));
}

function checkGlossary(out, perSlide, glossary) {
  glossary.forEach((g, i) => {
    if (!g || typeof g.term !== 'string' || !g.term) {
      out.push(warn(`deck.json の glossary の ${i + 1} 番目に term がありません`));
      return;
    }
    for (const word of asLines(g.avoid)) {
      const nos = slidesWith(perSlide, word, [g.term]);
      if (nos.size) out.push(warn(`用語集では「${g.term}」: 「${word}」を言い換える（${slideNos(nos)}）`));
    }
  });
}

function checkSpellings(out, perSlide, theme) {
  for (const [correct, variants] of Object.entries(theme.brand?.spellings || {})) {
    for (const word of asLines(variants)) {
      const nos = slidesWith(perSlide, word, [correct]);
      if (nos.size) out.push(warn(`表記ゆれ「${word}」→「${correct}」に直す（${slideNos(nos)}）`));
    }
  }
}

function checkAssertions(out, perSlide, theme) {
  for (const word of theme.assertionWords || []) {
    perSlide.forEach((texts, i) => {
      const hit = texts.find((t) => t.includes(word));
      if (hit) out.push(warn(`「${word}」を含む文「${hit.trim()}」（${i + 1} 枚目）。事実か確認（いつ・誰が確かめたか）`));
    });
  }
}

function isOverview(s) {
  if (!s) return false;
  if (OVERVIEW_LAYOUTS.has(s.layout)) return true;
  if (typeof s.label === 'string' && OVERVIEW_LABEL.test(s.label.toUpperCase())) return true;
  return OVERVIEW_HEADING.test(asLines(s.heading).join(''));
}

function checkStructure(out, deck) {
  const n = deck.slides.length;
  const merged = (k) => (deck.slides[k] ? { ...(deck.defaults || {}), ...deck.slides[k] } : null);
  if (n >= OVERVIEW_MIN_SLIDES && !OVERVIEW_SLOTS.some((k) => isOverview(merged(k)))) {
    out.push(warn(`全体像の枚が無い（${n} 枚）。2〜3 枚目に overview か agenda を置く`));
  }
  if (n >= SECTION_MIN_SLIDES && !deck.slides.some((s) => s.layout === 'section')) {
    out.push(info(`章扉の検討（${n} 枚で section が 0 枚）。章が 4 つ以上なら section を挟む`));
  }
}

function checkCustomSize(out, deck, theme) {
  const max = theme.limits?.customExpect ?? DEFAULT_CUSTOM_EXPECT;
  deck.slides.forEach((s, i) => {
    const n = asLines(s.expect).length;
    if (s.layout === 'custom' && n > max) out.push(warn(`custom の文字が ${n} 行（${i + 1} 枚目、上限 ${max}）。型に分けるか 2 枚に`));
  });
}

// decisions.md の「- 却下: …」の行から、スライドに入れてはいけない語句を取り出す。「」があればその中だけ
export function parseDecisions(md) {
  const out = [];
  for (const line of String(md).split(/\r?\n/u)) {
    const m = line.match(REJECTED);
    if (!m) continue;
    const quoted = [...m[1].matchAll(/「([^」]+)」/gu)].map((q) => q[1].trim());
    // 「」が無ければ行の残り全体。末尾の（理由・日付）は語句に含めない
    const phrases = quoted.length ? quoted : [m[1].replace(/[（(][^）)]*[）)]\s*$/u, '').trim()];
    out.push(...phrases.filter(Boolean));
  }
  return out;
}

function checkDecisions(out, perSlide, deckDir) {
  const path = deckDir ? resolve(deckDir, 'decisions.md') : null;
  if (!path || !existsSync(path)) return;
  const joined = perSlide.map((texts) => squash(texts.join('')));
  let md;
  try {
    md = readFileSync(path, 'utf8');
  } catch (err) {
    out.push(warn(`decisions.md を読めません（${err.message}）。却下した内容は照らしていない`));
    return;
  }
  for (const phrase of parseDecisions(md)) {
    const nos = joined.map((t, i) => (t.includes(squash(phrase)) ? i + 1 : 0)).filter(Boolean);
    if (nos.length) out.push(warn(`却下した内容「${phrase}」が入っている（${slideNos(nos)}、decisions.md）`));
  }
}

// 2026-12-09: tech の資料は図が主役。配布先で、表が 5 枚続き図が 1 枚だけの資料が作られた（構成を決めるのは使う人の AI で、
// 説明文の「同じ型を 3 枚続けない」は守られなかった）。tech のときだけ、資料の形を点検で止める。
const FIGURE_LAYOUTS = new Set([...DIAGRAM_LAYOUTS, 'hub', 'flow', 'cycle', 'venn', 'pyramid', 'matrix', 'chart', 'funnel', 'roadmap', 'timeline']);
// 本文に数えない枠の型
const FRAME_LAYOUTS = new Set(['cover', 'section', 'closing', 'agenda']);
const MAX_SAME_RUN = 2; // 同じ型は 2 枚まで続けてよい
const FIGURE_SHARE = 0.4; // 本文のうち図の型にする割合
const FIGURE_MIN_BODY = 3; // 本文がこれより少ない資料は割合を見ない
const FIGURE_HINT = '表の比較 → delta か options、理由 → tree、判定・手順 → flowchart、構成 → arch、状態 → state（references/deck-types.md の「調査結果・修正方針」）';
// tech-classlab のような tech の派生テーマも含める
const isTech = (theme) => /^tech(-|$)/.test(theme?.id ?? '');

// 同じ型の続き（型の無い枚は区切りとして扱う）
function sameLayoutRuns(layouts) {
  const runs = [];
  let start = 0;
  while (start < layouts.length) {
    let end = start + 1;
    while (end < layouts.length && layouts[end] === layouts[start]) end++;
    if (layouts[start]) runs.push({ layout: layouts[start], from: start + 1, to: end, len: end - start });
    start = end;
  }
  return runs;
}

function checkTechShape(out, deck, theme) {
  if (!isTech(theme)) return;
  if (deck.gallery === true) {
    out.push(warn('deck.json に "gallery": true があるので、tech の資料の形の点検（同じ型の連続・図の割合）を外している。パターン集の見本だけに付け、通常の資料には付けない'));
    return;
  }
  const layouts = deck.slides.map((s) => ({ ...(deck.defaults || {}), ...s }).layout);
  for (const run of sameLayoutRuns(layouts)) {
    if (run.len <= MAX_SAME_RUN) continue;
    const hint = FIGURE_LAYOUTS.has(run.layout) ? '別の図の型を混ぜる（構成 → arch、流れ → flowchart、理由 → tree、変更点 → delta）' : FIGURE_HINT;
    out.push(error(`同じ型「${run.layout}」が ${run.len} 枚続いている（${run.from}〜${run.to} 枚目）。tech では同じ型を ${MAX_SAME_RUN + 1} 枚続けない。${hint}`));
  }
  const body = layouts.map((l, i) => ({ l, no: i + 1 })).filter(({ l }) => l && !FRAME_LAYOUTS.has(l));
  if (body.length < FIGURE_MIN_BODY) return;
  const figures = body.filter(({ l }) => FIGURE_LAYOUTS.has(l)).length;
  const need = Math.ceil(body.length * FIGURE_SHARE);
  if (figures >= need) return;
  const candidates = body.filter(({ l }) => !FIGURE_LAYOUTS.has(l)).map(({ no }) => no).join(', ');
  out.push(error(`図の型が本文 ${body.length} 枚中 ${figures} 枚。tech では本文の ${Math.round(FIGURE_SHARE * 100)}%（${need} 枚）以上を図の型にする。図にする候補: ${candidates} 枚目。${FIGURE_HINT}`));
}

// 資料全体の点検。返り値: [{ level: 'error' | 'warn' | 'info', message }]
export function lintDeck(deck, theme, { deckDir } = {}) {
  const out = [];
  const glossary = Array.isArray(deck.glossary) ? deck.glossary : [];
  const perSlide = slideTexts(deck);
  checkAbbreviations(out, slideTexts(deck, { withLabels: false }), theme, glossary);
  checkGlossary(out, perSlide, glossary);
  checkSpellings(out, perSlide, theme);
  checkAssertions(out, perSlide, theme);
  checkStructure(out, deck);
  checkCustomSize(out, deck, theme);
  checkDecisions(out, perSlide, deckDir);
  checkTechShape(out, deck, theme);
  // 2026-12-04: defaults の visual は全枚に入り、「毎回おんなじ絵」に戻る
  if (deck.defaults?.visual) out.push(warn('deck.json の defaults に visual があります。全枚が同じ絵になるので、visual は枚ごとに書く'));
  return out;
}
