// 添付ファイル・stdin・プロンプトを AI SDK v7 のユーザーメッセージ content に組み立てる
// 長い参照資料を先に、質問を末尾に置く（多くのモデルで回答精度が上がる並び）

import { basename, extname, isAbsolute, relative, resolve } from 'node:path';

// 外部プロバイダへ送ってはいけない典型的な秘密情報ファイル
const SENSITIVE_EXTENSIONS = new Set(['.pem', '.key', '.p12', '.pfx', '.jks', '.keystore']);
const SENSITIVE_BASENAMES = [
  /^\.env(\..+)?$/,
  /^id_(rsa|ed25519|ecdsa|dsa)/,
  /^\.(netrc|npmrc|pgpass)$/,
  /(credentials|api-key|service-account).*\.json$/i,
];
const ENV_TEMPLATE_BASENAME = /^\.env\.(example|sample|template)$/;
const SENSITIVE_DIRS = new Set(['.ssh', '.aws', '.gnupg', 'credentials']);

export function isSensitivePath(path) {
  const name = basename(path);
  if (ENV_TEMPLATE_BASENAME.test(name)) return false;
  const dirs = path.split(/[\\/]/).slice(0, -1);
  return (
    SENSITIVE_EXTENSIONS.has(extname(name).toLowerCase()) ||
    SENSITIVE_BASENAMES.some((pattern) => pattern.test(name)) ||
    dirs.some((dir) => SENSITIVE_DIRS.has(dir))
  );
}

// ローカルの絶対パス（ユーザー名やディレクトリ構成）をプロバイダに渡さない
export function toDisplayPath(path, cwd) {
  const rel = relative(cwd, resolve(cwd, path));
  return rel.startsWith('..') || isAbsolute(rel) ? basename(path) : rel;
}

const BINARY_MEDIA_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

export function binaryMediaTypeFor(path) {
  return BINARY_MEDIA_TYPES[extname(path).toLowerCase()];
}

function toFilePart({ path, data }) {
  const mediaType = binaryMediaTypeFor(path);
  if (mediaType) return { type: 'file', mediaType, data };
  return { type: 'text', text: `<file path="${path.replaceAll('"', '&quot;')}">\n${data.toString('utf8')}\n</file>` };
}

/** @param {{ prompt: string, files?: { path: string, data: Buffer }[], stdinText?: string }} input */
export function buildUserContent({ prompt, files = [], stdinText }) {
  const hasStdin = typeof stdinText === 'string' && stdinText.trim() !== '';
  return [
    ...files.map(toFilePart),
    ...(hasStdin ? [{ type: 'text', text: `<stdin>\n${stdinText}\n</stdin>` }] : []),
    { type: 'text', text: prompt },
  ];
}
