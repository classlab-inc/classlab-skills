# 同梱している外部の部品

文字認識（照合）を Mac・Windows のどちらでも同じに動かすため、次のものを同梱している。どれも改変していない。

| フォルダ | 中身 | 出どころ | ライセンス |
|---|---|---|---|
| `onnxruntime-web/` | `ort.wasm.bundle.min.mjs`・`ort-wasm-simd-threaded.mjs`・`ort-wasm-simd-threaded.wasm`（ONNX Runtime Web 1.31.1 の WebAssembly 版） | npm `onnxruntime-web@1.31.1`（Microsoft） | MIT（`onnxruntime-web/LICENSE`） |
| `ppocr/` | `PP-OCRv5_det_mobile.onnx`（文字の領域の検出）・`PP-OCRv5_rec_mobile.onnx`（文字の認識。中国語・英語・日本語）・`ppocrv5_dict.txt`（認識する文字の一覧） | PaddleOCR PP-OCRv5（PaddlePaddle）を RapidOCR（RapidAI）が ONNX に変換したもの。ModelScope `RapidAI/RapidOCR` の `onnx/PP-OCRv5/det/ch_PP-OCRv5_det_mobile.onnx`・`onnx/PP-OCRv5/rec/ch_PP-OCRv5_rec_mobile.onnx`・`paddle/PP-OCRv5/rec/ch_PP-OCRv5_rec_mobile/ppocrv5_dict.txt`（2026-10-27 取得） | Apache License 2.0（`ppocr/LICENSE`） |

更新するときは同じ場所から取り直し、`scripts/tests` を通し、見本の資料で照合の結果が変わらないことを確かめる。
