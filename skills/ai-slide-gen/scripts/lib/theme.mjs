// テーマの読み込み: 共通設定（config.json）＋ブランド（brands/<id>/brand.json）＋テーマ（themes/<id>/theme.json）を重ねる。
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeVocabulary } from './vocabulary.mjs';

export const SKILL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

export function loadConfig() {
  return readJson(resolve(SKILL_DIR, 'config.json'));
}

export function listThemes() {
  const dir = resolve(SKILL_DIR, 'themes');
  return readdirSync(dir).filter((d) => existsSync(resolve(dir, d, 'theme.json')));
}

function resolveLogos(base, logos) {
  const out = {};
  for (const [shape, tones] of Object.entries(logos || {})) {
    out[shape] = Object.fromEntries(Object.entries(tones).map(([tone, p]) => [tone, resolve(base, p)]));
  }
  return out;
}

export function listBrands() {
  const dir = resolve(SKILL_DIR, 'brands');
  return existsSync(dir) ? readdirSync(dir).filter((d) => existsSync(resolve(dir, d, 'brand.json'))) : [];
}

// ブランドは、deck.json の brand → 環境変数 AI_SLIDE_BRAND → config.json の brand → テーマの既定、の順で決める。
// none はロゴも社名も入れない汎用のブランド（2026-11-29）
export async function loadTheme(id, { brand: brandOverride } = {}) {
  const config = loadConfig();
  const themeId = id || config.defaultTheme;
  const dir = resolve(SKILL_DIR, 'themes', themeId);
  if (!existsSync(resolve(dir, 'theme.json'))) throw new Error(`テーマ ${themeId} がありません（使えるテーマ: ${listThemes().join(', ')}）`);
  const t = readJson(resolve(dir, 'theme.json'));
  const brandId = brandOverride || process.env.AI_SLIDE_BRAND || config.brand || t.brand;
  const brandDir = resolve(SKILL_DIR, 'brands', brandId);
  if (!existsSync(resolve(brandDir, 'brand.json'))) throw new Error(`ブランド ${brandId} がありません（使えるブランド: ${listBrands().join(', ')}）`);
  const brand = readJson(resolve(brandDir, 'brand.json'));
  let layouts = {};
  const override = resolve(dir, 'layouts.mjs');
  if (existsSync(override)) layouts = (await import(pathToFileURL(override).href)).LAYOUTS || {};
  // 参照画像: テーマの references（複数可）、無ければブランドの reference
  const themeRefs = (t.references || []).map((p) => resolve(dir, p));
  const references = themeRefs.length ? themeRefs : brand.reference ? [resolve(brandDir, brand.reference)] : [];
  const referencesByLayout = Object.fromEntries(Object.entries(t.referencesByLayout || {}).map(([k, list]) => [k, list.map((p) => resolve(dir, p))]));
  return {
    ...config,
    ...t,
    id: themeId,
    dir,
    brand: { ...brand, dir: brandDir },
    brandOverridden: brandId !== t.brand,
    name: brand.name,
    product: t.product || brand.name || 'このサービス',
    logos: resolveLogos(brandDir, brand.logos),
    references,
    referencesByLayout,
    limits: { ...config.limits, ...(t.limits || {}) },
    forbiddenWords: [...config.forbiddenWords, ...(t.forbiddenWords || [])],
    v: makeVocabulary(t),
    layouts,
  };
}
