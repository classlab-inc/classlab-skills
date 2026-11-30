#!/usr/bin/env node
// Recraft API direct caller — SVG generation via vector_illustration style.
// Usage:
//   node recraft-svg.mjs --out <dir> --n <int> --model <name> [--substyle <s>]
//                        --prompts <path-to-json>   (or --prompt "single prompt" --name foo)

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getKeySync } from './lib/keys.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ENV_PATH = resolve(__dirname, '..', '.env');

// ---- .env loader ----
function loadEnv() {
  if (!existsSync(ENV_PATH)) return;
  for (const line of readFileSync(ENV_PATH, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!process.env[m[1]]) process.env[m[1]] = v;
  }
}
loadEnv();

// キーが無ければ保存済みのものを探し、それも無ければ OS のダイアログで受け取って保存する（lib/keys.mjs）
let TOKEN;
try {
  TOKEN = getKeySync('RECRAFT_API_TOKEN', { label: 'Recraft', url: 'https://www.recraft.ai/profile/api', envFiles: [ENV_PATH] });
} catch (e) {
  console.error(`✗ ${e.message}`);
  process.exit(1);
}

// ---- args ----
function parseArgs(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) { flags[key] = true; }
      else { flags[key] = next; i++; }
    }
  }
  return flags;
}
const flags = parseArgs(process.argv.slice(2));

const outDir = resolve(process.cwd(), flags.out || './output');
const n = Number(flags.n || 1);
const model = flags.model || 'recraftv3';
const style = flags.style || 'vector_illustration';
const substyle = flags.substyle || null;
const size = flags.size || '1024x1024';

if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

// ---- prompt set ----
let promptSet;
if (flags.prompts) {
  promptSet = JSON.parse(readFileSync(resolve(process.cwd(), flags.prompts), 'utf8'));
} else if (flags.prompt && flags.name) {
  promptSet = [{ name: String(flags.name), prompt: String(flags.prompt) }];
} else {
  console.error('--prompts <json> または --prompt "..." --name <slug> が必要');
  process.exit(1);
}

// ---- request ----
async function generateOne(promptText) {
  const body = {
    prompt: promptText,
    style,
    size,
    n,
  };
  if (substyle) body.substyle = substyle;
  if (model && model !== 'recraftv3') body.model = model;

  const res = await fetch('https://external.api.recraft.ai/v1/images/generations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Recraft API ${res.status}: ${text}`);
  }
  return res.json();
}

async function downloadSvg(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`SVG fetch ${r.status}: ${url}`);
  const ct = r.headers.get('content-type') || '';
  const text = await r.text();
  return { contentType: ct, body: text };
}

(async () => {
  const summary = [];
  for (const item of promptSet) {
    const slug = item.name;
    console.log(`▶ ${slug}: generating n=${n} ...`);
    let data;
    try {
      data = await generateOne(item.prompt);
    } catch (e) {
      console.error(`  ✗ generation failed: ${e.message}`);
      summary.push({ name: slug, error: e.message });
      continue;
    }
    const results = data.data || [];
    for (let i = 0; i < results.length; i++) {
      const url = results[i].url;
      const filename = `${slug}_${i + 1}.svg`;
      const filepath = resolve(outDir, filename);
      try {
        const { contentType, body } = await downloadSvg(url);
        if (!/svg/i.test(contentType)) {
          // フォールバック: PNG だった場合は .png として保存
          const pngPath = filepath.replace(/\.svg$/, '.png');
          const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
          writeFileSync(pngPath, buf);
          console.log(`  → ${pngPath} (PNG fallback, content-type=${contentType})`);
          summary.push({ name: slug, index: i + 1, file: pngPath, contentType });
        } else {
          writeFileSync(filepath, body, 'utf8');
          console.log(`  → ${filepath}`);
          summary.push({ name: slug, index: i + 1, file: filepath, contentType });
        }
      } catch (e) {
        console.error(`  ✗ download failed: ${e.message}`);
        summary.push({ name: slug, index: i + 1, error: e.message, url });
      }
    }
  }

  const metaPath = resolve(outDir, `_run-${Date.now()}.json`);
  writeFileSync(metaPath, JSON.stringify({
    model, style, substyle, size, n, promptSet, summary,
  }, null, 2));
  console.log(`✓ meta: ${metaPath}`);
})().catch((e) => {
  console.error(`✗ ${e.message}`);
  process.exit(1);
});
