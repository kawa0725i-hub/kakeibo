package kakeibo.common;

import com.zaxxer.hikari.HikariDataSource;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.sqlite.SQLiteConfig;
import org.sqlite.SQLiteDataSource;

/** SQLite のファイルを開く設定。 */
@Configuration
class DatabaseConfig {

    @Bean
    DataSource dataSource(@Value("${kakeibo.data-file}") String dataFile) throws IOException {
        Path file = Path.of(dataFile).toAbsolutePath();
        Files.createDirectories(file.getParent());

        SQLiteConfig config = new SQLiteConfig();
        // SQLite は、指定しないと表どうしの結びつき（外部キー）を確かめない
        config.enforceForeignKeys(true);
        config.setJournalMode(SQLiteConfig.JournalMode.WAL);
        config.setBusyTimeout(5000);

        SQLiteDataSource sqlite = new SQLiteDataSource(config);
        sqlite.setUrl("jdbc:sqlite:" + file);

        // SQLite に同時に書き込めるのは1つだけなので、接続も1つにして順番に処理する
        HikariDataSource pool = new HikariDataSource();
        pool.setDataSource(sqlite);
        pool.setMaximumPoolSize(1);
        return pool;
    }

    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }
}
