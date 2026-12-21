# kakeibo

私生活で使う通知システム。勉強用に作る。

## 概要

ゴミ出し・家事、降雪、サブスクの更新を1つのシステムで管理して、前日の夜にLINEでまとめて通知する。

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
- 当てはまったものをLINEに1通でまとめて送る

## 構成

| 役割 | 使うもの |
|---|---|
| ルールの登録・一覧・削除 | API Gateway + Lambda |
| ルールの保存 | DynamoDB |
| 毎晩の定期実行 | EventBridge Scheduler + Lambda |
| 通知 | LINE Messaging API |
| デプロイ | AWS SAM |

- 言語：Java 21、Amazon Corretto
- フレームワーク：Spring Boot。aws-serverless-java-container でLambda上で動かす
- ビルド：Maven
- 起動の遅さ対策：SnapStart
- API用とチェック用でLambdaを分ける。先にAPIを作って、チェック用は後から足す

## 作る順番

1. ゴミ出し・家事リマインダー
2. 降雪・凍結アラート
3. サブスク・固定費管理

## 秘密情報

- APIキーやLINEのアクセストークンはコミットしない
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

- 今ある家計簿APIをこのシステムに統合するか、サブスクだけこっちで管理するか
- 使う天気API
- 学校のPCで管理者権限が使えるか。使えないと setup.ps1 が動かない
- システム名とリポジトリ名。今は kakeibo
