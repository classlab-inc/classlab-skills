// 声の読みを作る・確かめる部品（voice.mjs が使う。ファイルもネットワークも触らない）。
// なぜ分けたか: 場面の reading: が辞書を通らず「RAG と呼びます」が英字のまま合成された（2026-12-09 の RAG の作品 01-12）。
// 置き換えと検査をここに集め、字幕・reading:・扉の読みのどれにも同じものを当てる。詳しくは references/voice-pronunciation.md
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isLatin = c => /[A-Za-z]/.test(c);
const isDigit = c => /[0-9]/.test(c);

// 照合の前に、全角の英数字と、NBSP・全角空白だけを半角にそろえる（かな・漢字・記号は触らない）
export const fold = s => String(s)
  .replace(/[Ａ-Ｚａ-ｚ０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
  .replace(/[ 　]/g, ' ');
const squash = s => fold(s).replace(/\s+/g, '');

// 鍵の端の字の種類で、前後の判定を変える。
// 英字の端: 隣が英字でなければ当てる（cosine の cos・OpenAI の AI には当てず、50ms の ms・top3 の top・3D の D には当てる）
// 数字の端: 隣が英数字でなく、小数・桁区切りの途中でもなければ当てる（11 歩 の 1 歩・1.5 の 1・0〜1.5 の 0〜1・m1 の 1 に当てない）
const HEAD = { latin: '(?<![A-Za-z])', digit: '(?<![A-Za-z0-9])(?<![0-9][.,])' };
const TAIL = { latin: '(?![A-Za-z])', digit: '(?![A-Za-z0-9])(?![.,][0-9])' };
const kindOf = c => (isLatin(c) ? 'latin' : isDigit(c) ? 'digit' : '');

// 鍵 1 つの正規表現。鍵の中の空白は「空白なし・改行・全角空白・NBSP」も同じとみなす（AgentRag も Agent RAG に当てる）
function keyPattern(key) {
  const k = fold(key).trim();
  const body = k.split(/\s+/).map(esc).join('\\s*');
  return `${HEAD[kindOf(k[0])] || ''}${body}${TAIL[kindOf(k[k.length - 1])] || ''}`;
}

// readings.json（{ "RAG": "ラグ" }）から、文を読みにする関数を作る。1 回の走査で、同じ位置では長い鍵から当てる。
// 大小は区別しない（AgentRag・agent rag）。大小だけが違う鍵が両方あれば、字の形が同じ鍵を使う。改行は消す（画面の改行で語が割れないように）
export function makeToReading(readings) {
  const keys = Object.keys(readings).filter(k => fold(k).trim()).sort((a, b) => b.length - a.length);
  if (!keys.length) return text => fold(text).replace(/\n/g, '');
  const exact = new Map(keys.map(k => [squash(k), k]));
  const re = new RegExp(keys.map(k => `(${keyPattern(k)})`).join('|'), 'gi');
  return text => fold(text).replace(/\n/g, '').replace(re, (m, ...groups) => {
    const hit = exact.get(squash(m)) ?? keys[groups.slice(0, keys.length).findIndex(g => g !== undefined)];
    return readings[hit];
  });
}

// 扉の bridge は行ごとに文として読む（行の終わりに句点が無ければ足す。画面の改行で文がつながらないように）
export const asSentences = t => String(t).split('\n').map(x => x.trim()).filter(Boolean).map(x => (/[。！？!?]$/.test(x) ? x : `${x}。`)).join('');

const uniq = a => [...new Set(a)];
// allow（explainer.json の allowLatin）の語を先に外す（Wi-Fi のような記号入りの語も 1 つで許せるように）
const withoutAllowed = (text, allow) => allow.filter(Boolean).sort((a, b) => b.length - a.length).reduce((t, w) => t.split(w).join(' '), String(text));

// 「英字」として止める字。ElevenLabs が日本語として読まない字を、A-Z だけでなく広く取る:
// ラテン文字の全部（全角の英字・é・合字 ﬁ・ローマ数字 Ⅱ・IPA の ʑ）、ギリシャ文字（α・μ）、キリル文字、マイクロ記号 µ、数学用の英数字（𝐀𝐈）。
// なぜ: A-Z だけを見ていたので 'α 版です'・'Ⅱ 型'・'𝐀𝐈 です' が検査を通って合成へ進んだ（2026-12-09 のレビュー）。
// ％・℃・〜・「」・①・半角カナは Common か仮名の字なので入らない（日本語の字幕で普通に使う。止めると逃げ道を書くことになる）
const LETTER = '\\p{Script=Latin}\\p{Script=Greek}\\p{Script=Cyrillic}\\u00b5\\u{1D400}-\\u{1D7FF}';
const LETTER_RUN = new RegExp(`[${LETTER}]+`, 'gu');

// 読みに残った英字のかたまり
export const findLatin = (text, allow = []) => uniq(withoutAllowed(text, allow).match(LETTER_RUN) || []);

// 残った英字を含む語（半角の英数字・記号のかたまり。50ms・bge-m3-large）。止めたときに、どの語に読みが要るかを見せる
const WORD = new RegExp(`[!-~０-９${LETTER}]*[${LETTER}][!-~０-９${LETTER}]*`, 'gu');
export const findLatinWords = (text, allow = []) => uniq(withoutAllowed(text, allow).match(WORD) || []);

// v4 が特別に読む記号（"/…/" は発音記号（IPA）、[…] は演出の指示、<…> は SSML）と制御文字（C0・DEL・C1）。言葉にして readings.json に書く
const isControl = c => c < ' ' || (c >= '\u007f' && c <= '\u009f');
export const findSymbols = text => uniq((String(text).match(/[/[\]<>\u0000-\u001f\u007f-\u009f]/g) || [])
  .map(c => (isControl(c) ? `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}` : c)));

// 全角の ／ ［ ］ ＜ ＞。v4 が半角と同じに読むか（［編集］ を演出の指示として読み飛ばすか）は確かめていない（未検証）。
// ［］・／ は日本語の字幕でも使う（RAG の作品の 04-12 の［編集］）ので、止めるのは、これから作る行と readings.json の値だけ（voice-plan.mjs の findProblems）
export const findWideSymbols = text => uniq(String(text).match(/[／［］＜＞]/g) || []);

// 空白か中黒でつないだカタカナ語の並び（エージェント ラグ・クロード コード）。v4 は英語の複合語として読みやすい（聞いて確かめる候補）
const KATA = '[\\p{Script=Katakana}ー]';
const COMPOUND = new RegExp(`${KATA}{2,}(?:[ ・]${KATA}{2,})+`, 'gu');
export const findLoanCompounds = text => String(text).match(COMPOUND) || [];

// readings.json の値の検査（空・英字・記号。全角の ／［］＜＞ も止める: 辞書の値は自分で書くので、言葉にすればよい）。違反は [{ key, value, why }]
export function checkReadings(readings, allow = []) {
  return Object.entries(readings).flatMap(([key, value]) => {
    if (typeof value !== 'string') return [{ key, value, why: '読みが文字でない' }];
    if (!value.trim()) return [{ key, value, why: '読みが空' }];
    const latin = findLatin(value, allow), symbols = [...findSymbols(value), ...findWideSymbols(value)];
    if (latin.length) return [{ key, value, why: `読みに英字（${latin.join('・')}）` }];
    return symbols.length ? [{ key, value, why: `読みに記号（${symbols.join(' ')}）` }] : [];
  });
}
