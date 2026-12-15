package released.cases;

/** The released cases of `Lt.accordion`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class AccordionCases {

    /** accordion({}) */
    public static Object case0() {
        return no.lotek.Lt.accordion();
    }

    /** accordion({"variant":"default"}) */
    public static Object case1() {
        return no.lotek.Lt.accordion(no.lotek.AccordionVariant.DEFAULT);
    }

    /** accordion({"variant":"plain"}) */
    public static Object case2() {
        return no.lotek.Lt.accordion(no.lotek.AccordionVariant.PLAIN);
    }

    /** accordion({"variant":"ghost"}) */
    public static Object case3() {
        return no.lotek.Lt.accordion(no.lotek.AccordionVariant.GHOST);
    }
}
