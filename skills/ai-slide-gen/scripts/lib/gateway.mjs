// Vercel AI Gateway の画像 API（OpenAI 互換）を呼ぶ。参照画像や編集対象があれば /images/edits を使う。
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';

const BASE = 'https://ai-gateway.vercel.sh/v1/images';
const RETRY_STATUS = new Set([429, 500, 502, 503]);
// 何度送っても通らない失敗。1 度出たら残りの生成を止める（2026-10-21 にクレジット切れで 32 枚ぶん失敗を重ねた）
const FATAL_STATUS = {
  401: 'API キーが無効です。.env の AI_GATEWAY_API_KEY を確かめてください',
  402: 'Vercel AI Gateway のクレジットが不足しています。Vercel の管理画面（AI Gateway）でクレジットを追加してから、同じコマンドをもう一度実行してください。生成済みの枚は再利用されます',
  403: 'このキーでは使えません。権限を確かめてください',
};
const RETRY_WAIT_MS = [5000, 15000, 30000];
const MAX_RETRY_AFTER_MS = 120000;
const TIMEOUT_MS = 300000;
const DOWNLOAD_TIMEOUT_MS = 60000;
// ゲートウェイの価格表（2026-10、gpt-image-2.5）: 入力 $5 / 1M トークン、出力 $30 / 1M トークン
const PRICE_IN = 0.000005;
const PRICE_OUT = 0.00003;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function toDataUrl(path) {
  const ext = extname(path).toLowerCase();
  const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png';
  return `data:${mime};base64,${readFileSync(path).toString('base64')}`;
}

export function estimateCost(usage) {
  if (!usage) return 0;
  return (usage.input_tokens || 0) * PRICE_IN + (usage.output_tokens || 0) * PRICE_OUT;
}

function retryAfterMs(res) {
  const sec = Number(res.headers.get('retry-after'));
  return sec > 0 ? Math.min(sec * 1000, MAX_RETRY_AFTER_MS) : 0;
}

// 時間切れ（408・504・タイムアウト）は、サーバー側で生成・課金が済んでいる可能性があるので再試行しない。
async function post(apiKey, endpoint, body, log) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(`${BASE}/${endpoint}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      if (err.name === 'TimeoutError') throw new Error(`応答が ${TIMEOUT_MS / 1000} 秒ありませんでした。課金済みの可能性があるため再試行しません`);
      if (attempt >= RETRY_WAIT_MS.length) throw err;
      log?.(`  通信エラーで再試行 ${attempt + 1}/${RETRY_WAIT_MS.length}（${err.message}）`);
      await sleep(RETRY_WAIT_MS[attempt]);
      continue;
    }
    if (res.ok) return res.json();
    const text = (await res.text()).slice(0, 600);
    if (FATAL_STATUS[res.status]) throw Object.assign(new Error(`HTTP ${res.status}: ${FATAL_STATUS[res.status]}（${text.slice(0, 200)}）`), { fatal: true });
    if (!RETRY_STATUS.has(res.status) || attempt >= RETRY_WAIT_MS.length) throw new Error(`HTTP ${res.status}: ${text}`);
    const wait = Math.max(RETRY_WAIT_MS[attempt], retryAfterMs(res));
    log?.(`  HTTP ${res.status} で再試行 ${attempt + 1}/${RETRY_WAIT_MS.length}（${Math.round(wait / 1000)} 秒待つ）`);
    await sleep(wait);
  }
}

async function download(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`画像の取得に失敗しました（HTTP ${res.status}）`);
  return Buffer.from(await res.arrayBuffer());
}

// images: 先頭が編集対象（fix 時）または参照画像。空なら新規生成。
export async function requestImage({ apiKey, model, prompt, size, quality, images = [], log }) {
  const body = { model, prompt, n: 1, size };
  if (quality) body.quality = quality;
  let endpoint = 'generations';
  if (images.length > 0) {
    endpoint = 'edits';
    body.images = images.map((p) => ({ image_url: toDataUrl(p) }));
  }
  const t0 = Date.now();
  const data = await post(apiKey, endpoint, body, log);
  const item = data.data?.[0];
  let buffer;
  if (item?.b64_json) buffer = Buffer.from(item.b64_json, 'base64');
  else if (item?.url) buffer = await download(item.url);
  else throw new Error(`画像が返りませんでした: ${JSON.stringify(data).slice(0, 300)}`);
  return { buffer, usage: data.usage || null, seconds: (Date.now() - t0) / 1000, cost: estimateCost(data.usage) };
}
