// check.mjs が動きの途中を調べる時刻（ブラウザを使わない計算だけ。テストから呼べるように分けた）。
//   ステップの頭＋0.12 秒（切り替えの途中）と、move・pop・packet・reorder の 1/3 と 2/3。札〈label〉のある線の packet（onLabel）は、
//   線の真ん中〈札の所〉を通る時刻も（halfQ[ease] は、進みが 0.5 になる動きの割合。ease が無ければ inOut）。
//   0.05 秒より近い時刻はまとめ、ステップの終わりの EPS 秒前より後は撮らない（終わりの姿は別に撮る）
export const EPS = 0.04;                                  // ステップの終わりの何秒前を「終わりの姿」として撮るか
export const MID_KINDS = ['move', 'pop', 'packet', 'reorder'];
export const MERGE = 0.05;                                // これより近い時刻は 1 つにまとめる（秒）
export const SWITCH_AT = 0.12;                            // ステップの頭から、切り替えの途中を撮るまで（秒）

export function midTimes(st, halfQ) {
  const ts = [st.start + SWITCH_AT];
  (st.motion || []).forEach(m => {
    if (!MID_KINDS.includes(m.do) || !(m.dur > 0)) return;
    ts.push(st.start + m.at + m.dur / 3, st.start + m.at + m.dur * 2 / 3);
    if (m.do === 'packet' && m.onLabel) ts.push(st.start + m.at + m.dur * (halfQ[m.ease] || halfQ.inOut));
  });
  const out = [];
  ts.filter(t => t < st.end - EPS).sort((a, b) => a - b).forEach(t => { if (!out.length || t - out[out.length - 1] >= MERGE) out.push(t); });
  return out;
}
