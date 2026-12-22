package kakeibo.transaction;

import kakeibo.common.MoneyType;
import kakeibo.common.SearchText;

/** 明細を絞り込む条件。決めていない条件は null。q は店名とメモから探す文字。 */
record TransactionFilter(MoneyType type, String categoryId, String paymentMethodId, String q) {

    TransactionFilter {
        q = q == null ? "" : SearchText.normalize(q);
    }

    boolean matches(Transaction t) {
        return (type == null || type == t.type())
                && (categoryId == null || categoryId.equals(t.categoryId()))
                && (paymentMethodId == null || paymentMethodId.equals(t.paymentMethodId()))
                && (SearchText.normalize(t.shop()).contains(q) || SearchText.normalize(t.memo()).contains(q));
    }
}
