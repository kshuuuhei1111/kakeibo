# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

必ず日本語で出力してください。

## プロジェクト概要

夫婦2人がLINEを使って家計を共有・管理するBotアプリ。

## 技術スタック

- **Runtime**: Cloudflare Workers（Hono フレームワーク）
- **AI**: Gemini 2.0 Flash（レシートOCR・カテゴリ判定）
- **DB/永続化**: Google Apps Script + Googleスプレッドシート
- **通知**: LINE Messaging API（Reply APIメイン・Push APIは月次のみ）
- **言語**: TypeScript（strict mode）

## ディレクトリ構成

```
kakeibo/
├── src/
│   ├── index.ts              # Honoエントリーポイント・ルーティング・Cronハンドラー
│   ├── handlers/
│   │   ├── webhook.ts        # LINE Webhook受信・署名検証・イベント振り分け
│   │   ├── text.ts           # テキストメッセージ処理（手入力登録・コマンド）
│   │   └── image.ts          # 画像（レシート）処理
│   ├── services/
│   │   ├── gemini.ts         # Gemini API（OCR＋カテゴリ判定）
│   │   ├── line.ts           # LINE Reply/Push API
│   │   └── gas.ts            # GAS WebApp呼び出し（保存・集計取得）
│   ├── parsers/
│   │   └── expense.ts        # テキスト入力パーサー
│   └── types/
│       └── index.ts          # 共通型定義・カテゴリ定数
├── gas/
│   └── Code.gs               # GAS本体（スプレッドシート操作）
├── wrangler.toml
├── .env.example
└── package.json
```

## 設計原則（最重要）

1. **Reply API完結**: 1リクエスト内で署名検証→AI→返信まで完結。Push APIは月次Cronのみ。
2. **非同期保存**: `ctx.waitUntil` でGASへのスプレッドシート保存を非同期化。ユーザーへの返信を先に行い待たせない。
3. **Gemini 1回完結**: OCR＋カテゴリ判定＋JSON出力を1回のAPIコールで完結。
4. **責務分離**: GASは保存・集計のみ（後方支援）。Workersが受信・AI・返信を担う（前線）。

## コマンド

```bash
# 開発サーバー起動
cd kakeibo && npm run dev

# 本番デプロイ
cd kakeibo && npm run deploy

# Cronのローカルテスト
cd kakeibo && npx wrangler dev --test-scheduled

# 型チェック
cd kakeibo && npm run type-check
```

## カテゴリマスタ

`食費 / 日用品 / 交通費 / 外食 / 医療費 / 娯楽 / 光熱費 / 通信費 / その他`

## テキスト入力フォーマット

| 入力例 | 解釈 |
|--------|------|
| `1280` | 金額のみ（カテゴリ=その他） |
| `食費 1280` | カテゴリ + 金額 |
| `昼食 1280 食費` | メモ + 金額 + カテゴリ |
| `昨日 食費 1280` | 日付指定（今日・昨日・MM/DD） |
| `履歴` | 直近10件を表示 |
| `今月` | 今月の集計を表示 |

## 環境変数

Cloudflare Workers の secrets として管理（`wrangler secret put`）。
ローカル開発は `.dev.vars` ファイルを使用（`.env.example` を参照）。
