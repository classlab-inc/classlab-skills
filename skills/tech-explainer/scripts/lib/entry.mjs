// スクリプトが直接呼ばれたか（node scripts/build.mjs …）。import されたとき（テスト・expand.mjs が build.mjs を読む）は main を動かさない。
// 実体のパスで比べる: 別名を通るパス（シンボリックリンク・macOS の /tmp → /private/tmp）で呼ぶと、process.argv[1] は呼んだ字のまま、
// import.meta.url は実体のパスになる。字で比べていたので一致せず、何も書かずに exit 0 で終わった（2026-12-09 のレビュー）
import { existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// metaUrl は呼ぶ側の import.meta.url。argv[1] が無い・ファイルでない（node -e の引数など）なら直接呼ばれていない
export function isEntry(metaUrl) {
  const arg = process.argv[1];
  return Boolean(arg) && existsSync(arg) && realpathSync(arg) === realpathSync(fileURLToPath(metaUrl));
}
