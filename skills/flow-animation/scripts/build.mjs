#!/usr/bin/env node
// シナリオ（JS）を検証して、テンプレートに埋め込み、ブラウザで開くだけで動く HTML を 1 枚作る。
// 使い方: node build.mjs <scenario.js> <出力.html> [--force]
//   --force: エラーがあっても出力する（原因の切り分け用）
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadScenario, validate, summarize } from './lib/validate.mjs';

const args = process.argv.slice(2);
const force = args.includes('--force');
const [scenarioPath, outPath] = args.filter(a => !a.startsWith('--'));
if (!scenarioPath || !outPath) {
  console.error('使い方: node build.mjs <scenario.js> <出力.html> [--force]');
  process.exit(2);
}

const here = dirname(fileURLToPath(import.meta.url));
const templatePath = resolve(here, '../template/flow-template.html');
const template = readFileSync(templatePath, 'utf8');
const src = readFileSync(scenarioPath, 'utf8');

const sc = loadScenario(src, basename(scenarioPath));
const { errors, warnings } = validate(sc);
for (const w of warnings) console.warn(`注意: ${w}`);
for (const e of errors) console.error(`エラー: ${e}`);
if (errors.length && !force) {
  console.error(`\n${errors.length} 件のエラー。直してから build する（--force で無理に出力もできる）`);
  process.exit(1);
}

const MARK = '/*__SCENARIO__*/';
if (!template.includes(MARK) || !template.includes('__TITLE__')) throw new Error(`テンプレートに目印（${MARK} / __TITLE__）が無い: ${templatePath}`);
const escapeHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const banner = `// ===== シナリオ（${basename(scenarioPath)} から埋め込み。直すときは元のファイルを直して build し直す） =====`;
if (src.includes('</script')) throw new Error('シナリオに </script が含まれている（HTML に埋め込めない）');
const html = template
  .replace('__TITLE__', escapeHtml(sc.pageTitle || sc.title || 'flow'))
  .replace(MARK, `${banner}\n${src.trim()}\n`);

mkdirSync(dirname(resolve(outPath)), { recursive: true });
writeFileSync(outPath, html);
const s = summarize(sc);
console.log(`wrote ${outPath}  rows=${s.rows} flows=${s.flows} captions=${s.captions} cols=${s.cols.map(c => `${c.id}(nodes ${c.nodes}, edges ${c.edges}, plans ${c.plans})`).join(' ')}`);
if (warnings.length) console.log(`注意 ${warnings.length} 件（上を見る）`);
