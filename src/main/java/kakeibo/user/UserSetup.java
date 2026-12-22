package kakeibo.user;

import java.time.Clock;
import java.util.List;
import java.util.UUID;
import kakeibo.common.MoneyType;
import kakeibo.payment.PaymentMethod;
import kakeibo.recurring.ServiceCatalog;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** 初めて使う人に、最初のカテゴリ、支払い方法、サービス一覧を用意する。 */
@Component
public class UserSetup {

    /** icon は画面にある絵の名前。 */
    private record FirstCategory(String name, String icon) {
    }

    private static final List<FirstCategory> EXPENSE_CATEGORIES = List.of(
            new FirstCategory("食費", "bowl"),
            new FirstCategory("日用品", "spray"),
            new FirstCategory("交通費", "train"),
            new FirstCategory("住居費", "house"),
            new FirstCategory("水道・光熱費", "bulb"),
            new FirstCategory("通信費", "phone"),
            new FirstCategory("税金・社会保険", "office"),
            new FirstCategory("保険", "umbrella"),
            new FirstCategory("医療費", "medicine"),
            new FirstCategory("教育・書籍", "book"),
            new FirstCategory("趣味・娯楽", "game"),
            new FirstCategory("交際費", "mug"),
            new FirstCategory("衣服・美容", "shirt"),
            new FirstCategory("サブスク", "play"),
            new FirstCategory("その他", "dots"));
    private static final List<FirstCategory> INCOME_CATEGORIES = List.of(
            new FirstCategory("給与", "bag"),
            new FirstCategory("アルバイト", "clock"),
            new FirstCategory("仕送り", "letter"),
            new FirstCategory("臨時収入", "gift"),
            new FirstCategory("その他", "dots"));

    private final JdbcClient jdbc;
    private final Clock clock;
    private final ServiceCatalog services;

    UserSetup(JdbcClient jdbc, Clock clock, ServiceCatalog services) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.services = services;
    }

    /** もう用意してある人には、後から増えた分だけを足す。 */
    @Transactional
    public void prepare(String userId, String name) {
        int added = jdbc.sql("""
                insert into users (id, name, created_at, setup_version) values (?, ?, ?, 1)
                on conflict do nothing
                """)
                .params(userId, name, clock.instant().toString())
                .update();
        if (added == 1) {
            addCategories(userId, MoneyType.EXPENSE, EXPENSE_CATEGORIES);
            addCategories(userId, MoneyType.INCOME, INCOME_CATEGORIES);
            addPaymentMethod(userId, PaymentMethod.Kind.CASH, "現金", 0);
            addPaymentMethod(userId, PaymentMethod.Kind.E_MONEY, "PayPay", 1);
            addPaymentMethod(userId, PaymentMethod.Kind.CARD, "カード", 2);
        }
        if (advanceVersion(userId, 1, 2)) {
            services.prepare(userId);
        }
    }

    private boolean advanceVersion(String userId, int from, int to) {
        return jdbc.sql("update users set setup_version = ? where id = ? and setup_version = ?")
                .params(to, userId, from)
                .update() == 1;
    }

    /** 毎晩の処理で、1人ずつ順番に見るため。 */
    public List<String> allUserIds() {
        return jdbc.sql("select id from users order by created_at, id").query(String.class).list();
    }

    private void addCategories(String userId, MoneyType type, List<FirstCategory> categories) {
        for (int i = 0; i < categories.size(); i++) {
            FirstCategory category = categories.get(i);
            jdbc.sql("insert into categories (user_id, id, type, name, icon, sort_order) values (?, ?, ?, ?, ?, ?)")
                    .params(userId, UUID.randomUUID().toString(), type.name(), category.name(), category.icon(), i)
                    .update();
        }
    }

    private void addPaymentMethod(String userId, PaymentMethod.Kind kind, String name, int order) {
        jdbc.sql("insert into payment_methods (user_id, id, kind, name, sort_order) values (?, ?, ?, ?, ?)")
                .params(userId, UUID.randomUUID().toString(), kind.name(), name, order)
                .update();
    }
}
