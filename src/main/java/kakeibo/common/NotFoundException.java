package kakeibo.common;

/** 探しているものがないとき。ほかの人のものを開こうとしたときも、同じ扱いにする。 */
public class NotFoundException extends RuntimeException {

    public NotFoundException(String message) {
        super(message);
    }
}
