#!/usr/bin/env node
// 配布用の zip を作る（git を使わない人向け。Codex 版の SKILL.md と、動かすのに要るものだけを入れる）。
//   node scripts/dev/package.mjs <出力先フォルダ> [--codex-dir <Codex 版のフォルダ>]
// 出力: <出力先>/ai-slide-gen/（中身の確認用）、<出力先>/ai-slide-gen-YYYYMMDD.zip、<出力先>/ai-slide-gen-導入マニュアル.md
// テスト・開発用スクリプト・旧版の記録・パターン集の PDF と縮小画像・見本の PDF・ロゴの元データは入れない。
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const NAME = 'ai-slide-gen';
// 開発元から写すもの（scripts は本体と lib だけ。作業中に紛れ込んだファイルを入れないよう、入れるものを名指しする）
// references は SKILL.md・ガイドラインが読ませる資料。archive（旧版の記録）は入れない
// 2026-12-09: layouts.md しか入れておらず、deck-types.md（資料の種類ごとの章立て）などが配布先に無かった
const FROM_SKILL = ['config.json', 'brands', 'themes', 'references/layouts.md', 'references/deck-types.md', 'references/lint-deck.md', 'references/themes.md', 'scripts/deck.mjs', 'scripts/install.mjs', 'scripts/lib', 'scripts/vendor'];
// Codex 版のフォルダから写すもの（SKILL.md・導入マニュアル・Codex 向けの入れ方はこちらが正）
const FROM_CODEX = ['SKILL.md', 'README.md', 'MANUAL.md', 'INSTALL.md', 'agents'];
// zip の横に置く、配る人向けの導入マニュアル（zip を開く前に読めるように）
const MANUAL_COPY = `${NAME}-導入マニュアル.md`;
const EXCLUDE = [
  /(^|\/)\.DS_Store$/,
  /^themes\/[^/]+\/gallery\/(pattern-book\.pdf|thumbs)(\/|$)/,
  /^themes\/[^/]+\/examples\/[^/]+\.pdf$/,
  // パターン集を作るための見本の deck（examples/<名前>/deck.json）の生成物。大きいので入れない
  /^themes\/[^/]+\/examples\/[^/]+\/build(\/|$)/,
  /^brands\/[^/]+\/logo\/source(\/|$)/,
];

const posix = (p) => p.split(sep).join('/');
const excluded = (rel) => EXCLUDE.some((re) => re.test(posix(rel)));

function copy(srcRoot, rel, destRoot) {
  const src = join(srcRoot, rel);
  if (!existsSync(src)) throw new Error(`見つかりません: ${src}`);
  cpSync(src, join(destRoot, rel), {
    recursive: true,
    dereference: true,
    filter: (p) => !excluded(relative(srcRoot, p)),
  });
}

function listFiles(dir, base = dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? listFiles(p, base) : [posix(relative(base, p))];
  });
}

function stamp() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

function main(argv) {
  const out = argv.find((a) => !a.startsWith('--'));
  if (!out) throw new Error('使い方: node scripts/dev/package.mjs <出力先フォルダ> [--codex-dir <Codex 版のフォルダ>]');
  const i = argv.indexOf('--codex-dir');
  const codexDir = resolve(i >= 0 ? argv[i + 1] : join(homedir(), '.agents', 'skills', NAME));
  const stage = resolve(out, NAME);
  const zip = resolve(out, `${NAME}-${stamp()}.zip`);
  // 消してから作り直すことはしない（取り違えて別のフォルダを消さないため）
  if (existsSync(stage) || existsSync(zip)) throw new Error(`既にあります: ${existsSync(stage) ? stage : zip}。別の出力先を指定してください`);
  mkdirSync(stage, { recursive: true });
  FROM_SKILL.forEach((rel) => copy(SKILL_DIR, rel, stage));
  FROM_CODEX.forEach((rel) => copy(codexDir, rel, stage));
  // SKILL.md が参照する references の資料が入っていなければ、配る前に止める
  const refs = [...new Set(readFileSync(join(stage, 'SKILL.md'), 'utf8').match(/references\/[\w.-]+\.md/g) || [])];
  const missing = refs.filter((ref) => !existsSync(join(stage, ref)));
  if (missing.length) throw new Error(`SKILL.md が参照する資料が入っていません: ${missing.join(', ')}（FROM_SKILL に足す）`);
  const files = listFiles(stage);
  const nonAscii = files.filter((f) => /[^\x20-\x7E]/.test(f));
  if (nonAscii.length) throw new Error(`ファイル名に英数字以外があります（Windows で展開すると化けることがある）: ${nonAscii.join(', ')}`);
  const r = spawnSync('zip', ['-r', '-X', '-q', zip, NAME], { cwd: resolve(out), encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`zip に失敗しました: ${r.stderr || r.error?.message}`);
  copyFileSync(join(stage, 'MANUAL.md'), resolve(out, MANUAL_COPY));
  const mb = (statSync(zip).size / 1024 / 1024).toFixed(1);
  console.error(`${files.length} ファイル → ${basename(zip)}（${mb} MB）`);
  console.log(zip);
}

try {
  main(process.argv.slice(2));
} catch (err) {
  console.error(`✗ ${err.message}`);
  process.exit(1);
}
