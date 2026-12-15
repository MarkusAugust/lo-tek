package released.cases;

/** The released cases of `Lt.card`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class CardCases {

    /** card({}) */
    public static Object case73() {
        return no.lotek.Lt.card();
    }

    /** card({"variant":"outline"}) */
    public static Object case74() {
        return no.lotek.Lt.card(no.lotek.CardVariant.OUTLINE);
    }

    /** card({"variant":"filled"}) */
    public static Object case75() {
        return no.lotek.Lt.card(no.lotek.CardVariant.FILLED);
    }

    /** card({"interactive":false}) */
    public static Object case76() {
        return no.lotek.Lt.card((no.lotek.CardVariant) null, java.lang.Boolean.FALSE);
    }

    /** card({"interactive":true}) */
    public static Object case77() {
        return no.lotek.Lt.card((no.lotek.CardVariant) null, java.lang.Boolean.TRUE);
    }

    /** card({"variant":"outline","interactive":false}) */
    public static Object case78() {
        return no.lotek.Lt.card(no.lotek.CardVariant.OUTLINE, java.lang.Boolean.FALSE);
    }

    /** card({"variant":"outline","interactive":true}) */
    public static Object case79() {
        return no.lotek.Lt.card(no.lotek.CardVariant.OUTLINE, java.lang.Boolean.TRUE);
    }

    /** card({"variant":"filled","interactive":false}) */
    public static Object case80() {
        return no.lotek.Lt.card(no.lotek.CardVariant.FILLED, java.lang.Boolean.FALSE);
    }

    /** card({"variant":"filled","interactive":true}) */
    public static Object case81() {
        return no.lotek.Lt.card(no.lotek.CardVariant.FILLED, java.lang.Boolean.TRUE);
    }
}
