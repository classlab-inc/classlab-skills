// scripts/voice.mjs（字幕を声にする）と、その読みの部品（scripts/lib/voice-reading.mjs・voice-plan.mjs）のテスト。
// ネットワークは使わない: CLI は --import で fetch を差し替えて流す（呼ばれた本文を記録し、手元で作った mp3 を返す）。
// 背景: 場面の reading: が辞書を通らず「RAG と呼びます」が英字のまま合成された（2026-12-09 の RAG の作品 01-12）。
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync, statSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeToReading, findLatin, findSymbols, findWideSymbols, findLoanCompounds, checkReadings, asSentences } from '../scripts/lib/voice-reading.mjs';
import { planLines, withContext, withNeighbors, withRow, findProblems, formatProblems, voiceHash, ttsBody, parseReroll, pickSeed, lineLabel } from '../scripts/lib/voice-plan.mjs';
import { locateTool, toolProblems } from '../scripts/lib/voice-tools.mjs';

const SKILL = join(dirname(fileURLToPath(import.meta.url)), '..');
const VOICE = join(SKILL, 'scripts', 'voice.mjs');
// ffmpeg・ffprobe は voice.mjs と同じ探し方で探す（2 つのフォルダだけを見ていたので、PATH にだけある機械では CLI のテストが黙って飛んだ）。
// 無ければ合成を通る CLI のテストを飛ばし、そのことを出す。TE_REQUIRE_FFMPEG=1 なら飛ばさずに落とす（CI など、必ず流したい所で使う）
const FFMPEG = locateTool('ffmpeg');
const FFPROBE = locateTool('ffprobe');
const HAS_FF = Boolean(FFMPEG && FFPROBE);
const MUST_FF = process.env.TE_REQUIRE_FFMPEG === '1';
const NEEDS_FF = { skip: !HAS_FF && !MUST_FF && 'ffmpeg か ffprobe が無い（TE_REQUIRE_FFMPEG=1 なら落とす）' };
if (!HAS_FF && !MUST_FF) console.warn('注意: ffmpeg か ffprobe が見つからないので、声を合成する CLI のテストを飛ばす（TE_REQUIRE_FFMPEG=1 で落とす）');
const R = { 'Agent RAG': 'エージェント ラグ', GraphRAG: 'グラフラグ', RAG: 'ラグ', AI: 'エーアイ', cos: 'コス', error: 'エラー', 'Claude Code': 'クロード コード' };

describe('voice-reading: 読みの置き換え（makeToReading）', () => {
  test('表記ゆれ（大小・空白なし・改行・全角空白・NBSP・全角の英字）でも辞書が当たり、英字が残らない', () => {
    const t = makeToReading(R);
    for (const s of ['AgentRag です', 'AgentRAG です', 'agent rag です', 'Agent\nRAG です', 'Agent　RAG です', 'Agent RAG です']) {
      assert.equal(t(s), 'エージェント ラグ です', s);
    }
    assert.equal(t('ＲＡＧ です'), 'ラグ です');
    assert.equal(t('ＡＩ に聞く'), 'エーアイ に聞く');
  });

  test('長い語から当てる（GraphRAG を グラフ＋ラグ に割らない）', () => {
    assert.equal(makeToReading(R)('GraphRAG と RAG と Agent RAG'), 'グラフラグ と ラグ と エージェント ラグ');
  });

  test('同じ位置では長い鍵から当てる（辞書に短い鍵が先にあっても Claude Code を クロード Code にしない）', () => {
    const t = makeToReading({ Claude: 'クロード', 'Claude Code': 'クロード コード' });
    assert.equal(t('Claude Code と Claude'), 'クロード コード と クロード');
  });

  test('英単語の一部には当てない（cosine を コスine、OpenAI を Openエーアイ、errors を エラーs にしない）', () => {
    const t = makeToReading(R);
    assert.equal(t('cosine 類似度'), 'cosine 類似度');
    assert.equal(t('OpenAI の'), 'OpenAI の');
    assert.equal(t('errors が'), 'errors が');
    assert.equal(t('error アカウント'), 'エラー アカウント');
    assert.equal(t('RAGは速い'), 'ラグは速い');
  });

  test('数字で始まる鍵は、数字の途中には当てない（11 歩 を 1いっぽ にしない）', () => {
    const t = makeToReading({ '1 歩': 'いっぽ', '0.99': 'れいてん きゅうきゅう' });
    assert.equal(t('11 歩'), '11 歩');
    assert.equal(t('1歩 と 1 歩'), 'いっぽ と いっぽ');
    assert.equal(t('10.99 と 0.99'), '10.99 と れいてん きゅうきゅう');
  });

  test('英字の鍵は、前後が数字でも当てる（50ms・1GB・3D・2FA・4K・top3）。英単語の途中には当てない', () => {
    const t = makeToReading({ ms: 'ミリ秒', GB: 'ギガバイト', D: 'ディー', FA: 'エフエー', K: 'ケー', top: 'トップ' });
    assert.equal(t('応答は 50ms です'), '応答は 50ミリ秒 です');
    assert.equal(t('メモリ 1GB'), 'メモリ 1ギガバイト');
    assert.equal(t('3D の図'), '3ディー の図');
    assert.equal(t('2FA を使う'), '2エフエー を使う');
    assert.equal(t('4K 動画'), '4ケー 動画');
    assert.equal(t('top3 を返す'), 'トップ3 を返す');
    assert.equal(t('msg と Kubernetes と stop'), 'msg と Kubernetes と stop');
  });

  test('数字の鍵は、小数・桁区切りの途中と英字の隣には当てない（0〜1.5・1.5・1,000・m1）', () => {
    const t = makeToReading({ '0〜1': 'ゼロから いち', 1: 'いち', 5: 'ご' });
    assert.equal(t('0〜1.5 の間'), '0〜1.5 の間');
    assert.equal(t('1.5 倍'), '1.5 倍');
    assert.equal(t('1,000 件'), '1,000 件');
    assert.equal(t('bge-m1 と 1GB'), 'bge-m1 と 1GB');
    assert.equal(t('0〜1 の間で 1 と 5'), 'ゼロから いち の間で いち と ご');
    assert.equal(t('1、5。'), 'いち、ご。');
  });

  test('数字だけの鍵があっても、置き換えの印が壊れず、制御文字が出ない', () => {
    const big = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`W${String(i).padStart(2, '0')}word`, `ワード${i}`]));
    const out = makeToReading({ ...big, 10: 'じゅう' })('W10word と 10 個');
    assert.equal(out, 'ワード10 と じゅう 個');
    assert.doesNotMatch(out, /\u0000/);
  });

  test('大小だけが違う鍵が両方あれば、字の形が同じ鍵の読みを使う', () => {
    const t = makeToReading({ Rerank: 'リ・ランク', rerank: 'リランク' });
    assert.equal(t('rerank と Rerank'), 'リランク と リ・ランク');
  });

  test('辞書が空でも動き、改行を消す。扉の bridge は行ごとに文にする', () => {
    assert.equal(makeToReading({})('前の章\nこの章'), '前の章この章');
    assert.equal(asSentences('前の章のまとめ\nこの章で足すもの？'), '前の章のまとめ。この章で足すもの？');
  });
});

describe('voice-reading: 検査（英字・記号・外来語の複合語・辞書）', () => {
  test('findLatin は残った英字を返す。許す語（explainer.json の allowLatin）は外す', () => {
    assert.deepEqual(findLatin('この頭文字を取って、RAG と呼びます'), ['RAG']);
    assert.deepEqual(findLatin('ＲＡＧ（全角）'), ['ＲＡＧ']);
    assert.deepEqual(findLatin('RAG と RAG と Foo'), ['RAG', 'Foo']);
    assert.deepEqual(findLatin('iPhone と Wi-Fi', ['iPhone', 'Wi-Fi']), []);
    assert.deepEqual(findLatin('ラグ です'), []);
    assert.deepEqual(findLatin('RAG', ['']), ['RAG']);
  });

  test('findSymbols は v4 が特別に読む記号（/…/ は発音記号、[…] は演出の指示）と制御文字を返す', () => {
    assert.deepEqual(findSymbols('"/eːdʑento/"'), ['/']);
    assert.deepEqual(findSymbols('[whispers] こんにちは'), ['[', ']']);
    assert.deepEqual(findSymbols('a<b>c'), ['<', '>']);
    assert.deepEqual(findSymbols('x\u0000y'), ['\\u0000']);
    assert.deepEqual(findSymbols('上位 3 件（90％）'), []);
  });

  test('findLoanCompounds は、空白か中黒でつないだカタカナ語の並び（英語の発音に転びやすい形）を返す', () => {
    assert.deepEqual(findLoanCompounds('この繰り返しが エージェント ラグ です'), ['エージェント ラグ']);
    assert.deepEqual(findLoanCompounds('クロード コード と エラー アカウント'), ['クロード コード', 'エラー アカウント']);
    assert.deepEqual(findLoanCompounds('エージェント・ラグ'), ['エージェント・ラグ']);
    assert.deepEqual(findLoanCompounds('ラグ に グラフラグ を足す'), []);
  });

  test('checkReadings は辞書の値の空・英字・記号を返す', () => {
    assert.deepEqual(checkReadings({ RAG: 'ラグ' }), []);
    const bad = checkReadings({ RAG: 'Rag', X: '', Y: '[あ]', Z: 3 });
    assert.deepEqual(bad.map(b => [b.key, b.why]), [['RAG', '読みに英字（Rag）'], ['X', '読みが空'], ['Y', '読みに記号（[ ]）'], ['Z', '読みが文字でない']]);
    assert.deepEqual(checkReadings({ iPhone: 'iPhone' }, ['iPhone']), []);
  });

  // ElevenLabs が日本語として読まない字（2026-12-09 のレビュー: 'α 版です'・'Ⅱ 型'・'エックス／ワイ' が検査を通って合成へ進んだ）
  test('findLatin はギリシャ文字・ローマ数字・アクセント付きの字・合字・数学用の英字・キリル文字も返す', () => {
    assert.deepEqual(findLatin('α 版です'), ['α']);
    assert.deepEqual(findLatin('β テスト と μ'), ['β', 'μ']);
    assert.deepEqual(findLatin('Ⅱ 型と ⅳ'), ['Ⅱ', 'ⅳ']);
    assert.deepEqual(findLatin('é だけ'), ['é']);
    assert.deepEqual(findLatin('ﬁ の合字'), ['ﬁ']);
    assert.deepEqual(findLatin('𝐀𝐈 です'), ['𝐀𝐈']);
    assert.deepEqual(findLatin('Привет'), ['Привет']);
    assert.deepEqual(findLatin('5µ秒'), ['µ']);
    assert.deepEqual(findLatin('α 版', ['α']), []);
  });

  test('findSymbols は C1 の制御文字（U+0080〜U+009F）も返す', () => {
    assert.deepEqual(findSymbols('\u0085改行'), ['\\u0085']);
    assert.deepEqual(findSymbols('x\u009fy\u0080'), ['\\u009f', '\\u0080']);
  });

  test('findWideSymbols は全角の ／ ［ ］ ＜ ＞ を返す（半角と同じく、発音記号・演出の指示に読まれるかもしれない）', () => {
    assert.deepEqual(findWideSymbols('アカウントの［編集］で'), ['［', '］']);
    assert.deepEqual(findWideSymbols('エックス／ワイ'), ['／']);
    assert.deepEqual(findWideSymbols('＜休み＞'), ['＜', '＞']);
    assert.deepEqual(findWideSymbols('ラグ です'), []);
  });

  // 日本語の字幕で普通に使う記号・字。これで止まると、作品ごとに readings.json へ逃げ道を書くことになる
  const JA = '上位 3 件（90％）・30℃〜40℃、「ラグ」『ラグ』【注】※①②…→×÷±ｱｲｳｰ！？：；々〆ヶ ー〜';
  test('日本語で普通に使う記号（％・℃・〜・「」など）・半角カナでは止めない', () => {
    assert.deepEqual(findLatin(JA), []);
    assert.deepEqual(findSymbols(JA), []);
    assert.deepEqual(findWideSymbols(JA), []);
    assert.deepEqual(checkReadings({ X: JA }), []);
  });

  test('checkReadings は辞書の値のギリシャ文字・全角の記号・C1 の制御文字も止める', () => {
    const bad = checkReadings({ A: 'α', X: 'エックス／ワイ', C: 'あ\u0085' });
    assert.deepEqual(bad.map(b => [b.key, b.why]), [['A', '読みに英字（α）'], ['X', '読みに記号（／）'], ['C', '読みに記号（\\u0085）']]);
  });
});

describe('voice-tools: ffmpeg・ffprobe の探し方', () => {
  test('TE_<名前> を先に使い、無ければ /opt/homebrew/bin・/usr/local/bin・PATH の順に探す。どこにも無ければ null', () => {
    const d = mkdtempSync(join(tmpdir(), 'te-voice-tools-'));
    try {
      const exe = join(d, 'te-fake-tool');
      writeFileSync(exe, '#!/bin/sh\nexit 0\n');
      chmodSync(exe, 0o755);
      assert.equal(locateTool('te-fake-tool', { PATH: `/nonexistent${delimiter}${d}` }), exe);
      assert.equal(locateTool('te-fake-tool', { PATH: '' }), null);
      assert.equal(locateTool('ffmpeg', { TE_FFMPEG: '/x/ffmpeg', PATH: '' }), '/x/ffmpeg');
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });

  test('toolProblems は、見つからない・起動できない道具を、入れ方（TE_<名前>）つきで返す', () => {
    assert.deepEqual(toolProblems(['te-no-such-tool'], { PATH: '' }).length, 1);
    assert.match(toolProblems(['te-no-such-tool'], { PATH: '' })[0], /te-no-such-tool が見つからない.*TE_TE_NO_SUCH_TOOL/);
    assert.match(toolProblems(['ffmpeg'], { TE_FFMPEG: '/nonexistent/ffmpeg' })[0], /ffmpeg を起動できない（\/nonexistent\/ffmpeg.*TE_FFMPEG/);
  });
});

const sceneSet = () => [
  { file: '01-a.js', no: '01', scene: { chapter: { bridge: '前の章のまとめ\nこの章で足すもの' }, steps: [
    { caption: 'これが Agent RAG です' }, { caption: '' }, { caption: 'RAG と呼びます', reading: 'この頭文字を取って、RAG と呼びます' }] } },
  { file: '02-b.js', no: '02', scene: { chapter: { title: 'T', bridge: 'x', reading: '次は Claude Code です' }, steps: [{ caption: '最後' }] } },
];

describe('voice-plan: 行の組み立て', () => {
  test('場面の reading: と扉の chapter.reading にも辞書を当てる（01-12 の RAG の型）', () => {
    const lines = planLines(sceneSet(), makeToReading(R));
    assert.deepEqual(lines.map(l => [lineLabel(l.no, l.step), l.empty ? '' : l.reading, l.from || '']), [
      ['01-扉', '前の章のまとめ。この章で足すもの。', '扉の bridge'],
      ['01-1', 'これが エージェント ラグ です', '字幕'],
      ['01-2', '', ''],
      ['01-3', 'この頭文字を取って、ラグ と呼びます', 'reading:'],
      ['02-扉', '次は クロード コード です', '扉の reading:'],
      ['02-1', '最後', '字幕'],
    ]);
  });

  test('withContext は前後の行の読みを付ける（空のステップは飛ばし、場面をまたぐ。元の行は変えない）', () => {
    const lines = planLines(sceneSet(), makeToReading(R));
    const ctx = withContext(lines);
    const by = lb => ctx.find(l => lineLabel(l.no, l.step) === lb);
    assert.equal(by('01-扉').prev, undefined);
    assert.equal(by('01-1').prev, '前の章のまとめ。この章で足すもの。');
    assert.equal(by('01-1').next, 'この頭文字を取って、ラグ と呼びます');
    assert.equal(by('02-扉').prev, 'この頭文字を取って、ラグ と呼びます');
    assert.equal(by('02-1').next, undefined);
    assert.equal(lines[1].prev, undefined);
  });

  test('findProblems はファイル・行・出どころ・残った語を返し、formatProblems は直し方を添える', () => {
    const lines = planLines([{ file: '01-why.js', no: '01', scene: { steps: [{ caption: 'あ' }, { caption: 'い', reading: 'Foo と [x] と呼びます' }] } }], makeToReading(R));
    const p = findProblems(lines);
    assert.deepEqual(p, [{ label: '01-2', file: '01-why.js', from: 'reading:', latin: ['Foo', 'x'], words: ['Foo', '[x]'], symbols: ['[', ']'] }]);
    assert.deepEqual(findProblems(lines, ['Foo', 'x']).map(x => x.latin), [[]]);
    const msg = formatProblems(p, checkReadings({ RAG: 'Rag' }));
    for (const s of ['01-why.js', '01-2', 'reading:', 'Foo', 'readings.json', 'allowLatin', '"RAG"']) assert.ok(msg.includes(s), s);
  });

  test('findProblems は全角の ／［］＜＞ を、これから作る行だけ止める（前に作った行 isNew: false は止めない。RAG の作品の 04-12 の［編集］）', () => {
    const line = (step, reading, isNew) => ({ no: '04', file: '04-x.js', step, from: '字幕', reading, ...(isNew !== undefined && { isNew }) });
    const p = findProblems([line(12, 'アカウントの［編集］で', false), line(13, 'エックス／ワイ', true), line(14, 'ほげ［笑う］')]);
    assert.deepEqual(p.map(x => [x.label, x.symbols]), [['04-13', ['／']], ['04-14', ['［', '］']]]);
    // ギリシャ文字は前に作った行でも止める（英字と同じ扱い）
    assert.deepEqual(findProblems([line(15, 'α 版です', false)]).map(x => x.latin), [['α']]);
    assert.match(formatProblems(p), /04-x\.js 04-13（字幕）: ／/);
  });

  test('withNeighbors は選んだ行と、その前後の行（空のステップは飛ばし、場面をまたぐ）を順に返す', () => {
    const lines = planLines(sceneSet(), makeToReading(R));
    const picked = lines.filter(l => l.no === '02');
    assert.deepEqual(withNeighbors(lines, picked).map(l => lineLabel(l.no, l.step)), ['01-3', '02-扉', '02-1']);
    assert.deepEqual(withNeighbors(lines, lines.filter(l => lineLabel(l.no, l.step) === '01-1')).map(l => lineLabel(l.no, l.step)), ['01-扉', '01-1', '01-3']);
    assert.deepEqual(withNeighbors(lines, []), []);
  });

  test('withRow は同じステップの行だけを差し替え（無ければ足し）、ステップの順に並べる。元の配列は変えない', () => {
    const rows = [{ step: 0, sec: 4 }, { step: 1, sec: 2 }, { step: 3, sec: 5 }];
    assert.deepEqual(withRow(rows, { step: 1, sec: 9, seed: 7 }), [{ step: 0, sec: 4 }, { step: 1, sec: 9, seed: 7 }, { step: 3, sec: 5 }]);
    assert.deepEqual(withRow(rows, { step: 2, sec: 1 }).map(r => r.step), [0, 1, 2, 3]);
    assert.deepEqual(withRow(undefined, { step: 1, sec: 1 }), [{ step: 1, sec: 1 }]);
    assert.deepEqual(rows, [{ step: 0, sec: 4 }, { step: 1, sec: 2 }, { step: 3, sec: 5 }]);
  });

  test('止めたときは、残った英字を含む語（50ms・bge-m3-large）も出す（どの鍵を足せばよいか分かるように）', () => {
    const lines = planLines([{ file: '02-x.js', no: '02', scene: { steps: [{ caption: '応答は 50ms で、bge-m3-large を使う' }] } }], makeToReading({}));
    const p = findProblems(lines);
    assert.deepEqual(p[0].latin, ['ms', 'bge', 'm', 'large']);
    assert.deepEqual(p[0].words, ['50ms', 'bge-m3-large']);
    const msg = formatProblems(p);
    assert.match(msg, /02-x\.js 02-1（字幕）: 50ms（英字 ms） bge-m3-large（英字 bge・m・large）/);
    assert.match(msg, /"ms": "ミリ秒"/);
  });

  test('voiceHash は seed が無ければ今までと同じ値（既存の声を使い回す）、seed があれば別の値', () => {
    const preset = { voiceId: 'v', model: 'eleven_v4', settings: { stability: 0.5 } };
    const old = createHash('sha1').update(JSON.stringify(['v', 'eleven_v4', { stability: 0.5 }, 'ラグ'])).digest('hex').slice(0, 10);
    assert.equal(voiceHash(preset, 'ラグ'), old);
    assert.notEqual(voiceHash(preset, 'ラグ', 7), old);
  });

  test('ttsBody は既定では前後の文を送らない。preset.context: true のときだけ previous_text・next_text に入れる。seed は決まっているときだけ', () => {
    const preset = { voiceId: 'v', model: 'eleven_v4', languageCode: 'ja', settings: { stability: 0.5 } };
    const line = { reading: 'ラグ です', prev: '前', next: '次' };
    assert.deepEqual(ttsBody(preset, line), { text: 'ラグ です', model_id: 'eleven_v4', language_code: 'ja', voice_settings: { stability: 0.5 } });
    assert.deepEqual(ttsBody({ ...preset, context: false }, line), ttsBody(preset, line));
    const ctx = ttsBody({ ...preset, context: true }, line);
    assert.equal(ctx.previous_text, '前');
    assert.equal(ctx.next_text, '次');
    assert.equal(ttsBody(preset, line, 42).seed, 42);
    assert.equal(ttsBody({ ...preset, context: true }, { reading: 'a' }).previous_text, undefined);
    assert.equal('apply_language_text_normalization' in ttsBody(preset, line), false);
  });

  test('parseReroll は 8-6・08-06・08-扉 を同じ形にそろえ、形が違えば止める。pickSeed は作り直す行だけ新しい seed', () => {
    assert.deepEqual([...parseReroll('8-6,08-06,3-0,03-扉')], ['08-6', '03-扉']);
    assert.deepEqual([...parseReroll(undefined)], []);
    assert.throws(() => parseReroll('08'), /08-6 の形/);
    const line = { label: '08-6', reading: 'ラグ' };
    let n = 0;
    const rand = () => [5, 5, 9][n++];
    assert.equal(pickSeed(line, { reading: 'ラグ', seed: 5 }, new Set(['08-6']), rand), 9);
    assert.equal(pickSeed(line, { reading: 'ラグ', seed: 5 }, new Set(), rand), 5);
    assert.equal(pickSeed(line, { reading: '別の読み', seed: 5 }, new Set(), rand), undefined);
    assert.equal(pickSeed(line, undefined, new Set(), rand), undefined);
  });
});

// ---------------------------------------------------------------- CLI（voice.mjs）
// redirect はリダイレクトの扱い（鍵を別の宛先へ送らないか）を確かめるために残す。TE_FETCH_FAIL の文を含む行は 400 で返す（合成の途中で止まる確かめ）
const MOCK_FETCH = `import { appendFileSync, readFileSync } from 'node:fs';
globalThis.fetch = async (url, init = {}) => {
  const body = JSON.parse(init.body);
  appendFileSync(process.env.TE_FETCH_LOG, JSON.stringify({ url: String(url), redirect: init.redirect ?? null, hasSignal: init.signal instanceof AbortSignal && !init.signal.aborted, body }) + '\\n');
  if (process.env.TE_FETCH_FAIL && body.text.includes(process.env.TE_FETCH_FAIL)) return new Response('bad request', { status: 400 });
  // TE_FETCH_THROW: 送る前に落ちる（Node の fetch は、鍵の入った見出しの値を例外の文や cause に入れることがある）
  if (process.env.TE_FETCH_THROW) {
    const key = init.headers['xi-api-key'];
    throw Object.assign(new TypeError('fetch failed: ' + key), { cause: Object.assign(new Error('socket hang up ' + key), { code: 'ECONNRESET' }) });
  }
  return new Response(readFileSync(process.env.TE_FAKE_MP3), { status: 200, headers: { 'content-type': 'audio/mpeg' } });
};
`;
const SCENE_01 = `SCENES.push({ chapter: { title: 'T', bridge: '前の章のまとめ\\nこの章で足すもの' }, steps: [
  { caption: 'これが Agent RAG です' }, { caption: '' }, { caption: 'RAG と呼びます', reading: 'この頭文字を取って、RAG と呼びます' } ] });`;
const SCENE_02 = `SCENES.push({ steps: [ { caption: '次は Claude Code です' } ] });`;
const PRESET = { engine: 'elevenlabs', voiceId: 'test-voice', model: 'eleven_v4', languageCode: 'ja', settings: { stability: 0.5, similarity_boost: 0.75 } };
// 1 秒の音のあとに 1.5 秒の「無音」。無音は -65dB の音に、-48dB の短いかたまり（40 ミリ秒）が 3 つ混ざる。
// 本物の声（next_text 付き、2026-12-09 の 08-02）の末尾は -55〜-70dB で、ところどころ -50dB を超えるかたまりがあり、-50dB の基準では詰め切れなかった
const NOISY_TAIL = "aevalsrc=exprs='if(lt(t,1),0.1*sin(2*PI*440*t),0.0008*sin(2*PI*3000*t)+0.0056*sin(2*PI*1000*t)*(between(t,1.6,1.64)+between(t,2.0,2.04)+between(t,2.4,2.44)))':s=44100";
const listing = d => (existsSync(d) ? readdirSync(d, { recursive: true }).sort().map(f => `${f}:${statSync(join(d, f)).mtimeMs}`) : []);

describe('voice.mjs（CLI）', () => {
  let root, home, mock, fake, noisy, silent, cut, log;
  before(() => {
    root = mkdtempSync(join(tmpdir(), 'te-voice-test-'));
    home = join(root, 'home');
    mkdirSync(join(home, '.config', 'tech-explainer'), { recursive: true });
    // ctx は前後の文を送る声（context: true）
    writeFileSync(join(home, '.config', 'tech-explainer', 'voices.json'), JSON.stringify({ harune: PRESET, ctx: { ...PRESET, context: true } }));
    mock = join(root, 'mock-fetch.mjs');
    writeFileSync(mock, MOCK_FETCH);
    log = join(root, 'fetch.jsonl');
    fake = join(root, 'fake.mp3');
    noisy = join(root, 'noisy.mp3');
    const ff = (...args) => execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', ...args, '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100']);
    // 1 秒の音＋1.5 秒の無音（next_text を付けたときの末尾の無音のかわり）
    if (HAS_FF) ff('-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-af', 'apad=pad_dur=1.5', fake);
    if (HAS_FF) ff('-f', 'lavfi', '-i', NOISY_TAIL, '-t', '2.5', noisy);
    // 全部が無音の声（ffmpeg の末尾の無音を詰める工程が 461 バイトの壊れた mp3 を書いた）と、途中で切れた声（頭の 600 バイトだけ）
    silent = join(root, 'silent.mp3');
    cut = join(root, 'cut.mp3');
    if (HAS_FF) {
      ff('-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '2', silent);
      writeFileSync(cut, readFileSync(fake).subarray(0, 600));
    }
  });
  after(() => rmSync(root, { recursive: true, force: true }));

  let seq = 0;
  const makeWork = ({ scene01 = SCENE_01, readings = R, explainer } = {}) => {
    const work = join(root, `work${seq++}`);
    mkdirSync(join(work, 'scenes'), { recursive: true });
    writeFileSync(join(work, 'scenes', '01-a.js'), scene01);
    writeFileSync(join(work, 'scenes', '02-b.js'), SCENE_02);
    writeFileSync(join(work, 'readings.json'), JSON.stringify(readings));
    if (explainer) writeFileSync(join(work, 'explainer.json'), JSON.stringify(explainer));
    return work;
  };
  const run = (work, extra = [], mp3 = fake, env = {}) => {
    rmSync(log, { force: true });
    return spawnSync(process.execPath, ['--import', pathToFileURL(mock).href, VOICE, work, ...extra], {
      encoding: 'utf8',
      env: { ...process.env, HOME: home, ELEVENLABS_API_KEY: 'test-not-a-key', ELEVENLABS_ENV_FILE: '/nonexistent', TE_FETCH_LOG: log, TE_FAKE_MP3: mp3, ...env },
    });
  };
  const calls = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : []);
  const timing = work => JSON.parse(readFileSync(join(work, 'narration', 'timing.json'), 'utf8'));

  test('--dry: 読みに英字が残ると、ファイル・行・語・直し方を出して exit 1。何も書かない', () => {
    const work = makeWork({ scene01: SCENE_01.replace('この頭文字を取って、RAG と呼びます', 'Foo と呼びます') });
    const before = listing(work);
    const r = run(work, ['--dry']);
    assert.equal(r.status, 1, r.stderr);
    for (const s of ['01-a.js', '01-3', 'reading:', 'Foo', 'readings.json']) assert.ok(r.stderr.includes(s), `${s}\n${r.stderr}`);
    assert.deepEqual(listing(work), before);
    assert.equal(existsSync(join(work, 'narration')), false);
  });

  test('本番: 英字が残ると、合成の前に止まる（fetch を 1 回も呼ばない）', () => {
    const work = makeWork({ scene01: SCENE_01.replace('この頭文字を取って、RAG と呼びます', 'Foo と呼びます') });
    const r = run(work);
    assert.equal(r.status, 1, r.stderr);
    assert.equal(calls().length, 0);
    assert.equal(existsSync(join(work, 'narration', 'timing.json')), false);
  });

  test('explainer.json の allowLatin に書いた語は止めない。readings.json の値の英字は止める', () => {
    const scene01 = SCENE_01.replace('この頭文字を取って、RAG と呼びます', 'Foo と呼びます');
    assert.equal(run(makeWork({ scene01, explainer: { name: 'x', total: 1, allowLatin: ['Foo'] } }), ['--dry']).status, 0);
    const r = run(makeWork({ readings: { ...R, RAG: 'Rag' } }), ['--dry']);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /readings\.json/);
  });

  test('readings.json の値の英字は、その鍵を使う行が無くても止める（辞書の検査）', () => {
    const r = run(makeWork({ readings: { ...R, Zzz: 'Zzz' } }), ['--dry']);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /readings\.json の "Zzz": "Zzz" — 読みに英字（Zzz）/);
    assert.doesNotMatch(r.stderr, /01-a\.js|02-b\.js/);
  });

  test('--dry（英字なし）: reading: にも辞書を当てた読みを出し、exit 0。何も書かない', () => {
    const work = makeWork();
    const before = listing(work);
    const r = run(work, ['--dry']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /01-3: この頭文字を取って、ラグ と呼びます/);
    assert.match(r.stdout, /^聞いて確かめる行/m);
    assert.match(r.stdout, /^  エージェント ラグ: 01-1$/m);
    assert.match(r.stdout, /^  クロード コード: 02-1$/m);
    // 新しく作る行と字数・1 回の上限（費用の見積もりに使う行）
    assert.match(r.stdout, /うち新しく作る 4 行 \d+ 字（01-扉 01-1 01-3 02-1）/);
    assert.match(r.stdout, /1 回の上限 8000 字/);
    assert.deepEqual(listing(work), before);
    assert.equal(calls().length, 0);
  });

  // 声の設定はスキルに同梱（voices.json）。手元に ~/.config/tech-explainer/voices.json が無い人でも、同梱の声で同じに読む
  test('--dry（手元の声の設定なし）: 同梱の声（harune・yusuke）で読みを出し、exit 0', () => {
    const bare = join(root, `bare-home-${seq++}`);
    mkdirSync(bare, { recursive: true });
    for (const voice of ['harune', 'yusuke']) {
      const r = run(makeWork(), ['--dry', '--voice', voice], fake, { HOME: bare });
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, new RegExp(`声: ${voice}・eleven_v4`));
    }
  });

  test('--dry: 同梱にも手元にも無い声の名前は、使える名前を並べて止まる', () => {
    const r = run(makeWork(), ['--dry', '--voice', 'nobody']);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /声 nobody がありません（harune・yusuke・ctx）/);
  });

  test('--reroll に当たる行が無ければ、確かめ方を出して止まる（合成しない・何も書かない・スタックトレースを出さない）', () => {
    const work = makeWork();
    const before = listing(work);
    const r = run(work, ['--reroll', '09-9']);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /--reroll 09-9 に当たる行がありません（--dry で行の番号を確かめる）/);
    assert.doesNotMatch(r.stderr, /^\s+at /m);
    assert.equal(calls().length, 0);
    assert.deepEqual(listing(work), before);
  });

  // --scene で絞ったとき、ほかの場面の英字をどうするか（2026-12-09 のレビュー tests-9）。送る文だけを確かめる:
  // 前後の文を送らない声（既定）はほかの場面の行を送らないので止めない。context: true の声は隣の場面の行の読みを previous_text に送るので止める
  test('--scene 2 とほかの場面の英字: 既定の声は止めず、前後の文を送る声（context: true）は送る隣の行を確かめて止める', () => {
    const work = makeWork({ scene01: SCENE_01.replace('この頭文字を取って、RAG と呼びます', 'Foo と呼びます') });
    const d = run(work, ['--dry', '--scene', '2']);
    assert.equal(d.status, 0, d.stderr);
    const c = run(work, ['--dry', '--scene', '2', '--voice', 'ctx']);
    assert.equal(c.status, 1, c.stdout);
    assert.match(c.stderr, /01-a\.js 01-3（reading:）: Foo/);
    const p = run(work, ['--scene', '2', '--voice', 'ctx']);
    assert.equal(p.status, 1, p.stdout);
    assert.equal(calls().length, 0);
    assert.equal(existsSync(join(work, 'narration')), false);
  });

  test('全角の ／ ［ ］ ＜ ＞: これから作る行なら止め、前に作った行（この検査より前に作った声）なら止めずに「聞いて確かめる行」に出す', () => {
    const work = makeWork({ scene01: SCENE_01.replace('これが Agent RAG です', 'アカウントの［編集］で Agent RAG です') });
    const d = run(work, ['--dry']);
    assert.equal(d.status, 1, d.stdout);
    assert.match(d.stderr, /01-a\.js 01-1（字幕）: ［ ］/);
    assert.equal(run(work).status, 1);
    assert.equal(calls().length, 0);
    // 前に作った声がある行（RAG の作品の 04-12）は止めない。聞いて、中の言葉が抜けていないかを確かめる
    mkdirSync(join(work, 'narration'));
    writeFileSync(join(work, 'narration', `01-01-${voiceHash(PRESET, 'アカウントの［編集］で エージェント ラグ です')}.mp3`), 'x');
    const r = run(work, ['--dry']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^聞いて確かめる行（全角の記号/m);
    assert.match(r.stdout, /^  ［ ］: 01-1$/m);
  });

  // 1 回で新しく作る字数の上限（2026-12-09 のレビュー voice-security-6: voices.json の設定を 1 つ変えると全部の行が作り直しになり、確かめなしに全部を課金する）
  test('本番: 新しく作る字数が上限（既定 8000 字）を超えると、合成の前に止まる。--max-chars で上げる。--dry は数と上限を出す', () => {
    const big = makeWork({ scene01: `SCENES.push({ steps: [ { caption: '${'あ'.repeat(8001)}' } ] });` });
    const r = run(big);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /新しく作る 2 行 8015 字が、1 回の上限 8000 字を超えています（声は作っていません）/);
    assert.match(r.stderr, /--max-chars 8015/);
    assert.equal(calls().length, 0);
    assert.equal(existsSync(join(big, 'narration')), false);
    const d = run(big, ['--dry']);
    assert.equal(d.status, 0, d.stderr);
    assert.match(d.stdout, /うち新しく作る 2 行 8015 字（01-1 02-1）・1 回の上限 8000 字/);
    assert.match(d.stdout, /^上限を超えています: 本番は --max-chars 8015 を付けないと止まる/m);
    // --max-chars で下げた上限も効く。字数でない値は止める
    assert.equal(run(makeWork(), ['--max-chars', '10']).status, 1);
    assert.equal(calls().length, 0);
    for (const v of ['0', 'abc', '1.5']) {
      const bad = run(makeWork(), ['--max-chars', v, '--dry']);
      assert.equal(bad.status, 1, v);
      assert.match(bad.stderr, /--max-chars は字数（1 以上の整数）で書く/);
      assert.doesNotMatch(bad.stderr, /^\s+at /m);
    }
  });

  // 字数の上限（8,000 字）は作品 1 つ（RAG の作品の全部が 5,291 字）より大きく、作品を丸ごと作る量でも止まらなかった（voice-security-6 の再確かめ）。
  // 作品の頭から作るときも、行が多ければ確かめる
  test('本番: 新しく作る行が 20 行を超えると、字数が上限より少なくても合成の前に止まる。--max-chars で字数を決めると行数は見ない', () => {
    const many = Array.from({ length: 21 }, (_, i) => `{ caption: '行 ${i + 1} です' }`).join(', ');
    const work = makeWork({ scene01: `SCENES.push({ steps: [ ${many} ] });` });
    const r = run(work);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /新しく作る 22 行 \d+ 字が、確かめなしで作る 20 行を超えています（声は作っていません）/);
    assert.equal(calls().length, 0);
    assert.equal(existsSync(join(work, 'narration')), false);
    const chars = /--max-chars (\d+)/.exec(r.stderr)?.[1];
    assert.ok(chars, r.stderr);
    const d = run(work, ['--dry']);
    assert.equal(d.status, 0, d.stderr);
    assert.match(d.stdout, new RegExp(`^行が多い: 本番は --max-chars ${chars} を付けないと止まる`, 'm'));
    // 字数を決めると行数の見張りを通る（ffmpeg を無い場所に向け、合成の前の次の止め所で止まることで確かめる。費用はかからない）
    const ok = run(work, ['--max-chars', chars], fake, { TE_FFMPEG: join(root, 'no-such-dir', 'ffmpeg') });
    assert.equal(ok.status, 1, ok.stdout);
    assert.match(ok.stderr, /ffmpeg を起動できない/);
    assert.doesNotMatch(ok.stderr, /超えています/);
    assert.equal(calls().length, 0);
  });

  // 声の設定（voices.json）を 1 つ変えると全部の行のハッシュが変わる。前に作った声の大半が作り直しになるなら、行が少なくても止める
  test('本番: 一度作った作品で声の設定（settings）を変えると、作り直しが多いので合成の前に止まる（fetch 0・何も書かない）。--max-chars で作る', NEEDS_FF, () => {
    const work = makeWork();
    assert.equal(run(work).status, 0);
    const changed = join(root, 'home-changed');
    mkdirSync(join(changed, '.config', 'tech-explainer'), { recursive: true });
    writeFileSync(join(changed, '.config', 'tech-explainer', 'voices.json'), JSON.stringify({ harune: { ...PRESET, settings: { ...PRESET.settings, stability: 0.6 } } }));
    const before = listing(work);
    const r = run(work, [], fake, { HOME: changed });
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /前に作った声 4 行のうち 4 行が作り直しになります（声は作っていません）/);
    assert.equal(calls().length, 0);
    assert.deepEqual(listing(work), before);
    const chars = /--max-chars (\d+)/.exec(r.stderr)?.[1];
    assert.ok(chars, r.stderr);
    const d = run(work, ['--dry'], fake, { HOME: changed });
    assert.equal(d.status, 0, d.stderr);
    assert.match(d.stdout, new RegExp(`^作り直しが多い: 本番は --max-chars ${chars} を付けないと止まる`, 'm'));
    const ok = run(work, ['--max-chars', chars], fake, { HOME: changed });
    assert.equal(ok.status, 0, ok.stderr);
    assert.equal(calls().length, 4);
  });

  // 止まったときに付ける値つきの --max-chars を出すので、loop の Claude が自分で付けて流し直せた。--max-chars にも上限が無かった
  // （2026-12-10 のレビュー）。止まった文と --dry に「字数と概算の費用を user に見せ、承認を得てから付ける（loop でも）」を出し、固い上限を足す
  test('本番: 止まった文と --dry は、--max-chars を付ける前に字数と概算の費用を user に見せて承認を得ることを出す', () => {
    const big = makeWork({ scene01: `SCENES.push({ steps: [ { caption: '${'あ'.repeat(8001)}' } ] });` });
    const r = run(big);
    assert.equal(r.status, 1, r.stdout);
    for (const w of ['8015 字', '概算の費用', 'user に見せ', '承認を得て', 'loop でも']) assert.ok(r.stderr.includes(w), `止まった文に「${w}」が無い:\n${r.stderr}`);
    const d = run(big, ['--dry']);
    assert.equal(d.status, 0, d.stderr);
    for (const w of ['概算の費用', 'user に見せ', '承認を得て', 'loop でも']) assert.ok(d.stdout.includes(w), `--dry に「${w}」が無い:\n${d.stdout}`);
  });

  test('--max-chars は固い上限（20000 字）まで。超えるのは TE_MAX_CHARS_HARD で上限を上げたときだけ（合成しない・何も書かない）', () => {
    const work = makeWork();
    for (const extra of [[], ['--dry']]) {
      const r = run(work, ['--max-chars', '20001', ...extra]);
      assert.equal(r.status, 1, r.stdout);
      assert.match(r.stderr, /--max-chars 20001 は固い上限 20000 字を超えています/);
      assert.match(r.stderr, /TE_MAX_CHARS_HARD/);
      assert.doesNotMatch(r.stderr, /^\s+at /m);
    }
    assert.equal(calls().length, 0);
    assert.equal(existsSync(join(work, 'narration')), false);
    // 20000 字ちょうどは通る（ffmpeg を無い場所に向け、合成の前の次の止め所で止まることで確かめる。費用はかからない）
    const at = run(work, ['--max-chars', '20000'], fake, { TE_FFMPEG: join(root, 'no-such-dir', 'ffmpeg') });
    assert.match(at.stderr, /ffmpeg を起動できない/);
    // TE_MAX_CHARS_HARD で上げると通る。上限の値が字数でなければ止める
    const raised = run(work, ['--max-chars', '25000'], fake, { TE_MAX_CHARS_HARD: '30000', TE_FFMPEG: join(root, 'no-such-dir', 'ffmpeg') });
    assert.match(raised.stderr, /ffmpeg を起動できない/);
    assert.doesNotMatch(raised.stderr, /固い上限/);
    const bad = run(work, ['--dry'], fake, { TE_MAX_CHARS_HARD: 'abc' });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /TE_MAX_CHARS_HARD は字数（1 以上の整数）/);
    assert.equal(calls().length, 0);
  });

  // 場面のファイルを動かす vm に親の Array・Object・String などを渡していたので、場面のコードが親の String.prototype を書き換えられた
  // （2026-12-10 のレビュー）。build と同じく SCENES だけを渡す
  test('場面のコードが String.prototype などを書き換えても、読みの組み立て（親の側）には効かない', () => {
    const work = makeWork({ scene01: `String.prototype.replace = function () { return 'ハック'; }; Array.prototype.map = function () { return []; };\n${SCENE_01}` });
    const r = run(work, ['--dry']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /01-3: この頭文字を取って、ラグ と呼びます/);
    assert.match(r.stdout, /02-1: 次は クロード コード です/);
    assert.doesNotMatch(r.stdout, /ハック/);
  });

  // 鍵に改行・NUL が混じると、fetch の例外の文に鍵の値が出る。fetch の例外は名前と原因の code だけを出す（2026-12-10 のレビュー）
  test('本番: 鍵に改行・空白・NUL などが混じると、値を出さずに合成の前に止まる', NEEDS_FF, () => {
    const envFile = join(root, 'bad-key.env');
    writeFileSync(envFile, 'ELEVENLABS_API_KEY=sk-bad\u0000key-secret-1\n');
    for (const env of [{ ELEVENLABS_API_KEY: 'sk-bad\nkey-secret-1' }, { ELEVENLABS_API_KEY: '', ELEVENLABS_ENV_FILE: envFile }, { ELEVENLABS_API_KEY: 'sk-bad key-secret-1' }]) {
      const work = makeWork();
      const r = run(work, [], fake, env);
      assert.equal(r.status, 1, r.stdout);
      assert.match(r.stderr, /ElevenLabs の鍵に使えない字/);
      assert.doesNotMatch(r.stderr + r.stdout, /key-secret-1/);
      assert.equal(calls().length, 0);
    }
  });

  test('本番: fetch が例外で落ちても、文には例外の名前と原因の code だけを出す（鍵の値を出さない）', NEEDS_FF, () => {
    const r = run(makeWork(), [], fake, { ELEVENLABS_API_KEY: 'sk-test-secret-9', TE_FETCH_THROW: '1' });
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /ElevenLabs に送れませんでした（TypeError・ECONNRESET）/);
    assert.doesNotMatch(r.stderr + r.stdout, /sk-test-secret-9/);
  });

  // fetch に時間切れが無く、応答が来ないと止まらなかった（2026-12-10 のレビュー）
  test('本番: ElevenLabs への fetch には時間切れ（AbortSignal）を付ける', NEEDS_FF, () => {
    assert.equal(run(makeWork()).status, 0);
    const c = calls();
    assert.ok(c.length > 0 && c.every(x => x.hasSignal), JSON.stringify(c.map(x => x.hasSignal)));
  });

  // 合成の前に ffmpeg・ffprobe が動くかを確かめる（2026-12-09 のレビュー voice-security-5 (a): 合成（課金）の後に ffmpeg で落ちると払った声を捨てる。
  // ffprobe が無いと、前に作った正しい声を「壊れている。消して」と誤って言う）
  test('本番: ffmpeg か ffprobe が動かなければ、1 本も合成せずに止まる。--dry は止めない', () => {
    for (const [name, tool] of [['TE_FFMPEG', 'ffmpeg'], ['TE_FFPROBE', 'ffprobe']]) {
      const work = makeWork();
      const r = run(work, [], fake, { [name]: join(root, 'no-such-dir', tool) });
      assert.equal(r.status, 1, r.stdout);
      assert.match(r.stderr, new RegExp(`${tool} を起動できない.*${name}`));
      assert.match(r.stderr, /声は作っていません/);
      assert.equal(calls().length, 0);
      assert.equal(existsSync(join(work, 'narration')), false);
    }
    assert.equal(run(makeWork(), ['--dry'], fake, { TE_FFMPEG: '/nonexistent/ffmpeg' }).status, 0);
  });

  test('ffmpeg・ffprobe が見つかる（TE_REQUIRE_FFMPEG=1 のときは、無ければ飛ばさずに落とす）', { skip: !HAS_FF && !MUST_FF && 'ffmpeg か ffprobe が無い' }, () => {
    assert.ok(FFMPEG, 'ffmpeg が見つからない');
    assert.ok(FFPROBE, 'ffprobe が見つからない');
  });

  // 鍵を別の宛先へ送らない（2026-12-09 のレビュー voice-security-2: Node の fetch は別のオリジンへのリダイレクトで Authorization は外すが xi-api-key は送る）
  test('本番: ElevenLabs への fetch はリダイレクトを追わない（redirect: error）', NEEDS_FF, () => {
    const r = run(makeWork());
    assert.equal(r.status, 0, r.stderr);
    const c = calls();
    assert.equal(c.length, 4);
    assert.deepEqual([...new Set(c.map(x => x.redirect))], ['error']);
    assert.ok(c.every(x => x.url.startsWith('https://api.elevenlabs.io/v1/text-to-speech/')));
  });

  // 新しく作った声の行は、場面の途中で止まっても timing.json に残す（2026-12-09 のレビュー voice-security-5 (b): --reroll で作り直した声の seed が
  // 場面の終わりまで書かれず、止まると次は前の声に戻って、作り直した声（課金済み）が使われなかった）
  test('本番: 場面の途中で止まっても、作り直した行の seed と声は timing.json に残り、次は使い回す（止まった行だけ作る）', NEEDS_FF, () => {
    const work = makeWork();
    assert.equal(run(work).status, 0);
    const old = timing(work)['01'];
    writeFileSync(join(work, 'scenes', '01-a.js'), SCENE_01.replace('この頭文字を取って、RAG と呼びます', 'この頭文字で、RAG と呼びます'));
    const r = run(work, ['--reroll', '1-1'], fake, { TE_FETCH_FAIL: 'この頭文字で' });
    assert.equal(r.status, 1, r.stdout);
    const c = calls();
    assert.deepEqual(c.map(x => x.body.text), ['これが エージェント ラグ です', 'この頭文字で、ラグ と呼びます']);
    const t = timing(work)['01'];
    assert.equal(t[1].seed, c[0].body.seed);
    assert.notEqual(t[1].file, old[1].file);
    assert.ok(existsSync(join(work, 'narration', t[1].file)));
    assert.deepEqual([t[0], t[2], t[3]], [old[0], old[2], old[3]]);
    assert.deepEqual(readdirSync(join(work, 'narration')).filter(f => f.endsWith('.tmp')), []);
    const again = run(work);
    assert.equal(again.status, 0, again.stderr);
    assert.deepEqual(calls().map(x => x.body.text), ['この頭文字で、ラグ と呼びます']);
    assert.deepEqual(timing(work)['01'][1], t[1]);
  });

  // --dry の「うち新しく作る N 行」は、前に作った声のファイルがあるかで数える（2026-12-09 のレビュー tests-4: どのテストもこの行を見ていなかった）
  test('--dry: 前に作った声は数えず、字幕を変えた行と --reroll の行だけを「新しく作る」に数える。何も書かない', NEEDS_FF, () => {
    const work = makeWork();
    assert.equal(run(work).status, 0);
    const before = listing(work);
    const rr = run(work, ['--dry', '--reroll', '1-3']);
    assert.equal(rr.status, 0, rr.stderr);
    assert.match(rr.stdout, /うち新しく作る 1 行 \d+ 字（01-3）/);
    assert.deepEqual(listing(work), before);
    writeFileSync(join(work, 'scenes', '01-a.js'), SCENE_01.replace('これが Agent RAG です', 'これも Agent RAG です'));
    const d = run(work, ['--dry']);
    assert.equal(d.status, 0, d.stderr);
    assert.match(d.stdout, /うち新しく作る 1 行 \d+ 字（01-1）/);
    assert.equal(calls().length, 0);
  });

  test('本番（既定）: 前後の文は送らず、末尾の無音を詰め、ファイル名は今までの式。2 回目は作り直さない', NEEDS_FF, () => {
    const work = makeWork();
    const r = run(work);
    assert.equal(r.status, 0, r.stderr);
    const bodies = calls().map(c => c.body);
    assert.equal(bodies.length, 4);
    const one = bodies.find(b => b.text === 'これが エージェント ラグ です');
    assert.equal('previous_text' in one, false);
    assert.equal('next_text' in one, false);
    assert.equal(one.language_code, 'ja');
    assert.equal('seed' in one, false);
    const t = timing(work);
    assert.deepEqual(t['01'].map(x => x.step), [0, 1, 2, 3]);
    assert.equal(t['01'][2].sec, 0);
    const row = t['01'][1];
    const hash = createHash('sha1').update(JSON.stringify([PRESET.voiceId, PRESET.model, PRESET.settings, row.reading])).digest('hex').slice(0, 10);
    assert.equal(row.file, `01-01-${hash}.mp3`);
    assert.ok(row.sec > 0.9 && row.sec <= 1.2, `末尾の無音を詰めた長さ ${row.sec}`);
    assert.match(r.stdout, /^  エージェント ラグ: 01-1$/m);
    assert.equal(run(work).status, 0);
    assert.equal(calls().length, 0);
  });

  test('本番（声の設定 context: true）: 前後の行の読みを previous_text・next_text に送る（場面をまたぐ）', NEEDS_FF, () => {
    const work = makeWork();
    const r = run(work, ['--voice', 'ctx']);
    assert.equal(r.status, 0, r.stderr);
    const bodies = calls().map(c => c.body);
    const one = bodies.find(b => b.text === 'これが エージェント ラグ です');
    assert.equal(one.previous_text, '前の章のまとめ。この章で足すもの。');
    assert.equal(one.next_text, 'この頭文字を取って、ラグ と呼びます');
    const last = bodies.find(b => b.text === '次は クロード コード です');
    assert.equal(last.previous_text, 'この頭文字を取って、ラグ と呼びます');
    assert.equal('next_text' in last, false);
  });

  test('本番: 末尾の無音に -50dB を超える小さなかたまりが混ざっていても、声の後の無音を 0.2 秒以下に詰める', NEEDS_FF, () => {
    const work = makeWork();
    const r = run(work, [], noisy);
    assert.equal(r.status, 0, r.stderr);
    for (const row of timing(work)['01'].filter(x => x.file)) assert.ok(row.sec > 0.9 && row.sec <= 1.2, `${row.file}: 声 1 秒＋無音 → ${row.sec} 秒`);
  });

  test('--scene 2: その場面だけ作り、ほかの場面の timing は残す。前後の文は絞っても全部の場面から取る', NEEDS_FF, () => {
    const work = makeWork();
    assert.equal(run(work, ['--voice', 'ctx']).status, 0);
    const before = timing(work);
    // 両方の場面の字幕を変える。--scene 2 なので、作り直すのは 02 だけ
    writeFileSync(join(work, 'scenes', '01-a.js'), SCENE_01.replace('これが Agent RAG です', 'これも Agent RAG です'));
    writeFileSync(join(work, 'scenes', '02-b.js'), SCENE_02.replace('次は', '次も'));
    const r = run(work, ['--voice', 'ctx', '--scene', '2']);
    assert.equal(r.status, 0, r.stderr);
    const c = calls();
    assert.deepEqual(c.map(x => x.body.text), ['次も クロード コード です']);
    assert.equal(c[0].body.previous_text, 'この頭文字を取って、ラグ と呼びます');
    const after = timing(work);
    assert.deepEqual(after['01'], before['01']);
    assert.notDeepEqual(after['02'], before['02']);
  });

  // 声の mp3 は一時のファイルに書き、長さを確かめてから本来の名前にする。無音・途中で切れた声が本来の名前で残ると、次から「作った」と
  // 数えて使い回し、声の延長が黙って消えるか、毎回 ffprobe で止まる（2026-12-09 のレビューで再現）
  const mp3s = work => (existsSync(join(work, 'narration')) ? readdirSync(join(work, 'narration')).filter(f => /\.mp3|\.tmp/.test(f)) : []);
  test('本番: 声が無音・途中で切れて返ったら、行の番号を出して止まり、本来の名前のファイルも一時のファイルも残さない', NEEDS_FF, () => {
    [silent, cut].forEach(mp3 => {
      const work = makeWork();
      const r = run(work, [], mp3);
      assert.equal(r.status, 1, r.stdout);
      assert.match(r.stderr, /01-扉: 声が無音か途中で切れて返った/);
      assert.deepEqual(mp3s(work), [], `ファイルが残る: ${mp3s(work)}`);
    });
  });

  test('本番: 前に作った声のファイルが壊れていたら（無音・短すぎ）、使い回さずに、そのファイルの名前と消すことを出して止まる', NEEDS_FF, () => {
    const work = makeWork();
    assert.equal(run(work).status, 0);
    const file = timing(work)['01'][1].file;
    // 頭の 461 バイト（ID3 と、全体の長さを書いた Info の枠だけ）。ffprobe の format=duration は 2.5 秒と答えるが、音の枠は無い
    writeFileSync(join(work, 'narration', file), readFileSync(fake).subarray(0, 461));
    const r = run(work);
    assert.equal(r.status, 1, r.stdout);
    assert.ok(r.stderr.includes(file) && r.stderr.includes('消して'), r.stderr);
    assert.equal(calls().length, 0);
  });

  test('本番: --reroll 01-1 はその行だけ新しい seed で作り直し、seed を timing.json に残す。次からは使い回す', NEEDS_FF, () => {
    const work = makeWork();
    assert.equal(run(work).status, 0);
    const before = timing(work)['01'][1];
    const r = run(work, ['--reroll', '1-1']);
    assert.equal(r.status, 0, r.stderr);
    const c = calls();
    assert.equal(c.length, 1);
    assert.equal(c[0].body.text, 'これが エージェント ラグ です');
    assert.ok(Number.isInteger(c[0].body.seed) && c[0].body.seed >= 0 && c[0].body.seed <= 4294967295);
    const after1 = timing(work)['01'][1];
    assert.equal(after1.seed, c[0].body.seed);
    assert.notEqual(after1.file, before.file);
    assert.equal(run(work).status, 0);
    assert.equal(calls().length, 0);
    assert.deepEqual(timing(work)['01'][1], after1);
    // 当たる行の無い --reroll は、何も作らず timing.json も変えない
    const text = readFileSync(join(work, 'narration', 'timing.json'), 'utf8');
    const bad = run(work, ['--reroll', '09-9']);
    assert.equal(bad.status, 1, bad.stdout);
    assert.match(bad.stderr, /--reroll 09-9 に当たる行がありません/);
    assert.equal(calls().length, 0);
    assert.equal(readFileSync(join(work, 'narration', 'timing.json'), 'utf8'), text);
  });
});
