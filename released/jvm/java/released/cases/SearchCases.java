package released.cases;

/** The released cases of `Lt.search`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class SearchCases {

    /** search({}) */
    public static Object case786() {
        return no.lotek.Lt.search();
    }

    /** search({"state":"default"}) */
    public static Object case787() {
        return no.lotek.Lt.search(no.lotek.FieldState.DEFAULT);
    }

    /** search({"state":"invalid"}) */
    public static Object case788() {
        return no.lotek.Lt.search(no.lotek.FieldState.INVALID);
    }

    /** search({"state":"success"}) */
    public static Object case789() {
        return no.lotek.Lt.search(no.lotek.FieldState.SUCCESS);
    }
}
