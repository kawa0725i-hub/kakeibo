-- 使う人。admin は管理者で、1人だけ
create table users (
  id         text    primary key,
  name       text    not null,
  status     text    not null check (status in ('ACTIVE', 'STOPPED')),
  admin      integer not null default 0,
  created_at text    not null
);
create unique index only_one_admin on users (admin) where admin = 1;

-- 招待コード。1人1つで、出し直すと前のものは使えなくなる。もとの文字は残さず、計算した値だけを入れる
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

-- ここから下の表は、すべて1人ずつ別々。
-- カテゴリと支払い方法は user_id と組にして結びつけ、ほかの人のものを使えないようにする

-- カテゴリ。icon は画面にある絵の名前。hidden は、使ったことがあるので消さずに隠したもの
create table categories (
  user_id    text    not null references users (id),
  id         text    not null,
  type       text    not null check (type in ('INCOME', 'EXPENSE')),
  name       text    not null,
  icon       text    not null,
  sort_order integer not null,
  hidden     integer not null default 0,
  primary key (user_id, id)
);

create table payment_methods (
  user_id    text    not null references users (id),
  id         text    not null,
  kind       text    not null check (kind in ('CASH', 'CARD', 'E_MONEY')),
  name       text    not null,
  sort_order integer not null,
  hidden     integer not null default 0,
  primary key (user_id, id)
);

-- 明細（収支）。source は登録元。search_text は店名とメモの、全角と半角などをそろえた文字
create table transactions (
  user_id           text    not null references users (id),
  id                text    not null,
  date              text    not null,
  type              text    not null check (type in ('INCOME', 'EXPENSE')),
  amount            integer not null check (amount > 0),
  category_id       text    not null,
  payment_method_id text,
  shop              text    not null,
  memo              text    not null,
  search_text       text    not null,
  source            text    not null,
  created_at        text    not null,
  updated_at        text    not null,
  deleted_at        text,
  primary key (user_id, id),
  foreign key (user_id, category_id) references categories (user_id, id),
  foreign key (user_id, payment_method_id) references payment_methods (user_id, id)
);
create index transactions_by_date on transactions (user_id, date);

-- 予算。適用を始める月ごとに残すので、変更しても過去の月の予算は変わらない
create table budgets (
  user_id text    not null references users (id),
  month   text    not null,
  amount  integer not null check (amount > 0),
  primary key (user_id, month)
);

-- 固定費。last_month は、最後に記録した月（登録したときに、もう過ぎていた月も含む）
create table fixed_costs (
  user_id           text    not null references users (id),
  id                text    not null,
  name              text    not null,
  amount            integer not null check (amount > 0),
  day               integer not null check (day between 1 and 31),
  category_id       text    not null,
  payment_method_id text,
  last_month        text    not null,
  deleted_at        text,
  primary key (user_id, id),
  foreign key (user_id, category_id) references categories (user_id, id),
  foreign key (user_id, payment_method_id) references payment_methods (user_id, id)
);

-- 契約中のサブスク。renewal_day は、31日の契約が2月の後にずれたままにならないように覚えておく
create table subscriptions (
  user_id           text    not null references users (id),
  id                text    not null,
  name              text    not null,
  plan              text    not null,
  price             integer not null check (price > 0),
  cycle             text    not null check (cycle in ('MONTHLY', 'YEARLY')),
  next_date         text    not null,
  renewal_day       integer not null check (renewal_day between 1 and 31),
  category_id       text    not null,
  payment_method_id text,
  ended_on          text,
  primary key (user_id, id),
  foreign key (user_id, category_id) references categories (user_id, id),
  foreign key (user_id, payment_method_id) references payment_methods (user_id, id)
);

-- サブスクを追加するときに選ぶ、サービスとプランの一覧
create table services (
  user_id    text    not null references users (id),
  id         text    not null,
  name       text    not null,
  sort_order integer not null,
  primary key (user_id, id)
);
create table service_plans (
  user_id    text    not null,
  service_id text    not null,
  sort_order integer not null,
  name       text    not null,
  price      integer not null check (price > 0),
  cycle      text    not null check (cycle in ('MONTHLY', 'YEARLY')),
  primary key (user_id, service_id, sort_order),
  foreign key (user_id, service_id) references services (user_id, id) on delete cascade
);

-- 会社までの交通費。1人1件。会社があった日は、この金額を明細に記録する
create table commutes (
  user_id           text    primary key references users (id),
  fare              integer not null check (fare > 0),
  category_id       text    not null,
  payment_method_id text,
  foreign key (user_id, category_id) references categories (user_id, id),
  foreign key (user_id, payment_method_id) references payment_methods (user_id, id)
);

-- 1人ずつの設定
create table settings (
  user_id        text primary key references users (id),
  last_backup_on text
);
