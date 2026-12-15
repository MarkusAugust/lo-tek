package released

/** A value of the released type [T]. The consumer is compiled against the jars as they are now, and never run. */
fun <T> given(): T = throw UnsupportedOperationException("The consumer is compiled, never run.")
