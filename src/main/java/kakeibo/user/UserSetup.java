package kakeibo.user;

import java.time.Clock;
import java.util.List;
import java.util.UUID;
import kakeibo.common.MoneyType;
import kakeibo.payment.PaymentMethod;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** 初めて使う人に、最初のカテゴリと支払い方法を用意する。 */
@Component
public class UserSetup {

    private static final List<String> EXPENSE_CATEGORIES = List.of(
            "食費", "日用品", "交通費", "住居費", "水道・光熱費", "通信費", "税金・社会保険", "保険",
            "医療費", "教育・書籍", "趣味・娯楽", "交際費", "衣服・美容", "サブスク", "その他");
    private static final List<String> INCOME_CATEGORIES = List.of(
            "給与", "アルバイト", "仕送り", "臨時収入", "その他");

    private final JdbcClient jdbc;
    private final Clock clock;

    UserSetup(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** もう用意してある人には何もしない。 */
    @Transactional
    public void prepare(String userId, String name) {
        int added = jdbc.sql("insert into users (id, name, created_at) values (?, ?, ?) on conflict do nothing")
                .params(userId, name, clock.instant().toString())
                .update();
        if (added == 0) {
            return;
        }
        addCategories(userId, MoneyType.EXPENSE, EXPENSE_CATEGORIES);
        addCategories(userId, MoneyType.INCOME, INCOME_CATEGORIES);
        addPaymentMethod(userId, PaymentMethod.Kind.CASH, "現金", 0);
        addPaymentMethod(userId, PaymentMethod.Kind.E_MONEY, "PayPay", 1);
        addPaymentMethod(userId, PaymentMethod.Kind.CARD, "カード", 2);
    }

    private void addCategories(String userId, MoneyType type, List<String> names) {
        for (int i = 0; i < names.size(); i++) {
            jdbc.sql("insert into categories (user_id, id, type, name, sort_order) values (?, ?, ?, ?, ?)")
                    .params(userId, UUID.randomUUID().toString(), type.name(), names.get(i), i)
                    .update();
        }
    }

    private void addPaymentMethod(String userId, PaymentMethod.Kind kind, String name, int order) {
        jdbc.sql("insert into payment_methods (user_id, id, kind, name, sort_order) values (?, ?, ?, ?, ?)")
                .params(userId, UUID.randomUUID().toString(), kind.name(), name, order)
                .update();
    }
}
