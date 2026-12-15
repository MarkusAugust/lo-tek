package released.cases;

/** The released cases of `Lt.errorText`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class ErrorTextCases {

    /** errorText({}) */
    public static Object case172() {
        return no.lotek.Lt.errorText();
    }

    /** errorText({"variant":"error"}) */
    public static Object case173() {
        return no.lotek.Lt.errorText(no.lotek.ErrorTextVariant.ERROR);
    }

    /** errorText({"variant":"warning"}) */
    public static Object case174() {
        return no.lotek.Lt.errorText(no.lotek.ErrorTextVariant.WARNING);
    }
}
