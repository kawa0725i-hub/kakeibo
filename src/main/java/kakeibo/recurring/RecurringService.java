package kakeibo.recurring;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;
import kakeibo.common.InvalidInputException;
import kakeibo.common.MoneyType;
import kakeibo.common.NotFoundException;
import kakeibo.common.Today;
import kakeibo.transaction.ChoiceChecker;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 固定費とサブスクの登録、変更、やめるときの決まりごと。今日の分があれば、すぐに記録する。 */
@Service
class RecurringService {

    private final RecurringRepository recurring;
    private final RecurringRecorder recorder;
    private final ChoiceChecker choices;
    private final Today today;

    RecurringService(
            RecurringRepository recurring, RecurringRecorder recorder, ChoiceChecker choices, Today today) {
        this.recurring = recurring;
        this.recorder = recorder;
        this.choices = choices;
        this.today = today;
    }

    List<FixedCost> fixedCosts(String userId) {
        return recurring.findFixedCosts(userId);
    }

    /** 今月の日がもう過ぎていれば、来月から記録する。 */
    @Transactional
    FixedCost addFixedCost(String userId, FixedCostInput input) {
        checkChoices(userId, input.categoryId(), input.paymentMethodId());
        YearMonth thisMonth = YearMonth.from(today.get());
        boolean passed = FixedCost.dateIn(thisMonth, input.day()).isBefore(today.get());
        FixedCost fixedCost =
                toFixedCost(UUID.randomUUID().toString(), input, passed ? thisMonth : thisMonth.minusMonths(1));
        recurring.addFixedCost(userId, fixedCost);
        recorder.record(userId, today.get());
        return findFixedCost(userId, fixedCost.id());
    }

    @Transactional
    FixedCost updateFixedCost(String userId, String id, FixedCostInput input) {
        checkChoices(userId, input.categoryId(), input.paymentMethodId());
        recurring.updateFixedCost(userId, toFixedCost(id, input, findFixedCost(userId, id).lastMonth()));
        recorder.record(userId, today.get());
        return findFixedCost(userId, id);
    }

    void endFixedCost(String userId, String id) {
        if (!recurring.endFixedCost(userId, id)) {
            throw notFound("固定費");
        }
    }

    List<Subscription> subscriptions(String userId) {
        return recurring.findSubscriptions(userId);
    }

    /** まとめて追加する。1つでも正しくなければ、どれも追加しない。 */
    @Transactional
    void addSubscriptions(String userId, List<SubscriptionInput> inputs) {
        for (SubscriptionInput input : inputs) {
            check(userId, input);
            recurring.addSubscription(
                    userId, toSubscription(UUID.randomUUID().toString(), input, input.nextDate().getDayOfMonth()));
        }
        recorder.record(userId, today.get());
    }

    @Transactional
    Subscription updateSubscription(String userId, String id, SubscriptionInput input) {
        Subscription current = findSubscription(userId, id);
        check(userId, input);
        // 日付を変えていなければ、もともとの「31日」などを忘れない
        int renewalDay = input.nextDate().equals(current.nextDate())
                ? current.renewalDay()
                : input.nextDate().getDayOfMonth();
        recurring.updateSubscription(userId, toSubscription(id, input, renewalDay));
        recorder.record(userId, today.get());
        return findSubscription(userId, id);
    }

    void endSubscription(String userId, String id) {
        if (!recurring.endSubscription(userId, id, today.get())) {
            throw notFound("サブスク");
        }
    }

    private void check(String userId, SubscriptionInput input) {
        checkChoices(userId, input.categoryId(), input.paymentMethodId());
        LocalDate now = today.get();
        if (input.nextDate().isBefore(now) || input.nextDate().isAfter(now.plusYears(2))) {
            throw new InvalidInputException("nextDate", "次の更新日は、今日から2年以内の日にしてください");
        }
    }

    private void checkChoices(String userId, String categoryId, String paymentMethodId) {
        choices.check(userId, MoneyType.EXPENSE, categoryId, paymentMethodId);
    }

    private FixedCost findFixedCost(String userId, String id) {
        return recurring.findFixedCost(userId, id).orElseThrow(() -> notFound("固定費"));
    }

    private Subscription findSubscription(String userId, String id) {
        return recurring.findSubscription(userId, id).orElseThrow(() -> notFound("サブスク"));
    }

    private static FixedCost toFixedCost(String id, FixedCostInput input, YearMonth lastMonth) {
        return new FixedCost(
                id, input.name(), input.amount(), input.day(), input.categoryId(), input.paymentMethodId(), lastMonth);
    }

    private static Subscription toSubscription(String id, SubscriptionInput input, int renewalDay) {
        return new Subscription(
                id, input.name(), input.plan(), input.price(), input.cycle(), input.nextDate(), renewalDay,
                input.categoryId(), input.paymentMethodId());
    }

    private static NotFoundException notFound(String kind) {
        return new NotFoundException("この" + kind + "は見つかりません。もうやめたものかもしれません");
    }
}
