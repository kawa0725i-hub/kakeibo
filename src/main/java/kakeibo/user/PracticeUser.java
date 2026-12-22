package kakeibo.user;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** 練習用のユーザー。ログインなしで使えてしまうので、本番では絶対に使わない。 */
@Component
@Profile("!production")
class PracticeUser implements CurrentUser, ApplicationRunner {

    private static final String ID = "practice";

    private final UserSetup userSetup;

    PracticeUser(UserSetup userSetup) {
        this.userSetup = userSetup;
    }

    @Override
    public String id() {
        return ID;
    }

    @Override
    public void run(ApplicationArguments args) {
        userSetup.prepare(ID, "練習用");
    }
}
