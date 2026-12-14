/* 解説動画エンジンのアイコン（engine/icons.js）
 * viewBox 0 0 64 64 の SVG の中身。色は CSS の currentColor（.s 線・.f 塗り）と --ac（.a 強調の塗り。ふつうはテーマの accent）、.w は箱の塗りの色、.o は線つき。
 * 名前の一覧は engine.js の先頭のコメントにもある。足すときはここに足す（build は ENGINE_META.ICON_NAMES で検証する）。
 * stroke-dasharray は形（歯車の歯・メモの点線）のためだけに使う（色は書かない）。
 * build.mjs が最初に読み込む（lib.js がこれを使う）。
 */
(function (global) {
  'use strict';
  const ICONS = {
    person: '<circle class="f" cx="32" cy="15" r="10"/><path class="f" d="M12 58V47a20 20 0 0 1 40 0v11z"/>',
    people: '<circle class="f" cx="44" cy="17" r="8"/><path class="f" d="M28 56v-9a16 16 0 0 1 32 0v9z"/>' +
      '<circle class="f" cx="22" cy="19" r="9" style="stroke:var(--white)" stroke-width="4"/><path class="f" d="M4 58v-9a18 18 0 0 1 36 0v9z" style="stroke:var(--white)" stroke-width="4"/>',
    run: '<circle class="f" cx="42" cy="10" r="6.5"/><path class="s" style="stroke-width:7" d="M38 20L31 37M37 22l9 7 7-4M36 23l-9 2-6-6M31 37l10 8-2 13M31 37l-7 11-11 2"/>' +
      '<path class="s" d="M4 25h11M2 33h14M6 41h10"/>',
    ai: '<path class="s" d="M32 15V8"/><circle class="f" cx="32" cy="6.5" r="4"/><rect class="a o" x="9" y="15" width="46" height="38" rx="11"/>' +
      '<circle class="f" cx="24" cy="32" r="4.5"/><circle class="f" cx="40" cy="32" r="4.5"/><path class="s" d="M25 43h14M4 29v10M60 29v10"/>',
    doc: '<path class="w o" d="M14 6h25l12 12v40H14z"/><path class="s" d="M39 6v12h12"/><path class="s" d="M21 28h22M21 37h22M21 46h14"/>',
    file: '<path class="w o" d="M15 6h23l11 11v41H15z"/><path class="s" d="M38 6v11h11"/><path class="s" d="M27 31l-6 6 6 6M37 31l6 6-6 6"/>',
    lock: '<path class="s" style="stroke-width:5" d="M21 29v-8a11 11 0 0 1 22 0v8"/><rect class="f" x="13" y="28" width="38" height="28" rx="6"/>' +
      '<circle class="w" cx="32" cy="40" r="4.5"/><path class="w" d="M30 42h4v7h-4z"/>',
    search: '<circle class="a" cx="27" cy="27" r="14"/><circle class="s" style="stroke-width:5" cx="27" cy="27" r="16"/><path class="s" style="stroke-width:8" d="M39 39l15 15"/>',
    scissors: '<path class="s" d="M22 42L47 7M42 42L17 7"/><circle class="w o" cx="17" cy="49" r="8"/><circle class="w o" cx="47" cy="49" r="8"/><circle class="f" cx="32" cy="28" r="2.5"/>',
    check: '<path class="s" style="stroke-width:7" d="M11 33l13 13 29-29"/>',
    xcircle: '<circle class="f" cx="32" cy="32" r="27"/><path d="M22 22l20 20M42 22L22 42" style="stroke:var(--white)" stroke-width="6" stroke-linecap="round"/>',
    house: '<path class="w o" d="M14 28v28h36V28"/><path class="s" style="stroke-width:5" d="M7 31L32 9l25 22"/><path class="a o" d="M27 56V41h10v15"/>',
    roof: '<path class="a o" d="M5 46L32 16l27 30z"/><path class="s" d="M3 52h58"/>',
    // 柱: 太い梁（チャコール）の下に、ライムの柱が 2 本、下に床の線（縦棒 3 本だと「Ⅲ」に読めるので 2 本にする）
    pillars: '<rect class="f" x="5" y="9" width="54" height="11" rx="2"/><rect class="a o" x="13" y="20" width="12" height="32" rx="1.5"/>' +
      '<rect class="a o" x="39" y="20" width="12" height="32" rx="1.5"/><path class="s" style="stroke-width:5" d="M5 55h54"/>',
    foundation: '<rect class="a o" x="5" y="24" width="54" height="26" rx="2"/><path class="s" d="M5 37h54M19 24v13M39 24v13M12 37v13M29 37v13M46 37v13"/>',
    note: '<path class="a o" d="M10 10h44v30L40 54H10z"/><path class="s" d="M54 40H40v14"/><path class="s" d="M18 23h26M18 32h16"/>',
    bubble: '<path class="w o" d="M8 11h48v33H29l-13 11V44H8z"/><circle class="f" cx="22" cy="28" r="3.5"/><circle class="f" cx="32" cy="28" r="3.5"/><circle class="f" cx="42" cy="28" r="3.5"/>',
    chat: '<path class="a o" d="M26 7h31v23h-6v8l-9-8H26z"/><path class="w o" d="M7 23h31v23H22l-9 9v-9H7z"/>',
    question: '<circle class="s" cx="32" cy="32" r="26"/><path class="s" style="stroke-width:6" d="M24 25a8 8 0 1 1 12 7c-3 2-4 3.5-4 7"/><circle class="f" cx="32" cy="47" r="3.5"/>',
    pause: '<rect class="f" x="15" y="12" width="12" height="40" rx="3"/><rect class="f" x="37" y="12" width="12" height="40" rx="3"/>',
    stamp: '<circle class="f" cx="32" cy="12" r="7"/><path class="f" d="M28 17h8v12h-8z"/><rect class="f" x="14" y="28" width="36" height="12" rx="3"/><rect class="a o" x="12" y="46" width="40" height="10" rx="3"/>',
    helmet: '<path class="a o" d="M11 42a21 21 0 0 1 42 0z"/><path class="s" style="stroke-width:6" d="M5 46h54"/><path class="f" d="M29 19h6v23h-6z"/>',
    kitchen: '<path class="w o" d="M9 30h46v26H9z"/><path class="s" style="stroke-width:5" d="M5 30h54"/><path class="s" d="M32 30v26M27 41v5M37 41v5"/>' +
      '<path class="s" d="M17 30V18a6 6 0 0 1 12 0v3"/><rect class="a o" x="38" y="19" width="14" height="11" rx="2"/>',
    wallpaper: '<path class="a o" d="M11 22v34h32V22"/><path class="s" d="M19 31l6 6M31 31l6 6M19 44l6 6M31 44l6 6"/><rect class="w o" x="5" y="8" width="54" height="14" rx="7"/><path class="s" d="M52 8v14"/>',
    memo: '<path class="w o" d="M14 6h25l12 12v40H14z"/><path class="s" d="M39 6v12h12"/><path class="s" stroke-dasharray="2 7" opacity="0.5" d="M21 27h22"/><path class="s" d="M21 37h22M21 46h14"/>',
    brush: '<path class="a" d="M6 55c0-4 9-6 19-5s16 2 17 5-7 5-18 5S6 59 6 55z"/><circle class="a" cx="14" cy="44" r="3.5"/><path class="s" style="stroke-width:7" d="M53 7L41 23"/>' +
      '<path class="f" d="M35 18l11 8-5 7-11-8z"/><path class="a o" d="M29 26l11 8-6 10c-3 4-10 0-14-3s-7-8-4-11z"/>',
    folder: '<path class="a o" d="M6 15h19l6 7h27v33H6z"/><path class="s" d="M6 27h52"/>',
    plan: '<rect class="w o" x="12" y="10" width="40" height="48" rx="5"/><rect class="f" x="22" y="5" width="20" height="10" rx="3"/>' +
      '<path class="s" d="M19 28l3 3 6-6M32 28h13M19 40l3 3 6-6M32 40h13M20 51h6M32 51h13"/>',
    terminal: '<rect class="w o" x="5" y="10" width="54" height="44" rx="6"/><path class="s" d="M5 20h54M15 30l8 6-8 6"/><rect class="a o" style="stroke-width:3" x="29" y="39" width="14" height="7" rx="1"/>',
    pencil: '<path class="a o" d="M43 8l13 13-30 30H13V38z"/><path class="s" d="M37 14l13 13"/>',
    invoice: '<path class="w o" d="M14 6h25l12 12v40H14z"/><path class="s" d="M39 6v12h12"/><path class="s" d="M21 22h12M21 32h22M21 40h22"/><rect class="a o" style="stroke-width:3" x="27" y="46" width="18" height="7" rx="1"/>',
    schedule: '<rect class="w o" x="5" y="9" width="54" height="46" rx="5"/><path class="s" d="M5 20h54"/><rect class="a o" style="stroke-width:3" x="11" y="26" width="22" height="7" rx="2"/>' +
      '<rect class="f" x="23" y="36" width="22" height="7" rx="2"/><rect class="a o" style="stroke-width:3" x="35" y="46" width="18" height="5" rx="2"/>',
    eye: '<path class="w o" d="M4 32c8-12 17-18 28-18s20 6 28 18c-8 12-17 18-28 18S12 44 4 32z"/><circle class="a o" cx="32" cy="32" r="9"/><circle class="f" cx="32" cy="32" r="3.5"/>',
    para: '<path class="s" style="stroke-width:5" d="M8 14h48M8 26h48M8 38h48M8 50h30"/>',
    branch: '<path class="s" style="stroke-width:5" d="M32 58V36M32 36L16 18M32 36l16-18"/><path class="f" d="M9 10l15 2-11 11z"/><path class="f" d="M55 10l-15 2 11 11z"/>',
    blocks: '<rect class="a o" x="7" y="7" width="22" height="22" rx="3"/><rect class="w o" x="35" y="7" width="22" height="22" rx="3"/>' +
      '<rect class="w o" x="7" y="35" width="22" height="22" rx="3"/><rect class="w o" x="35" y="35" width="22" height="22" rx="3"/>',
    clock: '<circle class="w o" cx="32" cy="32" r="25"/><path class="s" d="M32 18v15l10 6"/>',
    arrow: '<path class="s" style="stroke-width:6" d="M8 32h42M37 18l14 14-14 14"/>',
    // 技術の図でよく使うもの（構成図・BPMN・DFD など）
    database: '<path class="w o" d="M12 14v36c0 5 9 9 20 9s20-4 20-9V14"/><path class="s" d="M12 27c0 5 9 9 20 9s20-4 20-9M12 39c0 5 9 9 20 9s20-4 20-9"/>' +
      '<ellipse class="a o" cx="32" cy="14" rx="20" ry="8"/>',
    server: '<rect class="w o" x="8" y="8" width="48" height="21" rx="4"/><rect class="w o" x="8" y="35" width="48" height="21" rx="4"/>' +
      '<circle class="a o" style="stroke-width:3" cx="19" cy="18.5" r="4.5"/><circle class="a o" style="stroke-width:3" cx="19" cy="45.5" r="4.5"/><path class="s" d="M32 18.5h15M32 45.5h15"/>',
    cloud: '<path class="a o" d="M17 48a11 11 0 0 1-1-22a15 15 0 0 1 28-5a12 12 0 0 1 4 27z"/>',
    queue: '<rect class="w o" x="4" y="14" width="56" height="30" rx="7"/><rect class="a o" style="stroke-width:3" x="11" y="21" width="10" height="16" rx="2"/>' +
      '<rect class="a o" style="stroke-width:3" x="27" y="21" width="10" height="16" rx="2"/><rect class="f" x="43" y="21" width="10" height="16" rx="2"/><path class="s" d="M12 54h36M42 49l6 5-6 5"/>',
    browser: '<rect class="w o" x="5" y="9" width="54" height="46" rx="5"/><path class="s" d="M5 21h54M13 46h22"/><circle class="f" cx="12" cy="15" r="2.5"/>' +
      '<circle class="f" cx="20" cy="15" r="2.5"/><rect class="a o" style="stroke-width:3" x="13" y="29" width="38" height="9" rx="2"/>',
    phone: '<rect class="w o" x="17" y="4" width="30" height="56" rx="6"/><path class="s" d="M27 10h10"/><rect class="a o" style="stroke-width:3" x="23" y="17" width="18" height="27" rx="2"/>' +
      '<circle class="f" cx="32" cy="52" r="2.5"/>',
    gear: '<circle class="s" style="stroke-width:10;stroke-linecap:butt" stroke-dasharray="8.5 9.564" cx="32" cy="32" r="23"/><circle class="a o" cx="32" cy="32" r="18"/>' +
      '<circle class="w o" cx="32" cy="32" r="7"/>',
    api: '<path class="s" d="M32 19V9M32 55V45M19 32H9M55 32H45"/><circle class="f" cx="32" cy="7" r="4"/><circle class="f" cx="32" cy="57" r="4"/><circle class="f" cx="7" cy="32" r="4"/>' +
      '<circle class="f" cx="57" cy="32" r="4"/><rect class="a o" x="19" y="19" width="26" height="26" rx="5"/><path class="s" style="stroke-width:3" d="M27 28l-4 4 4 4M37 28l4 4-4 4"/>',
  };
  const GLYPH = {
    '✓': '<path class="s" style="stroke-width:8" d="M10 34l14 14 30-31"/>',
    '✕': '<path class="s" style="stroke-width:8" d="M16 16l32 32M48 16L16 48"/>',
    '⏸': ICONS.pause,
  };
  const UI_ICON = {
    restart: '<path class="s" style="stroke-width:6" d="M15 33a17 17 0 1 0 6-14"/><path class="f" d="M9 8v18h18z"/>',
    prev: '<path class="f" d="M46 12L22 32l24 20z"/><rect class="f" x="13" y="12" width="7" height="40" rx="2"/>',
    next: '<path class="f" d="M18 12l24 20-24 20z"/><rect class="f" x="44" y="12" width="7" height="40" rx="2"/>',
    play: '<path class="f" d="M18 10l34 22-34 22z"/>',
    pause: ICONS.pause,
  };
  global.EP_ICONS = { ICONS, GLYPH, UI_ICON };
})(typeof window !== 'undefined' ? window : globalThis);
