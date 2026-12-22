package kakeibo.transaction;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import kakeibo.common.MoneyType;

/** 登録と変更のときに、画面から送られてくる内容。 */
record TransactionInput(
        @NotNull(message = "日付を入れてください") LocalDate date,
        @NotNull(message = "収入か支出かを選んでください") MoneyType type,
        @NotNull(message = "金額を入れてください")
        @Min(value = 1, message = "金額は1円以上にしてください")
        @Max(value = 999_999_999, message = "金額が大きすぎます")
        Long amount,
        @NotBlank(message = "カテゴリを選んでください") String categoryId,
        String paymentMethodId,
        @Size(max = 100, message = "店名は100文字までです") String shop,
        @Size(max = 500, message = "メモは500文字までです") String memo) {

    /** 何も入っていない店名やメモは空文字に、支払い方法は null にそろえる。 */
    TransactionInput {
        shop = shop == null ? "" : shop.strip();
        memo = memo == null ? "" : memo.strip();
        paymentMethodId = paymentMethodId == null || paymentMethodId.isBlank() ? null : paymentMethodId;
    }

    Transaction toTransaction(String id) {
        return new Transaction(id, date, type, amount, categoryId, paymentMethodId, shop, memo);
    }
}
