-- 使ったことのあるカテゴリと支払い方法は、消す代わりに隠す。過去の明細に名前を出すため
alter table categories add column hidden integer not null default 0;
alter table payment_methods add column hidden integer not null default 0;
