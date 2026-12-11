// 図の型（v6・2026-12-04）: スイムレーン・DFD・Git のブランチ図・ER 図・階層図・業務の全体像・カスタマージャーニー・画面の略図。
// 実体は visual-flow.mjs（流れの図）・visual-struct.mjs（構造の図）・visual-page.mjs（全体像・体験・画面）。
// overview と journey は links(s) で { label, url } を返す（buildSlide が built.links に載せ、仕上げで PDF のリンクにする）。
import { VISUAL_FLOW } from './visual-flow.mjs';
import { VISUAL_PAGE } from './visual-page.mjs';
import { VISUAL_STRUCT } from './visual-struct.mjs';

export const VISUAL = { ...VISUAL_FLOW, ...VISUAL_STRUCT, ...VISUAL_PAGE };
