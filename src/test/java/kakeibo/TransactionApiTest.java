package kakeibo;

import static org.assertj.core.api.Assertions.assertThat;

import com.jayway.jsonpath.JsonPath;
import java.io.UnsupportedEncodingException;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

class TransactionApiTest extends ApiTest {

    @Test
    @DisplayName("登録した明細が、その月の一覧に新しい日付の順で出る")
    void addAndList() {
        add("2026-12-01", 500, "コンビニ");
        add("2026-12-31", 1200, "スーパー");
        add("2027-01-01", 300, "来月の分");

        assertThat(list("2026-12-01", "2026-12-31")).hasStatusOk().bodyJson()
                .extractingPath("$[*].shop").asArray().containsExactly("スーパー", "コンビニ");
    }

    @Test
    @DisplayName("内容を変えられる。日付を別の月に変えたら、その月に移る")
    void update() {
        String id = add("2026-12-10", 500, "コンビニ");

        assertThat(mvc.put().uri("/api/transactions/2026-12-10/" + id)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json("2026-11-30", 650, category("taro", "食費"), "本屋"))).hasStatusOk();

        assertThat(list("2026-12-01", "2026-12-31")).bodyJson().extractingPath("$").asArray().isEmpty();
        assertThat(list("2026-11-01", "2026-11-30")).bodyJson()
                .extractingPath("$[0].amount").isEqualTo(650);
    }

    @Test
    @DisplayName("削除すると一覧から消えるが、データには印をつけて残る")
    void delete() {
        String id = add("2026-12-10", 500, "コンビニ");

        assertThat(mvc.delete().uri("/api/transactions/2026-12-10/" + id)).hasStatus(204);

        assertThat(list("2026-12-01", "2026-12-31")).bodyJson().extractingPath("$").asArray().isEmpty();
        assertThat(mvc.get().uri("/api/transactions/2026-12-10/" + id)).hasStatus(404);
        assertThat(jdbc.sql("select count(*) from transactions where id = ? and deleted_at is not null")
                .param(id).query(Integer.class).single()).isEqualTo(1);
    }

    @Test
    @DisplayName("ほかの人の明細は、見ることも変えることも消すこともできない")
    void otherUsersCannotTouch() {
        String id = add("2026-12-10", 500, "コンビニ");
        String uri = "/api/transactions/2026-12-10/" + id;

        loginAs("hanako");
        assertThat(list("2026-12-01", "2026-12-31")).bodyJson().extractingPath("$").asArray().isEmpty();
        assertThat(mvc.get().uri(uri)).hasStatus(404);
        assertThat(mvc.put().uri(uri).contentType(MediaType.APPLICATION_JSON)
                .content(json("2026-12-10", 1, category("hanako", "食費"), "いたずら"))).hasStatus(404);
        assertThat(mvc.delete().uri(uri)).hasStatus(404);

        loginAs("taro");
        assertThat(mvc.get().uri(uri)).hasStatusOk().bodyJson().extractingPath("$.amount").isEqualTo(500);
    }

    @Test
    @DisplayName("ほかの人のカテゴリや、収入と支出が合わないカテゴリは使えない")
    void wrongCategory() {
        assertThat(post(json("2026-12-10", 500, category("hanako", "食費"), ""))).hasStatus(400)
                .bodyJson().extractingPath("$.fields.categoryId").isEqualTo("カテゴリを選び直してください");
        assertThat(post(json("2026-12-10", 500, category("taro", "給与"), ""))).hasStatus(400)
                .bodyJson().extractingPath("$.fields.categoryId").isEqualTo("収入と支出に合ったカテゴリを選んでください");
    }

    @Test
    @DisplayName("0円、小数、ない日付は登録できない")
    void wrongInput() {
        String food = category("taro", "食費");
        assertThat(post(json("2026-12-10", 0, food, ""))).hasStatus(400)
                .bodyJson().extractingPath("$.fields.amount").isEqualTo("金額は1円以上にしてください");
        assertThat(post(json("2026-12-10", 0, food, "").replace(":0,", ":12.5,"))).hasStatus(400);
        assertThat(post(json("2026-02-30", 500, food, ""))).hasStatus(400);
        assertThat(jdbc.sql("select count(*) from transactions").query(Integer.class).single()).isZero();
    }

    @Test
    @DisplayName("同じ人を2回用意しても、カテゴリは増えない")
    void prepareTwice() {
        userSetup.prepare("taro", "太郎");
        assertThat(mvc.get().uri("/api/categories")).bodyJson().extractingPath("$").asArray().hasSize(20);
    }

    private String add(String date, int amount, String shop) {
        assertThat(post(json(date, amount, category("taro", "食費"), shop))).hasStatus(201);
        return jdbc.sql("select id from transactions where date = ? and shop = ?")
                .params(date, shop).query(String.class).single();
    }

    private MvcTestResult post(String json) {
        return mvc.post().uri("/api/transactions").contentType(MediaType.APPLICATION_JSON).content(json).exchange();
    }

    private MvcTestResult list(String from, String to) {
        return mvc.get().uri("/api/transactions?from={from}&to={to}", from, to).exchange();
    }

    private static String json(String date, int amount, String categoryId, String shop) {
        return """
                {"date":"%s","type":"EXPENSE","amount":%d,"categoryId":"%s","shop":"%s"}
                """.formatted(date, amount, categoryId, shop);
    }

    @Test
    @DisplayName("カテゴリ、支払い方法、文字で絞れる。全角と半角、大文字と小文字は区別しない")
    void search() {
        addExpense("2026-12-01", 500, "食費", "ＡＢＣマート");
        addExpense("2026-12-02", 600, "食費", "見本スーパー", "夕飯 abc");
        addExpense("2026-12-03", 700, "日用品", "見本ドラッグ");

        assertThat(search("q=Abc")).isEqualTo(List.of(600, 500));
        assertThat(search("q=見本&categoryId=" + category("taro", "食費"))).isEqualTo(List.of(600));
        assertThat(search("type=INCOME")).isEqualTo(List.of());
        assertThat(search("paymentMethodId=" + payment("taro", "現金"))).isEqualTo(List.of());
        assertThat(search("q=100%")).isEqualTo(List.of());
    }

    private Object search(String query) {
        return jsonPath(get("/api/transactions?from=2026-12-01&to=2026-12-31&" + query), "$[*].amount");
    }

    private static Object jsonPath(MvcTestResult result, String path) {
        assertThat(result).hasStatusOk();
        try {
            return JsonPath.read(result.getResponse().getContentAsString(), path);
        } catch (UnsupportedEncodingException e) {
            throw new IllegalStateException(e);
        }
    }
}
