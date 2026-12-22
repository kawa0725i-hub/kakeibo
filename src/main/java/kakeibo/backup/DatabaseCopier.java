package kakeibo.backup;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** データのファイルを、別のフォルダにまるごとコピーする。全員分が入っている。 */
@Component
public class DatabaseCopier {

    private static final int DAILY_COPIES = 30;
    private static final int RESTORE_COPIES = 10;
    private static final Pattern DAILY = Pattern.compile("kakeibo-\\d{4}-\\d{2}-\\d{2}\\.db");
    private static final Pattern BEFORE_RESTORE = Pattern.compile("before-restore-\\d{13}\\.db");

    private final JdbcClient jdbc;
    private final Path folder;
    private final Clock clock;

    DatabaseCopier(JdbcClient jdbc, @Value("${kakeibo.backup-dir}") String folder, Clock clock) {
        this.jdbc = jdbc;
        this.folder = Path.of(folder).toAbsolutePath();
        this.clock = clock;
    }

    /** その日の分を作る。もうあれば新しくする。30日分を残し、古いものから消す。 */
    public void copyDaily(LocalDate date) {
        copyTo(folder.resolve(dailyName(date)));
        deleteOld(DAILY, DAILY_COPIES);
    }

    public boolean hasDaily(LocalDate date) {
        return Files.exists(folder.resolve(dailyName(date)));
    }

    /** バックアップから元に戻す前に、今の中身を取っておく。まちがえて戻したときのため。 */
    void copyBeforeRestore() {
        copyTo(folder.resolve("before-restore-" + clock.millis() + ".db"));
        deleteOld(BEFORE_RESTORE, RESTORE_COPIES);
    }

    private static String dailyName(LocalDate date) {
        return "kakeibo-" + date + ".db";
    }

    /** 途中で止まっても前のコピーが壊れないように、別の名前で作ってから入れ替える。 */
    private void copyTo(Path file) {
        try {
            Files.createDirectories(folder);
            Path working = folder.resolve("copying.tmp");
            Files.deleteIfExists(working);
            // ファイルをただコピーすると、書き込みの途中の状態が入ることがある
            jdbc.sql("vacuum into ?").param(working.toString()).update();
            Files.move(working, file, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** 名前の形が合うファイルだけを消す。同じフォルダにほかのものがあっても触らない。 */
    private void deleteOld(Pattern name, int keep) {
        try (Stream<Path> files = Files.list(folder)) {
            List<Path> old = files
                    .filter(file -> name.matcher(file.getFileName().toString()).matches())
                    .sorted(Comparator.comparing((Path file) -> file.getFileName().toString()).reversed())
                    .skip(keep)
                    .toList();
            for (Path file : old) {
                Files.deleteIfExists(file);
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
