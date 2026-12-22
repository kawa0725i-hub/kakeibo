package kakeibo.recurring;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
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
@RequestMapping("/api/subscriptions")
class SubscriptionController {

    record NewSubscriptions(@NotEmpty(message = "サービスを選んでください") List<@Valid SubscriptionInput> items) {
    }

    private final RecurringService service;
    private final CurrentUser currentUser;

    SubscriptionController(RecurringService service, CurrentUser currentUser) {
        this.service = service;
        this.currentUser = currentUser;
    }

    @GetMapping
    List<Subscription> list() {
        return service.subscriptions(currentUser.id());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    void add(@Valid @RequestBody NewSubscriptions input) {
        service.addSubscriptions(currentUser.id(), input.items());
    }

    @PutMapping("/{id}")
    Subscription update(@PathVariable String id, @Valid @RequestBody SubscriptionInput input) {
        return service.updateSubscription(currentUser.id(), id, input);
    }

    /** 解約した。これから先は記録しない。 */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void end(@PathVariable String id) {
        service.endSubscription(currentUser.id(), id);
    }
}
