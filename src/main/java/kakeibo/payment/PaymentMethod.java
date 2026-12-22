package kakeibo.payment;

/** hidden は、使ったことがあるので消さずに隠したもの。 */
public record PaymentMethod(String id, Kind kind, String name, boolean hidden) {

    /** 現金、カード、電子マネー。 */
    public enum Kind {
        CASH,
        CARD,
        E_MONEY
    }
}
