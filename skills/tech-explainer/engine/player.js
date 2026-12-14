/* 解説動画エンジンの再生の操作（engine/player.js）。?capture=1 のときは使わない。
 * 前へ・再生/一時停止・次へ・最初から・0.5x/1x/2x のボタン、キー（Space・←・→）、進み具合のバーのクリック、窓に合わせた縮尺、
 * requestAnimationFrame で実時間を engine に渡すループ。時刻の計算と描画は engine.js がする（ここは時刻を進める指示を出すだけ）。
 * build.mjs が engine.js より先に読み込む。engine.js が EP_PLAYER(clock) を呼び、戻り値の sync() でボタンの見た目をそろえる。
 */
(function (global) {
  'use strict';
  function attachPlayer(c) {
    const el = (tag, html) => { const e = document.createElement(tag); if (html != null) e.innerHTML = html; return e; };
    const ctl = el('div');
    ctl.id = 'ctl';
    const btn = (act, html, title) => { const b = el('button', html); b.dataset.act = act; b.title = title; ctl.appendChild(b); return b; };
    btn('restart', c.svgIcon(c.UI_ICON.restart), '最初から');
    btn('prev', c.svgIcon(c.UI_ICON.prev), '前へ（←）');
    const play = btn('toggle', c.svgIcon(c.UI_ICON.play), '再生/一時停止（Space）');
    btn('next', c.svgIcon(c.UI_ICON.next), '次へ（→）');
    const sep = el('div');
    sep.className = 'sep';
    ctl.appendChild(sep);
    const speeds = [0.5, 1, 2].map(v => { const b = btn('speed', `${v}x`, `${v} 倍`); b.dataset.v = v; return b; });
    const act = {
      toggle: () => c.setPlaying(!c.isPlaying()),
      prev: () => { c.setPlaying(false); c.prevStep(); },
      next: () => { c.setPlaying(false); c.nextStep(); },
      restart: () => { c.seek(0); c.setPlaying(true); },
    };
    ctl.addEventListener('click', ev => {
      const b = ev.target.closest('button');
      if (!b) return;
      b.blur();
      if (b.dataset.act === 'speed') c.setSpeed(Number(b.dataset.v)); else act[b.dataset.act]();
    });
    c.frame.appendChild(ctl);

    const fit = () => {
      const s = Math.min(innerWidth / c.W, innerHeight / c.H);
      c.frame.style.transform = `translate(${(innerWidth - c.W * s) / 2}px, ${(innerHeight - c.H * s) / 2}px) scale(${s})`;
    };
    fit();
    addEventListener('resize', fit);
    addEventListener('keydown', ev => {
      const key = ev.code === 'Space' ? 'toggle' : ev.key === 'ArrowLeft' ? 'prev' : ev.key === 'ArrowRight' ? 'next' : null;
      if (!key) return;
      ev.preventDefault();
      act[key]();
    });
    c.frame.addEventListener('click', ev => {
      const bar = ev.target.closest && ev.target.closest('.pg-bar');
      if (!bar) return;
      const L = c.currentScene(), r = bar.getBoundingClientRect();
      c.seek((L.cStart != null ? L.cStart : L.start) + Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * (L.dur != null ? L.dur : L.sc.dur));
    });
    let last = null;
    const tick = now => {
      if (last != null) c.advance((now - last) / 1000);
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);

    const ui = {
      sync() {
        play.innerHTML = c.svgIcon(c.isPlaying() ? c.UI_ICON.pause : c.UI_ICON.play);
        speeds.forEach(b => b.classList.toggle('on', Number(b.dataset.v) === c.getSpeed()));
      },
    };
    ui.sync();
    return ui;
  }
  global.EP_PLAYER = attachPlayer;
})(typeof window !== 'undefined' ? window : globalThis);
