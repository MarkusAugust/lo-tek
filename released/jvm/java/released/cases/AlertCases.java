package released.cases;

/** The released cases of `Lt.alert`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class AlertCases {

    /** alert({}) */
    public static Object case4() {
        return no.lotek.Lt.alert();
    }

    /** alert({"color":"info"}) */
    public static Object case5() {
        return no.lotek.Lt.alert(no.lotek.AlertColor.INFO);
    }

    /** alert({"color":"success"}) */
    public static Object case6() {
        return no.lotek.Lt.alert(no.lotek.AlertColor.SUCCESS);
    }

    /** alert({"color":"warning"}) */
    public static Object case7() {
        return no.lotek.Lt.alert(no.lotek.AlertColor.WARNING);
    }

    /** alert({"color":"danger"}) */
    public static Object case8() {
        return no.lotek.Lt.alert(no.lotek.AlertColor.DANGER);
    }
}
