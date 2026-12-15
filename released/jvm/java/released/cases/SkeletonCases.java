package released.cases;

/** The released cases of `Lt.skeleton`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class SkeletonCases {

    /** skeleton({}) */
    public static Object case998() {
        return no.lotek.Lt.skeleton();
    }

    /** skeleton({"variant":"block"}) */
    public static Object case999() {
        return no.lotek.Lt.skeleton(no.lotek.SkeletonVariant.BLOCK);
    }

    /** skeleton({"variant":"text"}) */
    public static Object case1000() {
        return no.lotek.Lt.skeleton(no.lotek.SkeletonVariant.TEXT);
    }

    /** skeleton({"variant":"circle"}) */
    public static Object case1001() {
        return no.lotek.Lt.skeleton(no.lotek.SkeletonVariant.CIRCLE);
    }
}
