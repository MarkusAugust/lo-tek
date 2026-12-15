package released.cases;

/** The released cases of `Lt.divider`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class DividerCases {

    /** divider({}) */
    public static Object case128() {
        return no.lotek.Lt.divider();
    }

    /** divider({"variant":"default"}) */
    public static Object case129() {
        return no.lotek.Lt.divider(no.lotek.DividerVariant.DEFAULT);
    }

    /** divider({"variant":"subtle"}) */
    public static Object case130() {
        return no.lotek.Lt.divider(no.lotek.DividerVariant.SUBTLE);
    }

    /** divider({"variant":"strong"}) */
    public static Object case131() {
        return no.lotek.Lt.divider(no.lotek.DividerVariant.STRONG);
    }
}
