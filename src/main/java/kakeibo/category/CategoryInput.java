package kakeibo.category;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import kakeibo.common.MoneyType;

/** 追加と変更のときに、画面から送られてくる内容。 */
record CategoryInput(
        @NotNull(message = "収入か支出かを選んでください") MoneyType type,
        @NotBlank(message = "名前を入れてください")
        @Size(max = 20, message = "名前は20文字までです")
        String name,
        @NotNull(message = "絵を選んでください")
        @Pattern(regexp = "[a-z]{1,20}", message = "絵を選んでください")
        String icon) {

    CategoryInput {
        name = name == null ? "" : name.strip();
    }
}
