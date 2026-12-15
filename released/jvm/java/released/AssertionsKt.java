package released;

/** Uses every public member of `no.lotek.AssertionsKt` as Java sees it. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class AssertionsKt {

    @released.Uses("no.lotek.AssertionsKt.assertLotek(Ljava/lang/String;ZLjava/util/List;Ljava/lang/String;)V")
    public static void use0() {
        no.lotek.AssertionsKt.assertLotek((java.lang.String) null, false, (java.util.List<java.lang.String>) null, (java.lang.String) null);
    }

    @released.Uses("no.lotek.AssertionsKt.assertLotekRendered(Ljava/lang/String;Lkotlin/jvm/functions/Function1;)V")
    public static void use1() {
        no.lotek.AssertionsKt.assertLotekRendered((java.lang.String) null, (kotlin.jvm.functions.Function1<? super java.lang.String, ?>) null);
    }

    @released.Uses("no.lotek.AssertionsKt.assertLotekRendered(Lkotlin/jvm/functions/Function1;)V")
    public static void use2() {
        no.lotek.AssertionsKt.assertLotekRendered((kotlin.jvm.functions.Function1<? super java.lang.String, ?>) null);
    }
}
