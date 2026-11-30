---
paths:
  - "**/*.dart"
  - "**/pubspec.yaml"
  - "**/analysis_options.yaml"
  - "**/AndroidManifest.xml"
  - "**/Info.plist"
---
# Dart・Flutter

- 整形は `dart format`。複数行の引数には末尾のカンマを付ける。
- ローカル変数は `final`、定数は `const`。すべて `final` のクラスは `const` コンストラクター。公開 API からは変更できないコレクションを返し、状態の更新は `copyWith()`。
- 命名: 変数は camelCase、型は PascalCase、ファイル名は snake_case、private は `_` で始める。
- `!` は使わず `?.`・`??`・パターンマッチで扱う。`late` は初期化が保証されるときだけ。必須の引数は `required`。
- `catch` には例外の型を書き、`Error` は捕まえない。回復できるエラーは Result 型か sealed クラス。
- Future は `await` するか `unawaited()` を明示する。`await` の後に BuildContext を使う前は `context.mounted` を確かめる。
- import は `package:` で書き、生成ファイル（`.g.dart`・`.freezed.dart`）は手で直さない。
- domain は flutter やデータ層に依存させず、DTO はリポジトリの境界で entity に変換する。画面はリポジトリではなくユースケースを呼ぶ。
- 秘密情報はソースに書かない。実行時の秘密情報とトークンは flutter_secure_storage に置き、本番は HTTPS のみ。ログに秘密情報を出さない。
