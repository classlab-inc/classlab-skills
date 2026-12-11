// リンクの URL の検査（純粋関数）。型の段階（capture の link）と PDF の注釈の両方で使う。
// http・https だけを通し（javascript: や file: を PDF に入れない）、利用者名・パスワード入りの URL も断る。非 ASCII は % で符号化して返す
export function safeUrl(url) {
  let u;
  try {
    u = new URL(String(url));
  } catch {
    throw new Error(`リンクの url が URL の形ではありません: ${url}`);
  }
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error(`リンクの url は http:// か https:// で始めてください: ${url}`);
  if (u.username || u.password) throw new Error(`リンクの url に利用者名・パスワードを入れないでください: ${u.host}`);
  return u.href;
}
