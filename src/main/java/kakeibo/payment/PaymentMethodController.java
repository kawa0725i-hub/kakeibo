package kakeibo.payment;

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
@RequestMapping("/api/payment-methods")
class PaymentMethodController {

    private final PaymentMethodRepository paymentMethods;
    private final PaymentMethodService service;
    private final CurrentUser currentUser;

    PaymentMethodController(PaymentMethodRepository paymentMethods, PaymentMethodService service, CurrentUser currentUser) {
        this.paymentMethods = paymentMethods;
        this.service = service;
        this.currentUser = currentUser;
    }

    @GetMapping
    List<PaymentMethod> list() {
        return paymentMethods.findAll(currentUser.id());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    PaymentMethod add(@Valid @RequestBody PaymentMethodInput input) {
        return service.add(currentUser.id(), input);
    }

    @PutMapping("/{id}")
    PaymentMethod update(@PathVariable String id, @Valid @RequestBody PaymentMethodInput input) {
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
