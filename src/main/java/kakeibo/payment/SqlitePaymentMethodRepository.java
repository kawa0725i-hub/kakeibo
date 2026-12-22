package kakeibo.payment;

import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class SqlitePaymentMethodRepository implements PaymentMethodRepository {

    private final JdbcClient jdbc;

    SqlitePaymentMethodRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<PaymentMethod> findAll(String userId) {
        return jdbc.sql("select id, kind, name from payment_methods where user_id = ? order by sort_order")
                .param(userId)
                .query(PaymentMethod.class)
                .list();
    }

    @Override
    public Optional<PaymentMethod> find(String userId, String id) {
        return jdbc.sql("select id, kind, name from payment_methods where user_id = ? and id = ?")
                .params(userId, id)
                .query(PaymentMethod.class)
                .optional();
    }
}
