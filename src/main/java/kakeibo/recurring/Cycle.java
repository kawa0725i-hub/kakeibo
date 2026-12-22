package kakeibo.recurring;

import java.time.LocalDate;
import java.time.YearMonth;

/** 料金を払う周期。 */
public enum Cycle {
    MONTHLY(1),
    YEARLY(12);

    private final int months;

    Cycle(int months) {
        this.months = months;
    }

    /** 次の更新日。31日の契約は、2月28日の次が3月31日になる。 */
    LocalDate next(LocalDate date, int renewalDay) {
        return FixedCost.dateIn(YearMonth.from(date).plusMonths(months), renewalDay);
    }
}
