package released.cases;

/** The released cases of `Lt.descriptionList`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class DescriptionListCases {

    /** descriptionList({}) */
    public static Object case102() {
        return no.lotek.Lt.descriptionList();
    }

    /** descriptionList({"variant":"default"}) */
    public static Object case103() {
        return no.lotek.Lt.descriptionList(no.lotek.DescriptionListVariant.DEFAULT);
    }

    /** descriptionList({"variant":"divided"}) */
    public static Object case104() {
        return no.lotek.Lt.descriptionList(no.lotek.DescriptionListVariant.DIVIDED);
    }
}
