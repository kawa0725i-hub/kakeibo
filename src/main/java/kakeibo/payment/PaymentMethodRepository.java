package kakeibo.payment;

import java.util.List;
import java.util.Optional;

public interface PaymentMethodRepository {

    /** 隠したものも含めて、並び順に返す。 */
    List<PaymentMethod> findAll(String userId);

    Optional<PaymentMethod> find(String userId, String id);

    /** 一番後ろに足す。 */
    void add(String userId, PaymentMethod method);

    boolean update(String userId, PaymentMethod method);

    /** 明細や固定費などで使われていれば true。 */
    boolean isUsed(String userId, String id);

    void delete(String userId, String id);

    /** ids の順番に並べる。 */
    void reorder(String userId, List<String> ids);
}
