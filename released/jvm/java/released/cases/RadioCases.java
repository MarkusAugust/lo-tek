package released.cases;

/** The released cases of `Lt.radio`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class RadioCases {

    /** radio({}) */
    public static Object case782() {
        return no.lotek.Lt.radio();
    }

    /** radio({"state":"default"}) */
    public static Object case783() {
        return no.lotek.Lt.radio(no.lotek.FieldState.DEFAULT);
    }

    /** radio({"state":"invalid"}) */
    public static Object case784() {
        return no.lotek.Lt.radio(no.lotek.FieldState.INVALID);
    }

    /** radio({"state":"success"}) */
    public static Object case785() {
        return no.lotek.Lt.radio(no.lotek.FieldState.SUCCESS);
    }
}
