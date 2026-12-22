package kakeibo.common;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import org.springframework.stereotype.Component;

/** 日本の今日の日付。 */
@Component
public class Today {

    public static final String ZONE = "Asia/Tokyo";

    private final Clock clock;

    Today(Clock clock) {
        this.clock = clock.withZone(ZoneId.of(ZONE));
    }

    public LocalDate get() {
        return LocalDate.now(clock);
    }
}
