package kakeibo.backup;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** 1人分の全データ。tables は「表の名前 → 行」で、行は「項目の名前 → 値」。 */
record UserBackup(String app, Integer version, LocalDate savedOn, Map<String, List<Map<String, Object>>> tables) {

    static final String APP = "kakeibo";
    static final int VERSION = 1;
}
