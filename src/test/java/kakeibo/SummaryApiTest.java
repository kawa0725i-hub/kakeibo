package kakeibo;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class SummaryApiTest extends ApiTest {

    @Test
    @DisplayName("1年分を月ごとに合計し、平均は記録がある月だけで割る")
    void year() {
        addExpense("2025-12-31", 9999, "食費", "前の年");
        addExpense("2026-01-01", 1000, "食費", "");
        addExpense("2026-01-31", 500, "日用品", "");
        addExpense("2026-12-31", 2000, "食費", "");
        delete("/api/transactions/2026-12-30/" + addExpense("2026-12-30", 7777, "食費", "消した分"));

        assertThat(get("/api/summaries/years/2026")).hasStatusOk().bodyJson().isLenientlyEqualTo("""
                {"months":[{"month":"2026-01","expense":1500,"income":0},{},{},{},{},{},{},{},{},{},{},
                           {"month":"2026-12","expense":2000,"income":0}],
                 "expense":{"amount":1750,"months":2},
                 "income":{"amount":0,"months":0}}
                """);
    }

    @Test
    @DisplayName("カテゴリ別の合計を多い順に出し、先月だけ使ったカテゴリも出す")
    void month() {
        addExpense("2026-12-01", 1000, "食費", "");
        addExpense("2026-12-02", 3000, "交際費", "");
        addExpense("2026-11-02", 400, "食費", "");
        addExpense("2026-11-03", 800, "日用品", "");

        assertThat(get("/api/summaries/months/2026-12")).hasStatusOk().bodyJson().isStrictlyEqualTo("""
                {"expense":4000,"previousExpense":1200,"categories":[
                  {"categoryId":"%s","expense":3000,"previousExpense":0},
                  {"categoryId":"%s","expense":1000,"previousExpense":400},
                  {"categoryId":"%s","expense":0,"previousExpense":800}]}
                """.formatted(category("taro", "交際費"), category("taro", "食費"), category("taro", "日用品")));
    }
}
