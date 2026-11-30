// CLI 引数の解析と、generateText に渡す呼び出しオプションへの変換

export const REASONING_LEVELS = ['provider-default', 'none', 'minimal', 'low', 'medium', 'high', 'xhigh'];

const BOOLEAN_FLAGS = new Set(['json', 'web', 'stdin', 'help']);
const VALUE_FLAGS = new Set([
  'model', 'models', 'system', 'file', 'reasoning', 'max-tokens', 'temperature', 'timeout', 'out',
  'provider', 'tag', 'latest',
]);
const REPEATABLE_FLAGS = new Set(['file']);
// Bash ツールの上限 (600s) より短くし、強制終了前に CLI 自身のエラーを返せるようにする
const DEFAULT_TIMEOUT_SEC = 540;
const MS_PER_SEC = 1000;

export function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] === '-h' ? '--help' : argv[i];
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const [key, inlineValue] = arg.slice(2).split(/=(.*)/s);
    if (BOOLEAN_FLAGS.has(key) && inlineValue === undefined) {
      flags[key] = true;
      continue;
    }
    if (!VALUE_FLAGS.has(key)) throw new Error(`不明なフラグ: --${key}`);
    const value = inlineValue ?? argv[i + 1];
    if (value === undefined || (inlineValue === undefined && value.startsWith('--'))) {
      throw new Error(`--${key} には値が必要です（-- で始まる値は --${key}=値 の形で渡す）`);
    }
    if (inlineValue === undefined) i++;
    flags[key] = REPEATABLE_FLAGS.has(key) ? [...(flags[key] ?? []), value] : value;
  }
  return { positional, flags };
}

export function parsePositiveInt(raw, name) {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`--${name} は正の整数で指定してください (受け取った値: ${raw})`);
  return n;
}

function parseFiniteNumber(raw, name) {
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error(`--${name} は数値で指定してください (受け取った値: ${raw})`);
  return n;
}

// 指定されたフラグだけを generateText のオプション名に写す（未指定はプロバイダ既定に任せる）
export function toCallOptions(flags) {
  if (flags.reasoning !== undefined && !REASONING_LEVELS.includes(flags.reasoning)) {
    throw new Error(`--reasoning は ${REASONING_LEVELS.join(' / ')} のいずれかです (受け取った値: ${flags.reasoning})`);
  }
  const timeoutSec = flags.timeout === undefined ? DEFAULT_TIMEOUT_SEC : parsePositiveInt(flags.timeout, 'timeout');
  return {
    ...(flags.system !== undefined && { instructions: flags.system }),
    ...(flags.reasoning !== undefined && { reasoning: flags.reasoning }),
    ...(flags['max-tokens'] !== undefined && { maxOutputTokens: parsePositiveInt(flags['max-tokens'], 'max-tokens') }),
    ...(flags.temperature !== undefined && { temperature: parseFiniteNumber(flags.temperature, 'temperature') }),
    timeoutMs: timeoutSec * MS_PER_SEC,
  };
}
