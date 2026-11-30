#!/usr/bin/env node
// AI Image Generation CLI — Vercel AI Gateway (OpenAI-compatible)
// openai/* のモデルは Codex の組み込み image_gen で生成する（ChatGPT の利用枠。API キー・Gateway 残高は不要）。
// 従来どおり Gateway を使うときは --via gateway（または AI_IMAGE_GEN_VIA=gateway）。
// Usage:
//   node gen.mjs models [--provider <p>] [--json]
//   node gen.mjs generate "<prompt>" --model <id> [--size WxH] [--n N] [--out dir] [--seed N] [--quality s] [--style s] [--ref path] [--json]
//   node gen.mjs edit <image-path> "<prompt>" --model <id> [--out dir] [--json]

import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Buffer } from 'node:buffer';
import { spawnSync } from 'node:child_process';
import { platform } from 'node:os';
import { useCodex, codexPrompt, ignoredFlags, generateWithCodex, writeCodexMeta } from './codex-route.mjs';
import { getKeySync } from './lib/keys.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = resolve(__dirname, '..');
const ENV_PATH = resolve(SKILL_DIR, '.env');
const GATEWAY_BASE = 'https://ai-gateway.vercel.sh/v1';
const GATEWAY_KEY_URL = 'https://vercel.com/docs/ai-gateway/authentication';

// ---- env loader (no deps) ----
function loadEnv() {
  if (!existsSync(ENV_PATH)) return;
  const raw = readFileSync(ENV_PATH, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!process.env[m[1]]) process.env[m[1]] = v;
  }
}
loadEnv();

let API_KEY = process.env.AI_GATEWAY_API_KEY;

// ---- arg parser ----
function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

function fail(msg, code = 1) {
  console.error(`✗ ${msg}`);
  process.exit(code);
}

// キーが無ければ保存済みのものを探し、それも無ければ OS のダイアログで受け取って保存する（lib/keys.mjs）
function requireKey() {
  if (API_KEY) return;
  try {
    API_KEY = getKeySync('AI_GATEWAY_API_KEY', { label: 'Vercel AI Gateway', url: GATEWAY_KEY_URL, envFiles: [ENV_PATH] });
  } catch (e) {
    fail(e.message);
  }
}

// ---- commands ----

async function cmdModels(flags) {
  const res = await fetch(`${GATEWAY_BASE}/models`, {
    headers: API_KEY ? { Authorization: `Bearer ${API_KEY}` } : {},
  });
  if (!res.ok) fail(`models 取得失敗 (${res.status}): ${await res.text()}`);
  const data = await res.json();
  let models = (data.data || []).filter((m) => m.type === 'image' || (m.tags || []).includes('image-generation'));
  if (flags.provider) models = models.filter((m) => m.id.startsWith(`${flags.provider}/`));
  models.sort((a, b) => a.id.localeCompare(b.id));

  if (flags.json) {
    console.log(JSON.stringify(models, null, 2));
    return;
  }

  const grouped = {};
  for (const m of models) {
    const provider = m.id.split('/')[0];
    (grouped[provider] ||= []).push(m);
  }
  console.log(`# Vercel AI Gateway 画像モデル一覧 (${models.length} models)`);
  for (const provider of Object.keys(grouped).sort()) {
    console.log(`\n## ${provider}`);
    for (const m of grouped[provider]) {
      const price = m.pricing?.image ? ` ($${m.pricing.image}/img)` : '';
      console.log(`- ${m.id}${price}`);
      if (m.description) console.log(`  ${m.description.split('\n')[0].slice(0, 140)}`);
    }
  }
}

function timestampLabel() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function ensureDir(p) {
  if (!existsSync(p)) mkdirSync(p, { recursive: true });
}

// ---- post-process crop (sips center-crop) ----
function parseSize(s) {
  if (typeof s !== 'string') return null;
  const m = s.match(/^(\d+)x(\d+)$/i);
  if (!m) return null;
  const w = Number(m[1]);
  const h = Number(m[2]);
  if (!w || !h) return null;
  return { w, h };
}

let _sipsWarned = false;
function sipsAvailable() {
  if (platform() !== 'darwin') return false;
  const r = spawnSync('which', ['sips'], { encoding: 'utf8' });
  return r.status === 0 && (r.stdout || '').trim().length > 0;
}

// 生成画像をターゲットサイズに合わせる後処理。
// mode='letterbox' (default): 上下/左右に背景色の帯を足して目標サイズに合わせる (情報欠落ゼロ)
// mode='crop':                 center-crop で目標サイズに合わせる (端の要素は欠落しうる)
function resizeToFinalSize(filepath, finalSizeRaw, generatedSizeRaw, mode = 'letterbox', bgColor = 'FFFFFF') {
  const final = parseSize(finalSizeRaw);
  if (!final) {
    console.error(`[resize] WARN: --final-size の形式が不正です: ${finalSizeRaw} (例: 1536x864)`);
    return;
  }
  const gen = parseSize(generatedSizeRaw);
  if (gen && gen.w === final.w && gen.h === final.h) {
    console.error(`[resize] skip (same size) ${filepath}`);
    return;
  }
  if (!sipsAvailable()) {
    if (!_sipsWarned) {
      console.error('[resize] WARN: sips が利用できないため後処理をスキップします (macOS 専用)');
      _sipsWarned = true;
    }
    return;
  }

  if (mode === 'crop') {
    // 中央 crop で目標サイズへ
    const r = spawnSync('sips', ['-c', String(final.h), String(final.w), filepath], { encoding: 'utf8' });
    if (r.status === 0) {
      console.error(`[crop] ${filepath} → ${final.w}x${final.h}`);
    } else {
      console.error(`[crop] WARN: sips crop failed on ${filepath}`);
      if (r.stderr) console.error(r.stderr.trim());
    }
    return;
  }

  // === letterbox (デフォルト): 情報欠落ゼロ ===
  // 1) 内側 fit: 縦横比保持で目標枠の内側に収まるようリサイズ
  // 2) padToHeightWidth: 余白を加えて目標サイズちょうどに
  if (!gen) {
    console.error(`[letterbox] WARN: 生成サイズが不明、padding のみ実行`);
  } else {
    const scale = Math.min(final.w / gen.w, final.h / gen.h);
    const fitW = Math.round(gen.w * scale);
    const fitH = Math.round(gen.h * scale);
    const r1 = spawnSync('sips', ['-z', String(fitH), String(fitW), filepath], { encoding: 'utf8' });
    if (r1.status !== 0) {
      console.error(`[letterbox] WARN: sips resize failed on ${filepath}`);
      if (r1.stderr) console.error(r1.stderr.trim());
      return;
    }
  }
  // padToHeightWidth + 背景色 (16進 RRGGBB)
  const r2 = spawnSync(
    'sips',
    ['-p', String(final.h), String(final.w), '--padColor', bgColor, filepath],
    { encoding: 'utf8' },
  );
  if (r2.status === 0) {
    console.error(`[letterbox] ${filepath} → ${final.w}x${final.h} (bg=#${bgColor})`);
  } else {
    console.error(`[letterbox] WARN: sips pad failed on ${filepath}`);
    if (r2.stderr) console.error(r2.stderr.trim());
  }
}

// 互換: 旧名 cropToFinalSize は letterbox にエイリアス（既存呼び出し箇所への影響を防止）
function cropToFinalSize(filepath, finalSizeRaw, generatedSizeRaw) {
  return resizeToFinalSize(filepath, finalSizeRaw, generatedSizeRaw, 'letterbox');
}

// ---- aspect ratio presets (Wave: 16:9 対応) ----
// モデルがネイティブで非対応な縦横比は、近いネイティブサイズで生成して
// プロンプトに「中央セーフゾーンに主要要素を収めよ」を強制追記し、
// 後処理 center-crop で目標サイズへ揃える（letterbox 余白は出さない）。
//
// 投稿先の仕組みでも同じ center-crop がかかる場合は二重に切られるため、
// 上下/左右のセーフゾーン外に主要要素を置かない。
// 呼び出し側は `--aspect 16:9` を渡せばこの規約を満たせる。
const ASPECT_PRESETS = {
  '16:9': { gen: '1536x1024', final: '1536x864', mode: 'crop' },
  '9:16': { gen: '1024x1536', final: '864x1536', mode: 'crop' },
  '4:3':  { gen: '1024x1024', final: '1024x768', mode: 'crop' },
  '3:4':  { gen: '1024x1024', final: '768x1024', mode: 'crop' },
  '1:1':  { gen: '1024x1024', final: null,       mode: null   },
};

// アスペクト指定時にプロンプトへ追記するセーフゾーン指示。
// 16:9 系: 1024 高の上下 80px (約 7.8%) が center-crop で削除される前提。
// タイトル文字の上端が pixel 0..80 に侵入するとクロップで切れるため、
// 「タイトルの **文字グリフ上端** が pixel 160..280 帯に完全に収まる」と
// 画素単位で強制する。左右マージン 120px も明示。
function buildMarginInstruction(aspect) {
  if (!aspect) return '';
  const map = {
    '16:9': 'CRITICAL SAFETY ZONES — Generate at 1536x1024 canvas. After post-processing the TOP 80 pixels and BOTTOM 80 pixels WILL BE CROPPED OFF. Therefore: (1) Title banner — the FULL character glyph height (from top of letter to baseline) MUST fit ENTIRELY between vertical pixels 160..280. Title MUST NOT touch the top 160 pixels at all. (2) Left/right margins — ALL text labels (Japanese or English), arrows, and key sprites MUST be at least 120 pixels away from the LEFT edge AND at least 120 pixels away from the RIGHT edge. No text glyph or arrow tip touches the canvas left/right edge. (3) Top 80 px = atmospheric sky only (no text, no logos, no key subject). (4) Bottom 80 px = atmospheric floor only (no text, no logos, no key subject). (5) All critical content stays within vertical pixels 80..944.',
    '9:16': 'CRITICAL SAFETY ZONES — Generate at 1024x1536 canvas. After post-processing the LEFT 80 pixels and RIGHT 80 pixels WILL BE CROPPED OFF. ALL critical content (title, labels, sprites) MUST fit within the CENTER 864-pixel horizontal band (horizontal pixels 80..944), and stay at least 120 pixels from the canvas top/bottom. Left/right 80 px = atmospheric only.',
    '4:3':  'CRITICAL SAFETY ZONES — Generate at 1024x1024 canvas. After post-processing the TOP 128 pixels and BOTTOM 128 pixels WILL BE CROPPED OFF. Title MUST start at vertical pixel 200 or below. All critical content within vertical pixels 128..896 and at least 100 px from left/right.',
    '3:4':  'CRITICAL SAFETY ZONES — Generate at 1024x1024 canvas. After post-processing the LEFT 128 pixels and RIGHT 128 pixels WILL BE CROPPED OFF. All critical content within horizontal pixels 128..896 and at least 100 px from top/bottom.',
  };
  return map[aspect] || '';
}

// openai/* を Codex の image_gen で生成する。refs は参照画像（edit の入力画像を含む）
async function generateViaCodex(prompt, refs, flags) {
  const aspect = flags.aspect && flags.aspect !== true ? String(flags.aspect) : null;
  const margin = aspect ? buildMarginInstruction(aspect) : '';
  const full = codexPrompt(margin ? `${margin}\n\n${prompt}` : prompt, aspect);
  console.error(`[codex] ${ignoredFlags(flags)}`);
  const outDir = resolve(process.cwd(), flags.out || './output');
  const prefix = flags.prefix || 'img';
  const ts = timestampLabel();
  const { files, errors, command } = await generateWithCodex({ prompt: full, n: Number(flags.n || 1), refs, outDir, prefix, ts, workers: Number(flags.workers || 3) });
  const meta = writeCodexMeta({ outDir, prefix, ts, model: flags.model, prompt: full, aspect, files, errors, command, refs });
  if (!files.length) fail(`Codex で生成できませんでした: ${errors.join(' / ')}`);
  console.log(JSON.stringify({ ok: errors.length === 0, via: 'codex', model: flags.model, files, errors, meta }, null, 2));
}

async function cmdGenerate(positional, flags) {
  const prompt = positional[0];
  if (!prompt) fail('プロンプトを指定してください: gen.mjs generate "<prompt>"');
  if (!flags.model) fail('--model <id> が必要です。`gen.mjs models` で確認してください。');
  if (useCodex(flags)) {
    const refs = (flags.ref && flags.ref !== true) ? String(flags.ref).split(',').map((r) => resolve(r.trim())).filter(Boolean) : [];
    return generateViaCodex(prompt, refs, flags);
  }
  requireKey();

  // --aspect 16:9 などのショートカット: size + final-size + final-mode を自動セット
  // + プロンプト先頭にセーフゾーン指示を強制注入
  let effectiveSize = flags.size;
  let effectiveFinal = flags['final-size'];
  let effectiveMode = flags['final-mode'];
  let effectivePrompt = prompt;
  if (flags.aspect) {
    const preset = ASPECT_PRESETS[flags.aspect];
    if (!preset) {
      fail(`未対応のアスペクト: ${flags.aspect} (対応: ${Object.keys(ASPECT_PRESETS).join(', ')})`);
    }
    if (!effectiveSize)  effectiveSize  = preset.gen;
    if (!effectiveFinal) effectiveFinal = preset.final;
    if (!effectiveMode && preset.mode) effectiveMode = preset.mode;
    const margin = buildMarginInstruction(flags.aspect);
    // セーフゾーン指示はプロンプト先頭に置く（モデルが従いやすくなる）
    if (margin) effectivePrompt = `${margin}\n\n${prompt}`;
  }

  const isGptImage = /^openai\/gpt-image/.test(flags.model);
  const body = {
    model: flags.model,
    prompt: effectivePrompt,
    n: Number(flags.n || 1),
  };
  if (!isGptImage) body.response_format = 'b64_json';
  if (effectiveSize) body.size = effectiveSize;
  if (flags.quality) body.quality = flags.quality;
  if (flags.style) body.style = flags.style;
  if (flags.seed !== undefined) body.seed = Number(flags.seed);

  // multi-ref: pass as image[] field — provider-specific
  if (flags.ref) {
    if (!existsSync(flags.ref)) fail(`参照画像が見つかりません: ${flags.ref}`);
    const b64 = readFileSync(flags.ref).toString('base64');
    body.image = `data:image/png;base64,${b64}`;
  }

  const res = await fetch(`${GATEWAY_BASE}/images/generations`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    fail(`生成失敗 (${res.status}): ${text}`);
  }
  const data = await res.json();

  if (flags.json) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }

  const outDir = resolve(process.cwd(), flags.out || './output');
  ensureDir(outDir);
  const prefix = flags.prefix || 'img';
  const ts = timestampLabel();
  const saved = [];

  for (let i = 0; i < (data.data || []).length; i++) {
    const item = data.data[i];
    const b64 = item.b64_json || item.image || null;
    let buf;
    if (b64) {
      buf = Buffer.from(b64, 'base64');
    } else if (item.url) {
      const r = await fetch(item.url);
      if (!r.ok) fail(`画像URL取得失敗: ${item.url}`);
      buf = Buffer.from(await r.arrayBuffer());
    } else {
      fail('レスポンスに b64_json/url が含まれていません');
    }
    const filename = `${prefix}-${ts}-${i + 1}.png`;
    const filepath = resolve(outDir, filename);
    writeFileSync(filepath, buf);
    if (effectiveFinal) {
      // --final-mode で挙動を制御。
      // --aspect 指定時は preset.mode が effectiveMode に反映され、
      // 16:9 系では既定で 'crop'。明示指定があればそれを優先。
      // フォールバックは letterbox（情報欠落ゼロ）。
      const mode = (effectiveMode && effectiveMode !== true) ? String(effectiveMode) : 'letterbox';
      const bg = (flags['final-bg'] && flags['final-bg'] !== true) ? String(flags['final-bg']).replace(/^#/, '') : 'FFFFFF';
      resizeToFinalSize(filepath, effectiveFinal, effectiveSize, mode, bg);
    }
    saved.push(filepath);
  }

  const meta = {
    generatedAt: new Date().toISOString(),
    model: flags.model,
    prompt: effectivePrompt,
    aspect: flags.aspect || null,
    size: effectiveSize,
    finalSize: effectiveFinal || null,
    n: body.n,
    seed: body.seed,
    quality: flags.quality,
    style: flags.style,
    files: saved,
    response: data,
  };
  const metaPath = resolve(outDir, `${prefix}-${ts}.json`);
  writeFileSync(metaPath, JSON.stringify(meta, null, 2));

  console.log(JSON.stringify({
    ok: true,
    model: flags.model,
    files: saved,
    meta: metaPath,
  }, null, 2));
}

async function cmdEdit(positional, flags) {
  const imagePath = positional[0];
  const prompt = positional[1];
  if (!imagePath) fail('入力画像パスを指定してください');
  if (!prompt) fail('編集プロンプトを指定してください');
  if (!flags.model) fail('--model <id> が必要です。');
  if (!existsSync(imagePath)) fail(`入力画像が見つかりません: ${imagePath}`);
  if (useCodex(flags)) {
    const extra = (flags.ref && flags.ref !== true) ? String(flags.ref).split(',').map((r) => r.trim()).filter(Boolean) : [];
    return generateViaCodex(prompt, [imagePath, ...extra].map((r) => resolve(r)), flags);
  }
  requireKey();

  // 入力画像 + 追加参照画像（--ref a.png,b.png）を images[] で送る。
  // ゲートウェイの /images/edits は 2026-09 時点で `images` 配列を要求する（単数 `image` は 400）。
  const toDataUrl = (path) => {
    if (!existsSync(path)) fail(`参照画像が見つかりません: ${path}`);
    const ext = (basename(path).split('.').pop() || 'png').toLowerCase();
    const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png';
    return `data:${mime};base64,${readFileSync(path).toString('base64')}`;
  };
  const refPaths = (flags.ref && flags.ref !== true) ? String(flags.ref).split(',').map((s) => s.trim()).filter(Boolean) : [];
  // 各要素は { image_url: <data URL> }（string 直置きや {url} は 400 になる）
  const images = [imagePath, ...refPaths].map((path) => ({ image_url: toDataUrl(path) }));

  const body = {
    model: flags.model,
    prompt,
    images,
    n: Number(flags.n || 1),
  };
  if (!/^openai\/gpt-image/.test(flags.model)) body.response_format = 'b64_json';
  if (flags.size) body.size = flags.size;
  if (flags.seed !== undefined) body.seed = Number(flags.seed);

  // OpenAI uses /images/edits, but unified gateway accepts via /images/generations with image field
  // Try /images/edits first, fall back to generations
  let res = await fetch(`${GATEWAY_BASE}/images/edits`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (res.status === 404 || res.status === 405) {
    res = await fetch(`${GATEWAY_BASE}/images/generations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  }
  if (!res.ok) fail(`編集失敗 (${res.status}): ${await res.text()}`);
  const data = await res.json();

  if (flags.json) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }

  const outDir = resolve(process.cwd(), flags.out || './output');
  ensureDir(outDir);
  const prefix = flags.prefix || 'edit';
  const ts = timestampLabel();
  const saved = [];
  for (let i = 0; i < (data.data || []).length; i++) {
    const item = data.data[i];
    const out = item.b64_json
      ? Buffer.from(item.b64_json, 'base64')
      : item.url
        ? Buffer.from(await (await fetch(item.url)).arrayBuffer())
        : null;
    if (!out) fail('レスポンスに画像が含まれていません');
    const filepath = resolve(outDir, `${prefix}-${ts}-${i + 1}.png`);
    writeFileSync(filepath, out);
    if (flags['final-size']) {
      cropToFinalSize(filepath, flags['final-size'], flags.size);
    }
    saved.push(filepath);
  }
  console.log(JSON.stringify({ ok: true, model: flags.model, files: saved }, null, 2));
}

// ---- dispatch ----
const [, , sub, ...rest] = process.argv;
const { positional, flags } = parseArgs(rest);

const help = `
ai-image-gen — 画像生成CLI（openai/* は Codex の image_gen、それ以外は Vercel AI Gateway）

openai/* のモデルは Codex で生成します（API キー・Gateway 残高は不要。モデル・品質・大きさは選べません）。
従来どおり Gateway を使う: --via gateway  ／ 同時に立てる codex の数: --workers 3

使い方:
  node gen.mjs models [--provider <p>] [--json]
  node gen.mjs generate "<prompt>" --model <id> [--size WxH] [--final-size WxH] [--n N] [--out dir]
                                    [--quality s] [--style s] [--seed N] [--ref path] [--json]
  node gen.mjs edit <image-path> "<prompt>" --model <id> [--ref a.png,b.png] [--size WxH] [--final-size WxH] [--out dir] [--json]
`;

try {
  switch (sub) {
    case 'models':
      await cmdModels(flags);
      break;
    case 'generate':
    case 'gen':
      await cmdGenerate(positional, flags);
      break;
    case 'edit':
      await cmdEdit(positional, flags);
      break;
    case 'help':
    case '--help':
    case '-h':
    case undefined:
      console.log(help);
      break;
    default:
      console.error(`不明なサブコマンド: ${sub}`);
      console.log(help);
      process.exit(1);
  }
} catch (err) {
  fail(err?.message || String(err));
}
