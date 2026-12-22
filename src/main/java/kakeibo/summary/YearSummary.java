package kakeibo.summary;

import java.time.YearMonth;
import java.util.List;

/** 1年分の、月ごとの入金と出金。 */
record YearSummary(List<Month> months, Average income, Average expense) {

    record Month(YearMonth month, long income, long expense) {
    }

    /** 記録がある月だけで割った平均。months は、その月の数。 */
    record Average(long amount, long months) {

        static Average of(List<Long> amounts) {
            List<Long> recorded = amounts.stream().filter(amount -> amount > 0).toList();
            double average = recorded.stream().mapToLong(Long::longValue).average().orElse(0);
            return new Average(Math.round(average), recorded.size());
        }
    }
}
