import org.jetbrains.kotlin.gradle.dsl.JvmTarget
import org.jetbrains.kotlin.gradle.dsl.KotlinVersion

plugins {
    kotlin("jvm")
}

/*
 * The command line on the JVM: `java -jar lotek.jar check form.html`.
 *
 * The commands are written in Rust (`cli/`), and the WASI module comes
 * with the npm package as `core/lotek.wasm`. Chicory runs it, compiled to
 * bytecode here, so the jar answers the same as `npx @lo-tek/interfaces` and
 * the executable from `cargo install`. It needs only Java 21, not Node, not
 * Rust.
 */
group = rootProject.group
version = rootProject.version

repositories {
    mavenCentral()
}

dependencies {
    implementation("com.dylibso.chicory:runtime:1.7.5")
    implementation("com.dylibso.chicory:wasi:1.7.5")
    testImplementation(kotlin("test"))
}

tasks.test {
    useJUnitPlatform()
    testLogging { events("failed") }
}

kotlin {
    // The same Kotlin as the consumers': see the root build.
    coreLibrariesVersion = "2.2.21"
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_21)
        languageVersion.set(KotlinVersion.KOTLIN_2_2)
        apiVersion.set(KotlinVersion.KOTLIN_2_2)
    }
}

java {
    sourceCompatibility = JavaVersion.VERSION_21
    targetCompatibility = JavaVersion.VERSION_21
}

// The command line and the files it reads, from the npm package the root project has unpacked.
val unpacked = rootProject.tasks.named<Sync>("unpackPackage").map { it.destinationDir }

val compileCli = tasks.register<no.lotek.build.CompileCore>("compileCli") {
    wasm.set(unpacked.map { layout.projectDirectory.file(it.resolve("core/lotek.wasm").absolutePath) })
    className.set("no.lotek.cli.LotekCli")
    classes.set(layout.buildDirectory.dir("chicory/classes"))
    sources.set(layout.buildDirectory.dir("chicory/sources"))
}

/*
 * The package the command line reads from: the manifest, the colour
 * contract, the rulebooks and the source of the components for
 * `lotek takeover`. The module carries none of them, and `CommandLine` gives
 * it the folder as `LOTEK_PACKAGE`.
 */
tasks.processResources {
    from(unpacked) {
        include("package.json", "manifest/manifest.json", "manifest/files.json", "src/tokens/color-contract.json", "agent/*.md", "src/components/**")
        into("lotek-package")
    }
}

sourceSets.main {
    java.srcDir(compileCli.map { it.sources })
    resources.srcDir(compileCli.map { it.classes })
}

dependencies {
    compileOnly(files(compileCli.map { it.classes }))
}

/*
 * The licences of the libraries `lotek.jar` bundles, which ask for their text
 * to follow every copy: Chicory and the Kotlin standard library under
 * Apache-2.0, and JetBrains' annotations, which the standard library brings.
 * None of their jars has the text, so it is kept in `licenses/<group>/`, as
 * each project publishes it, and copied to `META-INF/licenses/<group>/<artifact>/`
 * for every artifact of the group on the runtime classpath. A library from a
 * group without a folder stops the build. When a version changes, fetch the
 * files again from the same place:
 *
 * - `com.dylibso.chicory/LICENSE`: `LICENSE` in github.com/dylibso/chicory at
 *   the tag `1.7.5`, which has no NOTICE.
 * - `org.jetbrains.kotlin/`: `license/LICENSE.txt` and `license/NOTICE.txt` in
 *   github.com/JetBrains/kotlin at `v2.2.21`, and from `license/third_party/`
 *   the four that `license/README.md` names for the standard library on the
 *   JVM (gwt, threetenbp, guava, boost).
 * - `org.jetbrains/LICENSE-2.0.txt`: the text at the URL the POM of
 *   `org.jetbrains:annotations:13.0` names. The project has no file of its own
 *   for that version.
 *
 * `PublishedJarsTest` opens `lotek.jar` and requires a licence for each.
 */
val bundledLicences = tasks.register("bundledLicences") {
    val source = layout.projectDirectory.dir("licenses")
    val output = layout.buildDirectory.dir("bundled-licences")
    val modules = configurations.runtimeClasspath.flatMap { it.incoming.artifacts.resolvedArtifacts }.map { artifacts ->
        artifacts.mapNotNull { it.id.componentIdentifier as? org.gradle.api.artifacts.component.ModuleComponentIdentifier }
            .map { it.group to it.module }
            .distinct()
    }
    inputs.dir(source).withPathSensitivity(PathSensitivity.RELATIVE)
    inputs.property("modules", modules.map { list -> list.map { "${it.first}:${it.second}" } })
    outputs.dir(output)
    doLast {
        val target = output.get().asFile
        target.deleteRecursively()
        for ((group, module) in modules.get()) {
            val folder = source.asFile.resolve(group)
            check(folder.isDirectory) {
                "lotek.jar bundles $group:$module, and kotlin/cli/licenses/$group/ has no licence for it. " +
                    "Copy the project's own licence text, and its NOTICE if it has one, into that folder."
            }
            folder.copyRecursively(target.resolve("META-INF/licenses/$group/$module"))
        }
    }
}

/*
 * One file with everything in it, so `java -jar lotek.jar` is the whole
 * installation. The plain jar is without the dependencies, and is the one
 * the Gradle plugin uses.
 */
val fatJar = tasks.register<Jar>("fatJar") {
    archiveFileName.set("lotek.jar")
    manifest { attributes("Main-Class" to "no.lotek.cli.MainKt") }
    duplicatesStrategy = DuplicatesStrategy.EXCLUDE
    from(sourceSets.main.map { it.output })
    from(bundledLicences)
    from(configurations.runtimeClasspath.map { classpath -> classpath.map { zipTree(it) } })
    exclude("META-INF/*.SF", "META-INF/*.DSA", "META-INF/*.RSA", "META-INF/versions/**/module-info.class", "module-info.class")
}

tasks.assemble { dependsOn(fatJar) }
