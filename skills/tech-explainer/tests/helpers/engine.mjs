// テストからエンジンを読む（build と同じ読み方。engine/*.js と engine/figures/*.js を vm で読み、ENGINE_META と EP を返す）。
// 1 回呼ぶごとに新しい vm を作るので、テストの中で型を登録しても、ほかのテストには残らない。
import { loadEngine } from '../../scripts/lib/engine-files.mjs';

export const SCENE_FILE = '01-test.js';

export function engine(explainer) {
  const ctx = loadEngine(explainer || { name: 'テスト', total: 9 });
  return { META: ctx.ENGINE_META, EP: ctx.EP, ctx };
}

// vm の中で作った値は配列・オブジェクトの元（prototype）が違うので、deepStrictEqual で比べる前に、こちらの値に写す
export const plain = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

// 場面の素（SCENES.push に渡すもの）を作る。steps を省くと字幕だけの 1 ステップ
export function scene(extra) {
  return { no: 1, title: '見出し', steps: [{ caption: '字幕です。' }], ...extra };
}
