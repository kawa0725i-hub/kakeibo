// 自分のデータを、ファイルに保存したり元に戻したりする
import { isDate, isMonth, today } from './dates.js';
import { invalid } from './errors.js';
import { TABLES } from './tables.js';

const APP = 'kakeibo';
const VERSION = 1;
const ROWS_AT_ONCE = 1000; // 1回に渡せる文字の量に上限があるため

/** 誰のデータかは、戻すときにログインしている人で決めるので入れない。 */
async function exportAll({ db, userId }) {
  const names = Object.keys(TABLES);
  const results = await db.batch([
    ...names.map((table) => db.prepare(
      `select ${Object.keys(TABLES[table]).join(', ')} from ${table} where user_id = ? order by rowid`).bind(userId)),
    db.prepare(`
      insert into settings (user_id, last_backup_on) values (?, ?)
      on conflict (user_id) do update set last_backup_on = excluded.last_backup_on`).bind(userId, today()),
  ]);
  return {
    app: APP, version: VERSION, savedOn: today(),
    tables: Object.fromEntries(names.map((table, i) => [table, results[i].results])),
  };
}

/** まだ保存したことがなければ null。 */
async function last({ db, userId }) {
  const savedOn = await db.prepare('select last_backup_on from settings where user_id = ?')
    .bind(userId).first('last_backup_on');
  return { savedOn };
}

/** 今のデータを全部消して、ファイルの中身に入れ替える。1行でもおかしければ、何も変えない。 */
async function restore(context) {
  const { db, userId } = context;
  const backup = await context.body();
  const tables = backup?.tables;
  if (backup?.app !== APP || !Number.isInteger(backup.version) || !Array.isArray(tables?.categories)) {
    throw invalid({ file: '家計簿のバックアップではないようです' });
  }
  if (backup.version > VERSION) throw invalid({ file: '新しい家計簿で保存したファイルなので、戻せません' });
  if (!Object.entries(tables).every(([table, rows]) => Object.hasOwn(TABLES, table) && areRows(rows, TABLES[table]))) {
    throw broken();
  }
  try {
    await db.batch([
      ...Object.keys(TABLES).reverse().map((table) =>
        db.prepare(`delete from ${table} where user_id = ?`).bind(userId)),
      ...Object.keys(TABLES).flatMap((table) => insertRows(db, userId, table, tables[table] ?? [])),
    ]);
  } catch (e) {
    // 0円の明細や、ないカテゴリの明細など。全部まとめて取り消されている
    if (/constraint/i.test(e.message)) throw broken();
    throw e;
  }
}

function insertRows(db, userId, table, rows) {
  const columns = Object.keys(TABLES[table]);
  const statement = db.prepare(`
    insert into ${table} (user_id, ${columns.join(', ')})
    select ?, ${columns.map((column) => `value ->> '${column}'`).join(', ')} from json_each(?)`);
  const parts = [];
  for (let i = 0; i < rows.length; i += ROWS_AT_ONCE) {
    parts.push(statement.bind(userId, JSON.stringify(rows.slice(i, i + ROWS_AT_ONCE))));
  }
  return parts;
}

const areRows = (rows, columns) => Array.isArray(rows) && rows.every((row) =>
  row !== null && typeof row === 'object' &&
  Object.keys(row).every((name) => Object.hasOwn(columns, name)) &&
  Object.entries(columns).every(([name, column]) => isValue(row[name], column)));

/** SQLite は、数字の項目に文字が入っていても受け取ってしまうので、ここで確かめる。 */
function isValue(value, { type, optional }) {
  if (value === null) return Boolean(optional);
  if (type === 'integer') return Number.isSafeInteger(value);
  if (type === 'date') return isDate(value);
  if (type === 'month') return isMonth(value);
  return typeof value === 'string';
}

const broken = () => invalid({ file: 'ファイルの中身を読み取れませんでした。今の記録は変わっていません' });

export const backupRoutes = [
  ['GET', '/api/backup', exportAll],
  ['GET', '/api/backup/last', last],
  ['POST', '/api/backup/restore', restore],
];
