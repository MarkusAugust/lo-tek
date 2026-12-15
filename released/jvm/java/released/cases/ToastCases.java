package released.cases;

/** The released cases of `Lt.toast`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class ToastCases {

    /** toast({}) */
    public static Object case1490() {
        return no.lotek.Lt.toast();
    }

    /** toast({"closeLabel":"x"}) */
    public static Object case1491() {
        return no.lotek.Lt.toast("x");
    }

    /** toast({"closeLabel":"a b"}) */
    public static Object case1492() {
        return no.lotek.Lt.toast("a b");
    }

    /** toast({"closeLabel":""}) */
    public static Object case1493() {
        return no.lotek.Lt.toast("");
    }
}
