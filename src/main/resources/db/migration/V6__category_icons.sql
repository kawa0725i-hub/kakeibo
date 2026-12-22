-- カテゴリの絵。画面にある絵の名前を入れる。これまでは名前から決めていたので、同じ絵を入れておく
alter table categories add column icon text not null default 'tag';

update categories set icon = case name
  when '食費' then 'bowl'
  when '日用品' then 'spray'
  when '交通費' then 'train'
  when '住居費' then 'house'
  when '水道・光熱費' then 'bulb'
  when '通信費' then 'phone'
  when '税金・社会保険' then 'office'
  when '保険' then 'umbrella'
  when '医療費' then 'medicine'
  when '教育・書籍' then 'book'
  when '趣味・娯楽' then 'game'
  when '交際費' then 'mug'
  when '衣服・美容' then 'shirt'
  when 'サブスク' then 'play'
  when '給与' then 'bag'
  when 'アルバイト' then 'clock'
  when '仕送り' then 'letter'
  when '臨時収入' then 'gift'
  when 'その他' then 'dots'
  else 'tag'
end;
