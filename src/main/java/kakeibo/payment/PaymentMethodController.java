package kakeibo.payment;

import java.util.List;
import kakeibo.user.CurrentUser;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/payment-methods")
class PaymentMethodController {

    private final PaymentMethodRepository paymentMethods;
    private final CurrentUser currentUser;

    PaymentMethodController(PaymentMethodRepository paymentMethods, CurrentUser currentUser) {
        this.paymentMethods = paymentMethods;
        this.currentUser = currentUser;
    }

    @GetMapping
    List<PaymentMethod> list() {
        return paymentMethods.findAll(currentUser.id());
    }
}
