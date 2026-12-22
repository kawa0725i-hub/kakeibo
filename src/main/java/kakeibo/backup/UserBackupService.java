package kakeibo.backup;

import java.time.LocalDate;
import java.util.Map;
import kakeibo.common.InvalidInputException;
import kakeibo.common.Today;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** 自分のデータを、ファイルに保存したり元に戻したりする。 */
@Service
class UserBackupService {

    private final UserBackupRepository backups;
    private final DatabaseCopier copier;
    private final JdbcClient jdbc;
    private final Today today;

    UserBackupService(UserBackupRepository backups, DatabaseCopier copier, JdbcClient jdbc, Today today) {
        this.backups = backups;
        this.copier = copier;
        this.jdbc = jdbc;
        this.today = today;
    }

    UserBackup export(String userId) {
        UserBackup backup =
                new UserBackup(UserBackup.APP, UserBackup.VERSION, today.get(), backups.export(userId));
        jdbc.sql("""
                insert into settings (user_id, last_backup_on) values (?, ?)
                on conflict (user_id) do update set last_backup_on = excluded.last_backup_on
                """)
                .params(userId, today.get().toString())
                .update();
        return backup;
    }

    void restore(String userId, UserBackup backup) {
        Map<?, ?> tables = backup.tables();
        if (!UserBackup.APP.equals(backup.app()) || backup.version() == null || tables == null
                || !tables.containsKey("categories")) {
            throw new InvalidInputException("file", "家計簿のバックアップではないようです");
        }
        if (backup.version() > UserBackup.VERSION) {
            throw new InvalidInputException("file", "新しい家計簿で保存したファイルなので、戻せません");
        }
        copier.copyBeforeRestore();
        try {
            backups.replace(userId, backup.tables());
        } catch (RuntimeException e) {
            // 中身がおかしいファイル。今のデータは変わっていない
            throw new InvalidInputException("file", "ファイルの中身を読み取れませんでした。今の記録は変わっていません");
        }
    }

    /** まだ保存したことがなければ null。 */
    LocalDate lastBackupOn(String userId) {
        return jdbc.sql("select last_backup_on from settings where user_id = ?")
                .param(userId)
                .query(String.class)
                .optional()
                .map(LocalDate::parse)
                .orElse(null);
    }
}
