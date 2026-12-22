package kakeibo.recurring;

import java.time.LocalDate;

/** 契約中のサブスク。renewalDay は、もともとの更新日の「日」。 */
record Subscription(
        String id,
        String name,
        String plan,
        long price,
        Cycle cycle,
        LocalDate nextDate,
        int renewalDay,
        String categoryId,
        String paymentMethodId) {
}
