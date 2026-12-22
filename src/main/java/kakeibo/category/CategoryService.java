package kakeibo.category;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import kakeibo.common.InvalidInputException;
import kakeibo.common.NotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** カテゴリを足す、直す、消すときの決まりごと。 */
@Service
class CategoryService {

    private final CategoryRepository categories;

    CategoryService(CategoryRepository categories) {
        this.categories = categories;
    }

    /** 前に隠した同じ名前のものがあれば、それを元に戻す。 */
    @Transactional
    Category add(String userId, CategoryInput input) {
        Optional<Category> same = findSameName(userId, input);
        if (same.isPresent() && !same.get().hidden()) {
            throw sameName();
        }
        Category category = new Category(
                same.map(Category::id).orElseGet(() -> UUID.randomUUID().toString()),
                input.type(), input.name(), input.icon(), false);
        if (same.isPresent()) {
            categories.update(userId, category);
        } else {
            categories.add(userId, category);
        }
        return category;
    }

    @Transactional
    Category update(String userId, String id, CategoryInput input) {
        Category current = find(userId, id);
        if (current.type() != input.type()) {
            throw new InvalidInputException("type", "収入と支出は入れ替えられません");
        }
        if (findSameName(userId, input).filter(c -> !c.id().equals(id)).isPresent()) {
            throw sameName();
        }
        Category category = new Category(id, input.type(), input.name(), input.icon(), current.hidden());
        categories.update(userId, category);
        return category;
    }

    /** 使ったことがあるものは、過去の明細に名前を出すため、消さずに隠す。 */
    @Transactional
    void delete(String userId, String id) {
        Category category = find(userId, id);
        long rest = categories.findAll(userId).stream()
                .filter(c -> c.type() == category.type() && !c.hidden() && !c.id().equals(id))
                .count();
        if (rest == 0) {
            throw new InvalidInputException("name", "最後の1つは消せません。先に別のカテゴリを足してください");
        }
        if (categories.isUsed(userId, id)) {
            categories.update(userId, new Category(id, category.type(), category.name(), category.icon(), true));
        } else {
            categories.delete(userId, id);
        }
    }

    @Transactional
    void reorder(String userId, List<String> ids) {
        categories.reorder(userId, ids);
    }

    private Category find(String userId, String id) {
        return categories.find(userId, id)
                .orElseThrow(() -> new NotFoundException("このカテゴリは見つかりません。削除されたかもしれません"));
    }

    private Optional<Category> findSameName(String userId, CategoryInput input) {
        return categories.findAll(userId).stream()
                .filter(c -> c.type() == input.type() && c.name().equals(input.name()))
                .findFirst();
    }

    private static InvalidInputException sameName() {
        return new InvalidInputException("name", "同じ名前のカテゴリがあります");
    }
}
