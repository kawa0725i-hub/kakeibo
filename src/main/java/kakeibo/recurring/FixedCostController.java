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
@RequestMapping("/api/fixed-costs")
class FixedCostController {

    private final RecurringService service;
    private final CurrentUser currentUser;

    FixedCostController(RecurringService service, CurrentUser currentUser) {
        this.service = service;
        this.currentUser = currentUser;
    }

    @GetMapping
    List<FixedCost> list() {
        return service.fixedCosts(currentUser.id());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    FixedCost add(@Valid @RequestBody FixedCostInput input) {
        return service.addFixedCost(currentUser.id(), input);
    }

    @PutMapping("/{id}")
    FixedCost update(@PathVariable String id, @Valid @RequestBody FixedCostInput input) {
        return service.updateFixedCost(currentUser.id(), id, input);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable String id) {
        service.endFixedCost(currentUser.id(), id);
    }
}
