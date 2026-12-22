package kakeibo.category;

import java.util.List;
import java.util.Optional;

public interface CategoryRepository {

    List<Category> findAll(String userId);

    Optional<Category> find(String userId, String id);
}
