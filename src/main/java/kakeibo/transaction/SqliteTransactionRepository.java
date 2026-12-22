package kakeibo.transaction;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import kakeibo.common.MoneyType;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class SqliteTransactionRepository implements TransactionRepository {

    private static final String SELECT = """
            select id, date, type, amount, category_id, payment_method_id, shop, memo
            from transactions
            where user_id = :userId and deleted_at is null
            """;

    // SQLite には日付の型がないので、2026-12-22 のような文字で保存している
    private static final RowMapper<Transaction> MAPPER = (rs, rowNum) -> new Transaction(
            rs.getString("id"),
            LocalDate.parse(rs.getString("date")),
            MoneyType.valueOf(rs.getString("type")),
            rs.getLong("amount"),
            rs.getString("category_id"),
            rs.getString("payment_method_id"),
            rs.getString("shop"),
            rs.getString("memo"));

    private final JdbcClient jdbc;
    private final Clock clock;

    SqliteTransactionRepository(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Override
    public List<Transaction> findBetween(String userId, LocalDate from, LocalDate to) {
        return jdbc.sql(SELECT + " and date between :from and :to order by date desc, created_at desc, id")
                .param("userId", userId)
                .param("from", from.toString())
                .param("to", to.toString())
                .query(MAPPER)
                .list();
    }

    @Override
    public Optional<Transaction> find(String userId, LocalDate date, String id) {
        return jdbc.sql(SELECT + " and date = :date and id = :id")
                .param("userId", userId)
                .param("date", date.toString())
                .param("id", id)
                .query(MAPPER)
                .optional();
    }

    @Override
    public void add(String userId, Transaction t, Source source) {
        jdbc.sql("""
                insert into transactions
                  (id, user_id, date, type, amount, category_id, payment_method_id, shop, memo,
                   source, created_at, updated_at)
                values
                  (:id, :userId, :date, :type, :amount, :categoryId, :paymentMethodId, :shop, :memo,
                   :source, :now, :now)
                """)
                .param("id", t.id())
                .param("userId", userId)
                .param("date", t.date().toString())
                .param("type", t.type().name())
                .param("amount", t.amount())
                .param("categoryId", t.categoryId())
                .param("paymentMethodId", t.paymentMethodId())
                .param("shop", t.shop())
                .param("memo", t.memo())
                .param("source", source.name())
                .param("now", clock.instant().toString())
                .update();
    }

    @Override
    public boolean update(String userId, LocalDate currentDate, Transaction t) {
        return jdbc.sql("""
                update transactions
                set date = :date, type = :type, amount = :amount, category_id = :categoryId,
                    payment_method_id = :paymentMethodId, shop = :shop, memo = :memo, updated_at = :now
                where user_id = :userId and date = :currentDate and id = :id and deleted_at is null
                """)
                .param("date", t.date().toString())
                .param("type", t.type().name())
                .param("amount", t.amount())
                .param("categoryId", t.categoryId())
                .param("paymentMethodId", t.paymentMethodId())
                .param("shop", t.shop())
                .param("memo", t.memo())
                .param("now", clock.instant().toString())
                .param("userId", userId)
                .param("currentDate", currentDate.toString())
                .param("id", t.id())
                .update() == 1;
    }

    @Override
    public boolean delete(String userId, LocalDate date, String id) {
        return jdbc.sql("""
                update transactions set deleted_at = :now
                where user_id = :userId and date = :date and id = :id and deleted_at is null
                """)
                .param("now", clock.instant().toString())
                .param("userId", userId)
                .param("date", date.toString())
                .param("id", id)
                .update() == 1;
    }
}
