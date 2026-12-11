// 品質確認の報告書（build/qa.md）を書く。
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const MARK = { ok: '✅ ok', warn: '⚠️ 要確認', fail: '❌ 不一致', none: '— 未生成' };
const pad2 = (n) => String(n).padStart(2, '0');

export function writeQaReport({ buildDir, deck, rows }) {
  const lines = [
    `# 品質確認 — ${deck.title}`,
    '',
    `- 確認日時: ${new Date().toLocaleString('ja-JP')}`,
    `- 枚数: ${rows.length}`,
    `- 文字認識: ${[...new Set(rows.map((r) => r.engine).filter(Boolean))].join('・') || '—'}`,
    `- 判定: ok ${rows.filter((r) => r.status === 'ok').length} ／ 要確認 ${rows.filter((r) => r.status === 'warn').length} ／ 不一致 ${rows.filter((r) => r.status === 'fail').length}`,
    '',
    '| No | 型 | 判定 | 文字の一致 | 指摘 | 点検 |',
    '|---|---|---|---|---|---|',
  ];
  for (const r of rows) {
    const score = r.score == null ? '—' : r.score.toFixed(3);
    lines.push(`| ${pad2(r.index)} | ${r.layout} | ${MARK[r.status] || r.status} | ${score} | ${r.issues.length} | ${r.lint.length} |`);
  }
  const detail = rows.filter((r) => r.issues.length || r.lint.length);
  if (detail.length) {
    lines.push('', '## 指摘の詳細');
    for (const r of detail) {
      lines.push('', `### ${pad2(r.index)} ${r.layout}`);
      r.issues.forEach((i) => lines.push(`- ${i}`));
      r.lint.forEach((i) => lines.push(`- 点検: ${i}`));
    }
  }
  const reviews = rows.filter((r) => r.review?.length && r.status !== 'none');
  if (reviews.length) {
    lines.push('', '## 目で確かめること', '', '文字認識では確かめられない点です。`build/slides/NN.png` を開いて確かめてください。');
    for (const r of reviews) {
      lines.push('', `### ${pad2(r.index)} ${r.layout}`);
      r.review.forEach((i) => lines.push(`- [ ] ${i}`));
    }
  }
  lines.push('', '## 直し方', '', '- 文字の一部が違う: `deck.mjs fix <deck.json> <No> "「誤」を「正」に直す"`', '- 構図や写真を変えたい: deck.json を直して `deck.mjs build <deck.json> --only <No>`（内容が変わった枚だけ作り直す）', '- 同じ内容で引き直す: `deck.mjs build <deck.json> --only <No> --force`', '- Codex の内蔵画像生成で作っている場合: fix の代わりに `deck.mjs edit-job`、build の代わりに `deck.mjs jobs`（`--only <No> --force` も同じ）→ image_gen で生成 → `deck.mjs ingest`');
  const path = resolve(buildDir, 'qa.md');
  writeFileSync(path, `${lines.join('\n')}\n`);
  return path;
}
