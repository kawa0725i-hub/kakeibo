package kakeibo.recurring;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

record SubscriptionInput(
        @NotBlank(message = "名前を入れてください") @Size(max = 50, message = "名前は50文字までです") String name,
        @Size(max = 50, message = "プランは50文字までです") String plan,
        @NotNull(message = "料金を入れてください")
        @Min(value = 1, message = "料金は1円以上にしてください")
        @Max(value = 999_999_999, message = "料金が大きすぎます")
        Long price,
        @NotNull(message = "払い方を選んでください") Cycle cycle,
        @NotNull(message = "次の更新日を入れてください") LocalDate nextDate,
        @NotBlank(message = "カテゴリを選んでください") String categoryId,
        String paymentMethodId) {

    SubscriptionInput {
        name = name == null ? "" : name.strip();
        plan = plan == null ? "" : plan.strip();
    }
}
