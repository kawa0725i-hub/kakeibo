package kakeibo;

import static org.mockito.Mockito.when;

import java.nio.file.Path;
import kakeibo.user.CurrentUser;
import kakeibo.user.UserSetup;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

/** APIのテストの土台。毎回、一時的なデータベースに太郎と花子の2人を用意し、太郎で始める。 */
@SpringBootTest
@AutoConfigureMockMvc
abstract class ApiTest {

    @TempDir
    static Path tempDir;

    @DynamicPropertySource
    static void useTemporaryDatabase(DynamicPropertyRegistry registry) {
        registry.add("kakeibo.data-file", () -> tempDir.resolve("test.db").toString());
    }

    @Autowired
    MockMvcTester mvc;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    UserSetup userSetup;

    @MockitoBean
    CurrentUser currentUser;

    @BeforeEach
    void prepareUsers() {
        jdbc.sql("delete from transactions").update();
        jdbc.sql("delete from budgets").update();
        userSetup.prepare("taro", "太郎");
        userSetup.prepare("hanako", "花子");
        loginAs("taro");
    }

    void loginAs(String userId) {
        when(currentUser.id()).thenReturn(userId);
    }
}
