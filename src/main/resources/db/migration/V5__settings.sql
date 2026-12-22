-- 1人ずつの設定
create table settings (
  user_id        text primary key references users (id),
  last_backup_on text
);
