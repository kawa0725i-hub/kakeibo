package kakeibo.recurring;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class SqliteServiceRepository implements ServiceRepository {

    private final JdbcClient jdbc;

    SqliteServiceRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<ServiceEntry> findAll(String userId) {
        Map<String, ServiceEntry> services = new LinkedHashMap<>();
        jdbc.sql("""
                select s.id, s.name, p.name as plan_name, p.price, p.cycle
                from services s join service_plans p on p.user_id = s.user_id and p.service_id = s.id
                where s.user_id = ? order by s.sort_order, s.id, p.sort_order
                """)
                .param(userId)
                .query(rs -> {
                    String id = rs.getString("id");
                    String name = rs.getString("name");
                    services.computeIfAbsent(id, key -> new ServiceEntry(key, name, new ArrayList<>()))
                            .plans()
                            .add(new ServiceEntry.Plan(
                                    rs.getString("plan_name"), rs.getLong("price"),
                                    Cycle.valueOf(rs.getString("cycle"))));
                });
        return List.copyOf(services.values());
    }

    @Override
    public void add(String userId, ServiceEntry service) {
        jdbc.sql("""
                insert into services (user_id, id, name, sort_order)
                values (:userId, :id, :name,
                  (select coalesce(max(sort_order), 0) + 1 from services where user_id = :userId))
                """)
                .param("userId", userId)
                .param("id", service.id())
                .param("name", service.name())
                .update();
        addPlans(userId, service);
    }

    @Override
    public boolean update(String userId, ServiceEntry service) {
        int changed = jdbc.sql("update services set name = ? where user_id = ? and id = ?")
                .params(service.name(), userId, service.id())
                .update();
        if (changed == 0) {
            return false;
        }
        jdbc.sql("delete from service_plans where user_id = ? and service_id = ?")
                .params(userId, service.id())
                .update();
        addPlans(userId, service);
        return true;
    }

    @Override
    public boolean delete(String userId, String id) {
        return jdbc.sql("delete from services where user_id = ? and id = ?").params(userId, id).update() == 1;
    }

    private void addPlans(String userId, ServiceEntry service) {
        for (int i = 0; i < service.plans().size(); i++) {
            ServiceEntry.Plan plan = service.plans().get(i);
            jdbc.sql("""
                    insert into service_plans (user_id, service_id, sort_order, name, price, cycle)
                    values (?, ?, ?, ?, ?, ?)
                    """)
                    .params(userId, service.id(), i, plan.name().strip(), plan.price(), plan.cycle().name())
                    .update();
        }
    }
}
