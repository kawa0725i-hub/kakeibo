package kakeibo.category;

import java.util.List;
import java.util.Optional;

public interface CategoryRepository {

    /** 隠したものも含めて、並び順に返す。 */
    List<Category> findAll(String userId);

    Optional<Category> find(String userId, String id);

    /** 一番後ろに足す。 */
    void add(String userId, Category category);

    boolean update(String userId, Category category);

    /** 明細や固定費などで使われていれば true。 */
    boolean isUsed(String userId, String id);

    void delete(String userId, String id);

    /** ids の順番に並べる。 */
    void reorder(String userId, List<String> ids);
}
