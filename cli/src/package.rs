//! The package the command line reads the manifest, the colour contract, the
//! rulebooks and the components from: `LOTEK_PACKAGE`, which the host sets,
//! otherwise `node_modules/@lo-tek/interfaces` in the working directory or
//! above it, or the folder a `package.json` installs it in under another
//! name. See `README.md`.

use std::path::{Path, PathBuf};

use crate::output::{fail, shown};

const INSTALLED: &str = "node_modules/@lo-tek/interfaces";

/// The folder the host has given in `LOTEK_PACKAGE`, if it has given one. The
/// tests read the package in the repository, which the build never does.
pub fn given() -> Option<PathBuf> {
    let given = std::env::var_os("LOTEK_PACKAGE").map(PathBuf::from);
    #[cfg(test)]
    let given = given.or_else(|| {
        Some(PathBuf::from(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../interfaces"
        )))
    });
    given
}

/// The nearest `node_modules/@lo-tek/interfaces` from `start` upwards.
fn by_name_from(start: &Path) -> Option<PathBuf> {
    start
        .ancestors()
        .map(|here| here.join(INSTALLED))
        .find(|candidate| candidate.is_dir())
}

/// The package from `start` upwards: by its name, or under the name a
/// `package.json` gives it, as `"ui": "npm:@lo-tek/interfaces@1"` installs it
/// in `node_modules/ui`. `npx lotek` runs the package from there and reads
/// itself, and the executable must find the same one. The name in any
/// folder above wins, as in `how_used_from` and in the manifest search of
/// `lotek check`, so a copy and the imports it is built on come from one
/// package. `lotek check` looks for no alias itself: without a manifest by
/// name it reads this package's.
fn installed_from(start: &Path) -> Option<PathBuf> {
    by_name_from(start).or_else(|| start.ancestors().find_map(alias_in))
}

/// The folder the package is installed in under the name the
/// `package.json` in `folder` gives it, as `node_modules/ui` for `"ui":
/// "npm:@lo-tek/interfaces@1"`, when it does not have it by its own name.
/// Node looks for `node_modules/ui` beside the `package.json` and above it,
/// where a workspace hoists it, and so does this.
fn alias_in(folder: &Path) -> Option<PathBuf> {
    alias_at(folder, None)
}

/// The same within `root`: the language server looks in the workspace, and
/// a package hoisted above it is not the project's.
pub fn alias_within(folder: &Path, root: &Path) -> Option<PathBuf> {
    alias_at(folder, Some(root))
}

fn alias_at(folder: &Path, root: Option<&Path>) -> Option<PathBuf> {
    let text = std::fs::read_to_string(folder.join("package.json")).ok()?;
    let text = text.strip_prefix('\u{feff}').unwrap_or(&text);
    let json = lotek_core::json::parse(text).ok()?;
    let listed: Vec<&(String, lotek_core::json::Json)> = DEPENDENCIES
        .iter()
        .filter_map(|field| json.get(field).and_then(|l| l.as_object()))
        .flatten()
        .collect();
    if listed.iter().any(|(name, _)| name == "@lo-tek/interfaces") {
        return None;
    }
    // `npm:@lo-tek/interfaces@1`, or a tarball, a folder or Git, whose
    // version has a colon or a slash. A range from the registry is another
    // package, and so is another workspace by its version, as the 200
    // `workspace:*` of a monorepo: their package.json is not read. A
    // workspace by its path, `workspace:../interfaces`, is read.
    let named = |v: &str, prefix: &str| {
        v.strip_prefix(prefix)
            .and_then(|v| v.strip_prefix("@lo-tek/interfaces"))
            .is_some_and(|rest| rest.is_empty() || rest.starts_with('@'))
    };
    listed
        .iter()
        .filter(|(_, version)| {
            version.as_str().is_some_and(|v| {
                named(v, "npm:")
                    || named(v, "workspace:")
                    || (!v.starts_with("npm:") && v.contains('/'))
                    || (!v.starts_with("npm:") && !v.starts_with("workspace:") && v.contains(':'))
            })
        })
        .find_map(|(name, _)| {
            let installed = folder
                .ancestors()
                .take_while(|here| root.is_none_or(|root| here.starts_with(root)))
                .map(|here| here.join("node_modules").join(name))
                .find(|at| at.join("package.json").is_file())?;
            is_the_package(&installed.join("package.json")).then_some(installed)
        })
}

/// Whether a `package.json` is the package's own: it has its name.
fn is_the_package(file: &Path) -> bool {
    let Ok(text) = std::fs::read_to_string(file) else {
        return false;
    };
    let text = text.strip_prefix('\u{feff}').unwrap_or(&text);
    lotek_core::json::parse(text)
        .ok()
        .and_then(|json| {
            json.get("name")
                .and_then(|n| n.as_str())
                .map(str::to_string)
        })
        .is_some_and(|n| n == "@lo-tek/interfaces")
}

/// The fields of `package.json` that make a package one the project imports.
const DEPENDENCIES: &[&str] = &[
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "optionalDependencies",
];

/// How the project uses the package, as far as the command line can tell.
#[derive(Debug, Clone, PartialEq)]
pub enum Uses {
    /// It imports it by name: it is in `node_modules`, or a `package.json`
    /// depends on it. Yarn's Plug'n'Play installs without `node_modules`, and
    /// only the second says so there.
    ByName,
    /// A `package.json` has it under another name, as `"ui":
    /// "npm:@lo-tek/interfaces@1"`, and the project imports it as `ui`.
    Alias { name: String, file: PathBuf },
    /// Nothing says so, and a `package.json` on the way is not JSON, so the
    /// command line could not tell.
    Unreadable(PathBuf),
    /// Nothing says so. A Kotlin app running the JVM command line has
    /// neither, and neither has an app that runs npx without installing the
    /// package.
    No,
}

/// Whether the package Node finds as `name` from `here` is this one: the
/// nearest `node_modules/<name>/package.json` has its name.
fn installed_as(here: &Path, name: &str) -> bool {
    here.ancestors()
        .map(|folder| folder.join("node_modules").join(name).join("package.json"))
        .find(|file| file.is_file())
        .is_some_and(|file| is_the_package(&file))
}

/// How the project uses the package, from `start` upwards. The nearest
/// `package.json` that names it answers.
fn how_used_from(start: &Path) -> Uses {
    if by_name_from(start).is_some() {
        return Uses::ByName;
    }
    let mut unreadable = None;
    for here in start.ancestors() {
        let file = here.join("package.json");
        let Ok(text) = std::fs::read_to_string(&file) else {
            continue;
        };
        // A byte order mark, which Windows editors write: Node and npm read
        // the file with it.
        let text = text.strip_prefix('\u{feff}').unwrap_or(&text);
        let Ok(json) = lotek_core::json::parse(text) else {
            unreadable.get_or_insert(file);
            continue;
        };
        let listed: Vec<&(String, lotek_core::json::Json)> = DEPENDENCIES
            .iter()
            .filter_map(|field| json.get(field).and_then(|l| l.as_object()))
            .flatten()
            .collect();
        // The name first, in any of the fields: with an alias beside it the
        // project imports the package by its name too.
        if listed.iter().any(|(name, _)| name == "@lo-tek/interfaces") {
            return Uses::ByName;
        }
        // npm's alias: `npm:<name>@<version>`, or without a version.
        let alias = listed.iter().find(|(_, version)| {
            version
                .as_str()
                .and_then(|v| v.strip_prefix("npm:@lo-tek/interfaces"))
                .is_some_and(|rest| rest.is_empty() || rest.starts_with('@'))
        });
        // Or installed under another name from a tarball, a folder or Git,
        // without `npm:` in the version: the package installed under the
        // name says it is this one.
        let alias = alias.or_else(|| listed.iter().find(|(name, _)| installed_as(here, name)));
        if let Some((name, _)) = alias {
            return Uses::Alias {
                name: name.clone(),
                file,
            };
        }
    }
    unreadable.map_or(Uses::No, Uses::Unreadable)
}

/// How the project that `folder` is in uses the package, with a relative
/// folder read from the working directory. The folder the copy goes to, and
/// not the working directory: run from the root of a monorepo with
/// `--out=apps/web/src/ui`, the app's own `package.json` answers.
pub fn used_at(folder: &Path) -> Uses {
    std::env::current_dir().map_or(Uses::No, |here| how_used_from(&lexical(&here.join(folder))))
}

/// The folder a copy in `folder`, relative to the working directory, is
/// read from: a whole path with `.` and `..` taken away as written, as the
/// copy is written there after [`as_written`]. `--out=../web/ui` from an app
/// went through the app itself. A link is read through, but not a `..`
/// after one.
pub fn copy_folder(folder: &Path) -> PathBuf {
    // A path with a drive or a share is Windows' to read, as it writes it:
    // `C:..\ui` is above the drive's own folder, which a join with the
    // working directory loses.
    #[cfg(windows)]
    if matches!(
        folder.components().next(),
        Some(std::path::Component::Prefix(_))
    ) {
        return std::path::absolute(folder).unwrap_or_else(|_| folder.to_path_buf());
    }
    std::env::current_dir()
        .map_or_else(|_| folder.to_path_buf(), |here| lexical(&here.join(folder)))
}

/// `--out` with `..`, and a `.` at its start, taken away as written, on
/// Windows after a drive and its root too: `link/../x` is `x`,
/// `/a/b/../c` is `/a/c`, and `../web/ui` stays. node's WASI and the jar
/// write there, as `cd` and Node's `path.resolve` read it. The executable
/// wrote through the link into another folder than the one the advice was
/// for, and through a folder that does not exist it found no copy to keep.
pub fn as_written(folder: &str) -> String {
    let windows_wasi =
        cfg!(target_os = "wasi") && std::env::var("LOTEK_WINDOWS").as_deref() == Ok("1");
    as_written_in(folder, windows_wasi)
}

/// [`as_written`], told whether the WASI module runs on Windows, so the
/// tests can read a path as it would there.
fn as_written_in(folder: &str, windows_wasi: bool) -> String {
    use std::path::Component;
    // Unchanged without a `.` or `..`, and with the separator it was
    // written with: the output names the folder as it was given, and on
    // Windows the programs must name it alike.
    let parts: Vec<Component> = Path::new(folder).components().collect();
    let dotted = parts
        .iter()
        .any(|c| matches!(c, Component::CurDir | Component::ParentDir));
    // A drive without its root, as `C:x\..\y`, is relative to the drive's
    // own folder, and `\\?\` reads `..` as a name: both are left to Windows.
    let left = match parts.first() {
        Some(Component::Prefix(prefix)) => {
            prefix.kind().is_verbatim() || !matches!(parts.get(1), Some(Component::RootDir))
        }
        _ => false,
    };
    // The WASI hosts on Windows give `C:\x\..` as `/c/x/..`, where the drive
    // is a folder that a `..` must not take away, as it would end on
    // another drive. They read a first folder of one letter as a drive
    // everywhere, as `\x\d` is `X:\d` there; any other path from the root
    // of the current drive, as `\xy\..`, they give as `/xy/..`, which the
    // module cannot reach: it is left as written.
    let drive = |c: Option<&Component>| {
        matches!(c, Some(Component::Normal(name))
            if name.len() == 1 && name.to_string_lossy().chars().all(|c| c.is_ascii_alphabetic()))
    };
    let mut floor = 0;
    if windows_wasi && matches!(parts.first(), Some(Component::RootDir)) {
        if !drive(parts.get(1)) {
            return folder.to_string();
        }
        floor = 2;
    }
    if !dotted || left {
        return folder.to_string();
    }
    let mut out: Vec<Component> = Vec::new();
    for part in parts {
        match part {
            Component::CurDir => {}
            Component::ParentDir if floor > 0 && out.len() <= floor => {}
            Component::ParentDir if matches!(out.last(), Some(Component::Normal(_))) => {
                out.pop();
            }
            Component::ParentDir if matches!(out.last(), Some(Component::RootDir)) => {}
            other => out.push(other),
        }
    }
    // A backslash is a separator on Windows only, and a character of a name
    // elsewhere, also under WASI on Windows, whose hosts give `/`.
    let separator = if cfg!(windows) && folder.contains('\\') {
        "\\"
    } else {
        "/"
    };
    let mut text = String::new();
    for (n, part) in out.iter().enumerate() {
        // The root after a drive is a separator itself: `C:` and `\`.
        if n > 0 && *part != Component::RootDir && !text.ends_with(['/', '\\']) {
            text.push_str(separator);
        }
        text.push_str(&part.as_os_str().to_string_lossy());
    }
    if text.is_empty() {
        ".".into()
    } else {
        text
    }
}

/// The path with `.` and `..` taken away as written, as `path.resolve`
/// does: `ancestors()` goes through each part as written, and
/// `--out=../web/ui` from an app went through the app itself.
fn lexical(path: &Path) -> PathBuf {
    use std::path::Component;
    let mut out = PathBuf::new();
    for part in path.components() {
        match part {
            Component::CurDir => {}
            Component::ParentDir => {
                out.pop();
            }
            other => out.push(other),
        }
    }
    out
}

/// The folder of the nearest `package.json` from `start` upwards that names
/// the package, by its name or under an alias, and where Node finds it from
/// there. A package in `node_modules` above that no `package.json` names is
/// not the project's.
fn named_from(start: &Path) -> Option<(PathBuf, PathBuf)> {
    for here in start.ancestors() {
        let Ok(text) = std::fs::read_to_string(here.join("package.json")) else {
            continue;
        };
        let text = text.strip_prefix('\u{feff}').unwrap_or(&text);
        let Ok(json) = lotek_core::json::parse(text) else {
            continue;
        };
        let by_name = DEPENDENCIES
            .iter()
            .filter_map(|field| json.get(field).and_then(|l| l.as_object()))
            .flatten()
            .any(|(name, _)| name == "@lo-tek/interfaces");
        let installed = if by_name {
            by_name_from(here)
        } else {
            alias_in(here)
        };
        if by_name || installed.is_some() {
            return installed.map(|at| (here.to_path_buf(), at));
        }
    }
    None
}

/// The version in a package's `package.json`.
fn version_at(at: &Path) -> Option<String> {
    let text = std::fs::read_to_string(at.join("package.json")).ok()?;
    let text = text.strip_prefix('\u{feff}').unwrap_or(&text).to_string();
    lotek_core::json::parse(&text)
        .ok()?
        .get("version")?
        .as_str()
        .map(str::to_string)
}

/// Another version of the package than the one the host has given in
/// `LOTEK_PACKAGE`, as the jar and the editors give their own, where the
/// project around `folder` names the package: the folder of the
/// `package.json` that names it, where it is installed, and the version.
/// Whole paths; `folder` is read from the working directory.
pub fn other_installed(folder: &Path) -> Option<(PathBuf, PathBuf, String)> {
    let ours = version_at(&given()?)?;
    let here = std::env::current_dir().ok()?;
    let (project, installed) = named_from(&lexical(&here.join(folder)))?;
    let theirs = version_at(&installed)?;
    (ours != theirs).then_some((project, installed, theirs))
}

/// The folder with the package, if it exists.
pub fn dir() -> Option<PathBuf> {
    if let Some(given) = given() {
        return Some(given);
    }
    installed_from(&std::env::current_dir().ok()?)
}

/// The folder with the package, or an explanation and an error code.
pub fn require() -> PathBuf {
    dir().unwrap_or_else(|| {
        fail("@lo-tek/interfaces not found. The command line reads the manifest, the colour contract, the rulebooks and the components from the package.\n\nInstall the package in the project, or set LOTEK_PACKAGE to the folder it is in.\n")
    })
}

/// The text of a file in the package, or an explanation and an error code.
pub fn read(path: &str) -> String {
    let file = require().join(path);
    match std::fs::read(&file) {
        Ok(bytes) => String::from_utf8_lossy(&bytes).into_owned(),
        Err(_) => fail(&format!(
            "File not found: {}. The package is missing the file, or is not @lo-tek/interfaces.\n",
            shown(&file.to_string_lossy())
        )),
    }
}

/// The manifest in the package.
pub fn manifest() -> String {
    read("manifest/manifest.json")
}

/// The list of rulebooks and component files in the package,
/// `manifest/files.json`. The command line reads it rather than the folders,
/// which could not be read through Node's WASI on Windows.
pub fn files() -> lotek_core::json::Json {
    lotek_core::json::parse(&read("manifest/files.json")).unwrap_or_else(|e| {
        fail(&format!(
            "manifest/files.json in the package cannot be read: {e}\n"
        ))
    })
}

/// Gives the core the colour contract in the package, before a theme is built
/// or checked.
pub fn load_contract() {
    let text = read("src/tokens/color-contract.json");
    if let Err(reason) = lotek_core::theme::contract::load(&text) {
        fail(&format!(
            "The colour contract in the package cannot be read: {reason}\n"
        ));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn as_written_takes_dots_away_and_keeps_the_rest() {
        for (given, wanted) in [
            ("src/ui", "src/ui"),
            ("./src/ui", "src/ui"),
            ("link/../x", "x"),
            ("../web/ui", "../web/ui"),
            ("a/../../b", "../b"),
            ("/a/../b", "/b"),
            ("/../b", "/b"),
            // Rust reads a `.` inside a path as no part, and every file
            // system reads it so too.
            ("a/./b", "a/./b"),
            (".", "."),
            ("a/..", "."),
            // A name with a backslash, outside Windows.
            #[cfg(unix)]
            ("x\\y/z/../w", "x\\y/w"),
            ("src\\ui", "src\\ui"),
        ] {
            assert_eq!(as_written(given), wanted, "{given}");
        }
    }

    /// The WASI hosts give `C:\x\..\..\d\ui` as `/c/x/../../d/ui`, and the
    /// module wrote onto drive D: (disproof 2026-12-31).
    #[test]
    fn under_wasi_on_windows_a_dot_dot_keeps_the_drive() {
        for (given, wanted) in [
            ("/c/x/../../d/ui", "/c/d/ui"),
            ("/c/../ui", "/c/ui"),
            ("/c/work/app/new/../ui", "/c/work/app/ui"),
            ("/xy/../d/ui", "/xy/../d/ui"),
            ("../web/ui", "../web/ui"),
        ] {
            assert_eq!(as_written_in(given, true), wanted, "{given}");
        }
        assert_eq!(as_written_in("/c/x/../../d/ui", false), "/d/ui");
    }

    #[cfg(windows)]
    #[test]
    fn as_written_on_windows_names_a_drive_once() {
        for (given, wanted) in [
            (r"C:\a\..\b", r"C:\b"),
            (r"C:\a\nothere\..\ui", r"C:\a\ui"),
            (r"\\server\share\a\..\b", r"\\server\share\b"),
            (r"C:x\..\y", r"C:x\..\y"),
            (r"C:..\ui", r"C:..\ui"),
            (r"\\?\C:\a\..\b", r"\\?\C:\a\..\b"),
        ] {
            assert_eq!(as_written(given), wanted, "{given}");
        }
    }

    #[test]
    fn finds_the_nearest_installed_package_and_nothing_without_one() {
        let root = std::env::temp_dir().join(format!("lotek-package-test-{}", std::process::id()));
        let deep = root.join("apps/web/src");
        std::fs::create_dir_all(&deep).unwrap();
        assert_eq!(installed_from(&deep), None, "no package gives nothing");

        let package = root.join("apps/web").join(INSTALLED);
        std::fs::create_dir_all(&package).unwrap();
        std::fs::create_dir_all(root.join(INSTALLED)).unwrap();
        assert_eq!(installed_from(&deep), Some(package), "the nearest wins");
        std::fs::remove_dir_all(&root).unwrap();
    }

    /// Yarn Plug'n'Play installs without `node_modules`, and the project still
    /// imports the package by name. `lotek takeover` told such a project that
    /// the copy needed a build step, and not which imports to remove.
    #[test]
    fn a_project_that_depends_on_the_package_uses_it_without_node_modules() {
        let root = std::env::temp_dir().join(format!("lotek-uses-test-{}", std::process::id()));
        let deep = root.join("src/pages");
        std::fs::create_dir_all(&deep).unwrap();
        let write = |json: &str| std::fs::write(root.join("package.json"), json).unwrap();

        assert!(!(how_used_from(&deep) == Uses::ByName), "nothing at all");
        for listed in ["dependencies", "devDependencies"] {
            write(&format!(
                r#"{{"name": "app", "{listed}": {{"@lo-tek/interfaces": "1.0.0"}}}}"#
            ));
            std::fs::write(root.join(".pnp.cjs"), "").unwrap();
            assert!((how_used_from(&deep) == Uses::ByName), "{listed}");
        }
        // The name elsewhere in the file is not a dependency.
        write(
            r#"{"name": "app", "scripts": {"ui": "npx @lo-tek/interfaces check"}, "dependencies": {"vite": "7"}}"#,
        );
        assert!(!(how_used_from(&deep) == Uses::ByName), "only in a script");
        write(r#"{"name": "@lo-tek/interfaces"}"#);
        assert!(
            !(how_used_from(&deep) == Uses::ByName),
            "the package itself"
        );
        write("not json");
        assert!(
            !(how_used_from(&deep) == Uses::ByName),
            "a file that cannot be read"
        );
        std::fs::remove_dir_all(&root).unwrap();
    }

    /// `"ui": "npm:@lo-tek/interfaces@1"` installs the package in
    /// `node_modules/ui`. `npx lotek` runs it from there, and the executable
    /// said it was not found.
    #[test]
    fn finds_a_package_installed_under_an_alias() {
        let root = std::env::temp_dir().join(format!("lotek-alias-dir-{}", std::process::id()));
        let deep = root.join("src/pages");
        std::fs::create_dir_all(&deep).unwrap();
        std::fs::write(
            root.join("package.json"),
            r#"{"dependencies": {"ui": "npm:@lo-tek/interfaces@1", "vite": "7"}}"#,
        )
        .unwrap();
        assert_eq!(installed_from(&deep), None, "not installed yet");
        let install = |name: &str, package: &str| {
            let folder = root.join("node_modules").join(name);
            std::fs::create_dir_all(&folder).unwrap();
            std::fs::write(
                folder.join("package.json"),
                format!(r#"{{"name": "{package}", "version": "1.0.0"}}"#),
            )
            .unwrap();
            folder
        };
        install("vite", "vite");
        assert_eq!(installed_from(&deep), None, "another package");
        let ui = install("ui", "@lo-tek/interfaces");
        assert_eq!(installed_from(&deep), Some(ui.clone()));
        // The project still imports it as ui.
        assert!(matches!(how_used_from(&deep), Uses::Alias { .. }));
        // The name wins, as Node finds it.
        let by_name = root.join(INSTALLED);
        std::fs::create_dir_all(&by_name).unwrap();
        assert_eq!(installed_from(&deep), Some(by_name));
        std::fs::remove_dir_all(&root).unwrap();
    }

    /// The package by name in any folder above wins over an alias, as
    /// `how_used_from` says, so a copy and the imports it is built on come
    /// from one package (disproof 2026-12-30). An alias npm hoists to the
    /// root's `node_modules` is found from the app that declares it, as
    /// Node finds it, and also when it is installed after the first ask:
    /// the language server asks for hours.
    #[test]
    fn the_name_wins_and_a_hoisted_alias_is_found_when_it_comes() {
        let root = std::env::temp_dir().join(format!("lotek-alias-near-{}", std::process::id()));
        let app = root.join("apps/web");
        std::fs::create_dir_all(app.join("node_modules/ui")).unwrap();
        std::fs::create_dir_all(root.join(INSTALLED)).unwrap();
        std::fs::write(
            app.join("package.json"),
            r#"{"dependencies": {"ui": "npm:@lo-tek/interfaces@9"}}"#,
        )
        .unwrap();
        std::fs::write(
            app.join("node_modules/ui/package.json"),
            r#"{"name": "@lo-tek/interfaces"}"#,
        )
        .unwrap();
        assert_eq!(installed_from(&app), Some(root.join(INSTALLED)));
        assert_eq!(how_used_from(&app), Uses::ByName);
        // Hoisted: the app declares it, the root gets it later.
        std::fs::remove_dir_all(app.join("node_modules")).unwrap();
        std::fs::remove_dir_all(root.join("node_modules")).unwrap();
        assert_eq!(alias_in(&app), None, "not installed yet");
        std::fs::create_dir_all(root.join("node_modules/ui")).unwrap();
        std::fs::write(
            root.join("node_modules/ui/package.json"),
            r#"{"name": "@lo-tek/interfaces"}"#,
        )
        .unwrap();
        assert_eq!(alias_in(&app), Some(root.join("node_modules/ui")));
        assert_eq!(installed_from(&app), Some(root.join("node_modules/ui")));
        std::fs::remove_dir_all(&root).unwrap();
    }

    /// A folder names the alias its package.json gives, installed beside it.
    #[test]
    fn a_folder_names_the_alias_its_node_modules_has() {
        let root = std::env::temp_dir().join(format!("lotek-alias-in-{}", std::process::id()));
        std::fs::create_dir_all(root.join("node_modules/ui")).unwrap();
        let write = |json: &str| std::fs::write(root.join("package.json"), json).unwrap();
        std::fs::write(
            root.join("node_modules/ui/package.json"),
            r#"{"name": "@lo-tek/interfaces"}"#,
        )
        .unwrap();
        let ui = Some(root.join("node_modules/ui"));
        write(r#"{"dependencies": {"ui": "npm:@lo-tek/interfaces@1"}}"#);
        assert_eq!(alias_in(&root), ui);
        write(r#"{"dependencies": {"ui": "file:../lo-tek.tgz"}}"#);
        assert_eq!(alias_in(&root), ui);
        write(r#"{"dependencies": {"ui": "workspace:@lo-tek/interfaces@*"}}"#);
        assert_eq!(alias_in(&root), ui);
        // A workspace given by its path is read, and not another by its
        // version, as the 200 `workspace:*` of a monorepo.
        write(r#"{"dependencies": {"ui": "workspace:../interfaces"}}"#);
        assert_eq!(alias_in(&root), ui);
        write(r#"{"dependencies": {"ui": "workspace:*"}}"#);
        assert_eq!(alias_in(&root), None);
        // By its own name too: then that is the one.
        write(r#"{"dependencies": {"ui": "npm:@lo-tek/interfaces@1", "@lo-tek/interfaces": "1"}}"#);
        assert_eq!(alias_in(&root), None);
        // A range from the registry is another package.
        write(r#"{"dependencies": {"ui": "^1.0.0"}}"#);
        assert_eq!(alias_in(&root), None);
        // An alias that is not installed beside it.
        std::fs::remove_dir_all(root.join("node_modules")).unwrap();
        write(r#"{"dependencies": {"ui": "npm:@lo-tek/interfaces@1"}}"#);
        assert_eq!(alias_in(&root), None);
        std::fs::remove_dir_all(&root).unwrap();
    }

    /// A package installed under another name from a tarball, a folder or
    /// Git has no `npm:` in its version. The project imports it by that name
    /// all the same, and `lotek takeover` gave it the text for a project
    /// without npm, and took the copy's imports out.
    #[test]
    fn a_package_installed_under_another_name_without_npm_in_the_version_is_an_alias() {
        let root = std::env::temp_dir().join(format!("lotek-file-alias-{}", std::process::id()));
        let deep = root.join("src/ui");
        std::fs::create_dir_all(&deep).unwrap();
        let file = root.join("package.json");
        std::fs::write(
            &file,
            r#"{"dependencies": {"ui": "file:../pkg/lo-tek-interfaces-1.0.0.tgz", "vite": "7"}}"#,
        )
        .unwrap();
        assert_eq!(how_used_from(&deep), Uses::No, "not installed yet");
        for (name, package) in [("ui", "@lo-tek/interfaces"), ("vite", "vite")] {
            let folder = root.join("node_modules").join(name);
            std::fs::create_dir_all(&folder).unwrap();
            std::fs::write(
                folder.join("package.json"),
                format!(r#"{{"name": "{package}", "version": "1.0.0"}}"#),
            )
            .unwrap();
        }
        assert_eq!(
            how_used_from(&deep),
            Uses::Alias {
                name: "ui".into(),
                file: file.clone()
            }
        );
        std::fs::remove_dir_all(&root).unwrap();
    }

    /// A `package.json` that is not JSON, or that has the package under
    /// another name, gave the text for a project without it, and did not
    /// say why.
    #[test]
    fn says_why_when_a_package_json_cannot_be_read_or_names_the_package_otherwise() {
        let root = std::env::temp_dir().join(format!("lotek-how-test-{}", std::process::id()));
        let deep = root.join("src/pages");
        std::fs::create_dir_all(&deep).unwrap();
        let file = root.join("package.json");
        let write = |json: &str| std::fs::write(&file, json).unwrap();

        assert_eq!(how_used_from(&deep), Uses::No, "nothing at all");
        write(r#"{"dependencies": {"@lo-tek/interfaces": "1.0.0"}}"#);
        assert_eq!(how_used_from(&deep), Uses::ByName, "by name");
        write("{\"dependencies\": {\"@lo-tek/interfaces\": \"1.0.0\",}}");
        assert_eq!(
            how_used_from(&deep),
            Uses::Unreadable(file.clone()),
            "a comma too many"
        );
        for alias in ["npm:@lo-tek/interfaces@1", "npm:@lo-tek/interfaces"] {
            write(&format!(r#"{{"dependencies": {{"ui": "{alias}"}}}}"#));
            assert_eq!(
                how_used_from(&deep),
                Uses::Alias {
                    name: "ui".into(),
                    file: file.clone()
                },
                "{alias}"
            );
        }
        write(r#"{"dependencies": {"ui": "npm:@lo-tek/interfaces-extra@1"}}"#);
        assert_eq!(how_used_from(&deep), Uses::No, "another package");
        // Both names: the project imports it by its own name too.
        write(
            r#"{"dependencies": {"ui": "npm:@lo-tek/interfaces@1"}, "devDependencies": {"@lo-tek/interfaces": "1"}}"#,
        );
        assert_eq!(how_used_from(&deep), Uses::ByName, "an alias and the name");
        // A byte order mark, which Windows editors write, and Node and npm read.
        write("\u{feff}{\"dependencies\": {\"@lo-tek/interfaces\": \"1\"}}");
        assert_eq!(how_used_from(&deep), Uses::ByName, "a byte order mark");
        // The folder the copy goes to answers, also one that does not exist
        // yet, and not the working directory.
        assert_eq!(
            used_at(&root.join("src/ui/suggestion")),
            Uses::ByName,
            "the folder"
        );
        std::fs::remove_dir_all(&root).unwrap();
    }
}
