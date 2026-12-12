// 決まった本数まで同時に走らせる。結果は入力の順。fatal な失敗（利用枠など）が出たら、まだ始めていないものは skipped にする
export async function runPool(items, concurrency, fn) {
  const results = items.map(() => ({ status: 'skipped' }));
  let next = 0;
  let isStopped = false;
  async function worker() {
    while (!isStopped && next < items.length) {
      const i = next++;
      try {
        results[i] = { status: 'ok', value: await fn(items[i], i) };
      } catch (error) {
        results[i] = { status: 'error', error };
        if (error?.fatal) isStopped = true;
      }
    }
  }
  const width = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(Array.from({ length: width }, worker));
  return results;
}
