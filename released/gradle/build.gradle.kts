// The Gradle plugin as released, used the way a consumer may: written by writeReleased, do not edit.
// Every line ends with what it uses, which is what a fault on that line names.
plugins {
    id("no.sobernetics.lo-tek") // plugin no.sobernetics.lo-tek
}

lotek {
    manifests.from("manifests") // lotek.manifests
    rendered.set(true) // lotek.rendered
    templates.from("templates") // lotek.templates
    themeOutput.set(layout.projectDirectory.file("themeOutput")) // lotek.themeOutput
    themeRecipe.set(layout.projectDirectory.file("themeRecipe")) // lotek.themeRecipe
}

tasks.named("lotekCheck", no.lotek.gradle.LotekCheck::class.java) // task lotekCheck
tasks.named("lotekManifest", no.lotek.gradle.LotekManifest::class.java) // task lotekManifest
tasks.named("lotekTheme", no.lotek.gradle.LotekTheme::class.java) // task lotekTheme
