package kakeibo.category;

import java.util.List;
import kakeibo.user.CurrentUser;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/categories")
class CategoryController {

    private final CategoryRepository categories;
    private final CurrentUser currentUser;

    CategoryController(CategoryRepository categories, CurrentUser currentUser) {
        this.categories = categories;
        this.currentUser = currentUser;
    }

    @GetMapping
    List<Category> list() {
        return categories.findAll(currentUser.id());
    }
}
