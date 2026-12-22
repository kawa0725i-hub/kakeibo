package kakeibo.common;

import java.text.Normalizer;
import java.util.Locale;

/** 文字を探すときに、全角と半角、大文字と小文字の違いをなくす。 */
public final class SearchText {

    private SearchText() {
    }

    public static String normalize(String text) {
        return Normalizer.normalize(text, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT).strip();
    }
}
