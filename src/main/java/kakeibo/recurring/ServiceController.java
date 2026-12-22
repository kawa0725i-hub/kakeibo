package kakeibo.recurring;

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
@RequestMapping("/api/services")
class ServiceController {

    private final ServiceCatalog catalog;
    private final CurrentUser currentUser;

    ServiceController(ServiceCatalog catalog, CurrentUser currentUser) {
        this.catalog = catalog;
        this.currentUser = currentUser;
    }

    @GetMapping
    List<ServiceEntry> list() {
        return catalog.list(currentUser.id());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    ServiceEntry add(@Valid @RequestBody ServiceEntry input) {
        return catalog.add(currentUser.id(), input);
    }

    @PutMapping("/{id}")
    ServiceEntry update(@PathVariable String id, @Valid @RequestBody ServiceEntry input) {
        return catalog.update(currentUser.id(), id, input);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable String id) {
        catalog.delete(currentUser.id(), id);
    }
}
