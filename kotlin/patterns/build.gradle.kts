import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    kotlin("jvm")
}

/*
 * The patterns in the documentation as whole Ktor apps, one file each, which
 * the pattern pages show under "Kotlin". Not published.
 *
 * The documentation reads the files from here, so what is shown is what is
 * compiled, and `documentation/scripts/check-pattern-apps.ts` starts each one
 * and uses it in a browser. The versions the pages say to use are read from
 * this file too, by `src/patterns/pattern.ts`.
 */
repositories {
    mavenCentral()
}

val ktorVersion = "3.6.2"

dependencies {
    implementation(project(":kotlinx-html"))
    implementation("io.ktor:ktor-server-netty:$ktorVersion")
    implementation("io.ktor:ktor-server-html-builder:$ktorVersion")
    implementation("io.ktor:ktor-server-csrf:$ktorVersion")
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_21)
        allWarningsAsErrors.set(true)
    }
}

java {
    sourceCompatibility = JavaVersion.VERSION_21
    targetCompatibility = JavaVersion.VERSION_21
}

// Everything an app needs in one folder, as the class path of `java orders.FormKt`.
tasks.register<Sync>("app") {
    from(tasks.jar, configurations.runtimeClasspath)
    into(layout.buildDirectory.dir("app"))
}
