// 文字認識。PaddleOCR（PP-OCRv5）を ONNX Runtime の WebAssembly 版で動かす。モデルと実行部品は scripts/vendor/ に同梱しているので、
// Mac・Windows で同じに動き、OS の機能や追加の導入に頼らない（Codex のサンドボックス内でも動く）。
// 流れ: 文字のある領域を探す（検出）→ 同じ行の近い領域をつなぐ → 1 行ずつ文字に起こす（認識）
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadModule } from './deps.mjs';

const LIB = dirname(fileURLToPath(import.meta.url));
const VENDOR = resolve(LIB, '..', 'vendor');
const ORT = join(VENDOR, 'onnxruntime-web');
const MODEL = {
  det: join(VENDOR, 'ppocr', 'PP-OCRv5_det_mobile.onnx'),
  rec: join(VENDOR, 'ppocr', 'PP-OCRv5_rec_mobile.onnx'),
  dict: join(VENDOR, 'ppocr', 'ppocrv5_dict.txt'),
};
export const OCR_LABEL = 'PaddleOCR PP-OCRv5';
// 自己診断の画像（dev/make-assets.mjs で作る）。この文字を読めたら動いているとみなす
const SELF_TEST_IMAGE = resolve(LIB, 'ocr-self-test.png');
const SELF_TEST_TEXT = '日本語';

// 検出の設定。短い辺をこの長さにそろえて探す（長くすると飾りを拾い、短くすると小さな字を落とす。見本 44 枚で決めた）
const DET_MIN_SIDE = 736;
const DET_STRIDE = 32;
const DET_MEAN = [0.485, 0.456, 0.406];
const DET_STD = [0.229, 0.224, 0.225];
const PIXEL_THRESH = 0.3;
const BOX_THRESH = 0.5;
const MIN_PIXELS = 10;
const UNCLIP = 1.6;
const UNCLIP_MAX = 0.6; // 高さに対する広げ幅の上限（隣の字まで入れない）
const PAD_X = 0.3; // 行末の句読点が欠けないよう、高さに対してこれだけ左右に足す
// 認識の設定
const REC_HEIGHT = 48;
const REC_MAX_WIDTH = 3200;

let engine = null;
let queue = Promise.resolve();

// 同じ推論を同時に走らせない（WebAssembly 版は 1 つずつ処理する）
function serial(fn) {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

async function createEngine() {
  const ort = await import(pathToFileURL(join(ORT, 'ort.wasm.bundle.min.mjs')).href);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { mjs: pathToFileURL(join(ORT, 'ort-wasm-simd-threaded.mjs')).href };
  ort.env.wasm.wasmBinary = readFileSync(join(ORT, 'ort-wasm-simd-threaded.wasm'));
  ort.env.logLevel = 'error';
  const det = await ort.InferenceSession.create(readFileSync(MODEL.det));
  const rec = await ort.InferenceSession.create(readFileSync(MODEL.rec));
  const lines = readFileSync(MODEL.dict, 'utf8').split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();
  // 0 番は CTC の空白、最後に半角スペース（PaddleOCR の use_space_char）
  return { ort, det, rec, chars: ['', ...lines, ' '], sharp: await loadModule('sharp'), label: OCR_LABEL };
}

// 文字認識を用意し、試しの画像の「日本語」を読めるかまで確かめる（照合の前に 1 度だけ）
export async function ensureOcr() {
  if (engine) return engine;
  let ocr;
  let read;
  try {
    ocr = await createEngine();
    read = (await recognizeImage(ocr, SELF_TEST_IMAGE)).map((o) => o.text).join('').replace(/\s/g, '');
  } catch (err) {
    throw new Error(`文字認識（${OCR_LABEL}）を用意できません: ${err.message}`);
  }
  if (!read.includes(SELF_TEST_TEXT)) throw new Error(`文字認識（${OCR_LABEL}）が試しの画像の「${SELF_TEST_TEXT}」を読めませんでした（読み取り: 「${read}」）`);
  engine = ocr;
  return ocr;
}

// 画像内の文字を読む。返り値: [{ text, conf, x, y, w, h }]（座標は左上原点の割合）
export function ocrImage(ocr, image) {
  return serial(() => recognizeImage(ocr, image));
}

async function recognizeImage(ocr, image) {
  const { data, info } = await ocr.sharp(image).flatten({ background: '#ffffff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const img = { data, w: info.width, h: info.height };
  const items = [];
  for (const box of await detect(ocr, img)) {
    const r = await recognizeLine(ocr, img, box);
    if (r.text.trim()) items.push({ ...r, x: box.x / img.w, y: box.y / img.h, w: box.w / img.w, h: box.h / img.h });
  }
  return items;
}

// RGB の画素を、モデルの入力（BGR の順・正規化・チャンネルごとの並び）にする
function toTensorData(rgb, w, h, normalize) {
  const out = new Float32Array(3 * w * h);
  for (let i = 0; i < w * h; i++) {
    for (let c = 0; c < 3; c++) out[c * w * h + i] = normalize(rgb[i * 3 + (2 - c)] / 255, c);
  }
  return out;
}

async function detect(ocr, img) {
  const scale = DET_MIN_SIDE / Math.min(img.w, img.h);
  const W = Math.max(DET_STRIDE, Math.round((img.w * scale) / DET_STRIDE) * DET_STRIDE);
  const H = Math.max(DET_STRIDE, Math.round((img.h * scale) / DET_STRIDE) * DET_STRIDE);
  const resized = await ocr.sharp(img.data, { raw: { width: img.w, height: img.h, channels: 3 } }).resize(W, H, { fit: 'fill' }).raw().toBuffer();
  const input = toTensorData(resized, W, H, (v, c) => (v - DET_MEAN[c]) / DET_STD[c]);
  const out = await ocr.det.run({ [ocr.det.inputNames[0]]: new ocr.ort.Tensor('float32', input, [1, 3, H, W]) });
  const boxes = mergeLineBoxes(findRegions(out[ocr.det.outputNames[0]].data, W, H));
  return boxes.map((b) => toImageBox(b, img, img.w / W, img.h / H)).sort((a, b) => a.y - b.y || a.x - b.x);
}

// 文字らしさの地図から、つながった領域を外接する箱にする（平均の文字らしさが低い領域・小さすぎる領域は捨てる）
export function findRegions(prob, W, H) {
  const seen = new Uint8Array(W * H);
  const boxes = [];
  const stack = [];
  for (let p = 0; p < W * H; p++) {
    if (seen[p] || prob[p] < PIXEL_THRESH) continue;
    const b = { x0: W, y0: H, x1: 0, y1: 0 };
    let n = 0;
    let sum = 0;
    seen[p] = 1;
    stack.push(p);
    while (stack.length) {
      const q = stack.pop();
      const x = q % W;
      const y = (q - x) / W;
      n++;
      sum += prob[q];
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x + 1); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y + 1);
      const next = [x > 0 ? q - 1 : -1, x < W - 1 ? q + 1 : -1, y > 0 ? q - W : -1, y < H - 1 ? q + W : -1];
      for (const r of next) {
        if (r >= 0 && !seen[r] && prob[r] >= PIXEL_THRESH) { seen[r] = 1; stack.push(r); }
      }
    }
    if (n >= MIN_PIXELS && Math.min(b.x1 - b.x0, b.y1 - b.y0) >= 3 && sum / n >= BOX_THRESH) boxes.push(b);
  }
  return boxes;
}

// 同じ行で近い箱か（縦に十分重なり、高さが近く、間が字の高さより狭い）
function sameLine(a, b) {
  const ha = a.y1 - a.y0;
  const hb = b.y1 - b.y0;
  const overlap = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  const gap = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1);
  return overlap > 0.6 * Math.min(ha, hb) && Math.max(ha, hb) < 1.6 * Math.min(ha, hb) && gap < 0.8 * Math.max(ha, hb);
}

// 同じ行で近い箱をつなぐ（見出しが字間で分かれ、つなぎ目の字を二重に読むのを防ぐ）。つなげなくなるまで繰り返す
export function mergeLineBoxes(input) {
  const boxes = input.map((b) => ({ ...b }));
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < boxes.length && !merged; i++) {
      const j = boxes.findIndex((b, k) => k > i && sameLine(boxes[i], b));
      if (j < 0) continue;
      const [a, b] = [boxes[i], boxes[j]];
      boxes[i] = { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
      boxes.splice(j, 1);
      merged = true;
    }
  }
  return boxes;
}

// 検出の大きさの箱を、元の画像の大きさに戻して少し広げる
function toImageBox(b, img, sx, sy) {
  const w = b.x1 - b.x0;
  const h = b.y1 - b.y0;
  const d = Math.min((w * h * UNCLIP) / (2 * (w + h)), h * UNCLIP_MAX);
  const px = d + h * PAD_X;
  const x = Math.max(0, Math.floor((b.x0 - px) * sx));
  const y = Math.max(0, Math.floor((b.y0 - d) * sy));
  const xe = Math.min(img.w, Math.ceil((b.x1 + px) * sx));
  const ye = Math.min(img.h, Math.ceil((b.y1 + d) * sy));
  return { x, y, w: xe - x, h: ye - y };
}

async function recognizeLine(ocr, img, box) {
  const W = Math.max(16, Math.min(REC_MAX_WIDTH, Math.ceil((REC_HEIGHT * box.w) / box.h)));
  const crop = await ocr.sharp(img.data, { raw: { width: img.w, height: img.h, channels: 3 } })
    .extract({ left: box.x, top: box.y, width: box.w, height: box.h }).resize(W, REC_HEIGHT, { fit: 'fill' }).raw().toBuffer();
  const input = toTensorData(crop, W, REC_HEIGHT, (v) => (v - 0.5) / 0.5);
  const out = await ocr.rec.run({ [ocr.rec.inputNames[0]]: new ocr.ort.Tensor('float32', input, [1, 3, REC_HEIGHT, W]) });
  const r = out[ocr.rec.outputNames[0]];
  return decodeCtc(r.data, r.dims[1], r.dims[2], ocr.chars);
}

// CTC の貪欲な読み方: 各時点で最も確かな字を選び、続く同じ字と空白を除く。確からしさは選んだ字の平均
export function decodeCtc(probs, T, C, chars) {
  let text = '';
  let last = -1;
  let sum = 0;
  let n = 0;
  for (let t = 0; t < T; t++) {
    let best = 0;
    let bestP = -Infinity;
    for (let c = 0; c < C; c++) {
      const p = probs[t * C + c];
      if (p > bestP) { bestP = p; best = c; }
    }
    if (best !== 0 && best !== last) { text += chars[best] ?? ''; sum += bestP; n++; }
    last = best;
  }
  return { text, conf: n ? sum / n : 0 };
}
