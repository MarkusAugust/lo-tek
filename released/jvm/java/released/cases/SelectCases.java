package released.cases;

/** The released cases of `Lt.select`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class SelectCases {

    /** select({}) */
    public static Object case790() {
        return no.lotek.Lt.select();
    }

    /** select({"state":"default"}) */
    public static Object case791() {
        return no.lotek.Lt.select(no.lotek.FieldState.DEFAULT);
    }

    /** select({"state":"invalid"}) */
    public static Object case792() {
        return no.lotek.Lt.select(no.lotek.FieldState.INVALID);
    }

    /** select({"state":"success"}) */
    public static Object case793() {
        return no.lotek.Lt.select(no.lotek.FieldState.SUCCESS);
    }

    /** select({"picker":"auto"}) */
    public static Object case794() {
        return no.lotek.Lt.select((no.lotek.FieldState) null, no.lotek.SelectPicker.AUTO);
    }

    /** select({"picker":"styled"}) */
    public static Object case795() {
        return no.lotek.Lt.select((no.lotek.FieldState) null, no.lotek.SelectPicker.STYLED);
    }

    /** select({"state":"default","picker":"auto"}) */
    public static Object case796() {
        return no.lotek.Lt.select(no.lotek.FieldState.DEFAULT, no.lotek.SelectPicker.AUTO);
    }

    /** select({"state":"default","picker":"styled"}) */
    public static Object case797() {
        return no.lotek.Lt.select(no.lotek.FieldState.DEFAULT, no.lotek.SelectPicker.STYLED);
    }

    /** select({"state":"invalid","picker":"auto"}) */
    public static Object case798() {
        return no.lotek.Lt.select(no.lotek.FieldState.INVALID, no.lotek.SelectPicker.AUTO);
    }

    /** select({"state":"invalid","picker":"styled"}) */
    public static Object case799() {
        return no.lotek.Lt.select(no.lotek.FieldState.INVALID, no.lotek.SelectPicker.STYLED);
    }

    /** select({"state":"success","picker":"auto"}) */
    public static Object case800() {
        return no.lotek.Lt.select(no.lotek.FieldState.SUCCESS, no.lotek.SelectPicker.AUTO);
    }

    /** select({"state":"success","picker":"styled"}) */
    public static Object case801() {
        return no.lotek.Lt.select(no.lotek.FieldState.SUCCESS, no.lotek.SelectPicker.STYLED);
    }
}
