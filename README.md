<p align="center"><img src="public/icon.svg" alt="がまぐち財布の晃（あきら）" width="112"></p>
<h1 align="center">家計簿アプリ kakeibo</h1>
<p align="center"><b>自堕落な僕でもお金の管理がしたい！</b></p>
<p align="center"><a href="https://kakeibo.kawa0725i.workers.dev/?openExternalBrowser=1"><b>▶ 家計簿を開く</b></a></p>

スマホで使う家計簿のWebアプリ。がまぐち財布の「晃（あきら）」が、お金の使いぐあいに合わせて顔と言葉を変えて教えてくれる。

- 自分と友達、7人ぐらいで使う。家計簿は1人ずつ別々で、お互いに見えない
- お金は一切かけずに動かす
- 勉強用も兼ねて作っている

2026-12-23 から本番で動いている。始められるのは、管理者が招待した人だけ。

## 画面

| ホーム | レシートの読み取り | 年間のグラフ | カテゴリ別 |
|:---:|:---:|:---:|:---:|
| <img src="docs/images/home.png" alt="ホームの画面。晃の顔、使ったお金、残りの予算、カレンダーが出ている" width="200"> | <img src="docs/images/receipt.png" alt="読み取りの確認の画面。レシートの画像の下に、金額と日付が入っている" width="200"> | <img src="docs/images/graph.png" alt="年間のグラフの画面。1月から12月までの出金が棒で並んでいる" width="200"> | <img src="docs/images/category.png" alt="カテゴリ別の画面。食費や交際費ごとの金額と、先月との差が出ている" width="200"> |

| はじめての説明 | PayPayの取り込み | 月ごとの予算 | ニュース |
|:---:|:---:|:---:|:---:|
| <img src="docs/images/tour.png" alt="はじめての説明の画面。登録のボタンだけが光り、晃が使い方を教えている" width="200"> | <img src="docs/images/paypay.png" alt="PayPayの取り込みの画面。スクショから読み取った取引が並んでいる" width="200"> | <img src="docs/images/budget.png" alt="予算の画面。1月だけ金額を変えている" width="200"> | <img src="docs/images/news.png" alt="ニュースの画面。新しくなったところが並んでいる" width="200"> |

金額やお店は、全部作り物。

## できること

| 機能 | 内容 |
|---|---|
| 記録する | 手で入れるか、レシートの写真、画像、PDFから読み取る。読めなかったところには色がつく |
| PayPay | 取引履歴のスクショか、ファイル（CSV）から、まとめて入れる。両方から入れても、同じものは二重に入らない |
| 予算 | 月の予算を決めると、残りと「1日いくらまで」が出る。旅行の月だけ多めにするなど、12か月先まで月ごとに変えられる。使いぐあいで、晃の顔が5つに変わる |
| 見る | カレンダー、月の明細、年間のグラフ、カテゴリ別の合計と先月との差 |
| 探す | 期間、カテゴリ、支払い方法、店名やメモの文字で探す |
| 固定費とサブスク | 決めた日の分を自動で記録する。サブスクは、サービスの一覧から選んで足せる |
| 会社までの交通費 | 1日の金額を決めておき、会社に行った日に押すだけで記録する |
| 毎晩22時の通知 | 今月の支出、予算の残り、明日更新のサブスクなどを、スマホに知らせる。毎月1日は先月のまとめも送る |
| はじめての説明 | 初めて開いた人に、晃が本物のボタンを1つずつ光らせながら教える |
| 使い方の案内 | ホーム画面への追加、通知、レシートの撮り方、PayPayの取り込みを、1手順ずつ絵で見せる |
| ニュース | 新しくなったところを、開いたときに1回だけ知らせる。これまでの分は、設定からいつでも読める |
| 目安箱 | 使いにくいところや、ほしいものを、匿名で書ける。読めるのは管理者だけ |
| 残す | CSVでの書き出しと、バックアップ。バックアップからは元に戻せる |

通知の例

```
今月の支出 27,000円
予算の残り 33,000円
・明日 Netflix更新 1,490円
```

## これから作るもの

家計簿で作ると決めていたものは、2026-12-23 に全部できた。次は、暮らしの通知を足す。

### 家計簿で、まだ確かめていないこと

- [ ] Android の実物で使えるか
- [ ] 本物のPDFの領収書を読めるか
- [ ] 本物のレシートで、どこをよくまちがえるか

### 暮らしの通知

前の日の夜に、まとめて知らせる。

| 種別 | 登録する内容 | 条件の例 |
|---|---|---|
| ゴミ出し | 収集日 | 毎週月・木 |
| 家事 | 周期 | 14日ごと |
| 降雪・凍結 | 降雪量のしきい値 | 翌朝5cm以上 |

```
明日の予定
・燃えるゴミ
・降雪予報 8cm
・Netflix更新 1,490円
```

### 後で足すかもしれないもの

- [レシートの品目ごとに、カテゴリを分けて集計する（Issue 1）](https://github.com/kawa0725i-hub/kakeibo/issues/1)
- Suicaの履歴の取り込み
- カード会社のWeb明細（CSV）の取り込み

## 大事にしていること

- **記録は本人だけのもの**：記録は、本人のスマホで暗号にしてからあずける。管理者にも読めない
- **レシートの画像は外に出さない**：読み取りはスマホの中だけで行う。画像は送らず、保存もしない
- **お金をかけない**：全部を Cloudflare の無料の範囲で動かす。家のPCをつけておく必要もない
- **だれでも使える**：IDとパスワードはスマホに保存でき、次からは選ぶだけ。忘れたときは、管理者が招待を出し直し、本人が「合言葉」（ひらがなの言葉4つ）で決め直す

## しくみ

計算はスマホの中で行い、Cloudflare は暗号になった記録をあずかるだけ。

```mermaid
flowchart LR
  phone["スマホ<br>計算、暗号、レシートの読み取り"]
  subgraph cf["Cloudflare（無料の範囲）"]
    files["画面のファイル"]
    app["Workers<br>ログイン、記録をあずかる"]
    db[("D1<br>データベース")]
    cron["Cron<br>毎晩22時の時計"]
  end
  push["通知の配信元<br>Apple / Google など"]
  files --> phone
  phone <-->|暗号になった記録| app
  app <--> db
  cron --> app
  app -->|中身のない合図| push
  push --> phone
```

| 役割 | 使うもの | 場所 |
|---|---|---|
| 画面 | Vue 3。組み立ては不要 | `public` |
| 記録の計算と暗号 | JavaScript と、ブラウザの暗号の機能 | `public/book` |
| レシートの読み取り | Tesseract.js（写真）、PDF.js（PDF） | `public/receipt` |
| ログイン、記録をあずかる、通知の合図 | Cloudflare Workers と Cron | `server` |
| 保存 | Cloudflare D1。SQLite と同じ書き方のデータベース | `migrations` |
| 自動のテスト | Node.js のテスト機能 | `test` |

直したものはプルリクエストで送る。main にマージすると、Cloudflare が数分で本番も入れ替える。

前は Java（Spring Boot）で作っていた。家のPCをつけっぱなしにしなくて済むように、2026-12-22 に Cloudflare に移した。Java のプログラムは、git の履歴（`303024a`）に残っている。

## 書類

| 書類 | 書いてあること |
|---|---|
| [引継ぎ](docs/kakeibo-handoff.md) | 今の状態と、次にすること。**続きを始めるときは、最初に読む** |
| [要件](docs/kakeibo-requirements.md) | どんな家計簿にしたいか |
| [設計](docs/kakeibo-design.md) | 決まったことと理由、データ、暗号、画面の一覧 |
| [本番の準備](docs/kakeibo-cloudflare.md) | Cloudflare の設定のしかた |
| [AWSに移す案](docs/kakeibo-design-aws.md) | 昔の案。今は使っていない |

## 開発する人へ

Windows 11 と PowerShell 5.1 で、家と別のPCの2台で作業する。

<details>
<summary><b>新しいPCでの準備</b></summary>

1. Git と GitHub CLI を入れる

```
winget install -e --id Git.Git
winget install -e --id GitHub.cli
```

2. GitHub にログインして、プログラムを受け取る

```
gh auth login
gh repo clone kawa0725i-hub/kakeibo
```

3. Git の最初の設定をする

```
git config --global user.name "名前"
git config --global user.email "GitHubの隠し用のアドレス"
git config --global init.defaultBranch main
```

- 隠し用のアドレスは、[GitHubのメールの設定](https://github.com/settings/emails)に出ている `○○@users.noreply.github.com`。自分のアドレスを入れると、コミットの記録に残る
- 本番は GitHub のマージだけで動くので、PCにほかのものを入れなくてよい
- `setup.ps1` と `school` フォルダは、Java と AWS の道具を入れるためのもの。今のアプリでは使わない

</details>

<details>
<summary><b>自分のPCでアプリを動かす</b></summary>

PCで動かして試したいときだけ、Node.js 22 以上がいる。

```
npm install
npm run dev
```

ブラウザで http://localhost:8787 を開く。止めるときは `Ctrl` と `C` を押す。

- 「招待コードを持っている人」を押して `renshuu-renshuu-renshuu` を入れ、IDとパスワードを決める。練習用のコードなので、本番では使えない
- 練習用のデータは `.wrangler` フォルダに入る。コミットには入らない。フォルダを消すと最初からになる

テストだけを動かすとき

```
npm test
```

</details>

<details>
<summary><b>普段の作業</b></summary>

始める前。新しいものを受け取って、作業用の枝を作る

```
git switch main
git pull
git switch -c 枝の名前
```

終わったら。送って、プルリクエストを作る。Node.js を入れてあるPCなら、その前に `npm test` を動かす

```
git add .
git commit -m "何をしたか"
git push -u origin HEAD
gh pr create --web
```

GitHub の画面でマージすると、本番も入れ替わる。main には直接送らない。

</details>

### 秘密の情報

- 管理者のコードは、Cloudflare の画面だけに入れる。コミットもチャットもしない
- 通知の秘密鍵は、アプリが自動で作って Cloudflare のデータベースに置く。人は見ない
- 本物のレシートやPayPayのCSV、スクリーンショットは、リポジトリに入れない
- `.env` と `.dev.vars` は `.gitignore` で除外している

## まだ決めていないこと

- 降雪の予報に使う天気のサービス
- ゴミ出し・降雪も、同じプッシュ通知にするか
- `setup.ps1`、`school` フォルダ、`docs/kakeibo-design-aws.md` を消すか
- システム名とリポジトリ名。今は kakeibo
