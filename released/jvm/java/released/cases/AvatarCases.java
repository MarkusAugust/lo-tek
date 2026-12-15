package released.cases;

/** The released cases of `Lt.avatar`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class AvatarCases {

    /** avatar({}) */
    public static Object case9() {
        return no.lotek.Lt.avatar();
    }

    /** avatar({"size":"small"}) */
    public static Object case10() {
        return no.lotek.Lt.avatar(no.lotek.AvatarSize.SMALL);
    }

    /** avatar({"size":"medium"}) */
    public static Object case11() {
        return no.lotek.Lt.avatar(no.lotek.AvatarSize.MEDIUM);
    }

    /** avatar({"size":"large"}) */
    public static Object case12() {
        return no.lotek.Lt.avatar(no.lotek.AvatarSize.LARGE);
    }

    /** avatar({"variant":"circle"}) */
    public static Object case13() {
        return no.lotek.Lt.avatar((no.lotek.AvatarSize) null, no.lotek.AvatarVariant.CIRCLE);
    }

    /** avatar({"variant":"square"}) */
    public static Object case14() {
        return no.lotek.Lt.avatar((no.lotek.AvatarSize) null, no.lotek.AvatarVariant.SQUARE);
    }

    /** avatar({"size":"small","variant":"circle"}) */
    public static Object case15() {
        return no.lotek.Lt.avatar(no.lotek.AvatarSize.SMALL, no.lotek.AvatarVariant.CIRCLE);
    }

    /** avatar({"size":"small","variant":"square"}) */
    public static Object case16() {
        return no.lotek.Lt.avatar(no.lotek.AvatarSize.SMALL, no.lotek.AvatarVariant.SQUARE);
    }

    /** avatar({"size":"medium","variant":"circle"}) */
    public static Object case17() {
        return no.lotek.Lt.avatar(no.lotek.AvatarSize.MEDIUM, no.lotek.AvatarVariant.CIRCLE);
    }

    /** avatar({"size":"medium","variant":"square"}) */
    public static Object case18() {
        return no.lotek.Lt.avatar(no.lotek.AvatarSize.MEDIUM, no.lotek.AvatarVariant.SQUARE);
    }

    /** avatar({"size":"large","variant":"circle"}) */
    public static Object case19() {
        return no.lotek.Lt.avatar(no.lotek.AvatarSize.LARGE, no.lotek.AvatarVariant.CIRCLE);
    }

    /** avatar({"size":"large","variant":"square"}) */
    public static Object case20() {
        return no.lotek.Lt.avatar(no.lotek.AvatarSize.LARGE, no.lotek.AvatarVariant.SQUARE);
    }
}
