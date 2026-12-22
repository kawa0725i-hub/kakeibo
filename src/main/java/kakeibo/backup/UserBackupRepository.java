package kakeibo.backup;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/** 1人分のデータを、まるごと取り出したり入れ替えたりする。 */
@Repository
class UserBackupRepository {

    /** 入れる順番。前の表を、後の表が使っている。 */
    private static final List<String> TABLES = List.of(
            "categories", "payment_methods", "transactions", "budgets",
            "fixed_costs", "services", "service_plans", "subscriptions");
    private static final List<String> DATES = List.of("date", "next_date");
    private static final List<String> MONTHS = List.of("month", "last_month");

    private final JdbcClient jdbc;

    UserBackupRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    Map<String, List<Map<String, Object>>> export(String userId) {
        Map<String, List<Map<String, Object>>> tables = new LinkedHashMap<>();
        for (String table : TABLES) {
            List<Map<String, Object>> rows =
                    jdbc.sql("select * from " + table + " where user_id = ?").param(userId).query().listOfRows();
            // 誰のデータかは、戻すときにログインしている人で決めるので入れない
            rows.forEach(row -> row.remove("user_id"));
            tables.put(table, rows);
        }
        return tables;
    }

    /**
     * 今のデータを全部消して、tables の中身に入れ替える。1行でもおかしければ、何も変えない。
     *
     * @throws IllegalArgumentException 中身の形がおかしいとき
     */
    @Transactional
    void replace(String userId, Map<String, List<Map<String, Object>>> tables) {
        if (!TABLES.containsAll(tables.keySet())) {
            throw new IllegalArgumentException("知らない表");
        }
        List<String> reversed = new ArrayList<>(TABLES);
        Collections.reverse(reversed);
        reversed.forEach(table -> jdbc.sql("delete from " + table + " where user_id = ?").param(userId).update());

        for (String table : TABLES) {
            Map<String, String> columns = columnsOf(table);
            for (Map<String, Object> row : tables.getOrDefault(table, List.of())) {
                insert(userId, table, columns, row);
            }
        }
    }

    /** ファイルにある項目の名前は、本当にある項目と同じときだけSQLに使う。 */
    private void insert(String userId, String table, Map<String, String> columns, Map<String, Object> row) {
        row.forEach((name, value) -> check(columns.get(name), name, value));
        List<Object> values = new ArrayList<>(row.values());
        values.addFirst(userId);
        String names = row.keySet().stream().map(name -> ", " + name).collect(Collectors.joining());
        jdbc.sql("insert into " + table + " (user_id" + names + ") values (?" + ", ?".repeat(row.size()) + ")")
                .params(values)
                .update();
    }

    /** SQLite は、数字の項目に文字が入っていても受け取ってしまうので、ここで確かめる。 */
    private static void check(String type, String name, Object value) {
        boolean ok = switch (type) {
            case null -> false;
            case "INTEGER" -> value instanceof Integer || value instanceof Long;
            default -> value == null || value instanceof String;
        };
        if (!ok) {
            throw new IllegalArgumentException("おかしな項目");
        }
        if (DATES.contains(name)) {
            LocalDate.parse((String) value);
        } else if (MONTHS.contains(name)) {
            YearMonth.parse((String) value);
        }
    }

    private Map<String, String> columnsOf(String table) {
        Map<String, String> columns = new LinkedHashMap<>();
        jdbc.sql("select name, upper(type) as type from pragma_table_info(?) where name <> 'user_id'")
                .param(table)
                .query(rs -> {
                    columns.put(rs.getString("name"), rs.getString("type"));
                });
        return columns;
    }
}
