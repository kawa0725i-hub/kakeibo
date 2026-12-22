package kakeibo.nightly;

import kakeibo.common.Today;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/** 毎晩の処理を動かす時計。AWS に移すときは、ここだけを差し替える。 */
@Configuration
@EnableScheduling
class NightlyClock {

    private final NightlyJob job;
    private final Today today;

    NightlyClock(NightlyJob job, Today today) {
        this.job = job;
        this.today = today;
    }

    @Scheduled(cron = "0 0 22 * * *", zone = Today.ZONE)
    void atNight() {
        job.run(today.get());
    }

    @EventListener(ApplicationReadyEvent.class)
    void atStart() {
        job.catchUp(today.get());
    }
}
