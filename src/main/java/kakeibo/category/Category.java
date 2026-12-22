package kakeibo.category;

import kakeibo.common.MoneyType;

/** icon は画面にある絵の名前。hidden は、使ったことがあるので消さずに隠したもの。 */
public record Category(String id, MoneyType type, String name, String icon, boolean hidden) {
}
