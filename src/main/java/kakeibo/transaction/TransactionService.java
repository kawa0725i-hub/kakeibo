package kakeibo.transaction;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import kakeibo.common.InvalidInputException;
import kakeibo.common.NotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 明細の決まりごと。保存のしかたは知らない。 */
@Service
class TransactionService {

    private final TransactionRepository transactions;
    private final ChoiceChecker choices;

    TransactionService(TransactionRepository transactions, ChoiceChecker choices) {
        this.transactions = transactions;
        this.choices = choices;
    }

    List<Transaction> list(String userId, LocalDate from, LocalDate to, TransactionFilter filter) {
        if (from.isAfter(to)) {
            throw new InvalidInputException("from", "始まりの日は、終わりの日より前にしてください");
        }
        return transactions.findBetween(userId, from, to).stream().filter(filter::matches).toList();
    }

    Transaction get(String userId, LocalDate date, String id) {
        return transactions.find(userId, date, id).orElseThrow(TransactionService::notFound);
    }

    @Transactional
    Transaction add(String userId, TransactionInput input) {
        choices.check(userId, input.type(), input.categoryId(), input.paymentMethodId());
        Transaction transaction = input.toTransaction(UUID.randomUUID().toString());
        transactions.add(userId, transaction, Source.MANUAL);
        return transaction;
    }

    @Transactional
    Transaction update(String userId, LocalDate currentDate, String id, TransactionInput input) {
        choices.check(userId, input.type(), input.categoryId(), input.paymentMethodId());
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

    private static NotFoundException notFound() {
        return new NotFoundException("この明細は見つかりません。削除されたかもしれません");
    }
}
