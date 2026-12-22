package kakeibo.budget;

import java.time.YearMonth;
import java.util.Optional;

public interface BudgetRepository {

    /** その月の予算。その月に決めていなければ、それより前で一番新しいものを返す。 */
    Optional<Long> find(String userId, YearMonth month);

    /** その月からの予算を決める。前の月の予算は変わらない。 */
    void save(String userId, YearMonth month, long amount);
}
