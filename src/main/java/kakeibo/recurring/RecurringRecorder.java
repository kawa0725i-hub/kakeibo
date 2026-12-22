package kakeibo.recurring;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.UUID;
import kakeibo.common.MoneyType;
import kakeibo.transaction.Source;
import kakeibo.transaction.Transaction;
import kakeibo.transaction.TransactionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 日が来た固定費とサブスクを、明細に記録する。
 *
 * <p>PCが止まっていて抜けた分も、まとめて記録する。明細の追加と「どこまで記録したか」を同時に書くので、
 * 何回動いても同じものは1件だけになる。
 */
@Service
public class RecurringRecorder {

    private final RecurringRepository recurring;
    private final TransactionRepository transactions;

    RecurringRecorder(RecurringRepository recurring, TransactionRepository transactions) {
        this.recurring = recurring;
        this.transactions = transactions;
    }

    @Transactional
    public void record(String userId, LocalDate today) {
        recurring.findFixedCosts(userId).forEach(fixedCost -> recordFixedCost(userId, fixedCost, today));
        recurring.findSubscriptions(userId).forEach(subscription -> recordSubscription(userId, subscription, today));
    }

    private void recordFixedCost(String userId, FixedCost fixedCost, LocalDate today) {
        YearMonth recorded = fixedCost.lastMonth();
        for (YearMonth month = recorded.plusMonths(1);
                !FixedCost.dateIn(month, fixedCost.day()).isAfter(today);
                month = month.plusMonths(1)) {
            add(userId, FixedCost.dateIn(month, fixedCost.day()), fixedCost.amount(), fixedCost.categoryId(),
                    fixedCost.paymentMethodId(), fixedCost.name(), "", Source.FIXED_COST);
            recorded = month;
        }
        if (!recorded.equals(fixedCost.lastMonth())) {
            requireAdvanced(recurring.advanceFixedCost(userId, fixedCost, recorded));
        }
    }

    private void recordSubscription(String userId, Subscription s, LocalDate today) {
        LocalDate next = s.nextDate();
        while (!next.isAfter(today)) {
            add(userId, next, s.price(), s.categoryId(), s.paymentMethodId(), s.name(), s.plan(),
                    Source.SUBSCRIPTION);
            next = s.cycle().next(next, s.renewalDay());
        }
        if (!next.equals(s.nextDate())) {
            requireAdvanced(recurring.advanceSubscription(userId, s, next));
        }
    }

    private void add(
            String userId, LocalDate date, long amount, String categoryId, String paymentMethodId,
            String shop, String memo, Source source) {
        Transaction transaction = new Transaction(
                UUID.randomUUID().toString(), date, MoneyType.EXPENSE, amount, categoryId, paymentMethodId, shop, memo);
        transactions.add(userId, transaction, source);
    }

    /** 同時に動いたほかの処理が先に記録していたら、今回の追加を全部取り消す。 */
    private static void requireAdvanced(boolean advanced) {
        if (!advanced) {
            throw new IllegalStateException("ほかの処理が先に記録しました");
        }
    }
}
