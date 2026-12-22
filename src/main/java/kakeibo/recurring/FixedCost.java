package kakeibo.recurring;

import java.time.LocalDate;
import java.time.YearMonth;

/** 固定費。day が31なら毎月最後の日。lastMonth は、最後に記録した月。 */
record FixedCost(
        String id,
        String name,
        long amount,
        int day,
        String categoryId,
        String paymentMethodId,
        YearMonth lastMonth) {

    /** その月に記録する日。その日がない月は、最後の日。 */
    static LocalDate dateIn(YearMonth month, int day) {
        return month.atDay(Math.min(day, month.lengthOfMonth()));
    }
}
