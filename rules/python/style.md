---
paths:
  - "**/*.py"
  - "**/*.pyi"
---
# Python

- PEP 8 に従い、整形は black・isort、静的検査は ruff。関数の引数と戻り値には型注釈を付ける。
- 受け渡しのデータは dataclass（変えないものは `frozen=True`）か NamedTuple にする。依存先は Protocol で表す。
- リソースは `with` で扱い、大きなデータはジェネレーターで少しずつ処理する。
- `print()` を残さず、`logging` を使う。
- 秘密情報は環境変数から読み、無ければ起動時に失敗させる（`os.environ["KEY"]`）。静的なセキュリティ検査は bandit。
- 詳しい書き方は python-patterns スキル。
