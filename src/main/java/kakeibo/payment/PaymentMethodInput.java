package kakeibo.payment;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** 追加と変更のときに、画面から送られてくる内容。 */
record PaymentMethodInput(
        @NotNull(message = "種類を選んでください") PaymentMethod.Kind kind,
        @NotBlank(message = "名前を入れてください")
        @Size(max = 20, message = "名前は20文字までです")
        String name) {

    PaymentMethodInput {
        name = name == null ? "" : name.strip();
    }
}
