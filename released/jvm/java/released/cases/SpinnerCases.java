package released.cases;

/** The released cases of `Lt.spinner`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class SpinnerCases {

    /** spinner({}) */
    public static Object case1003() {
        return no.lotek.Lt.spinner();
    }

    /** spinner({"size":"small"}) */
    public static Object case1004() {
        return no.lotek.Lt.spinner(no.lotek.SpinnerSize.SMALL);
    }

    /** spinner({"size":"medium"}) */
    public static Object case1005() {
        return no.lotek.Lt.spinner(no.lotek.SpinnerSize.MEDIUM);
    }

    /** spinner({"size":"large"}) */
    public static Object case1006() {
        return no.lotek.Lt.spinner(no.lotek.SpinnerSize.LARGE);
    }

    /** spinner({"label":"x"}) */
    public static Object case1007() {
        return no.lotek.Lt.spinner((no.lotek.SpinnerSize) null, "x");
    }

    /** spinner({"label":"a b"}) */
    public static Object case1008() {
        return no.lotek.Lt.spinner((no.lotek.SpinnerSize) null, "a b");
    }

    /** spinner({"label":""}) */
    public static Object case1009() {
        return no.lotek.Lt.spinner((no.lotek.SpinnerSize) null, "");
    }

    /** spinner({"size":"small","label":"x"}) */
    public static Object case1010() {
        return no.lotek.Lt.spinner(no.lotek.SpinnerSize.SMALL, "x");
    }

    /** spinner({"size":"small","label":"a b"}) */
    public static Object case1011() {
        return no.lotek.Lt.spinner(no.lotek.SpinnerSize.SMALL, "a b");
    }

    /** spinner({"size":"small","label":""}) */
    public static Object case1012() {
        return no.lotek.Lt.spinner(no.lotek.SpinnerSize.SMALL, "");
    }

    /** spinner({"size":"medium","label":"x"}) */
    public static Object case1013() {
        return no.lotek.Lt.spinner(no.lotek.SpinnerSize.MEDIUM, "x");
    }

    /** spinner({"size":"medium","label":"a b"}) */
    public static Object case1014() {
        return no.lotek.Lt.spinner(no.lotek.SpinnerSize.MEDIUM, "a b");
    }

    /** spinner({"size":"medium","label":""}) */
    public static Object case1015() {
        return no.lotek.Lt.spinner(no.lotek.SpinnerSize.MEDIUM, "");
    }

    /** spinner({"size":"large","label":"x"}) */
    public static Object case1016() {
        return no.lotek.Lt.spinner(no.lotek.SpinnerSize.LARGE, "x");
    }

    /** spinner({"size":"large","label":"a b"}) */
    public static Object case1017() {
        return no.lotek.Lt.spinner(no.lotek.SpinnerSize.LARGE, "a b");
    }

    /** spinner({"size":"large","label":""}) */
    public static Object case1018() {
        return no.lotek.Lt.spinner(no.lotek.SpinnerSize.LARGE, "");
    }
}
