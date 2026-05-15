# AI Camera Assistant Comparison

画像の Original と「AI カメラ越し」っぽい露出オーバー版を横並びにして 1 枚にまとめるツール。

## 特徴

- 画像処理はすべてブラウザ内 (`canvas` + `getImageData`) で完結し、サーバーに画像を送信しない
- Cloudflare Workers + Hono で 1 つの HTML を返すだけのエッジ配信。大量アクセスでもオリジン負荷ゼロ
- iOS Safari 17.4 未満で `ctx.filter` が動かない問題を避けるため、明るさ・コントラスト・彩度はピクセル直接処理
- Web Share API 対応端末ではそのまま共有、非対応ならダウンロード

## Stack

- pnpm / Node.js v24
- Cloudflare Workers (Wrangler 3)
- Hono 4
- TypeScript 5

## 開発

```sh
pnpm install
pnpm dev         # wrangler dev
pnpm typecheck
pnpm deploy      # wrangler deploy
```

## 構成

- [src/index.ts](src/index.ts) — Worker のエントリ。`/` に対して HTML を 1 本返すだけ
- [wrangler.toml](wrangler.toml) — ルート / カスタムドメイン設定
