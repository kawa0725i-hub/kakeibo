package kakeibo.summary;

import java.time.Year;
import java.time.YearMonth;
import kakeibo.user.CurrentUser;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/summaries")
class SummaryController {

    private final SummaryService service;
    private final CurrentUser currentUser;

    SummaryController(SummaryService service, CurrentUser currentUser) {
        this.service = service;
        this.currentUser = currentUser;
    }

    @GetMapping("/years/{year}")
    YearSummary year(@PathVariable Year year) {
        return service.year(currentUser.id(), year);
    }

    @GetMapping("/months/{month}")
    MonthSummary month(@PathVariable YearMonth month) {
        return service.month(currentUser.id(), month);
    }
}
