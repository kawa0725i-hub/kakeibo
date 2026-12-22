package kakeibo;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import kakeibo.recurring.RecurringRecorder;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 固定費、サブスク、サービス一覧。 */
class RecurringApiTest extends ApiTest {

    @Autowired
    RecurringRecorder recorder;

    @Test
    @DisplayName("月の最後の日の固定費は、2月は28日に記録する。何回動いても1件だけ")
    void fixedCostAtEndOfMonth() {
        assertThat(addFixedCost("家賃", 31)).hasStatus(201);
        assertThat(recorded()).isEmpty();

        recordOn("2027-02-28");
        recordOn("2027-02-28");

        assertThat(recorded()).containsExactly("2026-12-31 家賃", "2027-01-31 家賃", "2027-02-28 家賃");
    }

    @Test
    @DisplayName("日が過ぎた固定費は来月から、今日の固定費はすぐに記録する")
    void fixedCostStart() {
        addFixedCost("過ぎた分", 21);
        addFixedCost("今日の分", 22);
        assertThat(recorded()).containsExactly("2026-12-22 今日の分");

        recordOn("2027-01-21");
        assertThat(recorded()).containsExactly("2026-12-22 今日の分", "2027-01-21 過ぎた分");
    }

    @Test
    @DisplayName("固定費の記録ずみの月は、日を変えても二重に記録しない")
    void changeDay() {
        addFixedCost("家賃", 22);
        String id = id("fixed_costs");
        setToday("2026-12-25");
        assertThat(put("/api/fixed-costs/" + id, fixedCost("家賃", 25))).hasStatusOk();
        assertThat(recorded()).containsExactly("2026-12-22 家賃");
    }

    @Test
    @DisplayName("やめた固定費は、記録が止まり、前の記録は残る")
    void endFixedCost() {
        addFixedCost("家賃", 22);
        assertThat(delete("/api/fixed-costs/" + id("fixed_costs"))).hasStatus(204);
        recordOn("2027-03-31");
        assertThat(recorded()).containsExactly("2026-12-22 家賃");
        assertThat(get("/api/fixed-costs")).bodyJson().extractingPath("$").asArray().isEmpty();
    }

    @Test
    @DisplayName("31日の月払いは、2月の後にまた31日に戻る")
    void monthlySubscription() {
        assertThat(addSubscription("MONTHLY", "2026-12-31")).hasStatus(201);
        recordOn("2027-03-31");
        assertThat(recorded()).containsExactly(
                "2026-12-31 見本動画", "2027-01-31 見本動画", "2027-02-28 見本動画", "2027-03-31 見本動画");
        assertNextDate("2027-04-30");
    }

    @Test
    @DisplayName("年払いは1年に1回だけ。うるう日の契約も続く")
    void yearlySubscription() {
        setToday("2028-02-01");
        addSubscription("YEARLY", "2028-02-29");
        recordOn("2028-12-31");
        assertThat(recorded()).containsExactly("2028-02-29 見本動画");
        assertNextDate("2029-02-28");
        recordOn("2032-02-29");
        assertNextDate("2033-02-28");
        assertThat(recorded()).last().isEqualTo("2032-02-29 見本動画");
    }

    @Test
    @DisplayName("解約したサブスクは記録しない。過ぎた日を更新日にはできない")
    void endSubscription() {
        assertThat(addSubscription("MONTHLY", "2026-12-21")).hasStatus(400)
                .bodyJson().extractingPath("$.fields.nextDate").isNotNull();
        addSubscription("MONTHLY", "2026-12-23");
        assertThat(delete("/api/subscriptions/" + id("subscriptions"))).hasStatus(204);
        recordOn("2027-02-01");
        assertThat(recorded()).isEmpty();
    }

    @Test
    @DisplayName("まとめて追加して1つでもおかしければ、どれも追加しない")
    void addAllOrNothing() {
        String ok = subscription("MONTHLY", "2027-01-05");
        String wrong = subscription("MONTHLY", "2020-01-05");
        assertThat(post("/api/subscriptions", "{\"items\":[" + ok + "," + wrong + "]}")).hasStatus(400);
        assertThat(get("/api/subscriptions")).bodyJson().extractingPath("$").asArray().isEmpty();
    }

    @Test
    @DisplayName("サービス一覧は最初から用意してあり、足す、直す、消すができる")
    void services() {
        assertThat(get("/api/services")).bodyJson().extractingPath("$[0].name").isEqualTo("Netflix");

        String plan = "{\"name\":\"月払い\",\"price\":700,\"cycle\":\"MONTHLY\"}";
        assertThat(post("/api/services", "{\"name\":\"見本動画\",\"plans\":[" + plan + "]}")).hasStatus(201);
        String id = jdbc.sql("select id from services where name = '見本動画'").query(String.class).single();
        assertThat(put("/api/services/" + id, "{\"name\":\"見本映画\",\"plans\":[" + plan + "," + plan + "]}"))
                .hasStatusOk();
        assertThat(get("/api/services")).bodyJson().extractingPath("$[-1:].name").asArray().containsExactly("見本映画");
        assertThat(post("/api/services", "{\"name\":\"プランなし\",\"plans\":[]}")).hasStatus(400);
        assertThat(delete("/api/services/" + id)).hasStatus(204);

        loginAs("hanako");
        String taros = jdbc.sql("select id from services where user_id = 'taro' limit 1").query(String.class).single();
        assertThat(delete("/api/services/" + taros)).hasStatus(404);
    }

    private MvcTestResult addFixedCost(String name, int day) {
        return post("/api/fixed-costs", fixedCost(name, day));
    }

    private String fixedCost(String name, int day) {
        return """
                {"name":"%s","amount":48000,"day":%d,"categoryId":"%s"}
                """.formatted(name, day, category("taro", "住居費"));
    }

    private MvcTestResult addSubscription(String cycle, String nextDate) {
        return post("/api/subscriptions", "{\"items\":[" + subscription(cycle, nextDate) + "]}");
    }

    private String subscription(String cycle, String nextDate) {
        return """
                {"name":"見本動画","plan":"見本","price":700,"cycle":"%s","nextDate":"%s","categoryId":"%s"}
                """.formatted(cycle, nextDate, category("taro", "サブスク"));
    }

    private void recordOn(String date) {
        recorder.record("taro", LocalDate.parse(date));
    }

    private List<String> recorded() {
        return jdbc.sql("select date || ' ' || shop from transactions order by date, shop")
                .query(String.class).list();
    }

    private String id(String table) {
        return jdbc.sql("select id from " + table).query(String.class).single();
    }

    private void assertNextDate(String date) {
        assertThat(get("/api/subscriptions")).bodyJson().extractingPath("$[0].nextDate").isEqualTo(date);
    }
}
