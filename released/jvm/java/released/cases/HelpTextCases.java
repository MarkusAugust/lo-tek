package released.cases;

/** The released cases of `Lt.helpText`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class HelpTextCases {

    /** helpText({}) */
    public static Object case541() {
        return no.lotek.Lt.helpText();
    }

    /** helpText({"variant":"muted"}) */
    public static Object case542() {
        return no.lotek.Lt.helpText(no.lotek.HelpTextVariant.MUTED);
    }

    /** helpText({"variant":"strong"}) */
    public static Object case543() {
        return no.lotek.Lt.helpText(no.lotek.HelpTextVariant.STRONG);
    }

    /** helpText({"variant":"success"}) */
    public static Object case544() {
        return no.lotek.Lt.helpText(no.lotek.HelpTextVariant.SUCCESS);
    }

    /** helpText({"variant":"warning"}) */
    public static Object case545() {
        return no.lotek.Lt.helpText(no.lotek.HelpTextVariant.WARNING);
    }
}
