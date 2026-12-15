package released.cases;

/** The released cases of `Lt.switchControl`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class SwitchControlCases {

    /** switchControl({}) */
    public static Object case1335() {
        return no.lotek.Lt.switchControl();
    }

    /** switchControl({"disabled":false}) */
    public static Object case1336() {
        return no.lotek.Lt.switchControl(java.lang.Boolean.FALSE);
    }

    /** switchControl({"disabled":true}) */
    public static Object case1337() {
        return no.lotek.Lt.switchControl(java.lang.Boolean.TRUE);
    }
}
