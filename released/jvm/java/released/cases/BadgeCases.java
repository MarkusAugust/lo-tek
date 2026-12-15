package released.cases;

/** The released cases of `Lt.badge`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class BadgeCases {

    /** badge({}) */
    public static Object case21() {
        return no.lotek.Lt.badge();
    }

    /** badge({"color":"info"}) */
    public static Object case22() {
        return no.lotek.Lt.badge(no.lotek.BadgeColor.INFO);
    }

    /** badge({"color":"success"}) */
    public static Object case23() {
        return no.lotek.Lt.badge(no.lotek.BadgeColor.SUCCESS);
    }

    /** badge({"color":"warning"}) */
    public static Object case24() {
        return no.lotek.Lt.badge(no.lotek.BadgeColor.WARNING);
    }

    /** badge({"color":"danger"}) */
    public static Object case25() {
        return no.lotek.Lt.badge(no.lotek.BadgeColor.DANGER);
    }

    /** badge({"color":"neutral"}) */
    public static Object case26() {
        return no.lotek.Lt.badge(no.lotek.BadgeColor.NEUTRAL);
    }
}
