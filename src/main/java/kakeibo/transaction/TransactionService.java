package kakeibo.transaction;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import kakeibo.category.Category;
import kakeibo.category.CategoryRepository;
import kakeibo.common.InvalidInputException;
import kakeibo.common.NotFoundException;
import kakeibo.payment.PaymentMethodRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 明細の決まりごと。保存のしかたは知らない。 */
@Service
class TransactionService {

    private final TransactionRepository transactions;
    private final CategoryRepository categories;
    private final PaymentMethodRepository paymentMethods;

    TransactionService(
            TransactionRepository transactions,
            CategoryRepository categories,
            PaymentMethodRepository paymentMethods) {
        this.transactions = transactions;
        this.categories = categories;
        this.paymentMethods = paymentMethods;
    }

    List<Transaction> list(String userId, LocalDate from, LocalDate to) {
        if (from.isAfter(to)) {
            throw new InvalidInputException("from", "始まりの日は、終わりの日より前にしてください");
        }
        return transactions.findBetween(userId, from, to);
    }

    Transaction get(String userId, LocalDate date, String id) {
        return transactions.find(userId, date, id).orElseThrow(TransactionService::notFound);
    }

    @Transactional
    Transaction add(String userId, TransactionInput input) {
        checkChoices(userId, input);
        Transaction transaction = input.toTransaction(UUID.randomUUID().toString());
        transactions.add(userId, transaction);
        return transaction;
    }

    @Transactional
    Transaction update(String userId, LocalDate currentDate, String id, TransactionInput input) {
        checkChoices(userId, input);
        Transaction transaction = input.toTransaction(id);
        if (!transactions.update(userId, currentDate, transaction)) {
            throw notFound();
        }
        return transaction;
    }

    void delete(String userId, LocalDate date, String id) {
        if (!transactions.delete(userId, date, id)) {
            throw notFound();
        }
    }

    /** 選んだカテゴリと支払い方法が、本人のものか確かめる。 */
    private void checkChoices(String userId, TransactionInput input) {
        Category category = categories.find(userId, input.categoryId())
                .orElseThrow(() -> new InvalidInputException("categoryId", "カテゴリを選び直してください"));
        if (category.type() != input.type()) {
            throw new InvalidInputException("categoryId", "収入と支出に合ったカテゴリを選んでください");
        }
        if (input.paymentMethodId() != null
                && paymentMethods.find(userId, input.paymentMethodId()).isEmpty()) {
            throw new InvalidInputException("paymentMethodId", "支払い方法を選び直してください");
        }
    }

    private static NotFoundException notFound() {
        return new NotFoundException("この明細は見つかりません。削除されたかもしれません");
    }
}
