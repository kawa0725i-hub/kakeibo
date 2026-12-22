package kakeibo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.when;

import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import kakeibo.common.Today;
import kakeibo.user.CurrentUser;
import kakeibo.user.UserSetup;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** APIのテストの土台。毎回、一時的なデータベースに太郎と花子の2人を用意し、太郎で始める。 */
@SpringBootTest
@AutoConfigureMockMvc
abstract class ApiTest {

    /** 消す順番。前の表が、後の表を使っている。 */
    private static final List<String> TABLES = List.of(
            "settings", "subscriptions", "service_plans", "services", "fixed_costs", "budgets",
            "transactions", "payment_methods", "categories", "users");

    /** 毎回新しいフォルダ。アプリが開いたままのファイルは Windows では消せないので、後片づけは mvn clean に任せる。 */
    static final Path DATA = Path.of("target", "test-data", UUID.randomUUID().toString());

    @DynamicPropertySource
    static void useTemporaryDatabase(DynamicPropertyRegistry registry) {
        registry.add("kakeibo.data-file", () -> DATA.resolve("test.db").toString());
        registry.add("kakeibo.backup-dir", () -> DATA.resolve("backup").toString());
    }

    @Autowired
    MockMvcTester mvc;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    UserSetup userSetup;

    @MockitoBean
    CurrentUser currentUser;

    @MockitoSpyBean
    Today today;

    @BeforeEach
    void prepareUsers() {
        for (String table : TABLES) {
            jdbc.sql("delete from " + table).update();
        }
        setToday("2026-12-22");
        userSetup.prepare("taro", "太郎");
        userSetup.prepare("hanako", "花子");
        loginAs("taro");
    }

    void loginAs(String userId) {
        when(currentUser.id()).thenReturn(userId);
    }

    void setToday(String date) {
        doReturn(LocalDate.parse(date)).when(today).get();
    }

    MvcTestResult get(String uri, Object... values) {
        return mvc.get().uri(uri, values).exchange();
    }

    MvcTestResult post(String uri, String json) {
        return mvc.post().uri(uri).contentType(MediaType.APPLICATION_JSON).content(json).exchange();
    }

    MvcTestResult put(String uri, String json) {
        return mvc.put().uri(uri).contentType(MediaType.APPLICATION_JSON).content(json).exchange();
    }

    MvcTestResult delete(String uri) {
        return mvc.delete().uri(uri).exchange();
    }

    /** その人のカテゴリのID。 */
    String category(String userId, String name) {
        return jdbc.sql("select id from categories where user_id = ? and name = ? limit 1")
                .params(userId, name).query(String.class).single();
    }

    String payment(String userId, String name) {
        return jdbc.sql("select id from payment_methods where user_id = ? and name = ?")
                .params(userId, name).query(String.class).single();
    }

    /** 太郎の支出を1件登録して、IDを返す。 */
    String addExpense(String date, int amount, String category, String shop) {
        return addExpense(date, amount, category, shop, "");
    }

    String addExpense(String date, int amount, String category, String shop, String memo) {
        assertThat(post("/api/transactions", """
                {"date":"%s","type":"EXPENSE","amount":%d,"categoryId":"%s","shop":"%s","memo":"%s"}
                """.formatted(date, amount, category("taro", category), shop, memo))).hasStatus(201);
        return jdbc.sql("select id from transactions order by rowid desc limit 1").query(String.class).single();
    }
}
