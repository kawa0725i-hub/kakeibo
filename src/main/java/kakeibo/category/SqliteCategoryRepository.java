package kakeibo.category;

import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class SqliteCategoryRepository implements CategoryRepository {

    private final JdbcClient jdbc;

    SqliteCategoryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<Category> findAll(String userId) {
        return jdbc.sql("select id, type, name from categories where user_id = ? order by type, sort_order")
                .param(userId)
                .query(Category.class)
                .list();
    }

    @Override
    public Optional<Category> find(String userId, String id) {
        return jdbc.sql("select id, type, name from categories where user_id = ? and id = ?")
                .params(userId, id)
                .query(Category.class)
                .optional();
    }
}
