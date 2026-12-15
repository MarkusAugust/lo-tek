package released.cases;

/** The released cases of `Lt.tabs`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class TabsCases {

    /** tabs({"id":"x","keys":[],"label":"x"}) */
    public static Object case1440() {
        return no.lotek.Lt.tabs("x", java.util.List.of(), "x");
    }

    /** tabs({"id":"a-b","keys":[],"label":"x"}) */
    public static Object case1442() {
        return no.lotek.Lt.tabs("a-b", java.util.List.of(), "x");
    }

    /** tabs({"id":"x","keys":["x"],"label":"x"}) */
    public static Object case1443() {
        return no.lotek.Lt.tabs("x", java.util.List.of("x"), "x");
    }

    /** tabs({"id":"x","keys":["x","y"],"label":"x"}) */
    public static Object case1444() {
        return no.lotek.Lt.tabs("x", java.util.List.of("x", "y"), "x");
    }

    /** tabs({"id":"x","keys":[],"label":"a b"}) */
    public static Object case1450() {
        return no.lotek.Lt.tabs("x", java.util.List.of(), "a b");
    }

    /** tabs({"id":"x","keys":["x"],"label":"a b"}) */
    public static Object case1453() {
        return no.lotek.Lt.tabs("x", java.util.List.of("x"), "a b");
    }

    /** tabs({"id":"x","keys":["x","y"],"label":"a b"}) */
    public static Object case1456() {
        return no.lotek.Lt.tabs("x", java.util.List.of("x", "y"), "a b");
    }
}
