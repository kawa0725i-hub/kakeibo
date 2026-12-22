package kakeibo.recurring;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

record FixedCostInput(
        @NotBlank(message = "名前を入れてください") @Size(max = 50, message = "名前は50文字までです") String name,
        @NotNull(message = "金額を入れてください")
        @Min(value = 1, message = "金額は1円以上にしてください")
        @Max(value = 999_999_999, message = "金額が大きすぎます")
        Long amount,
        @NotNull(message = "日を選んでください")
        @Min(value = 1, message = "日を選び直してください")
        @Max(value = 31, message = "日を選び直してください")
        Integer day,
        @NotBlank(message = "カテゴリを選んでください") String categoryId,
        String paymentMethodId) {

    FixedCostInput {
        name = name == null ? "" : name.strip();
    }
}
