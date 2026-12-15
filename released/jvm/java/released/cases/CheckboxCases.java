package released.cases;

/** The released cases of `Lt.checkbox`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class CheckboxCases {

    /** checkbox({}) */
    public static Object case82() {
        return no.lotek.Lt.checkbox();
    }

    /** checkbox({"state":"default"}) */
    public static Object case83() {
        return no.lotek.Lt.checkbox(no.lotek.FieldState.DEFAULT);
    }

    /** checkbox({"state":"invalid"}) */
    public static Object case84() {
        return no.lotek.Lt.checkbox(no.lotek.FieldState.INVALID);
    }

    /** checkbox({"state":"success"}) */
    public static Object case85() {
        return no.lotek.Lt.checkbox(no.lotek.FieldState.SUCCESS);
    }
}
