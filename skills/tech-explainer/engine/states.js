/* 解説動画エンジンの状態の積み上げ（engine/states.js）。engine.js から分けた（1 ファイル 800 行まで）。
 * 状態の名前（SKINS・STATES）と set の値の分け方（stateParts）、バッジ・状態バッジ・帯の同じものの見分け（badgeKey など）と、
 * resolveScene（場面の最初の姿と、ステップごとの終わりの姿を積み上げる。DOM は使わない）。engine.js の buildScene・renderScene が使う。
 * 全部が時刻だけで決まる（どのステップへ飛んでも同じ姿）。build・ブラウザとも engine.js より先に読み込む（scripts/lib/engine-files.mjs）
 */
(function (global) {
  'use strict';
  const SKINS = ['idle', 'next', 'active', 'done', 'problem', 'plain'];
  const STATES = SKINS.concat(['dim', 'show', 'hide', 'redraw']);
  // set の値（'done+dim' のように '+' で重ねられる）を部品に分ける
  const stateParts = v => String(v == null ? '' : v).split('+').map(s => s.trim()).filter(Boolean);
  const badgeKey = b => [b.on, b.text || '', b.pos || '', b.tone || 'dark', b.icon || '', b.at == null ? '' : b.at, b.dx || 0, b.dy || 0].join('|');
  const statusKey = s => (s ? [s.text, s.tone || 'dark', s.icon || ''].join('|') : '');
  const bandKey = b => (b ? [b.text, b.mark || ''].join('|') : '');
  const untilOk = (b, no) => b.until === 'end' || (typeof b.until === 'number' && b.until >= no);
  // ---------------------------------------------------------------- 状態を積み上げる（ステップごとの最終の状態）
  // P: motion の計画（最初に pop で出すものは最初は出さない・pop / grow / type はそのものを出す・線の grow は active にして伸ばす）
  function applyMotionState(s, next, prev, edgeIds) {
    const drawDur = {}, drawEase = {}, delay = {};
    (s.motion || []).forEach(m => {
      const e = next[m.on];
      if (!e) return;
      if (m.do === 'pop') next[m.on] = { ...e, vis: !m.out };
      else if (m.do === 'type' || (m.do === 'grow' && !edgeIds.has(m.on))) next[m.on] = { ...e, vis: true };
      else if (m.do === 'grow') {
        if (!(s.set && m.on in s.set)) {
          const again = prev[m.on].skin === 'active' && prev[m.on].vis;
          next[m.on] = { ...e, skin: 'active', dim: false, vis: true, rd: again ? (e.rd || 0) + 1 : (e.rd || 0) };
        }
        delay[m.on] = m.at;
        drawDur[m.on] = m.dur;
        drawEase[m.on] = m.ease;
      }
    });
    return { drawDur, drawEase, delay };
  }
  function resolveScene(sc, P) {
    const lines = [];
    sc.nodes.forEach(n => global.EP.lib.subLines(n).forEach(l => lines.push({ ...l, parent: n.id }))); // aside も行として持つ（lib.js の subLines）
    const edgeIds = new Set(sc.edges.map(e => e.id));
    // label の差し替え: ノードごとに字の候補を並べ、状態には何番目を出すか（lv）を持つ
    const variants = {};
    sc.nodes.forEach(n => { variants[n.id] = [{ text: n.label == null ? '' : String(n.label), size: n.size, mark: n.mark }]; });
    const variantIndex = (id, v) => {
      const spec = typeof v === 'object' && v ? { text: v.text == null ? '' : String(v.text), size: v.size, mark: v.mark } : { text: String(v == null ? '' : v) };
      const list = variants[id];
      let i = list.findIndex(x => x.text === spec.text && (x.size || 0) === (spec.size || 0) && (x.mark || '') === (spec.mark || ''));
      if (i < 0) { list.push(spec); i = list.length - 1; }
      return i;
    };
    const init = {};
    const shownAtFirst = (id, hidden) => !hidden && !P.initHidden.has(id);
    const skin0 = x => (SKINS.includes(x.state) ? x.state : 'idle'); // 最初の状態（state。図の型の箱と線は plain）
    sc.nodes.forEach(n => { init[n.id] = { skin: skin0(n), dim: false, vis: shownAtFirst(n.id, n.hidden), lv: 0 }; });
    sc.edges.forEach(e => { init[e.id] = { skin: skin0(e), dim: false, vis: !e.hidden, rd: 0 }; });
    lines.forEach(l => { init[l.id] = { skin: 'base', dim: false, vis: shownAtFirst(l.id, l.hidden) }; });
    const frames = [];
    let cur = init, status = null, band = null, carry = [];
    sc.steps.forEach((s, i) => {
      const no = i + 1;
      const next = { ...cur };
      Object.entries(s.set || {}).forEach(([id, v]) => {
        if (!next[id]) return;
        stateParts(v).forEach(part => {
          const e = next[id];
          if (part === 'dim') next[id] = { ...e, dim: true };
          else if (part === 'show') next[id] = { ...e, vis: true };
          else if (part === 'hide') next[id] = { ...e, vis: false };
          else if (part === 'redraw') next[id] = { ...e, skin: 'active', dim: false, vis: true, rd: (e.rd || 0) + 1 };
          else if (SKINS.includes(part)) next[id] = { ...e, skin: part, dim: false, vis: true };
        });
      });
      const mv = applyMotionState(s, next, cur, edgeIds);
      Object.entries(s.label || {}).forEach(([id, v]) => { if (next[id] && variants[id]) next[id] = { ...next[id], lv: variantIndex(id, v) }; });
      if (s.status !== undefined) status = s.status;
      if (s.band !== undefined) band = s.band;
      // until つきのバッジは、そのステップまで持ち越す（同じものを書き直しても 1 つにまとめる）
      carry = carry.filter(b => untilOk(b, no));
      const seen = new Set(), badges = [];
      carry.concat(s.badges || []).forEach(b => { const k = badgeKey(b); if (!seen.has(k)) { seen.add(k); badges.push(b); } });
      carry = carry.concat((s.badges || []).filter(b => b.until != null && untilOk(b, no + 1)));
      frames.push({ st: next, status, band, badges, caption: s.caption || '', delay: { ...(s.delay || {}), ...mv.delay }, drawDur: mv.drawDur, drawEase: mv.drawEase });
      cur = next;
    });
    return { init: { st: init, status: null, band: null, badges: [], caption: '', delay: {}, drawDur: {}, drawEase: {} }, frames, lines, variants };
  }

  global.EP = global.EP || {};
  global.EP.states = { SKINS, STATES, stateParts, badgeKey, statusKey, bandKey, resolveScene };
})(typeof window !== 'undefined' ? window : globalThis);
