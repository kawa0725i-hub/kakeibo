package kakeibo.common;

/** 入力の内容が正しくないとき。message は画面にそのまま出す。 */
public class InvalidInputException extends RuntimeException {

    private final String field;

    public InvalidInputException(String field, String message) {
        super(message);
        this.field = field;
    }

    public String field() {
        return field;
    }
}
