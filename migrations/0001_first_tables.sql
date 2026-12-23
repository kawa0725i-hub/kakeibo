-- 使う人。admin は管理者で、1人だけ
create table users (
  id         text    primary key,
  name       text    not null,
  status     text    not null check (status in ('ACTIVE', 'STOPPED')),
  admin      integer not null default 0,
  created_at text    not null
);
create unique index only_one_admin on users (admin) where admin = 1;

-- IDとパスワード。招待コードを使って、本人が決める。パスワードと合言葉そのものは、どこにも入れない。
-- key_by_password と key_by_phrase は、記録の鍵を、パスワードと合言葉のどちらでも開けられるように暗号にしたもの。
-- phrase は、合言葉を記録の鍵で暗号にしたもの。misses と wait_until は、何回もまちがえたときに待ってもらうため
create table accounts (
  user_id         text    primary key references users (id) on delete cascade,
  login_id        text    not null unique,
  proof_hash      text    not null,
  key_by_password text    not null,
  key_by_phrase   text    not null,
  phrase          text    not null,
  misses          integer not null default 0,
  wait_until      text
);

-- 招待コード。1人1つで、使い終わるか、出し直すと前のものは使えなくなる。もとの文字は残さず、計算した値だけを入れる
create table invites (
  user_id    text primary key references users (id) on delete cascade,
  code_hash  text not null unique,
  expires_at text not null
);

-- ログイン中の印。これも、計算した値だけを入れる
create table sessions (
  token_hash text primary key,
  user_id    text not null references users (id) on delete cascade,
  expires_at text not null
);

-- 家計簿。1人1つ。id は記録の鍵から作った印で、ちがう鍵で上書きしないように確かめる。
-- rev は保存した回数。2台で同時に直したときに、片方が消えないようにする
create table books (
  user_id text    primary key references users (id) on delete cascade,
  id      text    not null,
  rev     integer not null
);

-- 家計簿の中身。使う人のスマホで暗号にした文字だけが入る。name は 'settings' か、明細の月（2026-12）。
-- rev は、この箱を最後に保存したときの books.rev
create table boxes (
  user_id text    not null references books (user_id) on delete cascade,
  name    text    not null,
  data    text    not null,
  rev     integer not null,
  primary key (user_id, name)
);
