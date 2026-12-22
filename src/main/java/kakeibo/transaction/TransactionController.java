package kakeibo.transaction;

import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import kakeibo.common.MoneyType;
import kakeibo.user.CurrentUser;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/transactions")
class TransactionController {

    private final TransactionService service;
    private final CurrentUser currentUser;

    TransactionController(TransactionService service, CurrentUser currentUser) {
        this.service = service;
        this.currentUser = currentUser;
    }

    @GetMapping
    List<Transaction> list(
            @RequestParam LocalDate from,
            @RequestParam LocalDate to,
            @RequestParam(required = false) MoneyType type,
            @RequestParam(required = false) String categoryId,
            @RequestParam(required = false) String paymentMethodId,
            @RequestParam(required = false) String q) {
        return service.list(
                currentUser.id(), from, to, new TransactionFilter(type, categoryId, paymentMethodId, q));
    }

    @GetMapping("/{date}/{id}")
    Transaction get(@PathVariable LocalDate date, @PathVariable String id) {
        return service.get(currentUser.id(), date, id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    Transaction add(@Valid @RequestBody TransactionInput input) {
        return service.add(currentUser.id(), input);
    }

    @PutMapping("/{date}/{id}")
    Transaction update(
            @PathVariable LocalDate date, @PathVariable String id, @Valid @RequestBody TransactionInput input) {
        return service.update(currentUser.id(), date, id, input);
    }

    @DeleteMapping("/{date}/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable LocalDate date, @PathVariable String id) {
        service.delete(currentUser.id(), date, id);
    }
}
