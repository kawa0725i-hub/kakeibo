package kakeibo;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** カテゴリと支払い方法の管理。 */
class ChoiceApiTest extends ApiTest {

    @Test
    @DisplayName("使ったカテゴリは、消しても隠すだけで明細に名前が残る。同じ名前を足すと元に戻る")
    void deleteUsedCategory() {
        addExpense("2026-12-01", 500, "食費", "");
        String food = category("taro", "食費");

        assertThat(delete("/api/categories/" + food)).hasStatus(204);
        assertThat(count("categories", "id = '" + food + "' and hidden = 1")).isEqualTo(1);

        assertThat(post("/api/categories", "{\"type\":\"EXPENSE\",\"name\":\"食費\",\"icon\":\"heart\"}")).hasStatus(201)
                .bodyJson().extractingPath("$.id").isEqualTo(food);
        assertThat(count("categories", "id = '" + food + "' and hidden = 0")).isEqualTo(1);
    }

    @Test
    @DisplayName("使っていないカテゴリと支払い方法は、本当に消える")
    void deleteUnused() {
        assertThat(delete("/api/categories/" + category("taro", "保険"))).hasStatus(204);
        assertThat(delete("/api/payment-methods/" + payment("taro", "カード"))).hasStatus(204);
        assertThat(count("categories", "user_id = 'taro' and name = '保険'")).isZero();
        assertThat(count("payment_methods", "user_id = 'taro' and name = 'カード'")).isZero();
    }

    @Test
    @DisplayName("名前を直せる。同じ名前、空の名前、収入と支出の入れ替えはできない")
    void rename() {
        String uri = "/api/categories/" + category("taro", "食費");
        assertThat(put(uri, "{\"type\":\"EXPENSE\",\"name\":\" ごはん \",\"icon\":\"heart\"}")).hasStatusOk()
                .bodyJson().extractingPath("$.name").isEqualTo("ごはん");
        assertThat(put(uri, "{\"type\":\"EXPENSE\",\"name\":\"日用品\",\"icon\":\"heart\"}")).hasStatus(400)
                .bodyJson().extractingPath("$.fields.name").isEqualTo("同じ名前のカテゴリがあります");
        assertThat(put(uri, "{\"type\":\"EXPENSE\",\"name\":\" \",\"icon\":\"heart\"}")).hasStatus(400);
        assertThat(put(uri, "{\"type\":\"INCOME\",\"name\":\"ごはん\",\"icon\":\"heart\"}")).hasStatus(400);
    }

    @Test
    @DisplayName("絵は名前と別に覚える。最初のカテゴリには絵がついていて、選び直せる")
    void icon() {
        String food = category("taro", "食費");
        assertThat(get("/api/categories")).bodyJson().extractingPath("$[?(@.id=='" + food + "')].icon")
                .asArray().containsExactly("bowl");
        assertThat(count("categories", "icon = 'tag'")).isZero();

        String uri = "/api/categories/" + food;
        assertThat(put(uri, "{\"type\":\"EXPENSE\",\"name\":\"食費\",\"icon\":\"cake\"}")).hasStatusOk();
        assertThat(count("categories", "id = '" + food + "' and icon = 'cake'")).isEqualTo(1);
        assertThat(put(uri, "{\"type\":\"EXPENSE\",\"name\":\"食費\"}")).hasStatus(400)
                .bodyJson().extractingPath("$.fields.icon").isEqualTo("絵を選んでください");
    }

    @Test
    @DisplayName("並べ替えられる")
    void reorder() {
        String cash = payment("taro", "現金");
        String paypay = payment("taro", "PayPay");
        String card = payment("taro", "カード");
        assertThat(put("/api/payment-methods/order", "[\"%s\",\"%s\",\"%s\"]".formatted(card, cash, paypay)))
                .hasStatus(204);
        assertThat(get("/api/payment-methods")).bodyJson()
                .extractingPath("$[*].name").asArray().containsExactly("カード", "現金", "PayPay");
    }

    @Test
    @DisplayName("最後のカテゴリは消せない。登録ができなくなるため")
    void lastCategory() {
        jdbc.sql("delete from categories where user_id = 'taro' and type = 'INCOME' and name <> '給与'").update();
        assertThat(delete("/api/categories/" + category("taro", "給与"))).hasStatus(400);
    }

    @Test
    @DisplayName("ほかの人のカテゴリと支払い方法には、触れない")
    void otherUsers() {
        assertThat(delete("/api/categories/" + category("hanako", "食費"))).hasStatus(404);
        assertThat(put("/api/payment-methods/" + payment("hanako", "現金"), "{\"kind\":\"CASH\",\"name\":\"x\"}"))
                .hasStatus(404);
        put("/api/categories/order", "[\"" + category("hanako", "その他") + "\"]");
        assertThat(count("categories", "user_id = 'hanako' and name = 'その他' and sort_order = 0")).isZero();
    }

    private int count(String table, String where) {
        return jdbc.sql("select count(*) from " + table + " where " + where).query(Integer.class).single();
    }
}
