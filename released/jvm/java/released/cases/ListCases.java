package released.cases;

/** The released cases of `Lt.list`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class ListCases {

    /** list({}) */
    public static Object case659() {
        return no.lotek.Lt.list();
    }

    /** list({"variant":"default"}) */
    public static Object case660() {
        return no.lotek.Lt.list(no.lotek.ListVariant.DEFAULT);
    }

    /** list({"variant":"plain"}) */
    public static Object case661() {
        return no.lotek.Lt.list(no.lotek.ListVariant.PLAIN);
    }

    /** list({"variant":"divided"}) */
    public static Object case662() {
        return no.lotek.Lt.list(no.lotek.ListVariant.DIVIDED);
    }
}
