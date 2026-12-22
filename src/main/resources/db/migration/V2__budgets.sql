-- 予算。適用を始める月ごとに残すので、変更しても過去の月の予算は変わらない
create table budgets (
  user_id text    not null references users (id),
  month   text    not null,
  amount  integer not null check (amount > 0),
  primary key (user_id, month)
);
