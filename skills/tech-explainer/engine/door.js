/* 解説動画エンジンの章の扉（engine/door.js）。engine.js から分けた（1 ファイル 800 行まで）。場面の書き方は engine.js の ■ 章の扉。
 * 上から: 章の番号「章 N / total」・題・bridge（前の章の困りごと → この章で足すもの。声で読む）・全体の章の帯（今の章が光る）。
 * 動き（時刻だけで決まる）: 今の章の印が前の章から今の章へ動き（0〜0.7 秒）、着くと今の章の帯が強調の色になる。題は 0.1 秒、bridge は 0.4 秒から出る。
 * engine.js の boot が buildDoor・renderDoor を呼ぶ（扉の長さと声は engine.js の normalizeScene・DOOR）。build・ブラウザとも engine.js より先に読み込む
 */
(function (global) {
  'use strict';
  const LIB = global.EP.lib;
  const { ease, lerp, rgbStr, rich, el } = LIB;
  const STRIP = { x: 360, w: 1200, gap: 16, dot: 30 };
  function stripCenter(i, n) {
    const seg = (STRIP.w - STRIP.gap * (n - 1)) / n;
    return i < 1 ? 0 : (seg + STRIP.gap) * (i - 1) + seg / 2;
  }
  function buildDoor(sc, total) {
    const d = sc.door, no = Number(sc.no) || 0;
    const root = el('div', 'scene door');
    root.dataset.key = sc.key;
    const num = el('div', 'door-no', `<span>章 ${no} / ${total}</span>`);
    const ttl = el('div', 'door-ttl', rich(d.title));
    const br = el('div', 'door-br', rich(d.bridge));
    const strip = el('div', 'door-strip');
    const segs = [];
    for (let i = 1; i <= total; i++) {
      const sg = el('div', `ds${i < no ? ' past' : ''}`, `<div class="ds-bar"></div><div class="ds-no">${i}</div>`);
      strip.appendChild(sg);
      segs.push(sg);
    }
    const dot = el('div', 'door-dot');
    strip.appendChild(dot);
    [num, ttl, br, strip].forEach(x => root.appendChild(x));
    const cur = segs[no - 1];
    return { door: true, sc, total, el: root, num, ttl, br, strip, dot, bar: cur ? cur.firstChild : null, curNo: cur ? cur.lastChild : null };
  }
  function renderDoor(L, c) {
    const no = Number(L.sc.no) || 0;
    const p = ease(c / 0.7), lit = ease((c - 0.5) / 0.3);
    L.dot.style.left = `${(lerp(stripCenter(no - 1, L.total), stripCenter(no, L.total), p) - STRIP.dot / 2).toFixed(2)}px`;
    if (L.bar) {
      L.bar.style.background = rgbStr(LIB.mixColor('white', 'accent', lit));
      L.bar.style.borderColor = rgbStr(LIB.mixColor('gray', 'ink', lit));
      L.curNo.style.color = rgbStr(LIB.mixColor('gray', 'ink', lit));
    }
    const tq = ease((c - 0.1) / 0.45), bq = ease((c - 0.4) / 0.45);
    L.ttl.style.opacity = tq.toFixed(3);
    L.ttl.style.transform = tq < 1 ? `translateY(${(18 * (1 - tq)).toFixed(2)}px)` : '';
    L.br.style.opacity = bq.toFixed(3);
    return -1;
  }
  // __steps() の扉の 1 行（index 0。narrate-mix は timing.json の step 0 の声をここに置く。same-frame はこの motion の途中も撮る）
  const DOOR_MOTION = [{ do: 'move', on: 'door-dot', at: 0, dur: 0.7 }, { do: 'pop', on: 'door-title', at: 0.1, dur: 0.45 }, { do: 'pop', on: 'door-bridge', at: 0.4, dur: 0.45 }];

  global.EP.door = { buildDoor, renderDoor, DOOR_MOTION };
})(typeof window !== 'undefined' ? window : globalThis);
