package kakeibo.category;

import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class SqliteCategoryRepository implements CategoryRepository {

    private static final String SELECT = "select id, type, name, icon, hidden from categories where user_id = ?";

    private final JdbcClient jdbc;

    SqliteCategoryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<Category> findAll(String userId) {
        return jdbc.sql(SELECT + " order by type, sort_order, id").param(userId).query(Category.class).list();
    }

    @Override
    public Optional<Category> find(String userId, String id) {
        return jdbc.sql(SELECT + " and id = ?").params(userId, id).query(Category.class).optional();
    }

    @Override
    public void add(String userId, Category category) {
        jdbc.sql("""
                insert into categories (user_id, id, type, name, icon, hidden, sort_order)
                values (:userId, :id, :type, :name, :icon, :hidden,
                  (select coalesce(max(sort_order), 0) + 1 from categories where user_id = :userId))
                """)
                .param("userId", userId)
                .param("id", category.id())
                .param("type", category.type().name())
                .param("name", category.name())
                .param("icon", category.icon())
                .param("hidden", category.hidden())
                .update();
    }

    @Override
    public boolean update(String userId, Category category) {
        return jdbc.sql("update categories set type = ?, name = ?, icon = ?, hidden = ? where user_id = ? and id = ?")
                .params(category.type().name(), category.name(), category.icon(), category.hidden(), userId, category.id())
                .update() == 1;
    }

    @Override
    public boolean isUsed(String userId, String id) {
        return jdbc.sql("""
                select exists (select 1 from transactions where user_id = :userId and category_id = :id)
                    or exists (select 1 from fixed_costs where user_id = :userId and category_id = :id)
                    or exists (select 1 from subscriptions where user_id = :userId and category_id = :id)
                """)
                .param("userId", userId)
                .param("id", id)
                .query(Boolean.class)
                .single();
    }

    @Override
    public void delete(String userId, String id) {
        jdbc.sql("delete from categories where user_id = ? and id = ?").params(userId, id).update();
    }

    @Override
    public void reorder(String userId, List<String> ids) {
        for (int i = 0; i < ids.size(); i++) {
            jdbc.sql("update categories set sort_order = ? where user_id = ? and id = ?")
                    .params(i, userId, ids.get(i))
                    .update();
        }
    }
}
