package kakeibo.transaction;

import java.time.LocalDate;
import kakeibo.common.MoneyType;

/** 明細1件。paymentMethodId は、決めていないとき null。 */
public record Transaction(
        String id,
        LocalDate date,
        MoneyType type,
        long amount,
        String categoryId,
        String paymentMethodId,
        String shop,
        String memo) {
}
