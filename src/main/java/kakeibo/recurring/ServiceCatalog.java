package kakeibo.recurring;

import static kakeibo.recurring.ServiceEntry.monthly;
import static kakeibo.recurring.ServiceEntry.yearly;

import java.util.List;
import java.util.UUID;
import kakeibo.common.InvalidInputException;
import kakeibo.common.NotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** サービスとプランの一覧。料金は変わるので、1人ずつ自分で直せる。登録ずみのサブスクには影響しない。 */
@Service
public class ServiceCatalog {

    /** 2026年12月22日に、ニュースなどで調べた料金（税込）。 */
    private static final List<ServiceEntry> FIRST_SERVICES = List.of(
            new ServiceEntry(null, "Netflix", List.of(
                    monthly("広告つきスタンダード", 990), monthly("スタンダード", 1790), monthly("プレミアム", 2590))),
            new ServiceEntry(null, "Amazonプライム", List.of(
                    monthly("月払い", 600), yearly("年払い", 5900),
                    monthly("学生 月払い", 300), yearly("学生 年払い", 2950))),
            new ServiceEntry(null, "Spotify", List.of(
                    monthly("Standard", 1080), monthly("Student", 580), monthly("Duo", 1480), monthly("Family", 1880))),
            new ServiceEntry(null, "Apple Music", List.of(
                    monthly("個人", 1180), yearly("個人 年払い", 11800),
                    monthly("学生", 680), monthly("ファミリー", 1980))),
            new ServiceEntry(null, "YouTube Premium", List.of(
                    monthly("個人", 1280), yearly("個人 年払い", 12800), monthly("ファミリー", 2280))),
            new ServiceEntry(null, "ディズニープラス", List.of(
                    monthly("スタンダード", 1250), monthly("プレミアム", 1670),
                    yearly("スタンダード 年払い", 12500), yearly("プレミアム 年払い", 16700))),
            new ServiceEntry(null, "U-NEXT", List.of(monthly("月額プラン", 2189))),
            new ServiceEntry(null, "iCloud+", List.of(
                    monthly("50GB", 180), monthly("200GB", 540), monthly("2TB", 1800))),
            new ServiceEntry(null, "Nintendo Switch Online", List.of(
                    monthly("個人 1か月", 400), yearly("個人 12か月", 3000))));

    private final ServiceRepository services;

    ServiceCatalog(ServiceRepository services) {
        this.services = services;
    }

    /** 初めて使う人に、最初の一覧を用意する。 */
    @Transactional
    public void prepare(String userId) {
        FIRST_SERVICES.forEach(service -> services.add(userId, service.withId(newId())));
    }

    List<ServiceEntry> list(String userId) {
        return services.findAll(userId);
    }

    @Transactional
    ServiceEntry add(String userId, ServiceEntry input) {
        ServiceEntry service = input.withId(newId());
        checkName(userId, service);
        services.add(userId, service);
        return service;
    }

    @Transactional
    ServiceEntry update(String userId, String id, ServiceEntry input) {
        ServiceEntry service = input.withId(id);
        checkName(userId, service);
        if (!services.update(userId, service)) {
            throw notFound();
        }
        return service;
    }

    void delete(String userId, String id) {
        if (!services.delete(userId, id)) {
            throw notFound();
        }
    }

    private void checkName(String userId, ServiceEntry service) {
        boolean exists = services.findAll(userId).stream()
                .anyMatch(s -> s.name().equals(service.name()) && !s.id().equals(service.id()));
        if (exists) {
            throw new InvalidInputException("name", "同じ名前のサービスがあります");
        }
    }

    private static String newId() {
        return UUID.randomUUID().toString();
    }

    private static NotFoundException notFound() {
        return new NotFoundException("このサービスは見つかりません。削除されたかもしれません");
    }
}
