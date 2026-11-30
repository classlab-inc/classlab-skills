# Vercel AI Gateway 画像生成モデル横断分析

最終更新: 2026-05-21
対象: Vercel AI Gateway 経由でアクセス可能な全画像生成モデル + multimodal 画像生成 LLM

---

## 1. エンドポイント二系統の整理

AI Gateway は画像生成に **2 つのエンドポイント** を持つ。
スキル `ai-image-gen-pro` の実装方針はこの分岐を理解することから始まる。

```mermaid
flowchart TB
    User[User Prompt + Optional Images]
    Gateway[Vercel AI Gateway<br/>ai-gateway.vercel.sh/v1]
    User --> Gateway

    Gateway --> ImgOnly[Image-only Endpoint<br/>POST /images/generations]
    Gateway --> ChatComp[Chat Completions Endpoint<br/>POST /chat/completions]

    ImgOnly --> BFL[BFL FLUX 系<br/>flux-2-*, flux-kontext-*, flux-pro-1.*]
    ImgOnly --> GPTImg[OpenAI gpt-image-*<br/>1, 1-mini, 1.5, 2]
    ImgOnly --> Seedream[ByteDance Seedream<br/>4.0, 4.5, 5.0-lite]
    ImgOnly --> Recraft[Recraft<br/>v2, v3, v4, v4.1 各種]
    ImgOnly --> Imagen[Google Imagen<br/>imagen-4.0-*]
    ImgOnly --> Grok[xAI Grok Imagine]

    ChatComp --> NanoBanana[Google Nano Banana 系<br/>gemini-2.5-flash-image<br/>gemini-3-pro-image<br/>gemini-3.1-flash-image-preview]
    ChatComp --> GPT5[OpenAI GPT-5.x<br/>image_generation tool 経由]

    style ImgOnly fill:#e1f5e1
    style ChatComp fill:#e1e5ff
```

| エンドポイント | レスポンス形式 | 主な用途 |
|---|---|---|
| `/v1/images/generations` (image-only) | `data[].b64_json` または `data[].url` | 純粋な text-to-image, image-to-image |
| `/v1/chat/completions` (multimodal) | `choices[].message.images[]` または tool result | 対話的編集、reasoning 付き生成、文章+画像 |

---

## 2. モデル一覧 (2026-05 時点・実取得)

### 2.1 Image-only モデル (テキスト→画像専用)

| Provider | Model ID | 価格 | 入力画像 | アスペクト/サイズ |
|---|---|---|---|---|
| BFL | `bfl/flux-2-pro` | 公開 TBD | **multi-ref 最大 9 MP** | 多様, 最大 4 MP |
| BFL | `bfl/flux-2-max` | TBD | 編集対応 | 多様, 4 MP |
| BFL | `bfl/flux-2-flex` | TBD | **multi-ref 最大 10 枚 / 14 MP** | カスタマイズ可 |
| BFL | `bfl/flux-2-klein-4b` | TBD | 編集統合 | 標準 |
| BFL | `bfl/flux-2-klein-9b` | TBD | 編集統合 | 標準 |
| BFL | `bfl/flux-kontext-max` | $0.08/img | 単一参照 | 標準 |
| BFL | `bfl/flux-kontext-pro` | $0.04/img | 単一参照 | 標準 |
| BFL | `bfl/flux-pro-1.0-fill` | $0.05/img | **画像+mask 必須 (inpaint)** | 標準 |
| BFL | `bfl/flux-pro-1.1` | $0.04/img | なし (T2I 専用) | 標準 |
| BFL | `bfl/flux-pro-1.1-ultra` | $0.06/img | なし | 4 MP |
| OpenAI | `openai/gpt-image-1` | input $5/M, output $40/M | あり (multimodal native) | 1024² 系 |
| OpenAI | `openai/gpt-image-1-mini` | input $2/M, output $8/M | あり | 1024² 系 |
| OpenAI | `openai/gpt-image-1.5` | input $5/M, output $32/M | あり | 1536×1024 まで |
| OpenAI | `openai/gpt-image-2` | input $5/M, output $30/M | **あり、input_fidelity=high 固定** | **4096×4096, 16:9 ネイティブ対応** |
| ByteDance | `bytedance/seedream-4.0` | $0.03/img | text/single/multi-image | 標準 |
| ByteDance | `bytedance/seedream-4.5` | $0.04/img | **multi-image 強化** | 4K 対応 |
| ByteDance | `bytedance/seedream-5.0-lite` | $0.035/img | 参照画像 + Web検索 | 標準 |
| Recraft | `recraft/recraft-v4.1-pro` | $0.25/img (vector $0.30) | なし | 標準, **SVG 出力可** |
| Recraft | `recraft/recraft-v4.1` | $0.04/img (vector $0.08) | なし | 標準 |
| Recraft | `recraft/recraft-v4.1-utility-pro` | $0.25/img | なし | 標準 (フラットデザイン特化) |
| Recraft | `recraft/recraft-v4-pro` | $0.25/img | なし | 標準 |
| Recraft | `recraft/recraft-v4` | $0.04/img | なし | 標準 |
| Recraft | `recraft/recraft-v3` | $0.04/img | なし | 標準 (テキスト位置指定可) |
| Recraft | `recraft/recraft-v2` | $0.022/img | なし | 標準 |
| xAI | `xai/grok-imagine-image` | $0.02/img | なし | aspectRatio 指定 (size 不可) |
| Prodia | `prodia/flux-fast-schnell` | TBD | なし | 標準 (高速専用) |

### 2.2 Multimodal LLM (chat-completions 経由で画像出力)

| Provider | Model ID | 価格 | 入力画像上限 | 解像度 |
|---|---|---|---|---|
| Google | `google/gemini-3-pro-image` (Nano Banana Pro) | $0.1344/img (1K/2K), $0.24 (4K) | **最大 14 枚, 7 MB/枚** | 1K, 2K, 4K |
| Google | `google/gemini-3.1-flash-image-preview` (Nano Banana 2) | TBD | 14 枚 | 標準〜2K |
| Google | `google/gemini-2.5-flash-image` (Nano Banana 旧) | $0.039/img | 多枚 | 標準 |
| OpenAI | `openai/gpt-5.4` 等 + `image_generation` tool | tool 経由で gpt-image-* 課金 | tool 経由 | gpt-image-2 仕様 |

---

## 3. 特徴ベンチマーク (用途別)

### 3.1 日本語タイポグラフィ得意度

```mermaid
graph LR
    A[日本語テキスト精度] --> B[★★★★★<br/>gpt-image-2<br/>~99% CJK]
    A --> C[★★★★☆<br/>gemini-3-pro-image<br/>85% Japanese]
    A --> D[★★★★☆<br/>flux-2-flex<br/>typography 特化]
    A --> E[★★★☆☆<br/>gpt-image-1.5<br/>90-95%]
    A --> F[★★★☆☆<br/>recraft-v3/v4.1<br/>多言語 (短文中心)]
    A --> G[★★☆☆☆<br/>flux-2-pro/max<br/>英語強い・日本語弱]
    A --> H[★★☆☆☆<br/>seedream-4.5<br/>非ラテン文字限定的]
    A --> I[★☆☆☆☆<br/>その他]
```

| ランク | モデル | 根拠 |
|---|---|---|
| 1 | `openai/gpt-image-2` | 内部テスト 99%+、CJK/RTL 明確サポート、Thinking mode でレイアウト計画 |
| 2 | `google/gemini-3-pro-image` | 日本語 (漢字+ひらがな+カタカナ) 85%、複雑構成可 |
| 3 | `bfl/flux-2-flex` | タイポ・インフォグラフィック特化、複雑テキストで Pro 超え |
| 4 | `openai/gpt-image-1.5` | テキスト 90-95%、非ラテンも改善 |
| 5 | `recraft/recraft-v4.1` | 多言語短文/中文の位置制御可 (v3 は唯一テキスト位置指定可) |

### 3.2 人物画・フォトリアル

| ランク | モデル | 特徴 |
|---|---|---|
| 1 | `bytedance/seedream-4.5` | **close-up realism 9.4/10**、自然な毛穴・キャッチライト・歯、Flux Pro / Midjourney v6.1 超え |
| 2 | `bytedance/seedream-5.0-lite` | 4.5 比で 2-3× 高速だがスキンテクスチャは 4.5 が上 |
| 3 | `bfl/flux-2-max` | プロ向け最高品質、production-ready |
| 4 | `bfl/flux-2-pro` | 価格性能比トップ、10 秒以下生成 |
| 5 | `openai/gpt-image-2` | 黄色被り解消、リアル写真らしさ |
| 6 | `google/gemini-3-pro-image` | スタジオ品質、studio-level controls |

### 3.3 キャラクター一貫性 (character consistency)

| ランク | モデル | スコア |
|---|---|---|
| 1 | `bfl/flux-kontext-max` | **6 連続編集後も cosine 類似度 0.92+** (競合は 0.80 まで低下) |
| 2 | `bfl/flux-kontext-pro` | Kontext Max と同系、価格半額 |
| 3 | `bytedance/seedream-4.5` | multi-image での顔の一貫性が安定 |
| 4 | `google/gemini-3-pro-image` | 多ターン編集に強い |
| 5 | `bfl/flux-2-pro` | multi-ref 最大 9 MP でレファレンス保持 |

### 3.4 イラスト・ベクター・ロゴ

| ランク | モデル | 特徴 |
|---|---|---|
| 1 | `recraft/recraft-v4.1-pro` | **SVG ベクター直接出力**、レイヤー構造保持、ロゴ・アイコン用 |
| 2 | `recraft/recraft-v4.1-utility-pro` | フラットライティング、シンプル制御シーン |
| 3 | `recraft/recraft-v4.1` | コスパ良好なイラスト生成 |
| 4 | `bfl/flux-2-flex` | UI モックアップ、インフォグラフィック |
| 5 | `google/gemini-3-pro-image` | 多様な編集スタイル |

### 3.5 アダルト / NSFW 対応

```mermaid
graph TD
    NSFW[NSFW 対応度] --> Open[✓ 緩い / 設定可]
    NSFW --> Strict[✗ 厳格]

    Open --> Flux2[bfl/flux-2-*<br/>safetyTolerance 1-5<br/>5 で多くを通過]
    Open --> FluxKontext[bfl/flux-kontext-*<br/>safety_tolerance 0-6, default 2]
    Open --> FluxPro1[bfl/flux-pro-1.*<br/>safety_tolerance 0-6]

    Strict --> GPT[openai/gpt-image-*<br/>OpenAI ポリシー厳格]
    Strict --> Gemini[google/gemini-*<br/>safetyFilterLevel あり]
    Strict --> Imagen[google/imagen-4.0-*<br/>safetyFilterLevel: block_some/block_most]
    Strict --> Recraft[recraft/*<br/>製品向け]
    Strict --> Grok2026[xai/grok-imagine-image<br/>2026/1 以降は Spicy mode 縮小]
    Strict --> Seedream[bytedance/seedream-*<br/>企業向け]

    style Open fill:#fff3cd
    style Strict fill:#f8d7da
```

| モデル | 詳細 |
|---|---|
| `bfl/flux-*` 全般 | `safety_tolerance` 0(厳格)〜6(緩) で制御可。default 2。**部分ヌードまでは 4-5 で通る**。CSAM は事前学習段階でフィルタ済み |
| `xai/grok-imagine-image` | 2025/8 launch 時は Spicy mode で NSFW 可。**2026/1 以降は規制強化**、現在は実質オフ。実在人物の NSFW は全プラン禁止 |
| `openai/gpt-image-*` | OpenAI ポリシー準拠で厳格。アダルト不可 |
| `google/gemini-*` / `imagen-*` | `safetyFilterLevel: block_some / block_most` で制御。アダルトは原則不可 |
| `bytedance/seedream-*` | 企業向けに振っており実質的に厳格 |
| `recraft/*` | デザイン製品向けで実質厳格 |

### 3.6 multi-reference 画像入力対応

| モデル | 上限 | 用途 |
|---|---|---|
| `bfl/flux-2-flex` | **最大 10 枚 / 合計 14 MP** | 最強の multi-ref。タイポ + 参照画像合成 |
| `bfl/flux-2-pro` | **最大 9 MP 合計** | 標準的な multi-ref ワークフロー |
| `bfl/flux-2-max` | 編集対応 | プロ品質の multi-ref |
| `bytedance/seedream-4.5` | multi-image 強化 | キャラ一貫性 + 構図合成 |
| `bytedance/seedream-4.0` | 複数枚対応 | text + single/multi image |
| `google/gemini-3-pro-image` | **最大 14 枚 / 7 MB/枚** | LLM ベースで対話的に統合 |
| `google/gemini-3.1-flash-image-preview` | 14 枚 | 高速 multi-image |
| `bfl/flux-kontext-max/pro` | 単一参照のみ | キャラ一貫性編集 |
| `openai/gpt-image-2` | 単一参照 (input_fidelity=high) | 高忠実度編集 |
| `bfl/flux-pro-1.0-fill` | 画像 + mask | inpainting 専用 |

---

## 4. API パラメータ仕様

### 4.1 image-only エンドポイントの共通仕様

```typescript
POST https://ai-gateway.vercel.sh/v1/images/generations
Headers:
  Authorization: Bearer ${AI_GATEWAY_API_KEY}
  Content-Type: application/json
Body:
  {
    "model": "bfl/flux-2-pro",        // 必須
    "prompt": "...",                   // 必須
    "n": 1,                            // 枚数
    "size": "1024x1024",               // 一部モデル
    "response_format": "b64_json",     // image-only のみ
    "providerOptions": {               // ★プロバイダ固有
      "blackForestLabs": {
        "outputFormat": "jpeg",
        "safetyTolerance": 2
      }
    }
  }
```

### 4.2 プロバイダ別 `providerOptions`

| Provider | キー | パラメータ例 |
|---|---|---|
| Black Forest Labs | `blackForestLabs` | `outputFormat` (jpeg/png), `safetyTolerance` (0-6) |
| Google Vertex (Imagen) | `googleVertex` | `aspectRatio` ('1:1' 等), `safetyFilterLevel` ('block_some' 等) |
| OpenAI | (top-level) | `quality`, `style`, `background` |
| xAI | (size 不可) | `aspectRatio` 必須 |

### 4.3 multimodal (chat-completions) 経由の画像入出力

```typescript
POST /v1/chat/completions
Body:
  {
    "model": "google/gemini-3-pro-image",
    "modalities": ["text", "image"],   // 画像出力を明示
    "messages": [{
      "role": "user",
      "content": [
        { "type": "text", "text": "次の参照画像を 16:9 に合成して..." },
        { "type": "image_url", "image_url": { "url": "data:image/png;base64,..." } },
        { "type": "image_url", "image_url": { "url": "data:image/png;base64,..." } }
      ]
    }]
  }
Response:
  choices[0].message.images[].image_url.url  ← data: URI 形式
```

### 4.4 AI SDK v6 経由 (推奨インターフェース)

```typescript
// image-only モデル
import { experimental_generateImage as generateImage } from 'ai';
const { images } = await generateImage({
  model: 'bfl/flux-2-pro',
  prompt: '...',
  n: 2,
  aspectRatio: '16:9',
});

// multimodal LLM (Nano Banana 系)
import { generateText } from 'ai';
const result = await generateText({
  model: 'google/gemini-3-pro-image',
  messages: [{
    role: 'user',
    content: [
      { type: 'text', text: '...' },
      { type: 'image', image: imageBuffer1 },
      { type: 'image', image: imageBuffer2 },
    ],
  }],
});
const imageFiles = result.files.filter(f => f.mediaType?.startsWith('image/'));
// imageFiles[].uint8Array で書き出し
```

---

## 5. ユースケース → モデル選定マトリクス

```mermaid
flowchart TD
    Start[ユースケース]

    Start --> Q1{日本語<br/>テキスト?}
    Start --> Q2{人物<br/>フォトリアル?}
    Start --> Q3{ロゴ<br/>ベクター?}
    Start --> Q4{multi-ref<br/>合成?}
    Start --> Q5{キャラ<br/>一貫性編集?}
    Start --> Q6{NSFW?}
    Start --> Q7{高速<br/>プロト?}

    Q1 --> M1[1st: gpt-image-2<br/>2nd: gemini-3-pro-image<br/>3rd: flux-2-flex]
    Q2 --> M2[1st: seedream-4.5<br/>2nd: flux-2-max<br/>3rd: gpt-image-2]
    Q3 --> M3[1st: recraft-v4.1-pro<br/>2nd: recraft-v4.1<br/>3rd: flux-2-flex]
    Q4 --> M4[1st: flux-2-flex 10枚/14MP<br/>2nd: gemini-3-pro-image 14枚<br/>3rd: flux-2-pro 9MP]
    Q5 --> M5[1st: flux-kontext-max<br/>2nd: seedream-4.5<br/>3rd: gemini-3-pro-image]
    Q6 --> M6[1st: flux-2-pro+safety_tolerance:5<br/>2nd: flux-kontext-pro+safety_tolerance:6<br/>※ grok は規制で実質不可]
    Q7 --> M7[1st: flux-2-klein-9b 1秒未満<br/>2nd: flux-pro-1.1<br/>3rd: prodia/flux-fast-schnell]
```

### 詳細マトリクス

| ユースケース | 1 位 | 2 位 | 3 位 | 備考 |
|---|---|---|---|---|
| 日本語タイポ広告 | `gpt-image-2` | `gemini-3-pro-image` | `flux-2-flex` | 4096² + 16:9 ネイティブ |
| 日本語サムネ (SNS) | `gemini-3-pro-image` | `gpt-image-2` | `flux-2-pro` + プロンプト工夫 | Nano Banana Pro の日本語 85% |
| 商品写真・人物 | `seedream-4.5` | `flux-2-max` | `gpt-image-2` | 毛穴・スキン |
| キャラ立ち絵連続 | `flux-kontext-max` | `seedream-4.5` | `gemini-3-pro-image` | 6 連続編集で 0.92+ |
| ロゴ・アイコン (SVG) | `recraft-v4.1-pro` | `recraft-v4.1` | `flux-2-flex` | recraft はベクター直出力 |
| インフォグラフィック | `flux-2-flex` | `gemini-3-pro-image` | `gpt-image-2` | Flex は infographics 特化 |
| multi-ref ムードボード | `flux-2-flex` | `gemini-3-pro-image` | `flux-2-pro` | Flex 10 枚/14MP |
| inpainting (部分修正) | `flux-pro-1.0-fill` | `flux-kontext-max` | `gpt-image-2` (edit) | Fill はマスク必須 |
| NSFW (許容範囲内) | `flux-2-pro` (safety=5) | `flux-kontext-pro` (safety=6) | (grok は実質不可) | 部分ヌードまで |
| 高速プロトタイピング | `flux-2-klein-9b` | `flux-pro-1.1` | `gemini-3.1-flash-image-preview` | 1 秒未満 |
| 4K 出力 | `gpt-image-2` (4096²) | `gemini-3-pro-image` (4K) | `flux-pro-1.1-ultra` (4MP) | |
| ukiyo-e / 日本画風 | `gpt-image-2` | `seedream-4.5` | `flux-2-pro` | プロンプト精度依存 |

---

## 6. ai-image-gen-pro 実装方針への提言

### 6.1 推奨アーキテクチャ

```mermaid
graph LR
    CLI[gen.mjs CLI] --> Router{model 判定}

    Router --> ImgOnly[image-only モデル<br/>/images/generations]
    Router --> MultiM[multimodal モデル<br/>/chat/completions]

    ImgOnly --> RefHandler[参照画像配列化<br/>image 単体 or image[] or<br/>providerOptions]
    MultiM --> MsgBuilder[messages[].content[] 構築<br/>type: image_url で複数]

    RefHandler --> Provider{Provider}
    Provider --> BFL[BFL: image_prompts 系]
    Provider --> Seedream[Seedream: image[]]
    Provider --> GPT[OpenAI: image 単一]

    MsgBuilder --> Gemini[Gemini: data URI 14枚]
```

### 6.2 段階的実装ロードマップ

**Phase 1 (現状互換 + 拡張)**
- [x] `--ref <path>` 単数 (現状)
- [ ] `--ref <path>` を繰り返し許容 → 配列化
- [ ] URL 入力対応 (`https://...` を fetch → base64)
- [ ] MIME 自動判定 (jpg/png/webp/heic)
- [ ] `--safety-tolerance <0-6>` for BFL
- [ ] `--aspect-ratio <ratio>` for xAI/Imagen

**Phase 2 (multimodal 対応)**
- [ ] `generate` で gemini-3-* / gemini-2.5-flash-image を検出したら chat/completions に分岐
- [ ] レスポンスから `images[].image_url.url` (data URI) を抽出して保存
- [ ] `--modality` フラグで明示制御

**Phase 3 (AI SDK 移行・任意)**
- [ ] `npm i ai @ai-sdk/gateway` 導入
- [ ] `experimental_generateImage` + `generateText` の両建てラッパ
- [ ] `failover` / `tags` / `user` 等のゲートウェイ機能活用

### 6.3 注意点

1. **gpt-image-2 は input_fidelity が高で固定** → 編集コストが 2-3× ベースラインに跳ねる
2. **gpt-image-2 は透過 PNG 出力不可** → アルファチャネル必要なら gpt-image-1.5 を残す
3. **xAI は `size` 不可、`aspectRatio` のみ**
4. **Grok の NSFW モードは 2026 年初頭で実質撤回** → A 案で `--nsfw` フラグ作っても使えない
5. **FLUX の `safety_tolerance` は数値範囲がモデルにより 0-6 と 1-5 両方ある** → モデル毎にバリデーション必要
6. **multi-ref の渡し方はプロバイダごとに違う** → 公式 docs では `image[]` の統一仕様明示なし、要実機検証

---

## 7. 参考リンク

### 公式
- [Vercel AI Gateway - Image Generation Capabilities](https://vercel.com/docs/ai-gateway/capabilities/image-generation)
- [AI Gateway - Chat Completions Image Generation](https://vercel.com/docs/ai-gateway/capabilities/image-generation/openai)
- [AI Gateway - AI SDK Image Generation](https://vercel.com/docs/ai-gateway/capabilities/image-generation/ai-sdk)
- [BFL FLUX.2 Documentation](https://docs.bfl.ml/flux_2/flux2_overview)
- [BFL FLUX.2](https://bfl.ai/models/flux-2)
- [Nano Banana Pro - Google DeepMind](https://deepmind.google/models/gemini-image/pro/)
- [Gemini 3 Developer Guide](https://ai.google.dev/gemini-api/docs/gemini-3)
- [Recraft V4.1 Release](https://www.recraft.ai/blog/recraft-v4-1-more-beautiful-by-nature)
- [Seedream 5.0 Lite Official](https://www.byteplus.com/en/product/Seedream)

### ベンチマーク / 解説
- [FLUX 2 Models Complete Guide](https://www.fotomanyagi.com/en/blog/flux-2-models-guide)
- [Every FLUX.2 Model Compared - Picsart](https://picsart.com/blog/flux-models-comparison/)
- [FLUX.1 Kontext - KontextBench - arxiv](https://arxiv.org/html/2506.15742v2)
- [GPT Image 2 vs 1.5 - Apiyi](https://help.apiyi.com/en/gpt-image-2-vs-gpt-image-1-5-upgrade-8-features-en.html)
- [Seedream 4.5 Benchmark - z-image](https://z-image.ai/blog/seedream-4-5-benchmark)
- [Nano Banana Pro Capabilities - AI Free API](https://www.aifreeapi.com/en/posts/nano-banana-pro-capabilities)
- [Nano Banana Japanese 85% accuracy](https://www.aifreeapi.com/en/posts/nano-banana-pro-capabilities)
- [FLUX 2 NSFW Adult Content - Picasso IA](https://blog.picassoia.com/flux-2-pro-nsfw-adult-images)
- [Grok xAI NSFW Policy 2026](https://www.atlascloud.ai/blog/guides/grok-xai-nsfw-image-generation-policy)
- [Seedream 4.5 Photorealism - Renderforest](https://www.renderforest.com/blog/seedream-4-5-ai-images-launch-renderforest)
- [Best AI Image Generators 2026 - llm-stats](https://llm-stats.com/leaderboards/best-ai-for-image-generation)

---

## 付録: モデル ID クイックリファレンス

```
# 日本語タイポ
openai/gpt-image-2
google/gemini-3-pro-image
bfl/flux-2-flex

# 人物・フォトリアル
bytedance/seedream-4.5
bfl/flux-2-max

# キャラ一貫性編集
bfl/flux-kontext-max
bfl/flux-kontext-pro

# multi-ref (10 枚〜)
bfl/flux-2-flex
google/gemini-3-pro-image

# ロゴ・SVG
recraft/recraft-v4.1-pro
recraft/recraft-v4.1

# inpaint
bfl/flux-pro-1.0-fill

# 高速
bfl/flux-2-klein-9b
bfl/flux-pro-1.1
prodia/flux-fast-schnell

# NSFW 許容
bfl/flux-2-pro + providerOptions.blackForestLabs.safetyTolerance: 5
bfl/flux-kontext-pro + safety_tolerance: 6
```
