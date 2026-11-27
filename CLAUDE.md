# task-cli プロジェクト

Claude Code の各機能を体験するためのデモ用プロジェクトです。
中身は「タスク管理CLI」（TypeScript / Node.js）です。

> このファイル（CLAUDE.md）は、Claude Code がセッション開始時に**自動で読み込む**
> プロジェクトの常設メモリです。ここに書いたことは、毎回指示しなくても守られます。

## プロジェクト概要

- 言語: TypeScript（Node.js の型ストリッピングで `.ts` を直接実行）
- エントリポイント: [src/index.ts](src/index.ts)
- データ保存: [data/tasks.json](data/tasks.json)
- ビルド不要。`node src/index.ts <コマンド>` で動く。

## コマンド

- 実行: `npm run task -- <コマンド>`（例: `npm run task -- list`）
- テスト: `npm test`
- 型チェック: `npm run typecheck`（初回のみ `npm install` が必要）

## アーキテクチャ / 用語

以下は CLAUDE.md の `@` インポート機能で取り込んでいます（最大4階層まで再帰展開されます）。

@.claude/architecture.md

## 守ってほしいこと（プロジェクト規約）

コーディング規約・Git規約は **Rules** として [.claude/rules/](.claude/rules/) に置いてあり、
Claude Code が自動でロードします（CLAUDE.md から取り込んでいるわけではありません）。

- `.claude/rules/coding-style.md` … `paths` 指定により `src/**/*.ts` を読む・書く・編集するときにロード
- `.claude/rules/git-style.md` … `paths` なしのため常時ロード

## 決定事項（コードからは読み取れない前提）

- 日時は保存時は UTC（ISO 8601）のまま、**ユーザーに表示するときは日本時間（JST）**に変換し、
  `2026/06/30 09:00` の形式で表示する。利用者が全員日本国内にいるため。
- タスクID は**欠番を再利用しない**。将来 `delete` を入れた後も、過去に使ったIDを別タスクに
  振り直さない（外部のメモや会話で「#3」と参照されているため、意味が変わると混乱する）。

## 作業の進め方

- ソースを変更したら、最後に `npm test` を実行して結果を報告してください。
  デモ参加者が変更の正しさをその場で確認できるようにするためです。
- `data/tasks.json` は実データなので、中身の変更は CLI（`npm run task -- add ...` など）経由で
  行ってください。直接編集すると、CLI の検証や採番を通らないデータが混ざるためです。
