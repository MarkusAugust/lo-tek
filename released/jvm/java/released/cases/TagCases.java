package released.cases;

/** The released cases of `Lt.tag`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class TagCases {

    /** tag({}) */
    public static Object case1474() {
        return no.lotek.Lt.tag();
    }

    /** tag({"variant":"outline"}) */
    public static Object case1475() {
        return no.lotek.Lt.tag(no.lotek.TagVariant.OUTLINE);
    }

    /** tag({"variant":"filled"}) */
    public static Object case1476() {
        return no.lotek.Lt.tag(no.lotek.TagVariant.FILLED);
    }

    /** tag({"selectable":false}) */
    public static Object case1477() {
        return no.lotek.Lt.tag((no.lotek.TagVariant) null, java.lang.Boolean.FALSE);
    }

    /** tag({"selectable":true}) */
    public static Object case1478() {
        return no.lotek.Lt.tag((no.lotek.TagVariant) null, java.lang.Boolean.TRUE);
    }

    /** tag({"variant":"outline","selectable":false}) */
    public static Object case1479() {
        return no.lotek.Lt.tag(no.lotek.TagVariant.OUTLINE, java.lang.Boolean.FALSE);
    }

    /** tag({"variant":"outline","selectable":true}) */
    public static Object case1480() {
        return no.lotek.Lt.tag(no.lotek.TagVariant.OUTLINE, java.lang.Boolean.TRUE);
    }

    /** tag({"variant":"filled","selectable":false}) */
    public static Object case1481() {
        return no.lotek.Lt.tag(no.lotek.TagVariant.FILLED, java.lang.Boolean.FALSE);
    }

    /** tag({"variant":"filled","selectable":true}) */
    public static Object case1482() {
        return no.lotek.Lt.tag(no.lotek.TagVariant.FILLED, java.lang.Boolean.TRUE);
    }
}
