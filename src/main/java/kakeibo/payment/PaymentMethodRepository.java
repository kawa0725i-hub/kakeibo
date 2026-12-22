package kakeibo.payment;

import java.util.List;
import java.util.Optional;

public interface PaymentMethodRepository {

    List<PaymentMethod> findAll(String userId);

    Optional<PaymentMethod> find(String userId, String id);
}
