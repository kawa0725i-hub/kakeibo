package kakeibo;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.stream.Stream;
import kakeibo.backup.DatabaseCopier;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** CSV の書き出し、バックアップ、元に戻す、毎晩のコピー。 */
class BackupApiTest extends ApiTest {

    @Autowired
    DatabaseCopier copier;

    @Test
    @DisplayName("CSVは古い順。カンマや改行は囲み、計算式になりそうな文字は動かないようにする")
    void csv() throws Exception {
        addExpense("2026-12-02", 1200, "食費", "見本,スーパー", "1行目\\n2行目");
        addExpense("2026-12-01", 500, "食費", "=1+1");
        addExpense("2026-11-30", 300, "食費", "前の月");

        String csv = get("/api/export/transactions.csv?from=2026-12-01&to=2026-12-31")
                .getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(csv).isEqualTo("""
                \uFEFF日付,種別,金額,カテゴリ,店名,支払い方法,メモ\r
                2026-12-01,支出,500,"食費","'=1+1","",""\r
                2026-12-02,支出,1200,"食費","見本,スーパー","","1行目
                2行目"\r
                """);
    }

    @Test
    @DisplayName("バックアップから元に戻すと、保存したときと同じになる。ほかの人の分は変わらない")
    void restore() throws Exception {
        addExpense("2026-12-01", 500, "食費", "残る分");
        put("/api/budgets/2026-12", "{\"amount\":80000}");
        post("/api/fixed-costs", "{\"name\":\"家賃\",\"amount\":1,\"day\":31,\"categoryId\":\"%s\"}"
                .formatted(category("taro", "住居費")));
        String backup = download();
        assertThat(get("/api/backup/last")).bodyJson().extractingPath("$.savedOn").isEqualTo("2026-12-22");

        delete("/api/categories/" + category("taro", "保険"));
        put("/api/budgets/2026-12", "{\"amount\":1}");
        addExpense("2026-12-02", 900, "食費", "後から入れた分");
        int hanako = countHanako();

        assertThat(post("/api/backup/restore", backup)).hasStatus(204);

        assertThat(download()).isEqualTo(backup);
        assertThat(jdbc.sql("select shop from transactions").query(String.class).list()).containsExactly("残る分");
        assertThat(countHanako()).isEqualTo(hanako);
    }

    @Test
    @DisplayName("おかしなファイルを選んでも、今の記録は変わらない")
    void wrongFile() throws Exception {
        addExpense("2026-12-01", 500, "食費", "見本");
        String backup = download();

        List<String> wrong = List.of(
                "{}",
                "{\"app\":\"ほかのアプリ\",\"version\":1,\"tables\":{}}",
                backup.replace("\"version\":1", "\"version\":2"),
                backup.replace("\"amount\":500", "\"amount\":\"500\""),
                backup.replace("\"amount\":500", "\"amount\":-500"),
                backup.replace("\"2026-12-01\"", "\"2026-13-01\""),
                backup.replace("\"shop\":", "\"shop) values (1); --\":"),
                backup.replace("\"budgets\":", "\"users\":"));
        for (String file : wrong) {
            assertThat(file).isNotEqualTo(backup);
            assertThat(post("/api/backup/restore", file)).as(file.substring(0, Math.min(60, file.length())))
                    .hasStatus(400).bodyJson().extractingPath("$.fields.file").isNotNull();
        }
        assertThat(download()).isEqualTo(backup);
    }

    @Test
    @DisplayName("毎晩のコピーは30日分を残し、関係ないファイルは消さない")
    void dailyCopy() throws Exception {
        Path folder = DATA.resolve("backup");
        Files.createDirectories(folder);
        Files.writeString(folder.resolve("kakeibo-memo.txt"), "消さないで");
        LocalDate first = LocalDate.parse("2030-01-01"); // 起動したときに作られる今日の分より後
        for (int i = 0; i < 32; i++) {
            copier.copyDaily(first.plusDays(i));
        }
        copier.copyDaily(first.plusDays(31));

        try (Stream<Path> files = Files.list(folder)) {
            List<String> names = files.map(file -> file.getFileName().toString())
                    .filter(name -> name.startsWith("kakeibo-"))
                    .toList();
            assertThat(names).hasSize(31)
                    .contains("kakeibo-memo.txt", "kakeibo-2030-01-03.db", "kakeibo-2030-02-01.db")
                    .doesNotContain("kakeibo-2030-01-02.db");
        }
    }

    private String download() throws Exception {
        return get("/api/backup").getResponse().getContentAsString(StandardCharsets.UTF_8);
    }

    private int countHanako() {
        return jdbc.sql("select count(*) from categories where user_id = 'hanako'").query(Integer.class).single();
    }
}
