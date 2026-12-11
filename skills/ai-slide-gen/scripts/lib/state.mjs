// build/state.json の読み書き（置き換え書き込み）、同時実行の鍵、生成画像のファイル名。
import { existsSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const pad2 = (n) => String(n).padStart(2, '0');
// Windows では、ウイルス対策や OneDrive が書いたばかりのファイルを開いていて、置き換えが一時的に失敗することがある
const BUSY_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);
const REPLACE_RETRIES = 8;
const REPLACE_WAIT_MS = 120;
// これより古い鍵は、処理が途中で止まって残ったものとみなす（Windows では止めたプロセスの番号がすぐ別のプロセスに使われる）
const STALE_LOCK_MS = 60 * 60 * 1000;

const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// tmp で書いたファイルを p に置き換える。使用中で失敗したら少し待ってやり直し、それでもだめなら直接書く
export function replaceFile(tmp, p, content) {
  for (let i = 0; ; i++) {
    try {
      renameSync(tmp, p);
      return;
    } catch (err) {
      if (!BUSY_CODES.has(err.code)) throw err;
      if (i >= REPLACE_RETRIES) {
        writeFileSync(p, content);
        try { unlinkSync(tmp); } catch { /* 一時ファイルが残っても state.json は書けている */ }
        return;
      }
      sleepSync(REPLACE_WAIT_MS);
    }
  }
}

export function loadState(buildDir) {
  const p = resolve(buildDir, 'state.json');
  if (!existsSync(p)) return { slides: {}, totalCost: 0 };
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch (err) {
    throw new Error(`${p} が壊れています（${err.message}）。build/raw/ の画像は残っているので、state.json を消して build し直すと作り直しになります`);
  }
}

export function saveState(buildDir, state) {
  const p = resolve(buildDir, 'state.json');
  const tmp = `${p}.${process.pid}.tmp`;
  const content = JSON.stringify(state, null, 2);
  writeFileSync(tmp, content);
  replaceFile(tmp, p, content);
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

// 鍵の中身（{ pid, at }。古い版は pid だけ）
export function parseLock(text) {
  try {
    const v = JSON.parse(text);
    if (typeof v === 'number') return { pid: v, at: null };
    return { pid: Number(v.pid), at: Number(v.at) || null };
  } catch {
    return { pid: Number(text), at: null };
  }
}

// 鍵を持つプロセスがまだ動いているとみなすか。古すぎる鍵は止まったものとみなす
export function lockHeld({ pid, at }, { alive, now, mtimeMs }) {
  if (!pid || pid === process.pid || !alive(pid)) return false;
  return now - (at ?? mtimeMs) < STALE_LOCK_MS;
}

// 同じ資料を別の deck.mjs が処理中なら止める。止まったプロセスの鍵は引き継ぐ。
export function acquireLock(buildDir) {
  const lock = resolve(buildDir, '.lock');
  const mine = JSON.stringify({ pid: process.pid, at: Date.now() });
  try {
    writeFileSync(lock, mine, { flag: 'wx' });
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
    const held = parseLock(readFileSync(lock, 'utf8'));
    if (lockHeld(held, { alive: isAlive, now: Date.now(), mtimeMs: statSync(lock).mtimeMs })) {
      throw new Error(`別の deck.mjs（pid ${held.pid}）がこの資料を処理中です。終わってから実行してください。ほかに動いていないのにこう出るときは、${lock} を消してからやり直してください`);
    }
    writeFileSync(lock, mine);
  }
  process.on('exit', () => {
    try {
      if (parseLock(readFileSync(lock, 'utf8')).pid === process.pid) unlinkSync(lock);
    } catch {
      // 鍵が既に無い場合は何もしない
    }
  });
}

let seq = 0;
// 毎回別名にする（--force や fix で前の版を上書きしないため）
export function rawPath(buildDir, no, layout, tag) {
  const stamp = `${Date.now().toString(36)}${(seq++).toString(36)}`;
  return resolve(buildDir, 'raw', `${pad2(no)}-${layout}-${tag}-${stamp}.png`);
}
