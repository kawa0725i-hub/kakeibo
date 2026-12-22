package kakeibo.recurring;

import java.util.List;

interface ServiceRepository {

    List<ServiceEntry> findAll(String userId);

    /** 一番後ろに足す。 */
    void add(String userId, ServiceEntry service);

    /** 名前とプランを、まるごと入れ替える。 */
    boolean update(String userId, ServiceEntry service);

    boolean delete(String userId, String id);
}
