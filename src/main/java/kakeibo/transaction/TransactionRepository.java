package kakeibo.transaction;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

/**
 * 明細の保存と読み出し。AWS に移すときは、DynamoDB を使うものに差し替える。
 *
 * <p>必ず userId を渡して、その人の明細だけを扱う。削除した明細は返さない。
 */
public interface TransactionRepository {

    /** from から to まで（両方の日を含む）を、新しい順に返す。 */
    List<Transaction> findBetween(String userId, LocalDate from, LocalDate to);

    Optional<Transaction> find(String userId, LocalDate date, String id);

    void add(String userId, Transaction transaction, Source source);

    /** currentDate は変更する前の日付。変更できたら true。 */
    boolean update(String userId, LocalDate currentDate, Transaction transaction);

    /** 削除の印をつける。データは残る。削除できたら true。 */
    boolean delete(String userId, LocalDate date, String id);
}
