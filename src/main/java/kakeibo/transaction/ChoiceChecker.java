package kakeibo.transaction;

import kakeibo.category.Category;
import kakeibo.category.CategoryRepository;
import kakeibo.common.InvalidInputException;
import kakeibo.common.MoneyType;
import kakeibo.payment.PaymentMethodRepository;
import org.springframework.stereotype.Component;

/** 選んだカテゴリと支払い方法が、本人のものか確かめる。 */
@Component
public class ChoiceChecker {

    private final CategoryRepository categories;
    private final PaymentMethodRepository paymentMethods;

    ChoiceChecker(CategoryRepository categories, PaymentMethodRepository paymentMethods) {
        this.categories = categories;
        this.paymentMethods = paymentMethods;
    }

    /** paymentMethodId は、決めていないとき null。 */
    public void check(String userId, MoneyType type, String categoryId, String paymentMethodId) {
        Category category = categories.find(userId, categoryId)
                .orElseThrow(() -> new InvalidInputException("categoryId", "カテゴリを選び直してください"));
        if (category.type() != type) {
            throw new InvalidInputException("categoryId", "収入と支出に合ったカテゴリを選んでください");
        }
        if (paymentMethodId != null && paymentMethods.find(userId, paymentMethodId).isEmpty()) {
            throw new InvalidInputException("paymentMethodId", "支払い方法を選び直してください");
        }
    }
}
