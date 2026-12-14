// `node --test <skill>/tests/` で全部のテストを流すための入口（Node 22 はフォルダを渡すと package.json の main を動かす）。
// tests/ の下の *.test.mjs を名前の順に読み込む。1 つだけ流すときは `node --test <skill>/tests/figures/tree.test.mjs`
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const walk = dir => readdirSync(dir, { withFileTypes: true })
  .flatMap(e => (e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.test.mjs') ? [join(dir, e.name)] : []));
for (const file of walk(HERE).sort()) await import(pathToFileURL(file).href);
