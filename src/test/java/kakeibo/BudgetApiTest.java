package kakeibo;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

class BudgetApiTest extends ApiTest {

    @Test
    @DisplayName("予算は決めた月から先に使われ、変えても前の月は変わらない")
    void budgetStartsFromMonth() {
        assertThat(save("2026-10", "100000")).hasStatusOk();
        assertThat(save("2026-12", "80000")).hasStatusOk();

        assertBudget("2026-09", null);
        assertBudget("2026-10", 100000);
        assertBudget("2026-11", 100000);
        assertBudget("2026-12", 80000);
        assertBudget("2027-03", 80000);
    }

    @Test
    @DisplayName("同じ月の予算は、決め直せる")
    void saveTwice() {
        save("2026-12", "80000");
        save("2026-12", "90000");
        assertBudget("2026-12", 90000);
    }

    @Test
    @DisplayName("ほかの人の予算は見えない")
    void otherUsers() {
        save("2026-12", "80000");
        loginAs("hanako");
        assertBudget("2026-12", null);
    }

    @Test
    @DisplayName("0円、空、ない月は使えない")
    void wrongInput() {
        assertThat(save("2026-12", "0")).hasStatus(400)
                .bodyJson().extractingPath("$.fields.amount").isEqualTo("金額は1円以上にしてください");
        assertThat(save("2026-12", "null")).hasStatus(400);
        assertThat(save("2026-13", "80000")).hasStatus(400);
        assertBudget("2026-12", null);
    }

    private MvcTestResult save(String month, String amount) {
        return mvc.put().uri("/api/budgets/" + month).contentType(MediaType.APPLICATION_JSON)
                .content("{\"amount\":" + amount + "}").exchange();
    }

    private void assertBudget(String month, Integer amount) {
        assertThat(mvc.get().uri("/api/budgets/" + month)).hasStatusOk()
                .bodyJson().extractingPath("$.amount").isEqualTo(amount);
    }
}
