-- 登録元。手入力、固定費、サブスクなど
alter table transactions add column source text not null default 'MANUAL';

-- 最初のデータをどこまで用意したか。後から種類が増えても、足りない分だけ用意できる
alter table users add column setup_version integer not null default 1;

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
