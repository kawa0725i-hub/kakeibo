package kakeibo.summary;

import java.time.Year;
import java.time.YearMonth;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import kakeibo.common.MoneyType;
import kakeibo.transaction.Transaction;
import kakeibo.transaction.TransactionRepository;
import org.springframework.stereotype.Service;

/** 合計は保存せず、明細から毎回計算する。合計と明細がずれる心配がない。 */
@Service
class SummaryService {

    private final TransactionRepository transactions;

    SummaryService(TransactionRepository transactions) {
        this.transactions = transactions;
    }

    YearSummary year(String userId, Year year) {
        List<Transaction> all = transactions.findBetween(userId, year.atDay(1), year.atMonth(12).atEndOfMonth());
        Map<YearMonth, Long> income = byMonth(all, MoneyType.INCOME);
        Map<YearMonth, Long> expense = byMonth(all, MoneyType.EXPENSE);
        List<YearSummary.Month> months = IntStream.rangeClosed(1, 12)
                .mapToObj(year::atMonth)
                .map(m -> new YearSummary.Month(m, income.getOrDefault(m, 0L), expense.getOrDefault(m, 0L)))
                .toList();
        return new YearSummary(
                months,
                YearSummary.Average.of(months.stream().map(YearSummary.Month::income).toList()),
                YearSummary.Average.of(months.stream().map(YearSummary.Month::expense).toList()));
    }

    MonthSummary month(String userId, YearMonth month) {
        Map<String, Long> current = expensesByCategory(userId, month);
        Map<String, Long> previous = expensesByCategory(userId, month.minusMonths(1));

        // どちらかの月で使ったカテゴリを、全部出す
        TreeSet<String> categoryIds = new TreeSet<>(current.keySet());
        categoryIds.addAll(previous.keySet());
        List<MonthSummary.CategoryTotal> categories = categoryIds.stream()
                .map(id -> new MonthSummary.CategoryTotal(
                        id, current.getOrDefault(id, 0L), previous.getOrDefault(id, 0L)))
                .sorted(Comparator.comparingLong(MonthSummary.CategoryTotal::expense)
                        .thenComparingLong(MonthSummary.CategoryTotal::previousExpense)
                        .reversed())
                .toList();
        return new MonthSummary(sum(current), sum(previous), categories);
    }

    private static Map<YearMonth, Long> byMonth(List<Transaction> all, MoneyType type) {
        return all.stream()
                .filter(t -> t.type() == type)
                .collect(Collectors.groupingBy(
                        t -> YearMonth.from(t.date()), Collectors.summingLong(Transaction::amount)));
    }

    private Map<String, Long> expensesByCategory(String userId, YearMonth month) {
        return transactions.findBetween(userId, month.atDay(1), month.atEndOfMonth()).stream()
                .filter(t -> t.type() == MoneyType.EXPENSE)
                .collect(Collectors.groupingBy(
                        Transaction::categoryId, Collectors.summingLong(Transaction::amount)));
    }

    private static long sum(Map<String, Long> totals) {
        return totals.values().stream().mapToLong(Long::longValue).sum();
    }
}
