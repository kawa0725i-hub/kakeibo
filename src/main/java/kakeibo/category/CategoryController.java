package kakeibo.category;

import jakarta.validation.Valid;
import java.util.List;
import kakeibo.user.CurrentUser;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/categories")
class CategoryController {

    private final CategoryRepository categories;
    private final CategoryService service;
    private final CurrentUser currentUser;

    CategoryController(CategoryRepository categories, CategoryService service, CurrentUser currentUser) {
        this.categories = categories;
        this.service = service;
        this.currentUser = currentUser;
    }

    @GetMapping
    List<Category> list() {
        return categories.findAll(currentUser.id());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    Category add(@Valid @RequestBody CategoryInput input) {
        return service.add(currentUser.id(), input);
    }

    @PutMapping("/{id}")
    Category update(@PathVariable String id, @Valid @RequestBody CategoryInput input) {
        return service.update(currentUser.id(), id, input);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable String id) {
        service.delete(currentUser.id(), id);
    }

    /** 送られたIDの順番に並べる。 */
    @PutMapping("/order")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reorder(@RequestBody List<String> ids) {
        service.reorder(currentUser.id(), ids);
    }
}
