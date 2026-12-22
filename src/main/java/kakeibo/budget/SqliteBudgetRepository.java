package kakeibo.budget;

import java.time.YearMonth;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class SqliteBudgetRepository implements BudgetRepository {

    private final JdbcClient jdbc;

    SqliteBudgetRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<Long> find(String userId, YearMonth month) {
        return jdbc.sql("select amount from budgets where user_id = ? and month <= ? order by month desc limit 1")
                .params(userId, month.toString())
                .query(Long.class)
                .optional();
    }

    @Override
    public void save(String userId, YearMonth month, long amount) {
        jdbc.sql("""
                insert into budgets (user_id, month, amount) values (?, ?, ?)
                on conflict (user_id, month) do update set amount = excluded.amount
                """)
                .params(userId, month.toString(), amount)
                .update();
    }
}
