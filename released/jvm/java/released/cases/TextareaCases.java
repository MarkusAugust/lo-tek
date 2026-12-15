package released.cases;

/** The released cases of `Lt.textarea`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class TextareaCases {

    /** textarea({}) */
    public static Object case1486() {
        return no.lotek.Lt.textarea();
    }

    /** textarea({"state":"default"}) */
    public static Object case1487() {
        return no.lotek.Lt.textarea(no.lotek.FieldState.DEFAULT);
    }

    /** textarea({"state":"invalid"}) */
    public static Object case1488() {
        return no.lotek.Lt.textarea(no.lotek.FieldState.INVALID);
    }

    /** textarea({"state":"success"}) */
    public static Object case1489() {
        return no.lotek.Lt.textarea(no.lotek.FieldState.SUCCESS);
    }
}
