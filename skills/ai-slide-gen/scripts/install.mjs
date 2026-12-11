#!/usr/bin/env node
// ai-slide-gen を Codex のスキルとして入れる（Mac・Windows 共通）。zip を展開したフォルダで、Codex に同梱の Node で実行する:
//   "<RUNTIME_NODE>" "<展開したフォルダ>/ai-slide-gen/scripts/install.mjs"
// 入れ先は Codex のルート（環境変数 CODEX_HOME。無ければホームの .codex）の skills/ai-slide-gen。OS ごとのパスは書かない。
// 前の版があれば <Codex のルート>/ai-slide-gen-backups/<日時>/ に退避してから入れ替える（skills の外なので 2 つ読み込まれない）。
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, realpathSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SKILL_NAME as NAME, codexRoot, installPaths } from './lib/codex-root.mjs';

const SOURCE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// 展開が途中で失敗していないかを確かめるためのファイル
const REQUIRED = ['SKILL.md', 'scripts/deck.mjs', 'scripts/lib/ocr.mjs', 'scripts/vendor/ppocr/PP-OCRv5_rec_mobile.onnx', 'scripts/vendor/onnxruntime-web/ort-wasm-simd-threaded.wasm', 'brands', 'themes'];

const same = (a, b) => existsSync(a) && existsSync(b) && realpathSync(a) === realpathSync(b);
const log = (...a) => console.error(...a);

function install() {
  const missing = REQUIRED.filter((f) => !existsSync(join(SOURCE, f)));
  if (missing.length) throw new Error(`展開したフォルダにファイルが足りません（${missing.join(', ')}）。zip をもう一度展開してから実行してください`);
  const root = codexRoot();
  const { skills, target, backup } = installPaths(root);
  log(`Codex のルート: ${root}`);
  if (same(SOURCE, target)) {
    log(`既にこの場所に入っています: ${target}`);
    return target;
  }
  mkdirSync(skills, { recursive: true });
  if (existsSync(target)) {
    mkdirSync(dirname(backup), { recursive: true });
    renameSync(target, backup);
    log(`前の版を退避しました: ${backup}`);
  }
  cpSync(SOURCE, target, { recursive: true, dereference: true, filter: (p) => basename(p) !== '.DS_Store' });
  log(`入れました: ${target}`);
  return target;
}

// 以前の手順（ホームの .agents/skills）で入れた版があると、2 つ読み込まれる
function warnOtherCopies(target) {
  const other = join(homedir(), '.agents', 'skills', NAME);
  if (existsSync(other) && !same(other, target)) log(`\n注意: 別の場所にも ${NAME} があります（${other}）。古い版なら、そのフォルダを消してください（2 つ読み込まれます）`);
}

function main() {
  const target = install();
  warnOtherCopies(target);
  log('\n動くか確かめます（doctor）:');
  const r = spawnSync(process.execPath, [join(target, 'scripts', 'deck.mjs'), 'doctor'], { stdio: 'inherit' });
  if (r.status !== 0) {
    log('\n入れましたが、doctor に NG があります。上の NG の行を確かめてください');
    process.exitCode = 1;
    return;
  }
  log('\n完了しました。Codex（ChatGPT アプリ）を一度終了して開き直すと、$ai-slide-gen が使えるようになります');
  console.log(target);
}

try {
  main();
} catch (err) {
  log(`✗ ${err.message}`);
  process.exitCode = 1;
}
