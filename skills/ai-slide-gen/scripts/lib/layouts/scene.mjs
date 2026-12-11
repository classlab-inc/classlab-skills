// 絵の題材と構図を、枚の内容から決める（純粋関数のみ）。
// 2026-12-04: 「毎回おんなじ絵」と指摘された。表紙・章扉・締めの絵が雛形に固定の文で書かれ、
// pop 系は全枚に同じ参照画像を渡していたため、同じ人物（ノート PC に向かう人）と同じ小物を描き続けていた。
// 構図は見出しの文字から選ぶ（並べ替えても同じ枚は同じ構図になり、作り直しが増えない）。
import { LayoutError, asLines } from './helpers.mjs';

// 人物の構図の候補。ノート PC の前に座る姿は入れない（それしか描かなくなるため）
export const POSES = [
  '立って大きな画面を指さして説明する 1 人と、うなずいて聞く 1 人',
  '向かい合って話す 2 人（片方が書類を見せる）',
  '電話を受けながらメモを取る 1 人',
  'ホワイトボードの前で話し合う 3 人',
  '書類の束を抱えて歩く 1 人',
  'スマートフォンの画面を見せ合う 2 人',
  '窓口でお客様に案内する 1 人と、お客様 1 人',
  '両手を挙げて喜ぶ 1 人',
  '腕を組んで考える 1 人と、頭の上の大きな疑問符',
  '歩きながら話す 2 人',
  '机を囲んで話し合う 4 人を斜め上から見た構図',
  'チェックリストに印を付ける 1 人と、それをのぞき込む 1 人',
];

// 文字列から決まった番号を作る（djb2）
function hash(text) {
  let h = 5381;
  for (const ch of String(text)) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0;
  return h;
}

export const pickPose = (seed) => POSES[hash(seed) % POSES.length];

// 枚の話題（見出し＋リードの 1 行目）
export function topicOf(s) {
  const head = asLines(s.heading).join('');
  const lead = asLines(s.lead)[0];
  return lead ? `${head}（${lead}）` : head;
}

// deck.json の motifs は文字列の配列（1 つなら文字列でもよい）
function motifList(motifs) {
  if (motifs == null) return [];
  if (typeof motifs !== 'string' && !Array.isArray(motifs)) throw new LayoutError('motifs は文字列の配列で書いてください（例 ["鍵", "引越しの段ボール"]）');
  return asLines(motifs);
}

function motifText(motifs) {
  const list = motifList(motifs);
  return list.length ? `小物はこの内容に合うものを選ぶ（例: ${list.join('・')}）。` : '小物はこの内容に合うものを選ぶ（書類やノート PC ばかりにしない）。';
}

// 話題は「」で囲まない（「」は描かせる文字の印なので、絵の中に見出しを書き込ませてしまう）
const NO_TEXT = '（この言葉は絵の中に書かない）';

// 表紙・章扉・締めなど、大きな絵の題材。visual があればそれを使う
export function sceneOf(s, { motifs, people = true } = {}) {
  if (s.visual) return s.visual;
  const topic = topicOf(s);
  const who = people ? `人物は ${pickPose(topic)}。` : '';
  return `次の内容を表す場面: ${topic}${NO_TEXT}。${who}${motifText(motifs)}`;
}

// 人物の絵を描く枚に付ける決まり
// visual を書いた枚には構図を押し付けない。色はテーマの決まりのまま（髪や服の色を変えさせない）
export function varietyRule(s) {
  const keep = '同じ人物を使い回さない（顔立ち・髪型・年齢・性別・服の形を枚ごとに変える。色はテーマの決まりのまま）。';
  if (s.visual) return `絵の決まり: ${keep}`;
  return `絵の決まり: 人物や小物は、この枚の内容（${topicOf(s)}${NO_TEXT}）に合わせて新しく描く。人物を描くなら、構図は ${pickPose(topicOf(s))} を基本にする。ノート PC の前に座る人物ばかりにしない。${keep}`;
}
