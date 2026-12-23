-- 通知の送り先。ログイン中の機械1台につき1つで、ログアウトすると一緒に消える。
-- endpoint は、Apple や Google が機械ごとに決めた送り先。送るのは中身のない合図だけ
create table push_targets (
  token_hash text primary key references sessions (token_hash) on delete cascade,
  endpoint   text not null unique
);

-- 通知の送り主を示す鍵。最初に使うときに自動で作る。contact は、送る相手に伝えるこのアプリの住所
create table push_key (
  id          integer primary key check (id = 1),
  private_key text    not null,
  contact     text    not null
);
