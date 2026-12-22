package kakeibo.payment;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import kakeibo.common.InvalidInputException;
import kakeibo.common.NotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 支払い方法を足す、直す、消すときの決まりごと。 */
@Service
class PaymentMethodService {

    private final PaymentMethodRepository paymentMethods;

    PaymentMethodService(PaymentMethodRepository paymentMethods) {
        this.paymentMethods = paymentMethods;
    }

    /** 前に隠した同じ名前のものがあれば、それを元に戻す。 */
    @Transactional
    PaymentMethod add(String userId, PaymentMethodInput input) {
        Optional<PaymentMethod> same = findSameName(userId, input);
        if (same.isPresent() && !same.get().hidden()) {
            throw sameName();
        }
        PaymentMethod method = new PaymentMethod(
                same.map(PaymentMethod::id).orElseGet(() -> UUID.randomUUID().toString()), input.kind(), input.name(), false);
        if (same.isPresent()) {
            paymentMethods.update(userId, method);
        } else {
            paymentMethods.add(userId, method);
        }
        return method;
    }

    @Transactional
    PaymentMethod update(String userId, String id, PaymentMethodInput input) {
        PaymentMethod current = find(userId, id);
        if (findSameName(userId, input).filter(c -> !c.id().equals(id)).isPresent()) {
            throw sameName();
        }
        PaymentMethod method = new PaymentMethod(id, input.kind(), input.name(), current.hidden());
        paymentMethods.update(userId, method);
        return method;
    }

    /** 使ったことがあるものは、過去の明細に名前を出すため、消さずに隠す。 */
    @Transactional
    void delete(String userId, String id) {
        PaymentMethod method = find(userId, id);
        if (paymentMethods.isUsed(userId, id)) {
            paymentMethods.update(userId, new PaymentMethod(id, method.kind(), method.name(), true));
        } else {
            paymentMethods.delete(userId, id);
        }
    }

    @Transactional
    void reorder(String userId, List<String> ids) {
        paymentMethods.reorder(userId, ids);
    }

    private PaymentMethod find(String userId, String id) {
        return paymentMethods.find(userId, id)
                .orElseThrow(() -> new NotFoundException("この支払い方法は見つかりません。削除されたかもしれません"));
    }

    private Optional<PaymentMethod> findSameName(String userId, PaymentMethodInput input) {
        return paymentMethods.findAll(userId).stream()
                .filter(c -> c.name().equals(input.name()))
                .findFirst();
    }

    private static InvalidInputException sameName() {
        return new InvalidInputException("name", "同じ名前の支払い方法があります");
    }
}
