package kakeibo.payment;

public record PaymentMethod(String id, Kind kind, String name) {

    /** 現金、カード、電子マネー。 */
    public enum Kind {
        CASH,
        CARD,
        E_MONEY
    }
}
