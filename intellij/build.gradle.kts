import org.jetbrains.intellij.platform.gradle.TestFrameworkType
import org.jetbrains.kotlin.gradle.dsl.JvmTarget
import java.util.Properties

plugins {
    // The Kotlin of the IDE. Undocumented: the Kotlin plugin in 2026.1 is
    // compiled with metadata 2.4, and Kotlin 2.2.21 stopped with "Module was
    // compiled with an incompatible version of Kotlin. The binary version of
    // its metadata is 2.4.0" on kotlin-plugin.jar. The plugin runs on the
    // IDE's own standard library, see gradle.properties.
    kotlin("jvm") version "2.4.21"
    id("org.jetbrains.intellij.platform") version "2.19.0"
}

group = "no.lotek"
version = providers.gradleProperty("pluginVersion").get()

/*
 * The version of LO-TEK for Kotlin, from `gradle.properties` in that package.
 * `includeBuild` substitutes the build next to it whatever version is here,
 * but a version requirement that does not exist misled whoever read the
 * file. Once the package is on Maven Central, this is the version the plugin
 * fetches without `includeBuild`.
 */
val lotekVersion =
    Properties()
        .apply { rootDir.resolve("../kotlin/gradle.properties").reader().use { load(it) } }
        .getProperty("version")
        ?: error("Found no version in ../kotlin/gradle.properties.")

val kotlinLibraries: Configuration = configurations.create("kotlinLibraries") { isTransitive = false }

repositories {
    mavenCentral()
    intellijPlatform { defaultRepositories() }
}

dependencies {
    intellijPlatform {
        intellijIdea(providers.gradleProperty("platformVersion"))
        // For the part of the plugin that reads Kotlin. The dependency is
        // optional in plugin.xml, so the plugin still loads in WebStorm and the
        // other IDEs without Kotlin.
        bundledPlugin("org.jetbrains.kotlin")
        // For the schema of a theme recipe. JSON support is a plugin of its
        // own, and the dependency is optional in plugin.xml like Kotlin's.
        bundledPlugin("com.intellij.modules.json")
        testFramework(TestFrameworkType.Platform)
    }
    testImplementation("junit:junit:4.13.2")

    /*
     * The diagnostics: the Rust core compiled to JVM bytecode, run by
     * Chicory. It comes from `../kotlin` through `includeBuild`, so the
     * plugin always has the same core as the rest of the repository. The IDE
     * has its own Kotlin standard library, so the package's copy is left out.
     */
    implementation("no.sobernetics:lo-tek-interfaces:$lotekVersion") {
        exclude(group = "org.jetbrains.kotlin")
    }

    // The libraries the Kotlin test project compiles against: LO-TEK as a
    // consumer gets it, kotlinx.html and the standard library. Without them
    // nothing in a test file resolves, and an inspection that stays silent on
    // what it cannot resolve passes every test.
    kotlinLibraries("no.sobernetics:lo-tek-interfaces:$lotekVersion")
    kotlinLibraries("no.sobernetics:lo-tek-kotlinx-html:$lotekVersion")
    kotlinLibraries("org.jetbrains.kotlinx:kotlinx-html-jvm:0.12.0")
    kotlinLibraries("org.jetbrains.kotlin:kotlin-stdlib:2.2.21")
}

kotlin {
    compilerOptions { jvmTarget.set(JvmTarget.JVM_21) }
}

intellijPlatform {
    pluginConfiguration {
        // `id`, `name` and `vendor` are in `plugin.xml`. The version and the
        // build range are set here, since they come from `gradle.properties`.
        version = providers.gradleProperty("pluginVersion")
        // Shown on the Marketplace and in the IDE on update, and must be in
        // English like the description. Write a new line for each version.
        changeNotes = """
            <b>0.15.0</b>: The checker and the vocabulary from <code>@lo-tek/interfaces</code>
            1.0.0-rc.2. A condition or a loop in a template no longer silences a whole
            component: it decides only whether its markup is there, and <code>for</code> is
            compared with the id that <code>asp-for</code> and <code>th:field</code> write.
            New findings: a field without a label, tabs without tabs, an id repeated in a
            loop, a tag that begins inside another tag, the word in
            <code>&lt;lt-term&gt;</code> without <code>aria-expanded</code>, and
            <code>&lt;lt-suggestion&gt;</code> without a field. Fewer findings on valid
            HTML, as implied end tags and an empty help text nothing points at. The
            vocabulary follows the package, as <code>data-color="info"</code> on a badge.
            <br><br>
            <b>0.14.0</b>: The checker and the vocabulary from <code>@lo-tek/interfaces</code>
            0.51.0. The <code>&lt;lt-…&gt;</code> elements and their attributes are completed,
            and Quick Documentation says what they are, in HTML files and in HTML in a string,
            also in a project without the npm package. What the IDE has from
            <code>web-types.json</code> is no longer suggested twice, and an expression in a
            string, as <code>${'$'}variant</code>, gives no finding. The checker finds an
            attribute that does nothing and one written twice, and takes a class that only
            draws a box or a text on any element. The new classes are known:
            <code>lt-navigation</code>, <code>lt-menu</code> and
            <code>lt-description-list</code>, and <code>data-surface</code>.
            <br><br>
            <b>0.13.0</b>: The checker and the vocabulary from <code>@lo-tek/interfaces</code>
            0.50.0. Rows in a table that open are known: <code>&lt;lt-rows&gt;</code> with a
            live template, in HTML and in Kotlin, and the classes and attributes a table
            has got, as <code>data-sticky</code>. <code>lt-progress</code> without a
            name is reported.
            <br><br>
            <b>0.12.0</b>: The checker and the vocabulary from <code>@lo-tek/interfaces</code>
            0.49.0, whose manifest has a new version: this is the first plugin that reads
            it, and it still reads the previous one. The values of an attribute are
            completed, as <code>data-variant</code> on a class and <code>placement</code>
            on <code>&lt;lt-popover&gt;</code>, and Quick Documentation on a class says
            what the component is, with a link to its page. Both also in HTML in a
            string. In <code>:class</code> the classes are suggested once a name is
            begun, as <code>lt-b</code>.
            <br><br>
            <b>0.11.0</b>: The checker and the vocabulary from <code>@lo-tek/interfaces</code>
            0.47.0. A file named <code>lotek.theme.json</code> is held to the schema of a
            theme recipe: the keys are completed, and one that does not exist is marked,
            with nothing to set up. It uses the IDE's own JSON support.
            <br><br>
            <b>0.10.0</b>: The checker and the vocabulary from <code>@lo-tek/interfaces</code>
            0.46.0. <code>class-on-wrong-tag</code> reports a class on a tag it does not
            belong on, as <code>&lt;div class="lt-button"&gt;</code>, and
            <code>invalid-nesting</code> an element where HTML does not allow it, as a
            button inside a link. A file under no content root, like a scratch file, is
            checked against the project's manifest, and a folder that has the name of a
            manifest is passed over.
            <br><br>
            <b>0.9.0</b>: The checker and the vocabulary from <code>@lo-tek/interfaces</code>
            0.45.0. <code>&lt;lt-toast&gt;</code> has no <code>label</code>: Safari
            announces nothing that is put into a named live region, so VoiceOver said
            nothing about the messages. A <code>label</code>, <code>aria-label</code>,
            <code>aria-labelledby</code> or <code>title</code> left on the region is
            reported, and <code>untranslated-text</code> names only "Close message".
            <br><br>
            <b>0.8.0</b>: The checker and the vocabulary from <code>@lo-tek/interfaces</code>
            0.42.0. The Kotlin live templates have no script of their own: they are the
            Datastar recipe rendered by the server, so the page loads Datastar once in its
            template, after the registration. The dialog tells the server about every
            choice, Escape included through <code>data-on:cancel</code>.
            <br><br>
            <b>0.7.0</b>: The checker and the vocabulary from <code>@lo-tek/interfaces</code>
            0.41.0. Completion for <code>&lt;lt-term&gt;</code>, the classes
            <code>lt-term</code>, <code>lt-term__entry</code> and <code>lt-steps</code>, and
            <code>Lt.term()</code> and <code>Lt.steps()</code> in Kotlin. Live templates for
            the term in HTML and kotlinx.html. <code>term-without-entry</code> on a whole
            page, and <code>untranslated-text</code> for the step indicator's
            "Completed ".
            <br><br>
            <b>0.6.0</b>: The builder functions in Kotlin. Completion of the options and
            their values in <code>Lt.*</code> calls, with the description and the default
            of each, and enum values inserted qualified. Four inspections: a part on the
            wrong element, with a quick fix; <code>of()!!</code>; an id made from a loop
            index or a counter; and <code>error = true</code> where <code>field.error</code>
            is never used. Kotlin live templates in kotlinx.html form, one per web
            component, from the kotlinx.html tab on its page. The live templates leave
            the ids empty, so a template inserted twice on a page no longer gives two
            equal ids. Needs <code>lo-tek-interfaces</code> 0.40.0 for the documentation
            in Quick Documentation.
            <br><br>
            <b>0.5.0</b>: The checker from <code>@lo-tek/interfaces</code> 0.38.0.
            One rule for a missing name, <code>without-name</code>, an error, replaces
            <code>icon-without-name</code>, <code>control-without-label</code>,
            <code>tab-list-without-name</code> and <code>field-without-label</code>: a
            <code>lotek-ignore-next</code> naming one of them has to name
            <code>without-name</code>. It computes the name as the browser does, and
            says nothing where a binding or a template could give one. A new warning,
            <code>untranslated-text</code>, for LO-TEK's own English texts on a page in
            another language.
            <br><br>
            <b>0.4.0</b>: The first version under this name. It takes over from the
            earlier plugin, and the history starts here. Completion of LO-TEK's CSS
            classes in HTML files and in HTML injected into strings, and diagnostics
            from LO-TEK's checker, with quick fixes. The checker is written in Rust
            and runs inside the IDE as WebAssembly, without Node.js. It checks
            against the project's own manifest when it finds one, so components
            taken over with <code>lotek takeover</code> are known, and completion
            reads the same manifest. Live templates insert each component's markup
            from the documentation, with the id as a variable that
            <code>for</code> and <code>href</code> follow.
        """.trimIndent()
        ideaVersion {
            sinceBuild = providers.gradleProperty("sinceBuild")
            untilBuild = provider { null }
        }
    }
    // The token comes from the secret JETBRAINS_MARKETPLACE_TOKEN in
    // `publish-intellij.yml`. The plugin is not signed with its own
    // certificate: without `signPlugin.certificateChain` and `privateKey`
    // Gradle skips signing, and the Marketplace signs it itself.
    publishing {
        token = providers.gradleProperty("intellijPlatformPublishingToken")
    }
}

tasks.processResources {
    // The live templates are generated in the design system from the same
    // recipes as the snippets in VS Code. The file is copied in where
    // `plugin.xml` points.
    from(rootDir.resolve("../interfaces/live-templates.xml")) {
        into("liveTemplates")
        rename { "Lotek.xml" }
    }
    // The Kotlin templates, from the kotlinx.html tabs on the same pages. `lotek-kotlin.xml` points at them.
    from(rootDir.resolve("../interfaces/live-templates-kotlin.xml")) {
        into("liveTemplates")
        rename { "LotekKotlin.xml" }
    }
    // The schema of a theme recipe, the one in the npm package. `ThemeSchema.kt` reads it from here.
    from(rootDir.resolve("../interfaces/src/tokens/theme.schema.json")) {
        into("schemas")
    }
}

tasks.test {
    // The tests build a manifest for a project that has taken over components from the one in the package.
    val manifest = rootDir.resolve("../interfaces/manifest/manifest.json")
    systemProperty("manifest", manifest.absolutePath)
    inputs.file(manifest).withPathSensitivity(PathSensitivity.NONE)
    // The cases for which manifest applies, shared with the language server.
    val lookup = rootDir.resolve("../cli/manifest-lookup.json")
    systemProperty("manifestLookup", lookup.absolutePath)
    inputs.file(lookup).withPathSensitivity(PathSensitivity.NONE)
    inputs.files(kotlinLibraries).withNormalizer(ClasspathNormalizer::class.java)
    val libraries = kotlinLibraries
    jvmArgumentProviders.add(CommandLineArgumentProvider { listOf("-Dlotek.kotlinLibraries=${libraries.files.joinToString(File.pathSeparator)}") })
    // Documented: the tests run in K1 mode unless this is set,
    // https://plugins.jetbrains.com/docs/intellij/k2-compatibility.html
    systemProperty("idea.kotlin.plugin.use.k2", "true")
}
