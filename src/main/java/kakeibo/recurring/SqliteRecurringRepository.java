package kakeibo.recurring;

import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class SqliteRecurringRepository implements RecurringRepository {

    private static final String SELECT_FIXED = """
            select id, name, amount, day, category_id, payment_method_id, last_month
            from fixed_costs where user_id = ? and deleted_at is null
            """;
    private static final String SELECT_SUBSCRIPTION = """
            select id, name, plan, price, cycle, next_date, renewal_day, category_id, payment_method_id
            from subscriptions where user_id = ? and ended_on is null
            """;

    private static final RowMapper<FixedCost> FIXED = (rs, rowNum) -> new FixedCost(
            rs.getString("id"),
            rs.getString("name"),
            rs.getLong("amount"),
            rs.getInt("day"),
            rs.getString("category_id"),
            rs.getString("payment_method_id"),
            YearMonth.parse(rs.getString("last_month")));
    private static final RowMapper<Subscription> SUBSCRIPTION = (rs, rowNum) -> new Subscription(
            rs.getString("id"),
            rs.getString("name"),
            rs.getString("plan"),
            rs.getLong("price"),
            Cycle.valueOf(rs.getString("cycle")),
            LocalDate.parse(rs.getString("next_date")),
            rs.getInt("renewal_day"),
            rs.getString("category_id"),
            rs.getString("payment_method_id"));

    private final JdbcClient jdbc;
    private final Clock clock;

    SqliteRecurringRepository(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Override
    public List<FixedCost> findFixedCosts(String userId) {
        return jdbc.sql(SELECT_FIXED + " order by day, name, id").param(userId).query(FIXED).list();
    }

    @Override
    public Optional<FixedCost> findFixedCost(String userId, String id) {
        return jdbc.sql(SELECT_FIXED + " and id = ?").params(userId, id).query(FIXED).optional();
    }

    @Override
    public void addFixedCost(String userId, FixedCost f) {
        jdbc.sql("""
                insert into fixed_costs
                  (user_id, id, name, amount, day, category_id, payment_method_id, last_month)
                values (?, ?, ?, ?, ?, ?, ?, ?)
                """)
                .params(userId, f.id(), f.name(), f.amount(), f.day(), f.categoryId(), f.paymentMethodId(),
                        f.lastMonth().toString())
                .update();
    }

    @Override
    public void updateFixedCost(String userId, FixedCost f) {
        jdbc.sql("""
                update fixed_costs set name = ?, amount = ?, day = ?, category_id = ?, payment_method_id = ?
                where user_id = ? and id = ? and deleted_at is null
                """)
                .params(f.name(), f.amount(), f.day(), f.categoryId(), f.paymentMethodId(), userId, f.id())
                .update();
    }

    @Override
    public boolean endFixedCost(String userId, String id) {
        return jdbc.sql("update fixed_costs set deleted_at = ? where user_id = ? and id = ? and deleted_at is null")
                .params(clock.instant().toString(), userId, id)
                .update() == 1;
    }

    @Override
    public boolean advanceFixedCost(String userId, FixedCost current, YearMonth recorded) {
        return jdbc.sql("""
                update fixed_costs set last_month = ?
                where user_id = ? and id = ? and last_month = ? and deleted_at is null
                """)
                .params(recorded.toString(), userId, current.id(), current.lastMonth().toString())
                .update() == 1;
    }

    @Override
    public List<Subscription> findSubscriptions(String userId) {
        return jdbc.sql(SELECT_SUBSCRIPTION + " order by next_date, name, id")
                .param(userId)
                .query(SUBSCRIPTION)
                .list();
    }

    @Override
    public Optional<Subscription> findSubscription(String userId, String id) {
        return jdbc.sql(SELECT_SUBSCRIPTION + " and id = ?").params(userId, id).query(SUBSCRIPTION).optional();
    }

    @Override
    public void addSubscription(String userId, Subscription s) {
        jdbc.sql("""
                insert into subscriptions
                  (user_id, id, name, plan, price, cycle, next_date, renewal_day, category_id, payment_method_id)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """)
                .params(userId, s.id(), s.name(), s.plan(), s.price(), s.cycle().name(), s.nextDate().toString(),
                        s.renewalDay(), s.categoryId(), s.paymentMethodId())
                .update();
    }

    @Override
    public void updateSubscription(String userId, Subscription s) {
        jdbc.sql("""
                update subscriptions
                set name = ?, plan = ?, price = ?, cycle = ?, next_date = ?, renewal_day = ?,
                    category_id = ?, payment_method_id = ?
                where user_id = ? and id = ? and ended_on is null
                """)
                .params(s.name(), s.plan(), s.price(), s.cycle().name(), s.nextDate().toString(), s.renewalDay(),
                        s.categoryId(), s.paymentMethodId(), userId, s.id())
                .update();
    }

    @Override
    public boolean endSubscription(String userId, String id, LocalDate endedOn) {
        return jdbc.sql("update subscriptions set ended_on = ? where user_id = ? and id = ? and ended_on is null")
                .params(endedOn.toString(), userId, id)
                .update() == 1;
    }

    @Override
    public boolean advanceSubscription(String userId, Subscription current, LocalDate nextDate) {
        return jdbc.sql("""
                update subscriptions set next_date = ?
                where user_id = ? and id = ? and next_date = ? and ended_on is null
                """)
                .params(nextDate.toString(), userId, current.id(), current.nextDate().toString())
                .update() == 1;
    }
}
