// モデル一覧の絞り込み・整形と、生成結果のサマリー化・整形

const TOKENS_PER_MILLION = 1_000_000;
const MS_PER_SEC = 1000;
const COST_DECIMALS = 6;

const providerOf = (model) => model.id.split('/')[0];

// latest はプロバイダごとの件数（全体件数だと新モデル連発のプロバイダが一覧を占有するため）
/**
 * @param {any[]} models
 * @param {{ provider?: string, tag?: string, latest?: number }} [filters]
 */
export function filterLanguageModels(models, { provider, tag, latest } = {}) {
  const sorted = models
    .filter((m) => m.type === 'language')
    .filter((m) => !provider || providerOf(m) === provider)
    .filter((m) => !tag || (m.tags ?? []).includes(tag))
    .toSorted((a, b) => (b.released ?? 0) - (a.released ?? 0));
  if (!latest) return sorted;
  const rankInProvider = (m, index) => sorted.slice(0, index).filter((x) => providerOf(x) === providerOf(m)).length;
  return sorted.filter((m, index) => rankInProvider(m, index) < latest);
}

function perMillion(pricePerToken) {
  return `$${(Number(pricePerToken) * TOKENS_PER_MILLION).toFixed(2)}`;
}

function formatContextWindow(tokens) {
  if (!tokens) return null;
  return tokens >= TOKENS_PER_MILLION ? `ctx ${tokens / TOKENS_PER_MILLION}M` : `ctx ${Math.round(tokens / 1000)}K`;
}

function formatModelLine(model) {
  const { pricing } = model;
  const price = pricing?.input && pricing?.output ? `${perMillion(pricing.input)} / ${perMillion(pricing.output)} per 1M` : null;
  const meta = [price, formatContextWindow(model.context_window), (model.tags ?? []).join(',') || null].filter(Boolean);
  return `- ${model.id}${meta.length ? `  (${meta.join(' · ')})` : ''}`;
}

export function formatModelList(models) {
  const providers = [...new Set(models.map(providerOf))].toSorted();
  const sections = providers.map((p) => [`## ${p}`, ...models.filter((m) => providerOf(m) === p).map(formatModelLine)].join('\n'));
  return [`# AI Gateway 言語モデル (${models.length} models, 新しい順, 価格は input / output)`, ...sections].join('\n\n');
}

export function summarizeResult(result) {
  const gatewayMetas = (result.steps ?? []).map((s) => s.providerMetadata?.gateway).filter(Boolean);
  const costs = gatewayMetas.map((g) => Number(g.cost)).filter(Number.isFinite);
  const usage = result.totalUsage ?? {};
  return {
    text: result.text,
    inputTokens: usage.inputTokens ?? null,
    outputTokens: usage.outputTokens ?? null,
    reasoningTokens: usage.outputTokenDetails?.reasoningTokens ?? null,
    costUsd: costs.length ? Number(costs.reduce((a, b) => a + b, 0).toFixed(12)) : null,
    provider: gatewayMetas.at(-1)?.routing?.finalProvider ?? null,
    generationIds: gatewayMetas.map((g) => g.generationId).filter(Boolean),
  };
}

export function formatAnswer({ modelId, summary, elapsedMs }) {
  const reasoning = summary.reasoningTokens ? ` (reasoning ${summary.reasoningTokens})` : '';
  const footer = [
    `tokens in ${summary.inputTokens ?? '?'} / out ${summary.outputTokens ?? '?'}${reasoning}`,
    summary.costUsd === null ? 'cost 不明' : `$${summary.costUsd.toFixed(COST_DECIMALS)}`,
    `${(elapsedMs / MS_PER_SEC).toFixed(1)}s`,
    ...(summary.provider ? [`via ${summary.provider}`] : []),
  ].join(' · ');
  return `## ${modelId}\n\n${summary.text}\n\n> ${footer}\n`;
}
