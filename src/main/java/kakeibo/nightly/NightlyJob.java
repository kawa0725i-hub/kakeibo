package kakeibo.nightly;

import java.time.LocalDate;
import kakeibo.backup.DatabaseCopier;
import kakeibo.recurring.RecurringRecorder;
import kakeibo.user.UserSetup;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/** 毎晩の処理。いつ動かすかは知らない。 */
@Component
class NightlyJob {

    private static final Logger log = LoggerFactory.getLogger(NightlyJob.class);

    private final UserSetup users;
    private final RecurringRecorder recorder;
    private final DatabaseCopier copier;

    NightlyJob(UserSetup users, RecurringRecorder recorder, DatabaseCopier copier) {
        this.users = users;
        this.recorder = recorder;
        this.copier = copier;
    }

    /** 毎晩22時の分。 */
    void run(LocalDate today) {
        recordAll(today);
        backup(today);
    }

    /** PCが止まっていて抜けた分だけを行う。 */
    void catchUp(LocalDate today) {
        recordAll(today);
        if (!copier.hasDaily(today) && !copier.hasDaily(today.minusDays(1))) {
            backup(today);
        }
    }

    /** 1人分が失敗しても、ほかの人の分は続ける。ログに金額や店名は書かない。 */
    private void recordAll(LocalDate today) {
        for (String userId : users.allUserIds()) {
            try {
                recorder.record(userId, today);
            } catch (RuntimeException e) {
                log.error("固定費とサブスクを記録できませんでした。次に動いたときに、もう一度行います。userId={}", userId, e);
            }
        }
    }

    private void backup(LocalDate today) {
        try {
            copier.copyDaily(today);
        } catch (RuntimeException e) {
            log.error("データのコピーに失敗しました", e);
        }
    }
}
