import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    kotlin("jvm")
}

/*
 * The JVM side of the promise check. The top of `interfaces/CHANGELOG.md`
 * promises what changes only in a new major version, and in Kotlin and Java
 * that is every public declaration in `no.lotek` and `no.lotek.html`.
 *
 * At a release, `writeReleased` writes consumers of the jars as they are:
 * Kotlin that calls every public function with named arguments, Java that
 * calls every public method by position, and the Java compiled against the
 * released jars as `released/jvm/consumer.jar`. `test` compiles the two
 * against the jars as they are now and runs the compiled one against them,
 * so the compilers and the JVM's linker decide what breaks a consumer, not
 * a reader of our own. It also runs the released build cases through `Lt`.
 *
 * Not published: the tools here are for the check only.
 */
repositories {
    mavenCentral()
}

// The two published modules the promise covers, with what they need at run time.
val lotek: Configuration by configurations.creating {
    isCanBeConsumed = false
    isCanBeResolved = true
}

dependencies {
    // Reads the declarations in the jars as Kotlin sees them: names, defaults and visibility.
    implementation("org.jetbrains.kotlin:kotlin-metadata-jvm:2.4.21")
    // Reads the record's JSON, and writes the options of a case as `JSON.stringify` does.
    implementation("com.google.code.gson:gson:2.11.0")
    lotek(project(":kotlinx-html"))
    testImplementation(kotlin("test"))
    // Compiles the Kotlin consumer, so kotlinc's own messages are the faults.
    testImplementation("org.jetbrains.kotlin:kotlin-compiler-embeddable:2.4.21")
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_21)
    }
}

/*
 * What the kotlinx.html extensions write is rendered by `HtmlRender`, compiled
 * on its own against kotlinx.html and loaded together with the jars it renders
 * through: the released ones by `writeReleased`, the current ones by `test`.
 * The same Kotlin as the consumers', since it runs on their standard library.
 */
val render: SourceSet by sourceSets.creating
dependencies {
    "renderCompileOnly"(project(":kotlinx-html"))
}
tasks.named<org.jetbrains.kotlin.gradle.tasks.KotlinCompile>("compileRenderKotlin") {
    compilerOptions {
        languageVersion.set(org.jetbrains.kotlin.gradle.dsl.KotlinVersion.KOTLIN_2_2)
        apiVersion.set(org.jetbrains.kotlin.gradle.dsl.KotlinVersion.KOTLIN_2_2)
    }
}

java {
    sourceCompatibility = JavaVersion.VERSION_21
    targetCompatibility = JavaVersion.VERSION_21
}

val repository = rootDir.resolve("..")
val released = repository.resolve("released")

// The jars of the two modules, told apart from what they depend on.
val lotekJars = lotek.incoming.artifacts.resolvedArtifacts.map { artifacts ->
    artifacts.filter { it.id.componentIdentifier is org.gradle.api.artifacts.component.ProjectComponentIdentifier }.map { it.file }
}
val lotekClasspath = lotek.incoming.artifacts.resolvedArtifacts.map { artifacts -> artifacts.map { it.file } }

fun jvmArguments() = CommandLineArgumentProvider {
    listOf(
        "-Dlotek.jars=${lotekJars.get().joinToString(File.pathSeparator) { it.absolutePath }}",
        "-Dlotek.classpath=${lotekClasspath.get().joinToString(File.pathSeparator) { it.absolutePath }}",
        "-Dlotek.repository=${repository.absolutePath}",
        "-Dlotek.render=${render.output.classesDirs.files.joinToString(File.pathSeparator) { it.absolutePath }}",
    )
}

/*
 * The JVM part of the record: `released/jvm/`. `prepare-version` runs it
 * after it has built and packed the new version, from the repository root:
 *
 *     (cd kotlin && ./gradlew writeReleased -Plotek.package=../interfaces)
 *
 * The Gradle part, `released/gradle/`, is written by the task with the same
 * name in `gradle-plugin`, which the same command runs.
 */
tasks.register<JavaExec>("writeReleased") {
    group = "release"
    description = "Writes released/jvm/: the Kotlin and Java consumers of the jars as they are, and consumer.jar."
    mainClass.set("no.lotek.promise.WriteKt")
    classpath = sourceSets.main.get().runtimeClasspath
    inputs.files(lotek)
    inputs.files(render.output)
    jvmArgumentProviders.add(jvmArguments())
    outputs.upToDateWhen { false }
}

/*
 * The promise test compares the record with the tag of the last release once
 * that tag exists, and with what the code writes before it does, so whether
 * the tag is here is an input: otherwise the test stays up to date after the
 * tag is set and never compares with it. The accepted breaks it matched are
 * an output, which `prepare-version` deletes before it runs the test, so the
 * test runs again and writes them, rather than standing up to date with the
 * file gone and every accepted break "matching nothing".
 */
fun releasedTag(repository: File): Provider<String> = providers.provider {
    val version = repository.resolve("released/version").takeIf { it.isFile }?.readText()?.trim()
    if (version == null) "no record"
    else "v$version " + providers.exec {
        commandLine("git", "tag", "--list", "v$version")
        workingDir = repository
        isIgnoreExitValue = true
    }.standardOutput.asText.get().trim()
}

tasks.test {
    useJUnitPlatform()
    inputs.files(lotek)
    inputs.property("releasedTag", releasedTag(repository))
    outputs.file(repository.resolve("build/promise-matched-jvm.txt"))
    inputs.files(render.output)
    // The record and the build cases are read through a path: without these a
    // new record would leave the test up to date.
    inputs.files(fileTree(released)).withPathSensitivity(PathSensitivity.RELATIVE)
    inputs.file(repository.resolve("interfaces/package.json")).withPathSensitivity(PathSensitivity.NONE)
    jvmArgumentProviders.add(jvmArguments())
    // Compiling the consumers takes the compiler and the jars into memory at once.
    maxHeapSize = "2g"
    testLogging {
        events("failed")
        showStandardStreams = true
        exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
    }
}
