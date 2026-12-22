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

今は家のつけっぱなしPCで動かす。後でAWSに移せるように作る。

| 役割 | 今（家のPC） | 将来（AWS） |
|---|---|---|
| 画面とAPI | Spring Boot | Lambda |
| 保存 | SQLite | DynamoDB |
| 毎晩の定期実行 | Spring の定期実行 | EventBridge Scheduler + Lambda |
| ログイン | Discord のアカウント | 同じ |
| 外からのつなぎ方 | Tailscale Funnel | Lambda の関数URL |
| 通知 | プッシュ通知（Web Push） | 同じ |
| デプロイ | 自分のPCで組み立てて動かす | GitHub Actions + AWS CloudFormation |

- 画面：スマホ向けWebアプリ。ホーム画面に追加して使う
- 料金：お金は一切かけない。AWSに移すときも、ずっと使える無料枠の中だけで動かす
- 言語：Java 21、Amazon Corretto
- フレームワーク：Spring Boot
- ビルド：Maven
- 引継ぎ：docs/kakeibo-handoff.md。続きを始めるときは、最初に読む
- 設計：docs/kakeibo-design.md。AWSに移すときの設計は docs/kakeibo-design-aws.md

## 作る順番

1. 家計簿。サブスク・固定費管理もここに入る
2. ゴミ出し・家事リマインダー
3. 降雪・凍結アラート

## 秘密情報

- APIキーやWeb Pushの秘密鍵はコミットしない
- .env と .aws-sam/ は .gitignore で除外している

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

3. 管理者のPowerShellで setup.ps1 を実行する。JDK、Maven、AWS CLI、SAM CLI が入る

```
cd C:\Users\ユーザー名\kakeibo
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

4. 普通のPowerShellを開き直して確認する

```
java -version
mvn -v
aws --version
sam --version
```

5. Gitの初期設定とAWSへのログイン

```
git config --global user.name "名前"
git config --global user.email "メールアドレス"
git config --global init.defaultBranch main
aws login
```

### アプリを動かす

```
mvn spring-boot:run
```

ブラウザで http://localhost:8080 を開く。止めるときは `Ctrl` と `C` を押す。

- 今はログインがないので、動かしているPCからしか開けない
- 練習用のデータは practice-data フォルダに入る。コミットには入らない。フォルダを消すと最初からになる
- 毎晩22時に、データのコピーを backup フォルダに作る。30日分残す。練習用は practice-data\backup、本番は `C:\Users\ユーザー名\kakeibo-backup`

テストだけを動かすとき

```
mvn test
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
- 学校のPCで管理者権限が使えるか。使えないと setup.ps1 が動かない
- システム名とリポジトリ名。今は kakeibo
