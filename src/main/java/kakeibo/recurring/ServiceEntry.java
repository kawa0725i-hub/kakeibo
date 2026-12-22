package kakeibo.recurring;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** サブスクを追加するときに選ぶサービス。新しく足すときは id が null。 */
public record ServiceEntry(
        String id,
        @NotBlank(message = "サービスの名前を入れてください") @Size(max = 50, message = "名前は50文字までです") String name,
        @NotEmpty(message = "プランを1つ以上入れてください") @Size(max = 20, message = "プランは20個までです")
        List<@Valid Plan> plans) {

    public record Plan(
            @NotBlank(message = "プランの名前を入れてください") @Size(max = 50, message = "名前は50文字までです") String name,
            @NotNull(message = "料金を入れてください")
            @Min(value = 1, message = "料金は1円以上にしてください")
            @Max(value = 999_999_999, message = "料金が大きすぎます")
            Long price,
            @NotNull(message = "払い方を選んでください") Cycle cycle) {
    }

    ServiceEntry withId(String newId) {
        return new ServiceEntry(newId, name.strip(), plans);
    }

    static Plan monthly(String name, long price) {
        return new Plan(name, price, Cycle.MONTHLY);
    }

    static Plan yearly(String name, long price) {
        return new Plan(name, price, Cycle.YEARLY);
    }
}
