#!/usr/bin/env node
// Slack に投稿する MCP ツールの直前（PreToolUse）に文面を点検する。決まりの本文は slack-post スキル。
// 止める（deny）: リンクになっていない PR・Issue の番号／チャンネルへの 2 行以上の親投稿
// 確かめる（ask）: 全員への通知（@channel・@here・@everyone）
// 編集のツールは番号だけを見る。下書きのツールは見ない。
// 入力が読めないとき・点検が失敗したときは何も出さずに通す（hook の不具合で投稿が止まらないように）。
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const POST_TOOL = /(add_message|send_message|post_message|postmessage|chat_post|schedule_message|reply)/i;
const EDIT_TOOL = /(chat_update|update_message|edit_message)/i;
const REPLY_TOOL = /reply/i;
const DRAFT_TOOL = /draft/i;
const MASS_MENTION = /<!(channel|here|everyone)(\|[^>]*)?>|(?<![\w@])@(channel|here|everyone)(?!\w)/i;
const TEXT_KEYS = ['text', 'message', 'content', 'markdown_text', 'body'];
const THREAD_KEYS = ['thread_ts', 'thread_id', 'threadTs', 'parent_ts'];
const INLINE_TYPES = new Set(['rich_text_section', 'rich_text_quote', 'rich_text_preformatted']);
const RULE = 'slack-post スキルの決まり';

// Block Kit を、行の数え方が送られる文と同じになるように 1 本の文字列にする
function renderBlock(node) {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(renderBlock).filter(Boolean).join('\n');
  if (!node || typeof node !== 'object') return '';
  if (node.type === 'link') return `<${node.url ?? ''}|${node.text ?? ''}>`;
  if (node.type === 'broadcast') return `<!${node.range ?? ''}>`;
  if (typeof node.text === 'string') return node.text; // text・mrkdwn・plain_text
  if (Array.isArray(node.elements)) {
    const sep = INLINE_TYPES.has(node.type) ? '' : node.type === 'context' ? ' ' : '\n';
    return node.elements.map(renderBlock).filter(Boolean).join(sep);
  }
  const parts = [];
  if (node.text && typeof node.text === 'object') parts.push(renderBlock(node.text));
  if (Array.isArray(node.fields)) parts.push(renderBlock(node.fields));
  return parts.filter(Boolean).join('\n');
}

export function extractText(input) {
  let blocks = input?.blocks;
  if (typeof blocks === 'string') {
    try {
      blocks = JSON.parse(blocks);
    } catch {
      blocks = null;
    }
  }
  // blocks があれば blocks だけを使う（text は通知の代わりの文で、同じ内容が重なるため）
  if (Array.isArray(blocks) && blocks.length) return renderBlock(blocks);
  const key = TEXT_KEYS.find((k) => typeof input?.[k] === 'string' && input[k].trim());
  return key ? input[key] : '';
}

export function bareNumbers(text) {
  const stripped = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/<(?:https?:|mailto:|[@#!])[^>\n]*>/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ');
  const found = [...stripped.matchAll(/(?<![\d&#/])#(\d{2,6})(?!\w)/g)]
    .map((m) => m[1])
    .filter((n) => !n.startsWith('0') && !/^(\d)\1+$/.test(n));
  return [...new Set(found.map((n) => `#${n}`))];
}

function isChannel(input) {
  const id = String(input?.channel_id ?? input?.channel ?? '');
  if (/^[CG][A-Z0-9]{6,}$/.test(id) || id.startsWith('#')) return true;
  return /^[a-z0-9][a-z0-9._-]*$/.test(id);
}

function isThreadReply(toolName, input) {
  if (REPLY_TOOL.test(toolName)) return true;
  return THREAD_KEYS.some((k) => typeof input?.[k] === 'string' && input[k].trim() !== '');
}

export function check(toolName, input) {
  const name = String(toolName ?? '');
  if (DRAFT_TOOL.test(name)) return null;
  const isEdit = EDIT_TOOL.test(name);
  if (!isEdit && !POST_TOOL.test(name)) return null;
  const text = extractText(input);
  if (!text.trim()) return null;

  const deny = [];
  const numbers = bareNumbers(text);
  if (numbers.length) {
    deny.push(`リンクになっていない番号: ${numbers.join(', ')} → <URL|#番号 中身の言い換え> の形にする`);
  }
  if (!isEdit && isChannel(input) && !isThreadReply(name, input)) {
    const lines = text.split('\n').filter((l) => l.trim());
    if (lines.length > 1) {
      deny.push(`親投稿が ${lines.length} 行あります → 親は 1 行のタイトルだけにし、本文はスレッドの返信で送る`);
    }
  }
  if (deny.length) return { decision: 'deny', reasons: deny };
  if (MASS_MENTION.test(text)) {
    return { decision: 'ask', reasons: ['全員への通知（@channel・@here）が入っています。緊急かつ重要なときだけ使います'] };
  }
  return null;
}

function main() {
  let result;
  try {
    const payload = JSON.parse(readFileSync(0, 'utf8'));
    result = check(payload?.tool_name, payload?.tool_input ?? {});
  } catch {
    return;
  }
  if (!result) return;
  const head = result.decision === 'deny' ? `Slack への投稿を止めました（${RULE}）` : `Slack への投稿の確認（${RULE}）`;
  const tail = result.decision === 'deny' ? '\n直してから送り直してください。' : '';
  const reason = `${head}\n${result.reasons.map((r) => `・${r}`).join('\n')}${tail}`;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: result.decision, permissionDecisionReason: reason },
    }),
  );
}

function isEntryPoint() {
  try {
    return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isEntryPoint()) main();
