#!/usr/bin/env node
// 字幕を読み上げの声にする（ElevenLabs）。場面のファイルから字幕を集め、作品の readings.json で読みを当て、
// ステップごとに mp3 を作って narration/timing.json に長さを書く。同じ文（読み・声・モデル・seed が同じ）は作り直さない。
// 章の扉（場面の chapter: { title, bridge, reading }）の bridge も声にする。timing.json では、その場面の行の step 0（kind: 'door'）。
//   { "03": [ { "step": 0, "kind": "door", "file": "03-00-<hash>.mp3", "sec": 4.1, "reading": "…" }, { "step": 1, … }, … ] }
//   build はこの秒数で扉の長さ（声の前 0.3 秒＋声＋1.2 秒、最短 4 秒）を決め、narrate-mix は扉の頭＋0.3 秒に置く
//
//   node voice.mjs <作品のフォルダ> [--scene 02] [--voice harune] [--dry] [--reroll 08-6,03-扉] [--max-chars 8000]
//     --dry: 声を作らず、読みと字数（うち新しく作る字数と、1 回の上限）だけを出す（費用なし・何も書かない）
//     --reroll: 英語の発音に聞こえた行を、seed を変えて作り直す（seed は timing.json の行に残り、次からはその声を使い回す）
//     --max-chars: 1 回で新しく作る字数の上限（既定 MAX_NEW_CHARS）。費用を確かめた字数を書くと、行数（MAX_NEW_LINES）と作り直しの割合
//       （MAX_REDO_SHARE）は見ない。作品を頭から作るとき・声の設定を変えて全部を作り直すときに、--dry で字数を確かめ、字数と概算の費用を
//       user に見せて承認を得てから付ける（loop でも。Claude が自分の判断で付けない）。固い上限 HARD_MAX_CHARS（TE_MAX_CHARS_HARD で上げる）を超えては付けられない
//
// 読み: 字幕も、場面の reading: も、扉の chapter.reading も readings.json で置き換える（scripts/lib/voice-reading.mjs）。
//   置き換えた後に英字（ギリシャ文字・ローマ数字・é も）や記号（/ [ ] < >・制御文字）が残れば、--dry でも本番でも行を並べて exit 1
//   （本番は合成の前に止まる）。全角の ／ ［ ］ ＜ ＞ は、これから作る行だけ止め、前に作った声は「聞いて確かめる行」に出す。
//   前後の文を送る声（context: true）は、--scene で絞っても隣の場面の送る行まで確かめる。
//   英字のまま読ませたい語は explainer.json の "allowLatin": ["iPhone"]。なぜ・書き方は references/voice-pronunciation.md
// 合成の前に: ffmpeg・ffprobe が動くかを確かめ（無ければ 1 本も作らない。場所は TE_FFMPEG・TE_FFPROBE でも指せる）、
//   新しく作る量が確かめの要る量か（字数・行数・前に作った声の作り直しの割合）を見る。fetch はリダイレクトを追わない（鍵を別の宛先へ送らない）
// 英語の発音: カタカナで渡しても、v4 は「エージェント ラグ」のような複合語を英語の発音で読むことがある（スキルでは無くせていない）。
//   --dry と合成の後に「聞いて確かめる行」を出すので、聞いて英語に聞こえた行を --reroll で作り直す
// 合成: 末尾の無音を ffmpeg で詰めてから長さを測る（next_text を付けると 0.5〜1.2 秒の無音が付く）。一時のファイルに書き、長さが
//   MIN_VOICE_SEC 以上のときだけ本来の名前にする（無音・途中で切れた声が本来の名前で残ると、次から使い回して声が黙って消える）。
//   使い回す声も長さを確かめ、壊れていればファイルの名前を出して止まる（消してから流し直す）。
//   新しく作った行は、できるたびに timing.json のその行だけを書く（場面の途中で止まっても、作り直した声と seed が残る）
//
// 声の設定: スキルに同梱した voices.json（{ harune: { engine, voiceId, model, languageCode, settings } }。ElevenLabs の Voice Library の公開の声で、
//   ほかの人の鍵でも同じ voiceId で使える）。~/.config/tech-explainer/voices.json に同じ名前の声を書くと、その声だけ丸ごと置き換える
//   context: true を足すと、前後の行の読みを previous_text・next_text に付ける（既定は送らない。本番の行で効くと確かめられていないため）
// 鍵: 環境変数 ELEVENLABS_API_KEY → ELEVENLABS_ENV_FILE で指したファイル・スキルの .env の ELEVENLABS_API_KEY の行 → 保存済み（macOS はキーチェーン
//   classlab-skills）→ どこにも無ければ OS のダイアログで受け取って保存（classlab-skills のほかのスキルと同じ。scripts/lib/voice-key.mjs）。値は表示しない
// 読みの辞書: <作品>/readings.json（{ "RAG": "ラグ", "bge-m3": "ビージーイー エムスリー" }。同じ位置では長いものから当てる）
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { randomInt } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import vm from 'node:vm';
import { makeToReading, checkReadings, findLoanCompounds, findWideSymbols } from './lib/voice-reading.mjs';
import { planLines, withContext, withNeighbors, withRow, findProblems, formatProblems, voiceHash, ttsBody, parseReroll, pickSeed, lineLabel } from './lib/voice-plan.mjs';
import { locateTool, toolProblems } from './lib/voice-tools.mjs';
import { readVoices, pickVoice, userVoicesFile } from './lib/voice-presets.mjs';
import { getVoiceKey } from './lib/voice-key.mjs';

const { values: opts, positionals } = parseArgs({
  options: { scene: { type: 'string' }, voice: { type: 'string' }, dry: { type: 'boolean' }, reroll: { type: 'string' }, 'max-chars': { type: 'string' } },
  allowPositionals: true,
});
const dir = resolve(positionals[0] || '.');
const dry = Boolean(opts.dry);
const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback);
const cfg = readJson(join(dir, 'explainer.json'), {});
const voiceName = opts.voice || cfg.voice || 'harune';
const FFPROBE = locateTool('ffprobe') ?? 'ffprobe';
const FFMPEG = locateTool('ffmpeg') ?? 'ffmpeg';
// 末尾の無音を詰める基準。next_text を付けると 0.5〜1.2 秒の無音が付く（声は -20dB 前後、無音は -55〜-70dB にときどき -50dB を超えるかたまり）。
// -50dB ではかたまりで止まり 0.6〜1 秒残った（2026-12-09、20 本中 4 本）ので -45dB。今までの声と同じく 0.1 秒は残す。
// 測り方（detection）は rms に決めておく（ffmpeg 9.0.2 の既定も rms。既定が変わっても、この基準の意味が変わらないように）
const TAIL_SILENCE_DB = -45;
const TAIL_KEEP_SEC = 0.1;
const SEED_MAX = 4294967295; // ElevenLabs の seed の上限
const MIN_VOICE_SEC = 0.3;   // これより短い声は、無音で返ったか途中で切れたもの（字幕 1 行の声は 1 秒より長い）
// 新しく作る量の見張り。声の設定（voices.json）や広く使う readings.json の鍵を変えると全部の行のハッシュが変わり、次の本番で
// 全部を確かめなしに課金していた（2026-12-09 のレビュー voice-security-6）。字数の上限だけでは、8,000 字が作品 1 つ（RAG の作品の全部で
// 5,291 字）より大きく、作品を丸ごと作り直す量でも止まらなかった（同じ日の再確かめ）ので、行数と作り直しの割合も見る。
// --max-chars で字数を書いたときは、費用を確かめたものとして行数と割合は見ない
const MAX_NEW_CHARS = 8000;  // 1 回で新しく作る字数の上限（1 行がとても長いときにも効く）
const MAX_NEW_LINES = 20;    // 確かめなしで新しく作る行の上限（字幕を直した数行・--scene の 1 場面は通り、作品の頭から作るときは確かめる）
const MAX_REDO_SHARE = 0.5;  // 前に作った声のうち、作り直しになってよい割合（超えたら、声の設定か広く使う辞書がまとめて変わった）
// --max-chars の固い上限。止まった文が値つきの --max-chars を出すので、loop の Claude が自分で付けて流し直せ、上限も無かった
// （2026-12-10 のレビュー）。RAG の作品の全部（5,291 字）の約 4 倍。超えるのは環境変数 TE_MAX_CHARS_HARD で上げたときだけ
const HARD_MAX_CHARS = 20000;
const FETCH_TIMEOUT_MS = 60000; // 1 行の合成の待ち時間の上限（応答が来ないと止まらなかった。1 行の声は数秒で返る）
const KEY_CHARS = /^[\x21-\x7e]+$/; // 鍵に使える字（印字できる ASCII）。改行・NUL などが混じると、fetch の例外の文に鍵の値が出る
const outDir = join(dir, 'narration');
const timingFile = join(outDir, 'timing.json');

// ---- 場面の字幕を集める（build と同じく SCENES.push を読む。ファイルごとに関数で包む）。
// --scene で絞っても全部を読む（前後の文は場面をまたいでつなぐので、絞り方で声が変わらないように）。
// vm には build と同じく SCENES だけを渡す（親の Array・String などを渡すと、場面のコードが親の側の String.prototype などを書き換えられた。
// Math・JSON などは vm の中にもある）。作品はコードなので、人の作品は中を読んでから流す（SKILL.md）
function loadScenes() {
  const files = readdirSync(join(dir, 'scenes')).filter((f) => /^\d{2}-.*\.js$/.test(f)).sort();
  const out = [];
  for (const f of files) {
    const SCENES = [];
    vm.runInNewContext(`(function(){${readFileSync(join(dir, 'scenes', f), 'utf8')}\n})()`, { SCENES }, { filename: f });
    for (const s of SCENES) out.push({ file: f, no: f.slice(0, 2), scene: s });
  }
  return out;
}

// explainer.json の allowLatin（英字のまま読ませる語）
function loadAllow() {
  const allow = cfg.allowLatin ?? [];
  if (!Array.isArray(allow) || allow.some(w => typeof w !== 'string')) throw new Error('explainer.json: allowLatin は英字の語の配列で書く（例 ["iPhone"]）');
  return allow;
}

// --max-chars の固い上限（TE_MAX_CHARS_HARD で上げられる）
function hardLimit() {
  const v = process.env.TE_MAX_CHARS_HARD;
  if (v == null || v === '') return HARD_MAX_CHARS;
  if (!/^\d+$/.test(v) || Number(v) < 1) throw new Error(`TE_MAX_CHARS_HARD は字数（1 以上の整数）で書く: ${v}`);
  return Number(v);
}

// --max-chars（1 回で新しく作る字数の上限）。無ければ MAX_NEW_CHARS。書いたときは費用を確かめたもの（isConfirmed）。固い上限 hard を超えたら止める
function charBudget() {
  const v = opts['max-chars'], hard = hardLimit();
  if (v == null) return { limit: MAX_NEW_CHARS, hard, isConfirmed: false };
  if (!/^\d+$/.test(v) || Number(v) < 1) throw new Error(`--max-chars は字数（1 以上の整数）で書く: ${v}`);
  if (Number(v) > hard) {
    throw new Error(`--max-chars ${v} は固い上限 ${hard} 字を超えています（声は作っていません）。1 回でこれより多く作るときは、${approval(Number(v))}。そのうえで TE_MAX_CHARS_HARD=${v} も付けて流す`);
  }
  return { limit: Number(v), hard, isConfirmed: true };
}

// --max-chars・TE_MAX_CHARS_HARD を付ける前に求めること（止まった文と --dry に出す。loop の Claude が自分で付けて流し直さないように）
const approval = chars => `字数（${chars} 字）と概算の費用（字数 × 1 字あたりの単価。単価は ElevenLabs の契約とモデルで決まる）を user に見せ、承認を得てから付ける（loop でも。Claude が自分の判断で付けない）`;

// 声の設定: スキルに同梱した既定（voices.json）に、~/.config/tech-explainer/voices.json の同じ名前の声を丸ごと重ねる（scripts/lib/voice-presets.mjs）
const loadPreset = () => pickVoice(readVoices({ user: userVoicesFile(homedir()) }), voiceName);

// 鍵の値は文に出さない（改行・空白・NUL などが混じっていれば、値を出さずに止める）
function elevenKey() {
  const key = readKey();
  if (!KEY_CHARS.test(key)) throw new Error('ElevenLabs の鍵に使えない字（改行・空白・NUL など）が入っています（値は出しません）。ELEVENLABS_API_KEY か設定ファイルの ELEVENLABS_API_KEY の行を確かめる');
  return key;
}
// 環境変数 → ファイル（ELEVENLABS_ENV_FILE → スキルの .env）→ 保存済み → OS のダイアログ（scripts/lib/voice-key.mjs。classlab-skills の keys.mjs）
const readKey = () => getVoiceKey();

// redirect: 'error' でリダイレクトを追わない。Node の fetch は別のオリジンへのリダイレクトで Authorization は外すが、xi-api-key は
// そのまま送る（2026-12-09 に Node 22 で確かめた）。TTS の宛先がリダイレクトする理由は無いので、リダイレクトは失敗にする。
// 応答の待ちは FETCH_TIMEOUT_MS まで（AbortSignal.timeout。切れると TimeoutError）
async function synth(preset, body) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(preset.voiceId)}?output_format=mp3_44100_128`;
  const key = elevenKey();
  for (let i = 0; i < 3; i++) {
    const res = await post(url, key, body);
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    const msg = (await res.text()).slice(0, 200);
    if (res.status < 500 && res.status !== 429) throw new Error(`ElevenLabs ${res.status}: ${msg}`);
    await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
  }
  throw new Error('ElevenLabs の合成に 3 回失敗しました');
}
// 送る。fetch の例外の文と cause には鍵の入った見出しの値が出ることがあるので、例外の名前と原因の code だけを出す
async function post(url, key, body) {
  try {
    return await fetch(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' }, body: JSON.stringify(body) });
  } catch (e) {
    const safe = v => String(v ?? '').replace(/[^\w.-]/g, '');
    const why = [safe(e?.name), safe(e?.cause?.code)].filter(Boolean).join('・') || '不明';
    throw new Error(`ElevenLabs に送れませんでした（${why}）${e?.name === 'TimeoutError' ? `。${FETCH_TIMEOUT_MS / 1000} 秒待っても応答が無い` : ''}`);
  }
}

const seconds = (file) => Number(execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
// 声の長さ（読めない・壊れた mp3 は NaN）。format=duration は mp3 の頭の Info の枠に書いた長さを返すことがあり、途中で切れた mp3 でも
// 全体の長さを答える（頭の 461 バイトだけで 2.5 秒）。確かめるときは、音の枠（packet）を数えた長さ decoded も見る
function voiceSeconds(file) {
  try {
    const header = seconds(file);
    const out = execFileSync(FFPROBE, ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'packet=duration_time', '-of', 'csv=p=0', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const decoded = out.split('\n').reduce((a, x) => a + (Number(x) || 0), 0);
    // 音の枠が足りない（Info の長さより 1 割以上短い）ものは、途中で切れた声
    return Number.isFinite(header) && decoded < header * 0.9 ? decoded : header;
  } catch { return NaN; }
}
const secText = sec => (Number.isFinite(sec) ? `${sec.toFixed(2)} 秒` : '読めない');

// 末尾の無音を詰めて書く（逆再生して頭の無音を消し、戻す）。build・narrate-mix が測る長さに無音を入れないため。
// 一時のファイルに書いて長さを確かめ、MIN_VOICE_SEC 以上のときだけ本来の名前にする（失敗しても本来の名前のファイルは残らない）
function writeTrimmed(buf, path, label) {
  const af = `areverse,silenceremove=start_periods=1:start_threshold=${TAIL_SILENCE_DB}dB:start_silence=${TAIL_KEEP_SEC}:detection=rms,areverse`;
  const tmp = `${path}.${process.pid}.tmp`;
  try {
    try {
      execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'mp3', '-i', 'pipe:0', '-af', af, '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', '-f', 'mp3', tmp], { input: buf, stdio: ['pipe', 'ignore', 'pipe'] });
    } catch (e) {
      throw new Error(`${label}: 声が無音か途中で切れて返った（ffmpeg で書けない: ${String(e.stderr || e.message).trim().split('\n')[0]}）。もう一度流すか、--reroll ${label} で作り直す`);
    }
    const sec = voiceSeconds(tmp);
    if (!(sec >= MIN_VOICE_SEC)) throw new Error(`${label}: 声が無音か途中で切れて返った（末尾の無音を詰めた長さ ${secText(sec)}・${MIN_VOICE_SEC} 秒より短い）。もう一度流すか、--reroll ${label} で作り直す`);
    renameSync(tmp, path);
    return sec;
  } finally {
    rmSync(tmp, { force: true });
  }
}
// 前に作った声を使い回す前に、壊れていないか（無音・途中で切れた）を確かめる
function reusedSeconds(path, label) {
  const sec = voiceSeconds(path);
  if (!(sec >= MIN_VOICE_SEC)) throw new Error(`${label}: 前に作った声 ${path} が壊れている（長さ ${secText(sec)}）。このファイルを消してから、もう一度流す（その行だけ作り直す）`);
  return sec;
}

// 1 行の読み・seed・ファイル名を決める（ここでは何も書かない）
function planJob(l, preset, timing, reroll) {
  const label = lineLabel(l.no, l.step);
  const old = (timing[l.no] || []).find(r => r.step === l.step);
  const seed = pickSeed({ label, reading: l.reading }, old, reroll, () => randomInt(0, SEED_MAX + 1));
  const mp3 = `${l.no}-${String(l.step).padStart(2, '0')}-${voiceHash(preset, l.reading, seed)}.mp3`;
  return { ...l, label, seed, mp3, isNew: !existsSync(join(outDir, mp3)), oldFile: old?.file };
}

// 全部の行の読み・seed・ファイル名を先に決める（ここでは何も書かない）。検査はこの読みに当てる。
// 検査するのは送る文の全部: --scene で選んだ行と、前後の文を送る声（context: true）なら、その隣の行（ほかの場面の行も）
function planJobs(preset, timing, allow) {
  const readings = readJson(join(dir, 'readings.json'), {});
  const lines = withContext(planLines(loadScenes(), makeToReading(readings)));
  const inScene = no => !opts.scene || opts.scene.split(',').some(s => no === s.trim().padStart(2, '0'));
  const reroll = parseReroll(opts.reroll);
  const all = lines.map(l => (l.empty ? l : planJob(l, preset, timing, reroll)));
  const jobs = all.filter(l => inScene(l.no));
  const missing = [...reroll].filter(lb => !jobs.some(j => j.label === lb));
  if (missing.length) throw new Error(`--reroll ${missing.join(',')} に当たる行がありません（--dry で行の番号を確かめる）`);
  const sent = preset.context === true ? withNeighbors(all, jobs) : jobs;
  return { jobs, redo: redoCount(all, jobs, reroll), problems: findProblems(sent, allow), dictProblems: checkReadings(readings, allow) };
}

// 作り直しの数。before は作品の全部の行のうち前に声を作った行（timing.json に file がある）、replaced はそのうちハッシュが変わって
// 今回新しく作る行（--reroll で名指しした行は数えない）。作品の全部で割るので、--scene の 1 場面だけを作り直すときは止まらない
function redoCount(all, jobs, reroll) {
  const replaced = jobs.filter(j => !j.empty && j.isNew && j.oldFile && j.oldFile !== j.mp3 && !reroll.has(j.label));
  return { before: all.filter(l => !l.empty && l.oldFile).length, replaced: replaced.length };
}

// 語ごとに行の番号を集めて、見出しの下に並べる（無ければ何も出さない）
function groupLabels(jobs, keysOf) {
  const by = new Map();
  for (const j of jobs) for (const w of new Set(keysOf(j))) by.set(w, [...(by.get(w) || []), j.label]);
  return by;
}
const section = (title, by) => (by.size ? [title, ...[...by].map(([w, labels]) => `  ${w}: ${labels.join(' ')}`)] : []);

// 聞いて確かめる行。(1) 英語の発音に転びやすい行（空白・中黒でつないだカタカナ語）。スキルでは防げないので、聞いて確かめる候補として出す。
// (2) 全角の ／［］＜＞ が残る、前に作った声（この検査より前に作った行。RAG の作品の 04-12）。中の言葉が演出の指示として抜けていないかを聞く
function listenReport(jobs) {
  const spoken = jobs.filter(x => !x.empty);
  const compounds = groupLabels(spoken, j => findLoanCompounds(j.reading));
  const wide = groupLabels(spoken.filter(j => j.isNew === false), j => [findWideSymbols(j.reading).join(' ')].filter(Boolean));
  return [
    ...section('聞いて確かめる行（カタカナ語を空白・中黒でつないだ所。英語の発音に聞こえたら --reroll <行> で作り直す）:', compounds),
    ...section('聞いて確かめる行（全角の記号 ／ ［ ］ ＜ ＞ が残る、前に作った声。中の言葉が抜けていたら readings.json で言葉にして作り直す）:', wide),
  ].join('\n');
}

// timing.json を書く。一時のファイルに書いてから名前を変える（書いている途中で止まっても、壊れた timing.json を残さない）
function saveTiming(timing) {
  const tmp = `${timingFile}.${process.pid}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(timing, null, 2));
    renameSync(tmp, timingFile);
  } finally {
    rmSync(tmp, { force: true });
  }
}

// onMade(row): 新しく作った行ができるたびに呼ぶ（その行だけを timing.json に書くため）
async function speakScene(preset, lines, count, onMade) {
  const rows = [];
  for (const l of lines) {
    if (l.empty) { rows.push({ step: l.step, sec: 0 }); continue; }
    const path = join(outDir, l.mp3);
    const isMade = !existsSync(path);
    const sec = isMade ? writeTrimmed(await synth(preset, ttsBody(preset, l, l.seed)), path, l.label) : reusedSeconds(path, l.label);
    const row = { step: l.step, ...(l.kind && { kind: l.kind }), file: l.mp3, sec: Math.round(sec * 100) / 100, reading: l.reading, ...(l.seed != null && { seed: l.seed }) };
    if (isMade) { count.made++; onMade(row); } else count.reused++;
    rows.push(row);
  }
  return rows;
}

// 場面ごとに声を作り、場面が終わるたびに timing.json のその場面を書き換える。新しく作った行は、できるたびにその行だけを書く
// （2026-12-09 のレビュー: 場面ごとにしか書かず、--reroll で作り直した声の seed が、場面の途中で止まると残らなかった）
async function speakAll(preset, jobs, timing) {
  mkdirSync(outDir, { recursive: true });
  const count = { made: 0, reused: 0 };
  const byScene = jobs.reduce((m, j) => m.set(j.no, [...(m.get(j.no) || []), j]), new Map());
  let saved = timing;
  const save = next => { saved = next; saveTiming(saved); };
  try {
    for (const [no, lines] of byScene) {
      const rows = await speakScene(preset, lines, count, row => save({ ...saved, [no]: withRow(saved[no], row) }));
      save({ ...saved, [no]: rows });
    }
  } catch (e) {
    console.error(e.message);
    console.error(`作った ${count.made}・使い回した ${count.reused} で止まった（作った声は timing.json に書いた。止まった場面のほかの行は前のまま）`);
    return { count, isDone: false };
  }
  return { count, isDone: true };
}

const sum = a => a.reduce((n, j) => n + j.reading.length, 0);
// 新しく作る字数が固い上限を超えるなら、TE_MAX_CHARS_HARD も要ることを添える
const overHard = (fresh, budget) => (sum(fresh) > budget.hard ? `。${budget.hard} 字の固い上限を超えるので、TE_MAX_CHARS_HARD=${sum(fresh)} も要る` : '');

// 新しく作る量が、確かめの要る量か。{ head: 本番で止める理由, tag: --dry の見出し } を返す（無ければ null）。
// 字数の上限は --max-chars でも効く。行数と作り直しの割合は、--max-chars で字数を書いたとき（費用を確かめたとき）は見ない
function costStop(fresh, redo, budget) {
  const chars = sum(fresh);
  if (chars > budget.limit) return { tag: '上限を超えています', head: `新しく作る ${fresh.length} 行 ${chars} 字が、1 回の上限 ${budget.limit} 字を超えています` };
  if (budget.isConfirmed) return null;
  if (fresh.length > MAX_NEW_LINES) return { tag: '行が多い', head: `新しく作る ${fresh.length} 行 ${chars} 字が、確かめなしで作る ${MAX_NEW_LINES} 行を超えています` };
  if (redo.replaced > redo.before * MAX_REDO_SHARE) return { tag: '作り直しが多い', head: `前に作った声 ${redo.before} 行のうち ${redo.replaced} 行が作り直しになります` };
  return null;
}

// 合成の前の止め所（声は 1 本も作らない）: 新しく作る量が確かめの要る量（costStop）・ffmpeg か ffprobe が動かない。止める理由の文を返す（無ければ ''）
function preflight(fresh, cost, budget) {
  if (cost) {
    return [`${cost.head}（声は作っていません）。`,
      `声の設定（voices.json）や、広く使う readings.json の鍵を変えると、多くの行が作り直しになる。--dry で行を確かめてから --max-chars ${sum(fresh)} を付けて流す。`,
      `--max-chars は、${approval(sum(fresh))}${overHard(fresh, budget)}`].join('\n');
  }
  const missing = toolProblems(['ffmpeg', 'ffprobe']);
  return missing.length ? ['ffmpeg・ffprobe を確かめられません（声は作っていません）:', ...missing.map(m => `  ${m}`)].join('\n') : '';
}

// 戻り値は exit code
async function main() {
  const allow = loadAllow();
  const budget = charBudget();
  const preset = loadPreset();
  const timing = readJson(timingFile, {});
  const { jobs, redo, problems, dictProblems } = planJobs(preset, timing, allow);
  const spoken = jobs.filter(j => !j.empty);
  const fresh = spoken.filter(j => j.isNew);
  const cost = costStop(fresh, redo, budget);
  const labels = fresh.length && fresh.length <= MAX_NEW_LINES ? `（${fresh.map(j => j.label).join(' ')}）` : '';
  const freshNote = `うち新しく作る ${fresh.length} 行 ${sum(fresh)} 字${labels}・1 回の上限 ${budget.limit} 字${budget.isConfirmed ? '' : `・${MAX_NEW_LINES} 行`}`;
  const voiceNote = `声: ${voiceName}・${preset.model}`;
  const listen = listenReport(jobs);
  if (dry) {
    for (const j of spoken) console.log(`${j.label}: ${j.reading}`);
    console.log(`読みの確認／読み ${sum(spoken)} 字・${freshNote}（${voiceNote}）`);
    if (cost) console.log(`${cost.tag}: 本番は --max-chars ${sum(fresh)} を付けないと止まる（${cost.head}）。--max-chars は、${approval(sum(fresh))}${overHard(fresh, budget)}`);
    if (listen) console.log(listen);
  }
  // 英字・記号が残れば、--dry でも本番でも止める（本番はここで止まるので、声は 1 本も作らない）
  if (problems.length || dictProblems.length) {
    console.error(formatProblems(problems, dictProblems));
    return 1;
  }
  if (dry) return 0;
  const stop = preflight(fresh, cost, budget);
  if (stop) {
    console.error(stop);
    return 1;
  }
  console.log(`作る: ${freshNote}（${voiceNote}）`);
  const { count, isDone } = await speakAll(preset, jobs, timing);
  if (!isDone) return 1;
  console.log(`作った ${count.made}・使い回した ${count.reused}／読み ${sum(spoken)} 字（${voiceNote}） → ${timingFile}`);
  if (listen) console.log(listen);
  return 0;
}

// 止める理由（設定の誤り・--reroll の番号違いなど）は、スタックトレースを付けずに文だけを出す
main().then(code => { process.exitCode = code; }, e => { console.error(e.message); process.exitCode = 1; });
