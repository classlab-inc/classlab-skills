// 声の「行」を組み立てる部品（voice.mjs が使う。ファイルもネットワークも触らない）。
// 行 ＝ 章の扉（step 0）か、字幕のあるステップ。全部の行の読みを先に作って検査し、通ってから合成する（途中で英字に気づいて止まらないように）
import { createHash } from 'node:crypto';
import { asSentences, findLatin, findLatinWords, findSymbols, findWideSymbols } from './voice-reading.mjs';

export const lineLabel = (no, step) => `${no}-${step === 0 ? '扉' : step}`;

// scenes: [{ file, no, scene }]。字幕も、場面の reading: も、扉の chapter.reading も、同じ toReading を通す
export function planLines(scenes, toReading) {
  return scenes.flatMap(({ file, no, scene }) => {
    const out = [];
    const ch = scene.chapter;
    if (ch && typeof ch === 'object' && String(ch.bridge || '').trim()) {
      out.push({ no, file, step: 0, kind: 'door', from: ch.reading ? '扉の reading:' : '扉の bridge', reading: toReading(ch.reading || asSentences(ch.bridge)) });
    }
    (scene.steps || []).forEach((st, i) => {
      const caption = String(st.caption || '').trim();
      if (!caption) { out.push({ no, file, step: i + 1, empty: true }); return; }
      out.push({ no, file, step: i + 1, from: st.reading ? 'reading:' : '字幕', reading: toReading(st.reading || caption) });
    });
    return out;
  });
}

// 前後の行の読みを付ける（声の設定が context: true のときだけ previous_text・next_text に送る）。場面をまたいでつなぐ（場面の頭は前の場面の最後の行）。
// 既定で送らない理由: 短い文では英語の発音が減った（3/6 → 0/6）が、本番の行では減らなかった（2026-12-09、多数決で元 4/9 → 前後あり 4/9。08-2 は悪化）
export function withContext(lines) {
  const spoken = lines.filter(l => !l.empty);
  const at = new Map(spoken.map((l, i) => [l, i]));
  return lines.map(l => (l.empty ? l : { ...l, prev: spoken[at.get(l) - 1]?.reading, next: spoken[at.get(l) + 1]?.reading }));
}

// 前後の文を送る声で、送る行の全部（選んだ行と、その前後の行）。空のステップは飛ばし、場面をまたぐ（withContext と同じ並び）。
// なぜ: --scene で絞ると、隣の場面の行は検査されないまま previous_text・next_text で送られた（2026-12-09 のレビュー tests-9）
export function withNeighbors(lines, picked) {
  const spoken = lines.filter(l => !l.empty);
  const keep = new Set(picked);
  const at = new Set(spoken.flatMap((l, i) => (keep.has(l) ? [i - 1, i, i + 1] : [])));
  return spoken.filter((_, i) => at.has(i));
}

// 読みに英字・記号が残った行。[{ label, file, from, latin, words, symbols }]（words は英字を含む語。50ms・bge-m3-large）。
// 全角の ／［］＜＞ は、これから作る行（isNew が false でない）だけ止める。前に作った声は「聞いて確かめる行」に出す（voice.mjs）
export function findProblems(lines, allow = []) {
  return lines.filter(l => !l.empty).flatMap(l => {
    const latin = findLatin(l.reading, allow);
    const symbols = [...findSymbols(l.reading), ...(l.isNew === false ? [] : findWideSymbols(l.reading))];
    if (!latin.length && !symbols.length) return [];
    return [{ label: lineLabel(l.no, l.step), file: l.file, from: l.from, latin, words: findLatinWords(l.reading, allow), symbols }];
  });
}

// 語と、その中の英字（語がそのまま英字なら語だけ）。50ms → 「50ms（英字 ms）」
const showWord = w => {
  const runs = findLatin(w);
  return runs.length === 1 && runs[0] === w ? w : `${w}（英字 ${runs.join('・')}）`;
};

export function formatProblems(lineProblems, dictProblems = []) {
  const rows = [
    ...dictProblems.map(d => `  readings.json の ${JSON.stringify(d.key)}: ${JSON.stringify(d.value)} — ${d.why}`),
    ...lineProblems.map(p => `  ${p.file} ${p.label}（${p.from}）: ${[...(p.words || p.latin).map(showWord), ...p.symbols].join(' ')}`),
  ];
  return [
    '読みに英字・記号が残っています（声は作っていません）:',
    ...rows,
    '直し方: readings.json に読みを足す（例 "RAG": "ラグ"。数字に続く英字は英字だけでも語ごとでもよい: "ms": "ミリ秒" か "50ms": "50ミリ秒"）か、場面の reading: を直す。',
    '  英字（ギリシャ文字 α・ローマ数字 Ⅱ・é も）のまま読ませたい語だけ、explainer.json の "allowLatin": ["iPhone"] に書く。',
    '  記号 / [ ] < >（全角の ／ ［ ］ ＜ ＞ も）は ElevenLabs が発音記号・演出の指示として読むので、readings.json で言葉にする（例 "A/B": "エービー"・"［編集］": "「編集」"）',
  ].join('\n');
}

// 場面の行のうち、同じステップの行だけを差し替える（無ければ足す）。ステップの順に並べ、元の配列は変えない。
// なぜ: 新しく作った声の行を、場面の途中で止まっても timing.json に残すため（ほかのステップの行は前のまま。後のステップの秒数を消さない）
export const withRow = (rows = [], row) => [...rows.filter(r => r.step !== row.step), row].sort((a, b) => a.step - b.step);

// 声のファイル名のハッシュ。seed が無いときは今までと同じ式（作った声を使い回す）。前後の文は入れない（隣の行を直しただけで作り直さない）
export const voiceHash = (preset, reading, seed) => createHash('sha1')
  .update(JSON.stringify([preset.voiceId, preset.model, preset.settings, reading, ...(seed == null ? [] : [seed])]))
  .digest('hex').slice(0, 10);

// ElevenLabs の text-to-speech に送る本文。前後の文は preset.context: true のときだけ送る（課金の字数には入らない。character-cost は同じ）
export function ttsBody(preset, { reading, prev, next }, seed) {
  const ctx = preset.context === true;
  return {
    text: reading,
    model_id: preset.model,
    ...(preset.languageCode && { language_code: preset.languageCode }),
    voice_settings: preset.settings || {},
    ...(ctx && prev && { previous_text: prev }),
    ...(ctx && next && { next_text: next }),
    ...(seed != null && { seed }),
  };
}

// --reroll 08-6,03-扉（8-6・08-06・03-0 も同じ）→ Set{'08-6','03-扉'}
export function parseReroll(arg) {
  if (!arg) return new Set();
  return new Set(arg.split(',').map(s => s.trim()).filter(Boolean).map(s => {
    const m = s.match(/^(\d{1,2})-(\d+|扉)$/);
    if (!m) throw new Error(`--reroll は 08-6 の形で書く（場面の番号-ステップ。扉は 08-扉）: ${s}`);
    return lineLabel(m[1].padStart(2, '0'), m[2] === '扉' ? 0 : Number(m[2]));
  }));
}

// その行の seed。作り直す行は前と違う新しい seed、ほかは timing.json の前の seed（読みが同じときだけ）。無ければ送らない
export function pickSeed({ label, reading }, oldRow, reroll, rand) {
  if (reroll.has(label)) {
    let s = rand();
    while (s === oldRow?.seed) s = rand();
    return s;
  }
  return oldRow?.seed != null && oldRow.reading === reading ? oldRow.seed : undefined;
}
