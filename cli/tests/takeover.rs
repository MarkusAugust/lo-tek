//! What `lotek takeover` tells a project, run as the executable in a project
//! of each kind: without npm, with npm, and a server on the JVM. Each text
//! here is from a blind tester who did not know what to do next.
//!
//! The package is the one in the repository, given in `LOTEK_PACKAGE`, as
//! the hosts give it. `interfaces/scripts/check-cli.ts` runs the same
//! commands against each of the three programs.

// The helpers unwrap too, as the tests may (see clippy.toml).
#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::path::{Path, PathBuf};

fn package() -> PathBuf {
    PathBuf::from(concat!(env!("CARGO_MANIFEST_DIR"), "/../interfaces"))
}

/// A project folder of its own, with these files in it.
fn project(name: &str, files: &[(&str, &str)]) -> PathBuf {
    let root = std::env::temp_dir().join(format!("lotek-takeover-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&root);
    for (path, text) in files {
        let file = root.join(path);
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        std::fs::write(file, text).unwrap();
    }
    std::fs::create_dir_all(&root).unwrap();
    root
}

/// What `lotek takeover <component> --out=ui` writes to standard error.
fn takeover(folder: &Path, component: &str) -> String {
    let run = std::process::Command::new(env!("CARGO_BIN_EXE_lotek"))
        .args(["takeover", component, "--out=ui", "--overwrite"])
        .env("LOTEK_PACKAGE", package())
        .current_dir(folder)
        .output()
        .unwrap();
    assert!(
        run.status.success(),
        "{}",
        String::from_utf8_lossy(&run.stderr)
    );
    String::from_utf8_lossy(&run.stderr).into_owned()
}

fn version() -> String {
    let text = std::fs::read_to_string(package().join("package.json")).unwrap();
    let json = lotek_core::json::parse(&text).unwrap();
    json.get("version").unwrap().as_str().unwrap().to_string()
}

/// Without npm nothing said how the copy's TypeScript is compiled, or how
/// its imports of the package by name resolve, which only a build step does.
/// An import map to the package's `dist/` does it in the browser.
#[test]
fn without_npm_says_how_the_scripts_are_compiled_and_their_imports_loaded() {
    let site = project("site", &[]);
    let said = takeover(&site, "suggestion");
    assert!(
        said.contains("The web component in the copy is TypeScript, which a browser does not run. Compile the copy's .ts files and the lotek-*.ts in the folder above it to JavaScript"),
        "{said}"
    );
    let cdn = format!(
        "https://cdn.jsdelivr.net/npm/@lo-tek/interfaces@{}",
        version()
    );
    assert!(said.contains("<script type=\"importmap\">"), "{said}");
    assert!(
        said.contains(&format!(
            "\"@lo-tek/interfaces/label\": \"{cdn}/dist/components/css/label/label.js\""
        )),
        "{said}"
    );
    // The types of the events are taken out by the compiler, and need nothing.
    assert!(!said.contains("\"@lo-tek/interfaces\":"), "{said}");
    // The copy of a CSS component has a builder function, which imports
    // the package by name as well.
    let search = takeover(&site, "search");
    assert!(
        search.contains("The builder function in the copy is TypeScript"),
        "{search}"
    );
    assert!(
        search.contains(&format!(
            "\"@lo-tek/interfaces/input\": \"{cdn}/dist/components/css/input/input.js\""
        )),
        "{search}"
    );
    std::fs::remove_dir_all(&site).unwrap();
}

/// A server on the JVM has lotek.css from the WebJar, and the output did not
/// say where.
#[test]
fn a_server_project_is_told_of_the_web_jar() {
    let server = project("server", &[("build.gradle.kts", "plugins {}\n")]);
    let said = takeover(&server, "search");
    assert!(
        said.contains("Link lotek.css, LotekWebJar.CSS, and the copy's search.css"),
        "{said}"
    );
    assert!(
        said.contains("\"@lo-tek/interfaces/input\": \"${LotekWebJar.ROOT}/dist/components/css/input/input.js\""),
        "{said}"
    );
    let dialog = takeover(&server, "dialog");
    assert!(
        dialog.contains("The stylesheet works beside LotekWebJar.CSS, and"),
        "{dialog}"
    );
    std::fs::remove_dir_all(&server).unwrap();
}

/// "These imports load the original, and can be removed" listed the entry
/// points whether the project had them or not. On Windows the sources are
/// not read, and every one is named (see `imported_at`).
#[test]
#[cfg_attr(windows, ignore)]
fn names_only_the_imports_of_the_original_the_project_has() {
    let app = project(
        "app",
        &[
            (
                "package.json",
                r#"{"dependencies": {"@lo-tek/interfaces": "1"}}"#,
            ),
            ("src/main.ts", "import \"@lo-tek/interfaces/search.css\"\n"),
            // A dependency's own imports are not the project's.
            (
                "node_modules/other/index.js",
                "import \"@lo-tek/interfaces/search\"\n",
            ),
        ],
    );
    let said = takeover(&app, "search");
    assert!(
        said.contains("can be removed when nothing uses it:\n  @lo-tek/interfaces/search.css\n"),
        "{said}"
    );
    assert!(!said.contains("  @lo-tek/interfaces/search\n"), "{said}");
    // None of them: nothing to remove.
    std::fs::write(
        app.join("src/main.ts"),
        "import \"@lo-tek/interfaces/lotek.css\"\n",
    )
    .unwrap();
    let none = takeover(&app, "search");
    assert!(!none.contains("These imports load the original"), "{none}");
    // With npm nothing is said about compiling: the build does it.
    assert!(!none.contains("Compile"), "{none}");
    std::fs::remove_dir_all(&app).unwrap();
}

/// The owner chose that a copy keeps LO-TEK's names inside, and the output
/// says so: a blind tester took `lt-suggestion.ts` for a file left over.
#[test]
fn says_which_names_of_lotek_the_copy_keeps_inside() {
    let site = project("inside", &[]);
    let said = takeover(&site, "suggestion");
    assert!(
        said.contains("Inside, the copy keeps LO-TEK's names: the file lt-suggestion.ts, the variables --lt-suggestion-*, the event suggestion-select and the ids it generates (lt-suggestion-label, "),
        "{said}"
    );
    std::fs::remove_dir_all(&site).unwrap();
}

/// Two links back to the folder they are in were followed without end. And
/// the jar's WASI (Chicory) gives a link to a folder as a folder it then
/// cannot open, so a link anywhere in the sources names every import, as
/// before the sources were read, and the three programs answer alike
/// (disproof 2026-12-30).
#[cfg(unix)]
#[test]
fn a_link_to_a_folder_names_every_import_as_the_jar_does() {
    let app = project(
        "links",
        &[
            (
                "package.json",
                r#"{"dependencies": {"@lo-tek/interfaces": "1"}}"#,
            ),
            ("src/main.ts", "import \"@lo-tek/interfaces/search\"\n"),
        ],
    );
    std::fs::create_dir_all(app.join("src/x")).unwrap();
    std::os::unix::fs::symlink(".", app.join("src/x/a")).unwrap();
    std::os::unix::fs::symlink(".", app.join("src/x/b")).unwrap();
    std::os::unix::fs::symlink("..", app.join("src/x/up")).unwrap();
    let said = takeover(&app, "search");
    assert!(
        said.contains("uses it:\n  @lo-tek/interfaces/search\n  @lo-tek/interfaces/search.css\n"),
        "{said}"
    );
    std::fs::remove_dir_all(&app).unwrap();
}

/// Under an alias, a copy whose only import of the package by name is of
/// types, as `lotek-host-element.ts` exports `LtEventMap`, is still told
/// that it imports the package by its own name: a bundler takes the import
/// out, but `tsc` resolves it and stops (settled in #405, disproof
/// 2026-12-30).
#[test]
fn under_an_alias_an_import_of_types_by_name_is_still_named() {
    let app = project(
        "alias-types",
        &[(
            "package.json",
            r#"{"dependencies": {"ui": "npm:@lo-tek/interfaces@1"}}"#,
        )],
    );
    let said = takeover(&app, "dialog");
    assert!(
        said.contains("under the name ui, and the copy imports it as @lo-tek/interfaces"),
        "{said}"
    );
}

/// A `node_modules` or a dot folder that is a link is left out by its name,
/// as when it is a folder: the jar's WASI lists it as a folder, and the
/// executable gave every import (disproof 2026-12-30).
#[cfg(unix)]
#[test]
fn a_linked_node_modules_is_left_out_as_a_folder_is() {
    let app = project(
        "linked-modules",
        &[
            (
                "package.json",
                r#"{"dependencies": {"@lo-tek/interfaces": "1"}}"#,
            ),
            ("src/main.ts", "import \"@lo-tek/interfaces/search\"\n"),
            ("store/x.ts", ""),
        ],
    );
    std::os::unix::fs::symlink("store", app.join("node_modules")).unwrap();
    std::os::unix::fs::symlink("store", app.join(".direnv")).unwrap();
    let said = takeover(&app, "search");
    assert!(
        said.contains("uses it:\n  @lo-tek/interfaces/search\n\n"),
        "{said}"
    );
    std::fs::remove_dir_all(&app).unwrap();
}

/// A file whose name begins with a dot is read, as `.eleventy.js`: only
/// folders are left out by such a name (disproof 2026-12-30).
#[test]
fn a_file_whose_name_begins_with_a_dot_is_read() {
    let app = project(
        "dot-file",
        &[
            (
                "package.json",
                r#"{"dependencies": {"@lo-tek/interfaces": "1"}}"#,
            ),
            (".eleventy.js", "import \"@lo-tek/interfaces/search\"\n"),
        ],
    );
    let said = takeover(&app, "search");
    assert!(
        said.contains("uses it:\n  @lo-tek/interfaces/search\n\n"),
        "{said}"
    );
    std::fs::remove_dir_all(&app).unwrap();
}

/// With the package by name at a monorepo's root and under an alias in an
/// app, `check` from the app reads the package the command line copies
/// from, and names no other manifest (disproof 2026-12-30).
#[cfg(unix)]
#[test]
fn check_in_an_app_reads_the_package_the_command_line_has() {
    let root = project(
        "mono-check",
        &[
            (
                "apps/web/package.json",
                r#"{"dependencies": {"ui": "npm:@lo-tek/interfaces@1"}}"#,
            ),
            (
                "apps/web/node_modules/ui/package.json",
                r#"{"name": "@lo-tek/interfaces"}"#,
            ),
            ("apps/web/node_modules/ui/manifest/manifest.json", "{}"),
            ("apps/web/p.html", "<p>A</p>\n"),
        ],
    );
    let by_name = root.join("node_modules/@lo-tek/interfaces");
    std::fs::create_dir_all(by_name.parent().unwrap()).unwrap();
    std::os::unix::fs::symlink(package(), &by_name).unwrap();
    let run = std::process::Command::new(env!("CARGO_BIN_EXE_lotek"))
        .args(["check", "p.html"])
        .env_remove("LOTEK_PACKAGE")
        .current_dir(root.join("apps/web"))
        .output()
        .unwrap();
    let said =
        String::from_utf8_lossy(&run.stdout).into_owned() + &String::from_utf8_lossy(&run.stderr);
    // The app's manifest is not one, so reading it fails the run.
    assert!(run.status.success(), "{said}");
    assert!(!said.contains("Checked against"), "{said}");
    std::fs::remove_dir_all(&root).unwrap();
}

/// `lotek takeover` run with this package as `LOTEK_PACKAGE`, from `folder`.
fn takeover_with(folder: &Path, component: &str, out: &str, package: &Path) -> String {
    let run = std::process::Command::new(env!("CARGO_BIN_EXE_lotek"))
        .args([
            "takeover",
            component,
            &format!("--out={out}"),
            "--overwrite",
        ])
        .env("LOTEK_PACKAGE", package)
        .current_dir(folder)
        .output()
        .unwrap();
    assert!(
        run.status.success(),
        "{}",
        String::from_utf8_lossy(&run.stderr)
    );
    String::from_utf8_lossy(&run.stderr).into_owned()
}

/// The jar and the editors give their own package, and the copy is from
/// it. Where the project has another version installed, by name or under
/// an alias, the output says so (the owner's choice, 2026-12-30): the
/// copy and the imports it is built on can then come from two versions.
#[test]
fn a_copy_from_another_version_than_the_project_has_is_told_so() {
    for (folder, name) in [("alias", "ui"), ("name", "@lo-tek/interfaces")] {
        let dependency = if name == "ui" {
            r#"{"dependencies": {"ui": "npm:@lo-tek/interfaces@9"}}"#
        } else {
            r#"{"dependencies": {"@lo-tek/interfaces": "9"}}"#
        };
        let installed = format!("node_modules/{name}/package.json");
        let app = project(
            &format!("other-version-{folder}"),
            &[
                ("package.json", dependency),
                (
                    &installed,
                    r#"{"name": "@lo-tek/interfaces", "version": "9.9.9"}"#,
                ),
            ],
        );
        let said = takeover(&app, "search");
        assert!(
            said.contains(&format!(
                "The project has @lo-tek/interfaces 9.9.9 in node_modules/{name}, and the copy is from {}, the package this command line runs from. From here, npx lotek takeover search copies from 9.9.9.",
                version()
            )),
            "{folder}: {said}"
        );
        std::fs::remove_dir_all(&app).unwrap();
    }
    // The same version says nothing.
    let same = format!(
        r#"{{"name": "@lo-tek/interfaces", "version": "{}"}}"#,
        version()
    );
    let app = project(
        "same-version",
        &[
            (
                "package.json",
                r#"{"dependencies": {"@lo-tek/interfaces": "1"}}"#,
            ),
            ("node_modules/@lo-tek/interfaces/package.json", &same),
        ],
    );
    let said = takeover(&app, "search");
    assert!(!said.contains("The project has"), "{said}");
    std::fs::remove_dir_all(&app).unwrap();
}

/// A package in a folder above that no `package.json` of the project names
/// is not the project's: a Kotlin app under a folder with `node_modules`
/// was told it had that version, and to run npx (disproof 2026-12-31).
/// Nor is one above an app that has the package under an alias: npx there
/// runs the alias. A package without a version is not compared.
#[test]
fn only_the_package_the_project_names_is_the_projects() {
    let other = r#"{"name": "@lo-tek/interfaces", "version": "0.9.0"}"#;
    let above = project(
        "above",
        &[
            ("node_modules/@lo-tek/interfaces/package.json", other),
            ("app/build.gradle.kts", ""),
        ],
    );
    let said = takeover(&above.join("app"), "search");
    assert!(!said.contains("The project has"), "{said}");
    std::fs::remove_dir_all(&above).unwrap();

    let alias = project(
        "alias-above",
        &[
            ("node_modules/@lo-tek/interfaces/package.json", other),
            (
                "app/package.json",
                r#"{"dependencies": {"ui": "npm:@lo-tek/interfaces@1"}}"#,
            ),
        ],
    );
    std::fs::create_dir_all(alias.join("app/node_modules")).unwrap();
    #[cfg(unix)]
    std::os::unix::fs::symlink(package(), alias.join("app/node_modules/ui")).unwrap();
    #[cfg(unix)]
    {
        let said = takeover_with(
            &alias.join("app"),
            "search",
            "ui",
            &alias.join("app/node_modules/ui"),
        );
        assert!(!said.contains("The project has"), "{said}");
    }
    std::fs::remove_dir_all(&alias).unwrap();

    let unversioned = project(
        "unversioned",
        &[
            ("given/package.json", r#"{"name": "@lo-tek/interfaces"}"#),
            (
                "app/package.json",
                r#"{"dependencies": {"@lo-tek/interfaces": "9"}}"#,
            ),
            ("app/node_modules/@lo-tek/interfaces/package.json", other),
        ],
    );
    // Only the version line is asked for: the package is not a whole one.
    let run = std::process::Command::new(env!("CARGO_BIN_EXE_lotek"))
        .args(["takeover", "search", "--out=ui"])
        .env("LOTEK_PACKAGE", unversioned.join("given"))
        .current_dir(unversioned.join("app"))
        .output()
        .unwrap();
    let said = String::from_utf8_lossy(&run.stderr);
    assert!(!said.contains("The project has"), "{said}");
    std::fs::remove_dir_all(&unversioned).unwrap();
}

/// From a monorepo's root with `--out` in an app, the app's version is
/// named, and so is the folder its own command line runs in: npx from the
/// root runs the root's (disproof 2026-12-31).
#[test]
fn in_a_monorepo_the_app_is_named_where_its_version_is_run() {
    let root = project(
        "monorepo-version",
        &[
            ("package.json", r#"{"workspaces": ["apps/*"]}"#),
            (
                "apps/web/package.json",
                r#"{"dependencies": {"@lo-tek/interfaces": "9"}}"#,
            ),
            (
                "apps/web/node_modules/@lo-tek/interfaces/package.json",
                r#"{"name": "@lo-tek/interfaces", "version": "9.9.9"}"#,
            ),
        ],
    );
    let said = takeover_with(&root, "search", "apps/web/src/ui", &package());
    assert!(
        said.contains(&format!(
            "The project has @lo-tek/interfaces 9.9.9 in apps/web/node_modules/@lo-tek/interfaces, and the copy is from {}, the package this command line runs from. From apps/web/, npx lotek takeover search copies from 9.9.9.",
            version()
        )),
        "{said}"
    );
    std::fs::remove_dir_all(&root).unwrap();
}

/// A CSS component copied without npm was not told to link its own
/// stylesheet, which `lotek.css` does not have, and was told to compile a
/// builder function that markup a template writes does not need (2026-12-31).
#[test]
fn a_css_component_without_npm_is_told_to_link_its_stylesheet() {
    let site = project("css-without-npm", &[]);
    let said = takeover(&site, "badge");
    assert!(
        said.contains("Link lotek.css and the copy's badge.css, in ui/badge/, from where the server serves them."),
        "{said}"
    );
    assert!(
        said.contains("The builder function in the copy is TypeScript, which a browser does not run, and only code that calls it needs it. Compile the copy's .ts files and the lotek-*.ts in the folder above it to JavaScript for that code, with esbuild for example, which needs no types. If only templates write the markup, nothing needs compiling."),
        "{said}"
    );
    std::fs::remove_dir_all(&site).unwrap();
}

/// A copy outside the working directory is read from its own folder: `..`
/// is followed as Node follows it, and the project the command runs in is
/// not the copy's. A folder above is named from here, as `..`, and a web
/// component is not told about its stylesheet twice (disproof 2026-12-31).
#[test]
fn the_project_is_the_copys_and_is_named_from_here() {
    let other = r#"{"name": "@lo-tek/interfaces", "version": "0.9.0"}"#;
    let root = project(
        "copy-elsewhere",
        &[
            (
                "apps/admin/package.json",
                r#"{"dependencies": {"@lo-tek/interfaces": "0.9"}}"#,
            ),
            (
                "apps/admin/node_modules/@lo-tek/interfaces/package.json",
                other,
            ),
            ("apps/web/index.html", ""),
        ],
    );
    let said = takeover_with(&root.join("apps/admin"), "button", "../web/ui", &package());
    assert!(!said.contains("The project has"), "{said}");
    assert!(
        said.contains("Link lotek.css and the copy's button.css, in ../web/ui/button/"),
        "{said}"
    );
    std::fs::remove_dir_all(&root).unwrap();

    let above = project(
        "named-above",
        &[
            (
                "package.json",
                r#"{"dependencies": {"@lo-tek/interfaces": "0.9"}}"#,
            ),
            ("node_modules/@lo-tek/interfaces/package.json", other),
            ("apps/web/index.html", ""),
        ],
    );
    let said = takeover_with(&above.join("apps/web"), "button", "ui", &package());
    assert!(
        said.contains("0.9.0 in ../../node_modules/@lo-tek/interfaces, and the copy is from"),
        "{said}"
    );
    assert!(
        said.contains("From ../../, npx lotek takeover button copies from 0.9.0."),
        "{said}"
    );
    std::fs::remove_dir_all(&above).unwrap();

    // A web component's stylesheet is linked too: lotek.css has the
    // original's, and the script does not load it.
    let site = project("web-component-css", &[]);
    for name in ["dialog", "tabs", "toast"] {
        let said = takeover(&site, name);
        assert_eq!(
            said.matches(&format!(
                "Link lotek.css and the copy's {name}.css, in ui/{name}/"
            ))
            .count(),
            1,
            "{said}"
        );
    }
    std::fs::remove_dir_all(&site).unwrap();
}

/// The copy's folder is read with `..` taken away, for every part of the
/// advice: the sources read for imports and the Gradle or Maven file looked
/// for went through the working directory's project for `--out=../x`
/// (disproof 2026-12-31).
#[test]
fn every_part_of_the_advice_reads_the_folder_the_copy_is_written_to() {
    let root = project(
        "copy-folder",
        &[
            (
                "package.json",
                r#"{"dependencies": {"@lo-tek/interfaces": "1"}}"#,
            ),
            (
                "node_modules/@lo-tek/interfaces/package.json",
                r#"{"name": "@lo-tek/interfaces"}"#,
            ),
            ("apps/admin/package.json", r#"{"name": "admin"}"#),
            (
                "apps/web/src/main.ts",
                "import \"@lo-tek/interfaces/search\"\n",
            ),
        ],
    );
    // `apps/shared` has no package.json, so the root's project answers, and
    // not the admin's, which `..` from it went through.
    let said = takeover_with(
        &root.join("apps/admin"),
        "search",
        "../shared/ui",
        &package(),
    );
    assert!(said.contains("  @lo-tek/interfaces/search"), "{said}");
    std::fs::remove_dir_all(&root).unwrap();

    let servers = project(
        "copy-folder-server",
        &[
            ("apps/admin/build.gradle.kts", ""),
            ("apps/site/go.mod", ""),
        ],
    );
    let said = takeover_with(
        &servers.join("apps/admin"),
        "badge",
        "../site/static/ui",
        &package(),
    );
    assert!(!said.contains("LotekWebJar"), "{said}");
    std::fs::remove_dir_all(&servers).unwrap();
}

/// Through a link the copy is written where it is read from, in every
/// program: `..` is taken away as written, as node's WASI and the jar take
/// it, and as `cd` and Node's `path.resolve` do. The executable wrote
/// `--out=link/../x` through the link, into another project, and gave it
/// the advice for the folder beside the link (disproof 2026-12-31). A link
/// without `..` is read through.
#[cfg(unix)]
#[test]
fn through_a_link_the_copy_is_written_where_it_is_read_from() {
    let root = project(
        "through-a-link",
        &[
            ("app/package.json", r#"{"name": "app"}"#),
            (
                "target/package.json",
                r#"{"dependencies": {"@lo-tek/interfaces": "1"}}"#,
            ),
        ],
    );
    std::os::unix::fs::symlink("../target", root.join("app/link")).unwrap();
    let app = root.join("app");
    let said = takeover_with(&app, "search", "link/../x", &package());
    assert!(app.join("x/search/search.css").is_file(), "{said}");
    assert!(!root.join("x").exists(), "{said}");
    assert!(said.contains("Copied search to x/search/"), "{said}");
    assert!(said.contains("Link lotek.css"), "{said}");

    let said = takeover_with(&app, "search", "link/ui", &package());
    assert!(root.join("target/ui/search/search.css").is_file(), "{said}");
    assert!(!said.contains("Link lotek.css"), "{said}");
    std::fs::remove_dir_all(&root).unwrap();
}

/// An absolute `--out` has `..` taken away too: through a folder that does
/// not exist, the executable found no copy there and wrote over one the
/// user had changed, without `--overwrite`, where `npx` and the jar refused
/// (disproof 2026-12-31).
#[test]
fn an_absolute_out_with_dots_does_not_write_over_a_copy() {
    let root = project(
        "absolute-dots",
        &[("app/package.json", r#"{"name": "app"}"#)],
    );
    let app = root.join("app");
    takeover_with(&app, "field", "ui", &package());
    let copied = app.join("ui/field/lt-field.ts");
    let changed = format!(
        "{}// my change\n",
        std::fs::read_to_string(&copied).unwrap()
    );
    std::fs::write(&copied, &changed).unwrap();
    let run = std::process::Command::new(env!("CARGO_BIN_EXE_lotek"))
        .args(["takeover", "field"])
        .arg(format!("--out={}/nothere/../ui", app.display()))
        .env("LOTEK_PACKAGE", package())
        .current_dir(&app)
        .output()
        .unwrap();
    let said = String::from_utf8_lossy(&run.stderr).into_owned();
    assert!(!run.status.success(), "{said}");
    assert!(said.contains("already exists"), "{said}");
    assert_eq!(std::fs::read_to_string(&copied).unwrap(), changed);
    assert!(!app.join("nothere").exists(), "{said}");
    std::fs::remove_dir_all(&root).unwrap();
}
