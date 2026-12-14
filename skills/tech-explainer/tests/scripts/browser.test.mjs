// Chrome の探し方（scripts/lib/browser.mjs の findChrome・launchOptions）。PUPPETEER_EXECUTABLE_PATH を入れなくても、Mac の標準の場所の
// Google Chrome を使う（puppeteer に同梱の Chrome for Testing は版が人ごとに違い、絵が少し変わるため。作った人の Mac も標準の場所の Chrome で撮っている）
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, launchOptions, puppeteerCandidates, ffmpegPath, ffprobePath, MAC_CHROME } from '../../scripts/lib/browser.mjs';

const HOME = '/Users/someone';
const inHome = `${HOME}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`;
const has = (...paths) => p => paths.includes(p);

describe('findChrome', () => {
  test('PUPPETEER_EXECUTABLE_PATH があれば、場所が無くてもそれを使う（入れた人の指定が勝つ）', () => {
    const r = findChrome({ env: { PUPPETEER_EXECUTABLE_PATH: '/x/chrome', CHROME_PATH: '/y/chrome' }, exists: has(MAC_CHROME), home: HOME });
    assert.deepEqual(r, { path: '/x/chrome', from: 'PUPPETEER_EXECUTABLE_PATH' });
  });

  test('次は CHROME_PATH（手本の録画の道具が使っていた名前）', () => {
    assert.deepEqual(findChrome({ env: { CHROME_PATH: '/y/chrome' }, exists: has(MAC_CHROME), home: HOME }), { path: '/y/chrome', from: 'CHROME_PATH' });
  });

  test('環境変数が無ければ、/Applications の Google Chrome → ~/Applications の Google Chrome の順に探す', () => {
    assert.deepEqual(findChrome({ env: {}, exists: has(MAC_CHROME, inHome), home: HOME }), { path: MAC_CHROME, from: 'Mac の標準の場所' });
    assert.deepEqual(findChrome({ env: {}, exists: has(inHome), home: HOME }), { path: inHome, from: 'Mac の標準の場所' });
  });

  test('どこにも無ければ null（puppeteer に同梱の Chrome に任せる）', () => {
    assert.equal(findChrome({ env: {}, exists: () => false, home: HOME }), null);
  });
});

describe('launchOptions', () => {
  test('見つけた Chrome を executablePath に入れる。ほかの値はそのまま', () => {
    const opts = { headless: true, args: ['--x'] };
    assert.deepEqual(launchOptions(opts, { env: {}, exists: has(MAC_CHROME), home: HOME }), { ...opts, executablePath: MAC_CHROME });
    assert.deepEqual(opts, { headless: true, args: ['--x'] });
  });

  test('見つからなければ executablePath を付けない', () => {
    assert.deepEqual(launchOptions({ headless: true }, { env: {}, exists: () => false, home: HOME }), { headless: true });
  });
});

describe('puppeteerCandidates', () => {
  test('PUPPETEER_PATH → 名前 → 決まった置き場所 → npm root -g（nvm などで人ごとに違う所）の順', () => {
    const c = puppeteerCandidates({ env: { PUPPETEER_PATH: '/p/puppeteer.js' }, home: HOME, npmRoot: '/n/lib/node_modules' });
    assert.equal(c[0], '/p/puppeteer.js');
    assert.equal(c[1], 'puppeteer');
    assert.equal(c.at(-1), '/n/lib/node_modules/puppeteer/lib/esm/puppeteer/puppeteer.js');
    assert.equal(puppeteerCandidates({ env: {}, home: HOME }).length, c.length - 2);
  });
});

describe('ffmpegPath・ffprobePath', () => {
  test('声の道具と同じ探し方（TE_FFMPEG・TE_FFPROBE が勝つ）。render・narrate-mix と doctor が同じ ffmpeg を使う', () => {
    assert.equal(ffmpegPath({ TE_FFMPEG: '/x/ffmpeg', PATH: '' }), '/x/ffmpeg');
    assert.equal(ffprobePath({ TE_FFPROBE: '/x/ffprobe', PATH: '' }), '/x/ffprobe');
  });
});
