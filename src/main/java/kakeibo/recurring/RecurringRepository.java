package kakeibo.recurring;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;

/** 固定費とサブスクの保存と読み出し。やめたものは返さない。 */
interface RecurringRepository {

    List<FixedCost> findFixedCosts(String userId);

    Optional<FixedCost> findFixedCost(String userId, String id);

    void addFixedCost(String userId, FixedCost fixedCost);

    /** lastMonth は変えない。 */
    void updateFixedCost(String userId, FixedCost fixedCost);

    boolean endFixedCost(String userId, String id);

    /** 最後に記録した月を進める。ほかの処理が先に進めていたら false。 */
    boolean advanceFixedCost(String userId, FixedCost current, YearMonth recorded);

    List<Subscription> findSubscriptions(String userId);

    Optional<Subscription> findSubscription(String userId, String id);

    void addSubscription(String userId, Subscription subscription);

    void updateSubscription(String userId, Subscription subscription);

    /** 解約した日を残す。前の記録は消えない。 */
    boolean endSubscription(String userId, String id, LocalDate endedOn);

    /** 更新日を進める。ほかの処理が先に進めていたら false。 */
    boolean advanceSubscription(String userId, Subscription current, LocalDate nextDate);
}
