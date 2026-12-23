-- 目安箱。だれが書いたかわかる項目は作らない。
-- 書いた順番も残らないように、id はでたらめな文字にし、その順に並べて置く（without rowid）
create table suggestions (
  id      text primary key,
  day     text not null,
  message text not null
) without rowid;
