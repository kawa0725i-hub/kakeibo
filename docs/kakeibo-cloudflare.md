# 本番の準備（Cloudflare と Discord）

1回だけ行う。PCには何も入れない。全部ブラウザでできる。お金はかからない。

画面のボタンの名前は変わることがある。違っていたら、似た名前を探す。

## 1. Cloudflare に登録する

https://dash.cloudflare.com/sign-up で、メールアドレスとパスワードを決める。無料（Free）のままでよい。カードの登録を求められたら、進まずにやめる。

## 2. 送り出し用の鍵を作る

GitHub から自動で送り出すときに使う。標準の鍵にはデータベースの権限が入っていないので、自分で作る。

1. 右上の人のマーク →「プロフィール」→「API トークン」→「トークンを作成する」
2. 「Cloudflare Workers を編集する」のひな形を選ぶ
3. アクセス許可に「アカウント」「D1」「編集」を1行足す
4. アカウントとゾーンは、自分のもの全部を選んで作る

出てきた文字は、誰にも見せない。コミットもチャットもしない。

## 3. GitHub とつなぐ

1. 「Workers & Pages」→「アプリケーションを作成する」→ GitHub の `kakeibo` を選ぶ。GitHub の画面では、`kakeibo` だけを許可する
2. 名前は `kakeibo`、デプロイコマンドは `npm run deploy` にする
3. API トークンは、2 で作ったものを選ぶ
4. 送り出す。データベースと、毎晩22時の時計も自動でできる

終わると `https://kakeibo.○○.workers.dev` という住所が決まる。これから先は、GitHub の main に送るたびに自動で新しくなる。

## 4. Discord にアプリを登録する

1. https://discord.com/developers/applications で「New Application」を押し、名前を「家計簿」にする
2. 「OAuth2」の「Redirects」に `https://kakeibo.○○.workers.dev/login/discord/callback` を足す
3. 同じ画面の Client ID と Client Secret を、次の 5 で使う
4. 自分の Discord のユーザーIDを調べる。Discord の設定 →「詳細設定」→「開発者モード」をオンにして、自分の名前を右クリック（スマホは長押し）→「ユーザーIDをコピー」

## 5. Cloudflare に入れる

`kakeibo` の「設定」→「変数とシークレット」に、3つ足す。

| 名前 | 種類 | 中身 |
|---|---|---|
| `DISCORD_CLIENT_ID` | テキスト | Client ID |
| `DISCORD_CLIENT_SECRET` | シークレット | Client Secret。誰にも見せない |
| `ADMIN_DISCORD_ID` | テキスト | 自分のユーザーID。この人が管理者になる |

## 6. 確かめる

1. 住所を開いて「Discordでログイン」を押す。自分はすぐ使える
2. 設定に「使う人の管理」が出ていれば成功
3. 友達には住所を送る。ログインしたら「使う人の管理」で許可する

## 困ったとき

- **送り出しが権限のエラーで止まる**：2 の鍵に D1 の「編集」があるか、3 でその鍵を選んだかを確かめる
- **データをまちがって消した**：「ストレージとデータベース」→ D1 →`kakeibo` →「Time Travel」で、7日前までの時刻に戻せる。全員のデータが戻るので、友達に先に伝える
- **うまく動かない**：`kakeibo` の「ログ」に理由が出る。金額や店名は書かれない
