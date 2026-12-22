package kakeibo.backup;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import kakeibo.category.Category;
import kakeibo.category.CategoryRepository;
import kakeibo.common.InvalidInputException;
import kakeibo.common.MoneyType;
import kakeibo.payment.PaymentMethod;
import kakeibo.payment.PaymentMethodRepository;
import kakeibo.transaction.Transaction;
import kakeibo.transaction.TransactionRepository;
import kakeibo.user.CurrentUser;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 明細を、表計算ソフトで開ける CSV で書き出す。 */
@RestController
class CsvController {

    private static final String HEADER = "日付,種別,金額,カテゴリ,店名,支払い方法,メモ";
    // これがないと、Excel で文字化けする
    private static final String BOM = "\uFEFF";

    private final TransactionRepository transactions;
    private final CategoryRepository categories;
    private final PaymentMethodRepository paymentMethods;
    private final CurrentUser currentUser;

    CsvController(
            TransactionRepository transactions,
            CategoryRepository categories,
            PaymentMethodRepository paymentMethods,
            CurrentUser currentUser) {
        this.transactions = transactions;
        this.categories = categories;
        this.paymentMethods = paymentMethods;
        this.currentUser = currentUser;
    }

    @GetMapping("/api/export/transactions.csv")
    ResponseEntity<byte[]> export(@RequestParam LocalDate from, @RequestParam LocalDate to) {
        if (from.isAfter(to)) {
            throw new InvalidInputException("from", "始まりの日は、終わりの日より前にしてください");
        }
        String userId = currentUser.id();
        Map<String, String> categoryNames = categories.findAll(userId).stream()
                .collect(Collectors.toMap(Category::id, Category::name));
        Map<String, String> paymentNames = paymentMethods.findAll(userId).stream()
                .collect(Collectors.toMap(PaymentMethod::id, PaymentMethod::name));

        List<Transaction> oldestFirst = transactions.findBetween(userId, from, to).reversed();
        String csv = Stream.concat(
                        Stream.of(HEADER),
                        oldestFirst.stream().map(t -> line(t, categoryNames, paymentNames)))
                .collect(Collectors.joining("\r\n", BOM, "\r\n"));
        return ResponseEntity.ok()
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename("kakeibo.csv").build().toString())
                .body(csv.getBytes(StandardCharsets.UTF_8));
    }

    private static String line(Transaction t, Map<String, String> categoryNames, Map<String, String> paymentNames) {
        return Stream.of(
                        t.date().toString(),
                        t.type() == MoneyType.INCOME ? "収入" : "支出",
                        String.valueOf(t.amount()),
                        text(categoryNames.get(t.categoryId())),
                        text(t.shop()),
                        text(t.paymentMethodId() == null ? "" : paymentNames.get(t.paymentMethodId())),
                        text(t.memo()))
                .collect(Collectors.joining(","));
    }

    /** = や + で始まる文字は、開いたときに計算式として動かないように ' をつける。 */
    private static String text(String value) {
        String safe = value.matches("(?s)[=+\\-@\\t\\r].*") ? "'" + value : value;
        return '"' + safe.replace("\"", "\"\"") + '"';
    }
}
