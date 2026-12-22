-- 使う人
create table users (
  id         text primary key,
  name       text not null,
  created_at text not null
);

-- カテゴリ
create table categories (
  user_id    text    not null references users (id),
  id         text    not null,
  type       text    not null check (type in ('INCOME', 'EXPENSE')),
  name       text    not null,
  sort_order integer not null,
  primary key (user_id, id)
);

-- 支払い方法
create table payment_methods (
  user_id    text    not null references users (id),
  id         text    not null,
  kind       text    not null check (kind in ('CASH', 'CARD', 'E_MONEY')),
  name       text    not null,
  sort_order integer not null,
  primary key (user_id, id)
);

-- 明細（収支）
-- カテゴリと支払い方法は user_id と組にして結びつけ、ほかの人のものを使えないようにする
create table transactions (
  id                text    primary key,
  user_id           text    not null references users (id),
  date              text    not null,
  type              text    not null check (type in ('INCOME', 'EXPENSE')),
  amount            integer not null check (amount > 0),
  category_id       text    not null,
  payment_method_id text,
  shop              text    not null,
  memo              text    not null,
  created_at        text    not null,
  updated_at        text    not null,
  deleted_at        text,
  foreign key (user_id, category_id) references categories (user_id, id),
  foreign key (user_id, payment_method_id) references payment_methods (user_id, id)
);

create index transactions_by_date on transactions (user_id, date);
