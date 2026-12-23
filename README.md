# kakeibo

私生活で使う家計簿・通知システム。勉強用に作る。

## 概要

まず家計簿を作る。家計簿の要件は docs/kakeibo-requirements.md にまとめてある。

家計簿が完全に動くようになってから、ゴミ出し・家事、降雪の通知を追加する。前日の夜にまとめて通知する。

通知の例

```
明日の予定
・燃えるゴミ
・降雪予報 8cm
・Netflix更新 1,490円
```

## 機能

| 種別 | 登録する内容 | 条件の例 |
|---|---|---|
| ゴミ出し | 収集日 | 毎週月・木 |
| 家事 | 周期 | 14日ごと |
| サブスク・固定費 | 更新日と金額 | 毎月25日 |
| 降雪 | 降雪量のしきい値 | 翌朝5cm以上 |

## 仕組み

- 通知ルールを1つのテーブルに保存して、種別で分ける
- 毎晩1回、翌日に当てはまるルールを確認する
- 降雪だけは天気APIから予報を取って判定する
- 当てはまったものをプッシュ通知1通にまとめて送る

## 構成

Cloudflare の無料の範囲で動かす。家のPCはつけておかなくてよい。

| 役割 | 使うもの |
|---|---|
| 画面 | Vue 3。組み立ては不要。`public` フォルダ |
| レシートの読み取り | Tesseract.js。使う人のスマホの中。`public/receipt` フォルダ |
| 記録の計算と暗号 | 使う人のスマホの中。`public/book` フォルダ |
| ログイン、暗号にした記録をあずかる | Cloudflare Workers（JavaScript）。`server` フォルダ |
| 保存 | Cloudflare D1（SQLite と同じ書き方のデータベース）。`migrations` フォルダ |
| 毎晩22時に動かす時計 | Workers の Cron |
| ログイン | IDとパスワード。始められるのは、管理者が招待した人だけ |
| 通知 | プッシュ通知（Web Push）。中身はスマホの中で作る |
| 本番に送る | GitHub の main に送ると、Cloudflare が自動で入れ替える |

- 画面：スマホ向けWebアプリ。ホーム画面に追加して使う
- 記録：本人のスマホで暗号にしてからあずける。管理者にも読めない
- 料金：お金は一切かけない
- 引継ぎ：docs/kakeibo-handoff.md。続きを始めるときは、最初に読む
- 設計：docs/kakeibo-design.md
- 本番の準備：docs/kakeibo-cloudflare.md
- 前は Java（Spring Boot）で作っていた。2026-12-22 に Cloudflare に移した。Java のプログラムは、git の履歴（`303024a`）に残っている。docs/kakeibo-design-aws.md は、AWS に移す場合の昔の案

## 作る順番

1. 家計簿。サブスク・固定費管理もここに入る
2. ゴミ出し・家事リマインダー
3. 降雪・凍結アラート

## 秘密情報

- 管理者のコードは、Cloudflare の画面だけに入れる。コミットもチャットもしない
- 通知の秘密鍵は、アプリが自動で作って Cloudflare のデータベースに置く。人は見ない
- .env と .dev.vars は .gitignore で除外している

## 開発環境

- Windows 11、PowerShell 5.1
- 家と学校の2台で作業する

### 新しいPCでの準備

1. GitとGitHub CLIを入れる

```
winget install -e --id Git.Git
winget install -e --id GitHub.cli
```

2. GitHubにログインしてclone する

```
gh auth login
gh repo clone kawa0725i-hub/kakeibo
```

3. Gitの初期設定

```
git config --global user.name "名前"
git config --global user.email "メールアドレス"
git config --global init.defaultBranch main
```

- 本番は GitHub に送るだけで動くので、PCにほかのものを入れなくてよい
- setup.ps1 と school フォルダは、Java と AWS の道具を入れるためのもの。今のアプリでは使わない

### 自分のPCでアプリを動かす

PCで動かして試したいときだけ、Node.js 22 以上がいる。

```
npm install
npm run dev
```

ブラウザで http://localhost:8787 を開く。止めるときは `Ctrl` と `C` を押す。

- 「招待コードを持っている人」を押して `renshuu-renshuu-renshuu` を入れ、IDとパスワードを決める。練習用のコードなので、本番では使えない
- 練習用のデータは .wrangler フォルダに入る。コミットには入らない。フォルダを消すと最初からになる

テストだけを動かすとき

```
npm test
```

### 普段の作業

始める前

```
git pull
```

終わったら

```
git status
git add .
git commit -m "何をしたか"
git push
```

## 未決定

- 使う天気API
- ゴミ出し・降雪の通知もプッシュ通知にするか
- setup.ps1、school フォルダ、docs/kakeibo-design-aws.md を消すか
- システム名とリポジトリ名。今は kakeibo
