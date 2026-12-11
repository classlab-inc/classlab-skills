// 型（layout）から、生成プロンプト・照合する文字・目で確かめることを組み立てる（純粋関数のみ）。
// 色と言い回しはテーマ（themes/<id>/theme.json → theme.v）から、型の上書きは theme.layouts から取る。
import { BASIC } from './basic.mjs';
import { BUSINESS } from './business.mjs';
import { CAPTURE } from './capture.mjs';
import { DIAGRAMS } from './diagrams.mjs';
import { ENGINEERING } from './engineering.mjs';
import { LayoutError, asLines, collector } from './helpers.mjs';
import { PATTERNS } from './patterns.mjs';
import { varietyRule } from './scene.mjs';
import { VISUAL } from './visual.mjs';

export { asLines, header, cardLines, collector, fail, isIndex, isSymbol, lineCount, requireFields, sayNumber, toItem } from './helpers.mjs';
export { LayoutError };

const LAYOUTS = { ...BASIC, ...DIAGRAMS, ...BUSINESS, ...PATTERNS, ...ENGINEERING, ...CAPTURE, ...VISUAL };
export const LAYOUT_NAMES = Object.keys(LAYOUTS);
const TONES = ['dark', 'light'];

// 生成側が伏せ字を架空の数値に置き換えることがある（2026-10-21 の試験で事例のスライドが 2 回とも置き換えた）
const PLACEHOLDER_RULE = '重要: 「〇」は伏せ字（まだ決まっていない値）。「〇〇」「〇〇〇〇」は、数字や別の言葉に置き換えず、指定どおり「〇」の記号のまま描く。架空の数値を作らない。';

// 右上の現在地（ステッパー）。2026-11-12「ステッパーを右上に入れれますか?」
function stepperText(slide, v, sayOptional, zone) {
  const st = slide.stepper;
  if (zone === 'closing' || zone === 'cover') throw new LayoutError(`${slide.layout}: stepper は表紙と締めには付けられません（ロゴの場所と重なる）`);
  const raw = Array.isArray(st?.steps) ? st.steps : [];
  if (raw.some((x) => x == null || String(x).trim() === '')) throw new LayoutError(`${slide.layout}: stepper.steps に空の段があります`);
  const steps = raw.map(String);
  if (steps.length < 2 || steps.length > 6) throw new LayoutError(`${slide.layout}: stepper.steps は 2〜6 個にしてください`);
  if (!Number.isInteger(st.current) || st.current < 1 || st.current > steps.length) throw new LayoutError(`${slide.layout}: stepper.current は 1〜${steps.length} の整数にしてください`);
  const list = steps.map((x, i) => `${i + 1}${sayOptional(x)}`).join(' → ');
  return `右上（上から 3%〜9%、右端から 3%、幅は画面の 35% まで）に小さな現在地の表示: 番号の丸を細い線でつなぎ、各丸の右に小さな文字（${list}）。${st.current} 番目「${steps[st.current - 1]}」だけ、丸を${v.p.solFill}で塗り、文字を太くする。ほかは${v.n.muted}。見出しと重ねない。`;
}

// 人物の絵を描く枚か: 型の定義の people（message・case・gallery と、pop 系の表紙・章扉・締め）とテーマの people の両方
const drawsPeople = (theme, def) => Boolean(theme.people && def.people);

// 出典の脚注（全型の任意項目 sources）。文字は AI に描かせず、仕上げ（lib/compose.mjs）で下から 9%〜13% の帯に重ねる
const SOURCES_RULE = '下から 9%〜13% の帯（上から 87%〜91%、横幅いっぱい）は、後から出典の小さな文字を重ねるので、文字・線・面・イラストを一切かけない。';

// 出典は 1 行で描く。これより長いと、最小の字でも横幅に収まらない
const SOURCES_MAX_CHARS = 120;

function sourcesOf(slide) {
  const sources = asLines(slide.sources);
  const chars = Array.from(sources.join(' ／ ')).length;
  if (chars > SOURCES_MAX_CHARS) throw new LayoutError(`${slide.layout}: sources が ${chars} 字です（1 行に収まるのは ${SOURCES_MAX_CHARS} 字まで）。短くするか、出典の一覧の枚に分けてください`);
  if (sources.length && slide.banner) throw new LayoutError(`${slide.layout}: banner（下から 11%〜22%）と sources（下から 9%〜13%）は帯が重なるので、どちらかにしてください`);
  return sources;
}

// 仕上げで使う値: 合成（capture の画面の写し）・PDF のリンク（{ label, url, rect? }。rect は画面に対する 0〜1）・出典
function finishing(def, slide, sources) {
  return { compose: def.compose ? def.compose(slide) : null, links: def.links ? def.links(slide) : [], sources };
}

function isMissing(x) {
  return x == null || (Array.isArray(x) && x.length === 0) || (typeof x === 'string' && x.trim() === '');
}

// 予約領域の埋め方は地の色（bg）で決め、無ければ明暗（tone）で決める。
// 2026-12: 黄色の地の表紙で「ほぼ白の背景」と指示し、ロゴの下に白い四角が描かれた
function zoneText(theme, zone, tone, bg) {
  const z = theme.zones?.[zone];
  if (!z) throw new LayoutError(`テーマ ${theme.id ?? ''} に予約領域 ${zone} がありません`);
  const fill = theme.zoneFill?.[bg] || theme.zoneFill?.[tone] || '背景のまま何も描かない';
  return `${z.text}。そこは${fill}。`;
}

// スライドの明暗。tone を優先し、古い書き方（スライドの theme: dark|light）も受け付ける。
function toneOf(slide, def) {
  const tone = slide.tone || (TONES.includes(slide.theme) ? slide.theme : null) || def.tone;
  if (!TONES.includes(tone)) throw new LayoutError(`${slide.layout}: tone は dark か light で指定してください（${tone}）`);
  return tone;
}

export function buildSlide(slide, theme, ctx = {}) {
  const layouts = { ...LAYOUTS, ...(theme.layouts || {}) };
  const def = layouts[slide?.layout];
  if (!def) throw new LayoutError(`不明な型 ${slide?.layout}（使える型: ${Object.keys(layouts).join(', ')}）`);
  for (const f of def.required) {
    if (isMissing(slide[f])) throw new LayoutError(`${slide.layout}: 必須の項目 ${f} がありません（${ctx.index ?? '?'} 枚目）`);
  }
  const v = theme.v;
  const tone = toneOf(slide, def);
  const zone = slide.zone || def.zone;
  const overlay = slide.overlay || (zone === 'none' ? 'none' : def.overlay);
  const reference = slide.reference ?? def.reference ?? theme.useReference ?? false;
  const c = { ...ctx, product: ctx.product || theme.product || '' };
  const { expect, optional, say, sayOptional } = collector();
  const lines = def.body(slide, v, say, sayOptional, c);
  const parts = [];
  if (reference && theme.referenceInstruction) parts.push(theme.referenceInstruction);
  parts.push(`16:9 の${theme.deckKind || '営業資料'}のスライドを 1 枚、完成品として描く。種類: ${def.title}。`);
  const bg = theme.backgrounds?.[def.bg || tone] || theme.backgrounds?.[tone];
  if (bg) parts.push(bg);
  parts.push(...lines);
  if (slide.stepper) parts.push(stepperText(slide, v, sayOptional, zone));
  if (drawsPeople(theme, def)) parts.push(varietyRule(slide));
  if (slide.banner) parts.push(`画面の下部（下から 11%〜22% の帯）に、${v.p.banner}: ${say(slide.banner)}。帯はほかの要素と重ねない。`);
  const sources = sourcesOf(slide);
  if (sources.length) parts.push(SOURCES_RULE);
  if (zone !== 'none') parts.push(zoneText(theme, zone, tone, def.bg || tone));
  if ([...expect, ...optional].some((l) => l.includes('〇'))) parts.push(PLACEHOLDER_RULE);
  if (slide.extra) parts.push(`追加の指示: ${slide.extra}`);
  parts.push(theme.style);
  const review = def.review ? def.review(slide, v) : [];
  return { layout: slide.layout, tone, theme: tone, bg: def.bg || tone, zone, overlay, reference, prompt: parts.join('\n'), expect, optional, review, ...finishing(def, slide, sources) };
}
