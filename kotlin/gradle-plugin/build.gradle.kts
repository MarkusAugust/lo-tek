import org.gradle.api.tasks.testing.logging.TestExceptionFormat
import org.jetbrains.kotlin.gradle.dsl.JvmTarget
import org.jetbrains.kotlin.gradle.dsl.KotlinVersion

plugins {
    kotlin("jvm")
    `java-gradle-plugin`
}

/*
 * The Gradle plugin: `lotekCheck` checks the templates as part of `check`,
 * `lotekTheme` builds the theme from a recipe, and `lotekManifest` writes
 * the manifest the project is checked against to `build/lotek/manifest.json`
 * when the project has fragments.
 *
 * It runs the CLI in the Gradle process, the same WASI module as
 * `java -jar lotek.jar`, so the answers are the same as in the terminal.
 */
group = rootProject.group
version = rootProject.version
base.archivesName = "lo-tek-gradle-plugin"

repositories {
    mavenCentral()
}

dependencies {
    implementation(project(":cli"))
    testImplementation(kotlin("test"))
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

gradlePlugin {
    plugins {
        create("lotek") {
            id = "no.sobernetics.lo-tek"
            implementationClass = "no.lotek.gradle.LotekPlugin"
            displayName = "LO-TEK"
            description = "Checks templates against LO-TEK and builds the theme, with the same core as the editor."
        }
    }
}

val repository = rootDir.resolve("..")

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
    inputs.property("releasedTag", releasedTag(repository))
    outputs.file(repository.resolve("build/promise-matched-gradle.txt"))
    // A build that fails inside a test carries its whole output in the
    // exception. Without the full format CI shows only the line number, and a
    // failure that does not happen locally cannot be read anywhere.
    testLogging {
        events("failed")
        exceptionFormat = TestExceptionFormat.FULL
        showStandardStreams = true
    }
    filter { excludeTestsMatching("no.lotek.gradle.WriteReleased") }
    // `PromiseTest` runs the consumer build of the last release, `released/gradle/`.
    systemProperty("lotek.repository", repository.absolutePath)
    inputs.files(fileTree(repository.resolve("released"))).withPathSensitivity(PathSensitivity.RELATIVE)
    inputs.file(repository.resolve("interfaces/package.json")).withPathSensitivity(PathSensitivity.NONE)
}

/*
 * The Gradle part of the record, `released/gradle/`, from the plugin as it
 * is. `prepare-version` runs it at a release, with the same command as the JVM
 * part in `promise`:
 *
 *     (cd kotlin && ./gradlew writeReleased -Plotek.package=../interfaces)
 */
tasks.register<Test>("writeReleased") {
    group = "release"
    description = "Writes released/gradle/: a consumer build that uses every task and property of the plugin."
    testClassesDirs = sourceSets.test.get().output.classesDirs
    classpath = sourceSets.test.get().runtimeClasspath
    useJUnitPlatform()
    filter { includeTestsMatching("no.lotek.gradle.WriteReleased") }
    systemProperty("lotek.repository", repository.absolutePath)
    testLogging {
        showStandardStreams = true
        exceptionFormat = TestExceptionFormat.FULL
    }
    outputs.upToDateWhen { false }
}
