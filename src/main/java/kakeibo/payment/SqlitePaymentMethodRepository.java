package kakeibo.payment;

import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class SqlitePaymentMethodRepository implements PaymentMethodRepository {

    private static final String SELECT = "select id, kind, name, hidden from payment_methods where user_id = ?";

    private final JdbcClient jdbc;

    SqlitePaymentMethodRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<PaymentMethod> findAll(String userId) {
        return jdbc.sql(SELECT + " order by sort_order, id").param(userId).query(PaymentMethod.class).list();
    }

    @Override
    public Optional<PaymentMethod> find(String userId, String id) {
        return jdbc.sql(SELECT + " and id = ?").params(userId, id).query(PaymentMethod.class).optional();
    }

    @Override
    public void add(String userId, PaymentMethod method) {
        jdbc.sql("""
                insert into payment_methods (user_id, id, kind, name, hidden, sort_order)
                values (:userId, :id, :kind, :name, :hidden,
                  (select coalesce(max(sort_order), 0) + 1 from payment_methods where user_id = :userId))
                """)
                .param("userId", userId)
                .param("id", method.id())
                .param("kind", method.kind().name())
                .param("name", method.name())
                .param("hidden", method.hidden())
                .update();
    }

    @Override
    public boolean update(String userId, PaymentMethod method) {
        return jdbc.sql("update payment_methods set kind = ?, name = ?, hidden = ? where user_id = ? and id = ?")
                .params(method.kind().name(), method.name(), method.hidden(), userId, method.id())
                .update() == 1;
    }

    @Override
    public boolean isUsed(String userId, String id) {
        return jdbc.sql("""
                select exists (select 1 from transactions where user_id = :userId and payment_method_id = :id)
                    or exists (select 1 from fixed_costs where user_id = :userId and payment_method_id = :id)
                    or exists (select 1 from subscriptions where user_id = :userId and payment_method_id = :id)
                """)
                .param("userId", userId)
                .param("id", id)
                .query(Boolean.class)
                .single();
    }

    @Override
    public void delete(String userId, String id) {
        jdbc.sql("delete from payment_methods where user_id = ? and id = ?").params(userId, id).update();
    }

    @Override
    public void reorder(String userId, List<String> ids) {
        for (int i = 0; i < ids.size(); i++) {
            jdbc.sql("update payment_methods set sort_order = ? where user_id = ? and id = ?")
                    .params(i, userId, ids.get(i))
                    .update();
        }
    }
}
