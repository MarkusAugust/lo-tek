package released.cases;

/** The released cases of `Lt.link`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class LinkCases {

    /** link({}) */
    public static Object case656() {
        return no.lotek.Lt.link();
    }

    /** link({"disabled":false}) */
    public static Object case657() {
        return no.lotek.Lt.link(java.lang.Boolean.FALSE);
    }

    /** link({"disabled":true}) */
    public static Object case658() {
        return no.lotek.Lt.link(java.lang.Boolean.TRUE);
    }
}
