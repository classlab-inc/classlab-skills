// 実際の画面を合成する型（lib/layouts/capture.mjs）のサンプル。layouts.test.mjs の SAMPLES にも入れる。
// 中身は 2026-12 の AI 重説の製品説明資料で、スキルの外の合成スクリプトで作っていた枚（書類の取り込み画面）。

export const CAPTURE_SAMPLES = {
  capture: {
    layout: 'capture',
    heading: '書類を入れるだけ',
    image: 'captures/upload.png',
    callouts: [
      { n: 1, text: '書類をここに置く', box: { x: 10, y: 20, w: 50, h: 40 } },
      { n: 2, text: '読み取りを始める', box: { x: 70, y: 80, w: 25, h: 12 } },
    ],
    side: ['PDFも写真も読める'],
  },
};
