package kakeibo.budget;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.YearMonth;
import kakeibo.user.CurrentUser;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/budgets")
class BudgetController {

    record BudgetInput(
            @NotNull(message = "金額を入れてください")
            @Min(value = 1, message = "金額は1円以上にしてください")
            @Max(value = 999_999_999, message = "金額が大きすぎます")
            Long amount) {
    }

    private final BudgetRepository budgets;
    private final CurrentUser currentUser;

    BudgetController(BudgetRepository budgets, CurrentUser currentUser) {
        this.budgets = budgets;
        this.currentUser = currentUser;
    }

    @GetMapping("/{month}")
    Budget get(@PathVariable YearMonth month) {
        return new Budget(budgets.find(currentUser.id(), month).orElse(null));
    }

    @PutMapping("/{month}")
    Budget save(@PathVariable YearMonth month, @Valid @RequestBody BudgetInput input) {
        budgets.save(currentUser.id(), month, input.amount());
        return new Budget(input.amount());
    }
}
