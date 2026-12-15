package released.cases;

/** The released cases of `Lt.fieldset`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class FieldsetCases {

    /** fieldset({}) */
    public static Object case474() {
        return no.lotek.Lt.fieldset();
    }

    /** fieldset({"state":"default"}) */
    public static Object case475() {
        return no.lotek.Lt.fieldset(no.lotek.FieldState.DEFAULT);
    }

    /** fieldset({"state":"invalid"}) */
    public static Object case476() {
        return no.lotek.Lt.fieldset(no.lotek.FieldState.INVALID);
    }

    /** fieldset({"state":"success"}) */
    public static Object case477() {
        return no.lotek.Lt.fieldset(no.lotek.FieldState.SUCCESS);
    }

    /** fieldset({"disabled":false}) */
    public static Object case478() {
        return no.lotek.Lt.fieldset((no.lotek.FieldState) null, java.lang.Boolean.FALSE);
    }

    /** fieldset({"disabled":true}) */
    public static Object case479() {
        return no.lotek.Lt.fieldset((no.lotek.FieldState) null, java.lang.Boolean.TRUE);
    }

    /** fieldset({"state":"default","disabled":false}) */
    public static Object case480() {
        return no.lotek.Lt.fieldset(no.lotek.FieldState.DEFAULT, java.lang.Boolean.FALSE);
    }

    /** fieldset({"state":"default","disabled":true}) */
    public static Object case481() {
        return no.lotek.Lt.fieldset(no.lotek.FieldState.DEFAULT, java.lang.Boolean.TRUE);
    }

    /** fieldset({"state":"invalid","disabled":false}) */
    public static Object case482() {
        return no.lotek.Lt.fieldset(no.lotek.FieldState.INVALID, java.lang.Boolean.FALSE);
    }

    /** fieldset({"state":"invalid","disabled":true}) */
    public static Object case483() {
        return no.lotek.Lt.fieldset(no.lotek.FieldState.INVALID, java.lang.Boolean.TRUE);
    }

    /** fieldset({"state":"success","disabled":false}) */
    public static Object case484() {
        return no.lotek.Lt.fieldset(no.lotek.FieldState.SUCCESS, java.lang.Boolean.FALSE);
    }

    /** fieldset({"state":"success","disabled":true}) */
    public static Object case485() {
        return no.lotek.Lt.fieldset(no.lotek.FieldState.SUCCESS, java.lang.Boolean.TRUE);
    }
}
