package kakeibo.summary;

import java.util.List;

/** 1か月のカテゴリ別の支出と、先月の額。金額の大きい順。 */
record MonthSummary(long expense, long previousExpense, List<CategoryTotal> categories) {

    record CategoryTotal(String categoryId, long expense, long previousExpense) {
    }
}
