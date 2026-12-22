package kakeibo.backup;

import java.time.LocalDate;
import kakeibo.user.CurrentUser;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/backup")
class BackupController {

    record LastBackup(LocalDate savedOn) {
    }

    private final UserBackupService service;
    private final CurrentUser currentUser;

    BackupController(UserBackupService service, CurrentUser currentUser) {
        this.service = service;
        this.currentUser = currentUser;
    }

    @GetMapping
    UserBackup export() {
        return service.export(currentUser.id());
    }

    @GetMapping("/last")
    LastBackup last() {
        return new LastBackup(service.lastBackupOn(currentUser.id()));
    }

    @PostMapping("/restore")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void restore(@RequestBody UserBackup backup) {
        service.restore(currentUser.id(), backup);
    }
}
