//! `lotek takeover <component>`: copies the source of one component into the
//! project, when customising through CSS is not enough.
//!
//! The layer and the `--lt-*` variables cover the appearance, and since no
//! component has shadow DOM, your CSS reaches everywhere. What they do not
//! cover is "I want this component to behave differently". The alternative is
//! then either to live with it or to write the component again from scratch,
//! and this command is the way in between: a component is a style sheet and a
//! file of between one and three hundred lines, without dependencies.
//!
//! Three things are done to the copy:
//!
//! - The references out of the folder are rewritten. `../input/input.css`
//!   does not exist where the copy ends up, and becomes
//!   `@lo-tek/interfaces/input.css`, which still works and shows what the copy
//!   takes from the package.
//! - The copy gets a new name: `lt-button` becomes `app-button` in classes,
//!   tags, `define` and selectors. What you take over is yours, and it can
//!   sit next to the original without the order deciding which one wins.
//!   The `--lt-*` variables are kept, so the theme works as before.
//! - A fragment of the manifest is written next to it, with the new names, so
//!   `lotek check --manifest=…` checks the markup for the copy too.
//!
//! A copy also gets its own `lotek-shared.ts`, and `lotek-host-element.ts`
//! and `lotek-default-texts.ts` when it uses them, once per folder in
//! `--out`, since the package does not export them (see [`SUPPORT`]).
//!
//! What the copy is called is the core's (`lotek_core::takeover`), since the
//! check must recognise the same names. The files, the references and the
//! plan are here.
//!
//! The source is read from the package the project has installed (see
//! `package.rs`), so the copy is of the version the project uses.

use crate::output::{error, fail, shown};
use crate::package::Uses;
use crate::{unknown_flags, value_flags, without_value, Arguments, Flag};
use lotek_core::json::{parse, Json};
use lotek_core::takeover::{fragment, own_names, rename, renamed};

pub struct Component {
    pub category: String,
    pub name: String,
    folder: std::path::PathBuf,
    names: Vec<String>,
}

impl Component {
    /// The file name and the content, without the tests, sorted by name. Read
    /// only once the component is chosen.
    pub fn files(&self) -> Vec<(String, String)> {
        self.names
            .iter()
            .map(|file| (file.clone(), self.folder.join(file)))
            .map(|(file, path)| {
                let text = std::fs::read_to_string(&path).unwrap_or_else(|e| {
                    fail(&format!(
                        "Could not read {}: {e}\n",
                        shown(&path.to_string_lossy())
                    ))
                });
                (file, text)
            })
            .collect()
    }
}

/// The components in the package, sorted by name.
pub fn components() -> Vec<Component> {
    let root = crate::package::require().join("src/components");
    let text = |c: &Json, key: &str| {
        c.get(key)
            .and_then(Json::as_str)
            .unwrap_or_default()
            .to_string()
    };
    let mut out: Vec<Component> = crate::package::files()
        .get("components")
        .and_then(Json::as_array)
        .unwrap_or_default()
        .iter()
        .map(|c| Component {
            category: text(c, "category"),
            name: text(c, "name"),
            folder: root.join(text(c, "category")).join(text(c, "name")),
            names: c
                .get("files")
                .and_then(Json::as_array)
                .unwrap_or_default()
                .iter()
                .filter_map(|f| f.as_str().map(str::to_string))
                .collect(),
        })
        .collect();
    out.sort_by(|a, b| a.name.cmp(&b.name));
    out
}

/// The file with the fragment of the manifest, in the copy's folder.
pub const FRAGMENT: &str = "lotek-manifest.json";

/// What the components are built on, in the package: the web components'
/// base class, what the builder functions share, and the texts the web
/// components write into the page. None is an entry point: a copy gets its
/// own of each it uses, once per folder in `--out`, next to the copies, and
/// imports it from there as `../lotek-<file>.js`. So the copy does not
/// depend on the package's internals, and an upgrade of the package does not
/// change what it is built on. The prefix keeps them apart from the
/// project's own files: `--out=src/ui` is a folder a project uses for other
/// things, and may well have a `shared.ts`.
pub const SUPPORT: [&str; 3] = [
    "src/components/host-element.ts",
    "src/components/css/shared.ts",
    "src/components/default-texts.ts",
];

/// The name of the copy's own support file, in the folder in `--out`:
/// "src/components/host-element.ts" is "lotek-host-element.ts".
fn support_name(path: &str) -> String {
    format!("lotek-{}", path.rsplit('/').next().unwrap_or(path))
}

/// How a copy imports a support file, from its own folder one level down.
fn support_import(path: &str) -> String {
    format!("../{}", support_name(path).replace(".ts", ".js"))
}

/// The types of the events, which `host-element.ts` re-exports. They are the
/// package's, and its main entry exports them.
const EVENTS: &str = "src/components/events.ts";

/// A file in the package.
pub struct SourceFile {
    /// The path in the package, like "src/components/css/button/button.ts".
    pub path: String,
    pub content: String,
}

#[derive(Debug, PartialEq)]
pub struct Rewrite {
    pub from: String,
    pub to: String,
}

pub struct PlannedFile {
    /// The file name alone, like "button.ts".
    pub name: String,
    pub content: String,
    /// References that were rewritten, to print afterwards.
    pub rewrites: Vec<Rewrite>,
}

pub struct Plan {
    pub files: Vec<PlannedFile>,
    /// The copy's own support files, those a file of the copy imports.
    pub support: Vec<PlannedFile>,
    /// Packages the copy needs in the project. Empty today: the package has no
    /// dependencies, but a consumer should be told at once if a component one
    /// day takes something from outside.
    pub dependencies: Vec<String>,
    /// Style sheets and modules the copy still takes from the package. The
    /// output shows the rewrites instead, so only the tests read the list.
    #[cfg_attr(not(test), allow(dead_code))]
    pub kept_imports: Vec<String>,
    /// The entry points in the package that load the original.
    pub replaced_entries: Vec<String>,
}

/// The lookup from a file in the package to the entry point that points to it.
///
/// `exports` points to `dist` for JavaScript and to `src` for the components'
/// CSS. Both are led back to the source, since the source is what is copied.
pub fn entry_points(name: &str, exports: &Json) -> Vec<(String, String)> {
    let mut entries: Vec<(String, String)> = Vec::new();
    for (subpath, target) in exports.as_object().unwrap_or(&[]) {
        let file = match target {
            Json::String(s) => s.as_str(),
            other => match other.get("import").and_then(Json::as_str) {
                Some(s) if !s.is_empty() => s,
                _ => continue,
            },
        };
        let file = file.strip_prefix("./").unwrap_or(file);
        let file = match file.strip_prefix("dist/") {
            Some(rest) => format!("src/{rest}"),
            None => file.to_string(),
        };
        let source = match file.strip_suffix(".js") {
            Some(stem) => format!("{stem}.ts"),
            None => file,
        };
        let entry = format!("{name}{}", subpath.strip_prefix('.').unwrap_or(subpath));
        match entries.iter_mut().find(|(s, _)| *s == source) {
            Some(existing) => existing.1 = entry,
            None => entries.push((source, entry)),
        }
    }
    entries
}

fn lookup<'a>(entries: &'a [(String, String)], source: &str) -> Option<&'a str> {
    entries
        .iter()
        .find(|(s, _)| s == source)
        .map(|(_, e)| e.as_str())
}

/// Joins a relative path with the folder it is in.
pub fn resolve_path(from_directory: &str, relative: &str) -> String {
    let mut parts: Vec<&str> = from_directory
        .split('/')
        .filter(|p| !p.is_empty())
        .collect();
    for part in relative.split('/') {
        match part {
            "." | "" => {}
            ".." => {
                parts.pop();
            }
            other => parts.push(other),
        }
    }
    parts.join("/")
}

/// A reference in a file: `from "…"`, `import "…"` or `@import "…"`.
struct Reference {
    /// From the start of `from` or `@import` up to and including the last quote.
    start: usize,
    end: usize,
    /// Everything before the path: `from ` and the quote.
    lead: String,
    quote: char,
    specifier: String,
}

/// The paths a file imports, in order.
///
/// An import is a statement, at the start of a line. `from "` in a comment or
/// in a text is neither, and the command named pieces of text as packages the
/// copy needed.
fn references(text: &str) -> Vec<Reference> {
    let mut found = Vec::new();
    let mut at = 0;
    while at < text.len() {
        match reference_at(text, at).filter(|r| is_statement(text, r.start)) {
            Some(reference) => {
                at = reference.end;
                found.push(reference);
            }
            None => at += text[at..].chars().next().map_or(1, char::len_utf8),
        }
    }
    found
}

/// Whether the `from`, `@import` or `import` at `start` is one of a statement:
/// not in a comment, and after nothing on its line but white space, or after
/// the names of an `import` or an `export` that began a line.
fn is_statement(text: &str, start: usize) -> bool {
    let before = &text[..start];
    let in_comment = match (before.rfind("/*"), before.rfind("*/")) {
        (Some(opened), closed) => closed.is_none_or(|c| c < opened),
        (None, _) => false,
    };
    if in_comment {
        return false;
    }
    let line = &before[before.rfind('\n').map_or(0, |n| n + 1)..];
    if !text[start..].starts_with("from") {
        return line.trim().is_empty();
    }
    let keyword = ["import", "export"]
        .into_iter()
        .filter_map(|k| {
            let at = before.rfind(k)?;
            let first = before[..at].ends_with('\n') || at == 0;
            first.then_some(at + k.len())
        })
        .max();
    keyword.is_some_and(|end| {
        before[end..].chars().all(|c| {
            c.is_alphanumeric()
                || c.is_whitespace()
                || matches!(c, '{' | '}' | ',' | '*' | '_' | '$')
        })
    })
}

fn reference_at(text: &str, start: usize) -> Option<Reference> {
    let rest = &text[start..];
    let keyword = ["from", "@import", "import"]
        .into_iter()
        .find(|k| rest.starts_with(k))?;
    let after = &rest[keyword.len()..];
    let spaces: usize = after
        .chars()
        .take_while(|c| c.is_whitespace() || *c == '\u{feff}')
        .map(char::len_utf8)
        .sum();
    if spaces == 0 {
        return None;
    }
    let quoted = &after[spaces..];
    let quote = quoted.chars().next().filter(|c| *c == '"' || *c == '\'')?;
    let inner = &quoted[1..];
    let length = inner.find(['"', '\'']).filter(|&n| n > 0)?;
    if !inner[length..].starts_with(quote) {
        return None;
    }
    let lead_length = keyword.len() + spaces;
    Some(Reference {
        start,
        end: start + lead_length + 1 + length + 1,
        lead: rest[..lead_length].to_string(),
        quote,
        specifier: inner[..length].to_string(),
    })
}

/// Rewrites the references out of the folder in one file.
///
/// A neighbour in the same folder comes along in the copy, and must still be
/// found there.
pub fn rewrite_references(
    file: &SourceFile,
    entries: &[(String, String)],
    own_files: &[String],
) -> PlannedFile {
    let directory = &file.path[..file.path.rfind('/').unwrap_or(0)];
    let mut rewrites = Vec::new();
    let mut content = String::with_capacity(file.content.len());
    let mut copied = 0;
    for reference in references(&file.content) {
        if !reference.specifier.starts_with('.') {
            continue;
        }
        let target = resolve_path(directory, &reference.specifier);
        // A file that comes along in the copy is left alone. The comparison is
        // on the whole path: the file name alone would have left
        // `../shared.js` as it was as soon as the folder itself had a
        // `shared.ts`. The import also points to ".js", the file after the
        // build, while the source is called ".ts".
        let as_source = match target.strip_suffix(".js") {
            Some(stem) => format!("{stem}.ts"),
            None => target.clone(),
        };
        if own_files.contains(&target) || own_files.contains(&as_source) {
            continue;
        }
        // A support file is the copy's own, next to it, and not the
        // package's: none of them is an entry point.
        if SUPPORT.contains(&as_source.as_str()) {
            content.push_str(&file.content[copied..reference.start]);
            content.push_str(&reference.lead);
            content.push(reference.quote);
            content.push_str(&support_import(&as_source));
            content.push(reference.quote);
            copied = reference.end;
            continue;
        }
        let Some(entry) = lookup(entries, &target).or_else(|| lookup(entries, &as_source)) else {
            continue;
        };
        content.push_str(&file.content[copied..reference.start]);
        content.push_str(&reference.lead);
        content.push(reference.quote);
        content.push_str(entry);
        content.push(reference.quote);
        copied = reference.end;
        rewrites.push(Rewrite {
            from: reference.specifier,
            to: entry.to_string(),
        });
    }
    content.push_str(&file.content[copied..]);
    PlannedFile {
        name: file
            .path
            .rsplit('/')
            .next()
            .unwrap_or(&file.path)
            .to_string(),
        content,
        rewrites,
    }
}

/// Puts together the whole plan for one component. `support` is the
/// package's support files ([`SUPPORT`]), which the copy gets its own of
/// when it imports them.
pub fn plan_takeover(
    files: &[SourceFile],
    entries: &[(String, String)],
    support: &[SourceFile],
) -> Plan {
    let own: Vec<String> = files.iter().map(|f| f.path.clone()).collect();
    let planned: Vec<PlannedFile> = files
        .iter()
        .map(|f| rewrite_references(f, entries, &own))
        .collect();
    // The one reference out of a support file, the types of the events in
    // `host-element.ts`, goes to the main entry, which exports them.
    let mut with_events = entries.to_vec();
    if let Some(main) = lookup(entries, "src/index.ts") {
        with_events.push((EVENTS.to_string(), main.to_string()));
    }
    let support: Vec<PlannedFile> = support
        .iter()
        .filter(|s| {
            let import = support_import(&s.path);
            planned.iter().any(|file| {
                references(&file.content)
                    .iter()
                    .any(|r| r.specifier == import)
            })
        })
        .map(|s| {
            let mut file = rewrite_references(s, &with_events, std::slice::from_ref(&s.path));
            file.name = support_name(&s.path);
            file
        })
        .collect();

    let mut dependencies: Vec<String> = Vec::new();
    let mut kept: Vec<String> = Vec::new();
    for file in &planned {
        for reference in references(&file.content) {
            let specifier = reference.specifier;
            if specifier.starts_with('.') {
                continue;
            }
            if specifier.starts_with("@lo-tek/") {
                kept.push(specifier);
                continue;
            }
            let parts: Vec<&str> = specifier.split('/').collect();
            dependencies.push(if specifier.starts_with('@') {
                parts[..parts.len().min(2)].join("/")
            } else {
                parts[0].to_string()
            });
        }
    }
    let mut replaced: Vec<String> = files
        .iter()
        .filter_map(|f| lookup(entries, &f.path).map(str::to_string))
        .collect();
    for list in [&mut dependencies, &mut kept, &mut replaced] {
        list.sort();
        list.dedup();
    }
    Plan {
        files: planned,
        support,
        dependencies,
        kept_imports: kept,
        replaced_entries: replaced,
    }
}

/// What becomes of a support file of the copy, such as `host-element.ts`, in
/// the folder in `--out`.
#[derive(Debug, PartialEq)]
pub enum SupportWrite {
    /// Written, since there was none.
    Write,
    /// The one there is the same, and is left.
    Same,
    /// The one there differs, changed or from another version, and is left
    /// as it is without `--overwrite`: the copies there are built on it.
    Kept,
    /// The one there differed, and `--overwrite` replaced it. Every copy in
    /// the folder is built on it, so the run says so, and keeps the old text
    /// next to it.
    Replaced,
}

/// Whether two texts are the same apart from the line endings: a copy
/// committed with Git's `core.autocrlf` comes back with CRLF on Windows.
fn same_text(a: &str, b: &str) -> bool {
    a.replace("\r\n", "\n") == b.replace("\r\n", "\n")
}

pub fn support_write(existing: Option<&str>, planned: &str, overwrite: bool) -> SupportWrite {
    match existing {
        None => SupportWrite::Write,
        Some(text) if same_text(text, planned) => SupportWrite::Same,
        Some(_) if overwrite => SupportWrite::Replaced,
        Some(_) => SupportWrite::Kept,
    }
}

/// Where a replaced support file is kept, as `lotek-shared.ts.old`: not a
/// `.ts` file, so no build picks it up.
fn kept_name(name: &str) -> String {
    format!("{name}.old")
}

/// The `@import`s of the package by name in a stylesheet:
/// `@import "@lo-tek/interfaces/input.css"`.
fn package_imports(content: &str, package_name: &str) -> Vec<Reference> {
    let prefix = format!("{package_name}/");
    references(content)
        .into_iter()
        .filter(|r| r.lead.starts_with("@import") && r.specifier.starts_with(&prefix))
        .collect()
}

/// The package's stylesheets a copy's stylesheets import, as "input.css".
fn imported_stylesheets(plan: &Plan, package_name: &str) -> Vec<String> {
    let mut names: Vec<String> = plan
        .files
        .iter()
        .filter(|f| f.name.ends_with(".css"))
        .flat_map(|f| package_imports(&f.content, package_name))
        .map(|r| r.specifier[package_name.len() + 1..].to_string())
        .collect();
    names.dedup();
    names
}

/// A copy's stylesheet for a project that does not use npm.
///
/// A browser reads `@import "@lo-tek/interfaces/input.css"` as a path next to
/// the stylesheet, and only a build step resolves the name. Such a project
/// links `lotek.css` from the jar or a CDN, and that file is every stylesheet
/// in `exports`, so it has everything the copy imported. The imports become
/// one comment that says so, and the copy loads nothing that is not there.
pub fn for_the_page(content: &str, package_name: &str) -> String {
    let imports = package_imports(content, package_name);
    if imports.is_empty() {
        return content.to_string();
    }
    let names: Vec<String> = imports
        .iter()
        .map(|r| r.specifier[package_name.len() + 1..].to_string())
        .collect();
    let mut out = String::with_capacity(content.len());
    let mut copied = 0;
    for (k, import) in imports.iter().enumerate() {
        out.push_str(&content[copied..import.start]);
        if k == 0 {
            out.push_str(&format!(
                "/* Builds on {} from {package_name}, which lotek.css has: link it on the page. */\n",
                listed(&names)
            ));
        }
        // The rest of the line: the `;` and the line ending.
        let rest = &content[import.end..];
        copied = import.end + rest.find('\n').map_or(rest.len(), |n| n + 1);
    }
    out.push_str(&content[copied..]);
    out
}

/// A path as the working directory reaches it: `package.json`, or
/// `../package.json` for one in a folder above. The command line names the
/// folders the way it was given them.
///
/// It is a path of the platform, as the other paths the command prints: on
/// Windows the executable prints `..\package.json`, and the WASI module the
/// same through [`shown`]. Joined with `/`, the executable had printed
/// `../package.json` there, and the two answered differently.
fn from_here(file: &std::path::Path, here: &std::path::Path) -> std::path::PathBuf {
    use std::path::Component;
    let parts = |path: &std::path::Path| {
        let mut out: Vec<std::ffi::OsString> = Vec::new();
        for part in path.components() {
            match part {
                Component::ParentDir => {
                    out.pop();
                }
                Component::Normal(name) => out.push(name.to_os_string()),
                _ => {}
            }
        }
        out
    };
    let (file, here) = (parts(file), parts(here));
    let common = file.iter().zip(&here).take_while(|(a, b)| a == b).count();
    let mut shown = std::path::PathBuf::new();
    for _ in common..here.len() {
        shown.push("..");
    }
    for part in &file[common..] {
        shown.push(part);
    }
    shown
}

/// [`from_here`] from the working directory.
fn shown_from_here(file: &std::path::Path) -> String {
    let path = std::env::current_dir().map_or_else(
        |_| file.display().to_string(),
        |here| from_here(file, &here).display().to_string(),
    );
    shown(&path)
}

/// What the copy has, from its fragment: "the element <app-error-summary>
/// and the classes app-error-summary and app-error-summary__title". An
/// element and a class can have the same name, and the parts are named too.
fn what_the_copy_has(fragment: &Json) -> String {
    let names = |key: &str| -> Vec<String> {
        let mut out: Vec<String> = Vec::new();
        for (name, _) in fragment.get(key).and_then(Json::as_object).unwrap_or(&[]) {
            if !out.contains(name) {
                out.push(name.clone());
            }
        }
        out
    };
    let elements: Vec<String> = names("elements").iter().map(|e| format!("<{e}>")).collect();
    let classes = names("classes");
    let kind = |list: &[String], one: &str, more: &str| match list.len() {
        0 => None,
        1 => Some(format!("the {one} {}", listed(list))),
        _ => Some(format!("the {more} {}", listed(list))),
    };
    [
        kind(&elements, "element", "elements"),
        kind(&classes, "class", "classes"),
    ]
    .into_iter()
    .flatten()
    .collect::<Vec<_>>()
    .join(" and ")
}

/// The names of LO-TEK's that the copy keeps inside, which the owner chose
/// to keep: the file of its web component, its variables, the events it
/// sends and what the ids it generates begin with. "the file lt-dialog.ts,
/// the event dialog-toggle and the ids it generates (lt-dialog-title)".
fn kept_inside(plan: &Plan, fragment: &Json, names: &[String]) -> String {
    let mut parts: Vec<String> = Vec::new();
    let files: Vec<String> = plan
        .files
        .iter()
        .filter(|f| f.name.starts_with("lt-"))
        .map(|f| f.name.clone())
        .collect();
    let some = |list: &[String], one: &str, more: &str| match list.len() {
        0 => None,
        1 => Some(format!("the {one} {}", listed(list))),
        _ => Some(format!("the {more} {}", listed(list))),
    };
    parts.extend(some(&files, "file", "files"));
    let variables: Vec<String> = names
        .iter()
        .map(|name| format!("--{name}-"))
        .filter(|start| {
            plan.files
                .iter()
                .any(|f| f.content.contains(start.as_str()))
        })
        .map(|start| format!("{start}*"))
        .collect();
    parts.extend(some(&variables, "variables", "variables"));
    let elements = fragment
        .get("elements")
        .and_then(Json::as_object)
        .unwrap_or(&[]);
    let mut events: Vec<String> = Vec::new();
    let mut ids: Vec<String> = Vec::new();
    for (_, element) in elements {
        for (event, _) in element
            .get("events")
            .and_then(Json::as_object)
            .unwrap_or(&[])
        {
            events.push(event.clone());
        }
        for id in element
            .get("generatedIds")
            .and_then(Json::as_array)
            .unwrap_or_default()
        {
            ids.extend(id.as_str().map(str::to_string));
        }
    }
    parts.extend(some(&events, "event", "events"));
    if !ids.is_empty() {
        parts.push(format!("the ids it generates ({})", listed(&ids)));
    }
    listed(&parts)
}

/// "a", "a and b", "a, b and c".
fn listed(items: &[String]) -> String {
    match items {
        [] => String::new(),
        [one] => one.clone(),
        [rest @ .., last] => format!("{} and {last}", rest.join(", ")),
    }
}

/// What the output needs to know of the project the copy goes to.
pub struct Project {
    pub uses: Uses,
    /// A Gradle or Maven build above the copy: an app on the JVM, which
    /// serves the package from the WebJar, at `LotekWebJar.ROOT`.
    pub server: bool,
    /// Which of the imports that load the original the project's sources
    /// have, as they are written there. `None` when its folders could not be
    /// read, and then every one is named.
    pub imports: Option<Vec<String>>,
}

/// What the output needs to know of the package.
pub struct Package<'a> {
    pub name: &'a str,
    pub version: &'a str,
    /// The file each entry point leads to, as in `exports`:
    /// ("@lo-tek/interfaces/label", "dist/components/css/label/label.js").
    pub files: Vec<(String, String)>,
}

/// The file each entry point leads to, for a browser: the `import` of
/// `exports`, or the path itself for a stylesheet.
pub fn entry_files(name: &str, exports: &Json) -> Vec<(String, String)> {
    exports
        .as_object()
        .unwrap_or(&[])
        .iter()
        .filter_map(|(subpath, target)| {
            let file = match target {
                Json::String(s) => s.as_str(),
                other => other.get("import").and_then(Json::as_str)?,
            };
            Some((
                format!("{name}{}", subpath.strip_prefix('.').unwrap_or(subpath)),
                file.strip_prefix("./").unwrap_or(file).to_string(),
            ))
        })
        .collect()
}

/// Whether the statement a reference at `start` is in imports or exports
/// types only, `import type { A } from "…"`, which a compiler takes out.
fn type_only(text: &str, start: usize) -> bool {
    // `import "…"` imports for what it does, and is at its own start.
    if text[start..].starts_with("import") {
        return false;
    }
    let before = &text[..start];
    let statement = ["\nimport", "\nexport"]
        .into_iter()
        .filter_map(|k| before.rfind(k).map(|at| at + 1))
        .chain(
            ["import", "export"]
                .into_iter()
                .filter_map(|k| before.starts_with(k).then_some(0)),
        )
        .max()
        .unwrap_or(0);
    // `import type from "…"` imports a default value called `type`.
    let words: Vec<&str> = before[statement..].split_whitespace().take(3).collect();
    words.get(1) == Some(&"type") && words.get(2).is_some()
}

/// What the copy's scripts and its support files import from the package
/// by name. With `types` false, only what the browser loads: not types,
/// which a compiler takes out. With it true, also the types, which `tsc`
/// resolves by the same name.
fn scripts_import(plan: &Plan, package_name: &str, types: bool) -> Vec<String> {
    let found: Vec<String> = plan
        .files
        .iter()
        .chain(&plan.support)
        .filter(|f| f.name.ends_with(".ts"))
        .flat_map(|f| {
            references(&f.content)
                .into_iter()
                .filter(|r| {
                    (r.specifier == package_name
                        || r.specifier.starts_with(&format!("{package_name}/")))
                        && (types || !type_only(&f.content, r.start))
                })
                .map(|r| r.specifier)
                .collect::<Vec<_>>()
        })
        .collect();
    let mut unique: Vec<String> = Vec::new();
    for specifier in found {
        if !unique.contains(&specifier) {
            unique.push(specifier);
        }
    }
    unique
}

/// The files of a build on the JVM, which has the package from the WebJar.
const SERVER_BUILDS: [&str; 5] = [
    "build.gradle.kts",
    "build.gradle",
    "settings.gradle.kts",
    "settings.gradle",
    "pom.xml",
];

/// Whether `folder`, relative to the working directory, is in a Gradle or
/// Maven project.
fn server_at(folder: &std::path::Path) -> bool {
    std::env::current_dir().is_ok_and(|here| {
        here.join(folder)
            .ancestors()
            .any(|at| SERVER_BUILDS.iter().any(|file| at.join(file).is_file()))
    })
}

/// The extensions of the files an import of the package can be in.
const SOURCES: [&str; 17] = [
    "js", "jsx", "mjs", "cjs", "ts", "tsx", "mts", "cts", "vue", "svelte", "astro", "css", "scss",
    "sass", "less", "html", "mdx",
];

/// More files than a project's sources, which are then not read through.
const MOST_FILES: usize = 20_000;

/// Which of `specifiers` the sources of the project around `folder` import,
/// as `"@lo-tek/interfaces/search"` or `'…'`. The project is the nearest
/// folder above with a `package.json`, and `node_modules` and the folders
/// that begin with a dot are left out.
///
/// `None` when the sources could not be read, and the output then names
/// every import as before: a folder too large for the sources of one
/// project, one that lists without the `package.json` that is in it, or
/// one with a link to a folder.
///
/// On Windows the sources are not read at all. Node's WASI listed no folder
/// there (`manifest/files.json` is the package's list for that reason), and
/// the executable, the WASI module and the jar must answer alike: one of them
/// naming fewer imports would be a difference `check-cli.ts` stops on.
fn imported_at(folder: &std::path::Path, specifiers: &[String]) -> Option<Vec<String>> {
    if cfg!(windows) || std::env::var("LOTEK_WINDOWS").as_deref() == Ok("1") {
        return None;
    }
    let here = std::env::current_dir().ok()?.join(folder);
    let root = here
        .ancestors()
        .find(|at| at.join("package.json").is_file())?
        .to_path_buf();
    let mut found: Vec<String> = Vec::new();
    let mut folders = vec![root.clone()];
    let mut read = 0;
    while let Some(at) = folders.pop() {
        let entries: Vec<std::fs::DirEntry> = std::fs::read_dir(&at).ok()?.flatten().collect();
        // A listing without the package.json that is there is not a listing.
        if at == root && !entries.iter().any(|e| e.file_name() == "package.json") {
            return None;
        }
        for entry in entries {
            let name = entry.file_name();
            let name = name.to_string_lossy();
            let path = entry.path();
            // A link to a folder gives `None`: two links back to the folder
            // they are in were read without end. The jar's WASI (Chicory
            // 1.7.5) lists a link to a folder as a folder, ends in `None`
            // only where the link leads back into itself, and otherwise
            // reads through it, so there the jar can name fewer imports.
            let Ok(kind) = entry.file_type() else {
                continue;
            };
            let linked = kind.is_symlink() && path.is_dir();
            if kind.is_dir() || linked {
                // A folder left out by its name, a link too: the jar's WASI
                // lists a linked `node_modules` as a folder.
                if name == "node_modules" || name.starts_with('.') {
                    continue;
                }
                if linked {
                    return None;
                }
                folders.push(path);
                continue;
            }
            let source = path
                .extension()
                .is_some_and(|e| SOURCES.contains(&e.to_string_lossy().as_ref()));
            if !source {
                continue;
            }
            read += 1;
            if read > MOST_FILES {
                return None;
            }
            let Ok(text) = std::fs::read_to_string(&path) else {
                continue;
            };
            for specifier in specifiers {
                let quoted = ['"', '\'']
                    .iter()
                    .any(|q| text.contains(&format!("{q}{specifier}{q}")));
                if quoted && !found.contains(specifier) {
                    found.push(specifier.clone());
                }
            }
        }
    }
    Some(found)
}

/// What the output says about putting the copy to use, after the files.
///
/// In a project with the package in `node_modules`, the entry points that
/// load the original can go, those the project has. Without it, as in a
/// Kotlin app running the JVM command line or a Go app running npx, there
/// are no such imports: the original comes from `defineLt()`. There the
/// copy's scripts are TypeScript the project has nothing to build, and
/// import the package by a name only a build step resolves. The output says
/// how to compile them, and gives the import map that loads those imports
/// from the package's `dist/`, from the WebJar or from jsDelivr. Only
/// `lt-*.ts` is a web component.
fn using_the_copy(plan: &Plan, project: &Project, package: &Package, folder: &str) -> Vec<String> {
    let package_name = package.name;
    let mut lines = Vec::new();
    let web_component = plan
        .files
        .iter()
        .any(|f| f.name.starts_with("lt-") && f.name.ends_with(".ts"));
    let scripts = plan.files.iter().any(|f| f.name.ends_with(".ts"));
    let imports = scripts_import(plan, package_name, false);
    // A stylesheet imports the package by name too, as `search.css` imports
    // `input.css`. Under an alias an import of types counts as well, since
    // `tsc` stops on it, as `lotek-host-element.ts` exports `LtEventMap`.
    let stylesheets = imported_stylesheets(plan, package_name);
    let by_name = !scripts_import(plan, package_name, true).is_empty() || !stylesheets.is_empty();
    let original = |lines: &mut Vec<String>, under: &str| {
        let shown: Vec<String> = plan
            .replaced_entries
            .iter()
            .map(|e| format!("{under}{}", e.strip_prefix(package_name).unwrap_or(e)))
            .filter(|e| project.imports.as_ref().is_none_or(|had| had.contains(e)))
            .collect();
        if !shown.is_empty() {
            lines.push(String::new());
            lines.push(
                "These imports load the original, and can be removed when nothing uses it:".into(),
            );
            lines.extend(shown.iter().map(|e| format!("  {e}")));
        }
    };
    // Where a page without npm has lotek.css from: the WebJar on a server
    // on the JVM.
    let lotek_css = if project.server {
        "lotek.css, LotekWebJar.CSS,"
    } else {
        "lotek.css"
    };
    match &project.uses {
        Uses::ByName => {
            original(&mut lines, package_name);
            return lines;
        }
        // The copy imports the package by its own name, which an alias
        // does not install, and its build stopped on those imports.
        Uses::Alias { name, file } => {
            original(&mut lines, name);
            if by_name {
                lines.push(String::new());
                lines.push(format!(
                    "{} has {package_name} under the name {name}, and the copy imports it as {package_name}.",
                    shown_from_here(file)
                ));
                lines.push(format!(
                    "Change those imports to {name}, or add the package under its own name."
                ));
            }
            return lines;
        }
        Uses::Unreadable(file) => {
            lines.push(String::new());
            lines.push(format!(
                "{} could not be read as JSON, so it is not clear whether the project uses {package_name}.",
                shown_from_here(file)
            ));
            if !stylesheets.is_empty() {
                lines.push(format!(
                    "Without npm, take the stylesheet's imports of {package_name} out: a browser cannot load a package by its name, and lotek.css has {}.",
                    listed(&stylesheets)
                ));
            }
        }
        Uses::No => {
            // The copy's own stylesheet is linked as well: lotek.css has
            // only the original. The folder is where the file is, and not
            // an address: a server serves it from where it chooses.
            let own: Vec<String> = plan
                .files
                .iter()
                .filter(|f| f.name.ends_with(".css"))
                .map(|f| f.name.clone())
                .collect();
            if stylesheets.is_empty() && !own.is_empty() {
                lines.push(String::new());
                lines.push(format!(
                    "Link {lotek_css} and the copy's {}, in {folder}/, from where the server serves them.",
                    listed(&own)
                ));
            } else if !stylesheets.is_empty() {
                lines.push(String::new());
                lines.push(format!(
                    "The stylesheet builds on {}, which lotek.css has. It does not import {}, since a browser cannot load {package_name} by its name. Link {lotek_css} and the copy's {}, in {folder}/, from where the server serves them.",
                    listed(&stylesheets),
                    if stylesheets.len() == 1 { "it" } else { "them" },
                    listed(&own)
                ));
            }
        }
    }
    if scripts {
        lines.push(String::new());
        // A builder function is for code that writes the markup: a
        // template writes the markup itself.
        let support = if plan.support.is_empty() {
            ""
        } else {
            " and the lotek-*.ts in the folder above it"
        };
        lines.push(if web_component {
            format!(
                "The web component in the copy is TypeScript, which a browser does not run. Compile the copy's .ts files{support} to JavaScript, with esbuild for example, which needs no types."
            )
        } else {
            format!(
                "The builder function in the copy is TypeScript, which a browser does not run, and only code that calls it needs it. Compile the copy's .ts files{support} to JavaScript for that code, with esbuild for example, which needs no types. If only templates write the markup, nothing needs compiling."
            )
        });
    }
    if !imports.is_empty() {
        let base = if project.server {
            "${LotekWebJar.ROOT}".to_string()
        } else {
            format!(
                "https://cdn.jsdelivr.net/npm/{package_name}@{}",
                package.version
            )
        };
        lines.push(if project.server {
            format!(
                "Its imports of {package_name} load from the package's dist/ in the WebJar with an import map, on the page before the copy's script:"
            )
        } else {
            format!(
                "Its imports of {package_name} load from the package's dist/ with an import map, on the page before the copy's script. This map loads them from jsDelivr. If you serve the package yourself, point the map there:"
            )
        });
        lines.push("  <script type=\"importmap\">".into());
        lines.push("    {\"imports\": {".into());
        let mapped: Vec<String> = imports
            .iter()
            .filter_map(|specifier| {
                let (_, file) = package.files.iter().find(|(entry, _)| entry == specifier)?;
                Some(format!("      \"{specifier}\": \"{base}/{file}\""))
            })
            .collect();
        lines.push(mapped.join(",\n"));
        lines.push("    }}".into());
        lines.push("  </script>".into());
    }
    if web_component {
        lines.push(String::new());
        lines.push(if stylesheets.is_empty() {
            format!(
                "The stylesheet works beside {}, and the fragment as it is.",
                if project.server {
                    "LotekWebJar.CSS"
                } else {
                    "LO-TEK's own"
                }
            )
        } else {
            "The fragment works as it is.".into()
        });
    }
    lines
}

/// The flags `lotek takeover` reads.
pub fn flags() -> Vec<Flag> {
    vec![Flag::value("out"), Flag::switch("overwrite")]
}

/// The arguments as `lotek takeover` reads them, with whether to overwrite,
/// or what it says when it does not take them. The name of the component is
/// checked when the package is read.
fn read(arguments: &[String]) -> Result<(Arguments, bool), String> {
    let mut parsed = Arguments::read(arguments);
    let overwrite = parsed.switch("overwrite")?;
    // As in `agent`: `--out src/ui` without an equals sign was read as two
    // file names, and the copy quietly ended up in the default folder.
    without_value(&parsed)?;
    unknown_flags(&parsed, &value_flags(&flags()))?;
    Ok((parsed, overwrite))
}

/// Whether `lotek takeover` takes the arguments, or what it says when it does not.
pub fn accepts(arguments: &[String]) -> Result<(), String> {
    read(arguments).map(|_| ())
}

pub fn run(arguments: &[String]) {
    let (parsed, overwrite) = read(arguments).unwrap_or_else(|message| fail(&message));

    let name = parsed.files.first().map(String::as_str);
    let all_components = components();
    let Some(component) = name.and_then(|n| all_components.iter().find(|c| c.name == n)) else {
        let all: Vec<&str> = all_components.iter().map(|c| c.name.as_str()).collect();
        fail(&format!(
            "{}Usage: lotek takeover <component> [--out=<folder>] [--overwrite]\nFull overview: lotek --help\n\nComponents:\n  {}\n",
            name.map_or(String::new(), |n| format!("No component is called \"{n}\".\n\n")),
            all.join(", ")
        ));
    };

    let base = crate::package::as_written(parsed.flag("out").unwrap_or("src/lotek"));
    let base = base.as_str();
    let target = std::path::Path::new(base).join(&component.name);
    let shown = shown(&target.display().to_string());
    if target.exists() && !overwrite {
        fail(&format!(
            "{shown} already exists.\n\nIf you have changed the copy, the changes will be lost. Run with --overwrite if it should be replaced.\n"
        ));
    }

    let package = parse(&crate::package::read("package.json")).unwrap_or_else(|e| {
        fail(&format!(
            "package.json in the package cannot be read: {e}\n"
        ))
    });
    let package_name = package
        .get("name")
        .and_then(Json::as_str)
        .unwrap_or("@lo-tek/interfaces");
    let entries = entry_points(package_name, package.get("exports").unwrap_or(&Json::Null));
    let manifest = parse(&crate::package::manifest()).unwrap_or_else(|e| {
        fail(&format!(
            "The manifest in the package cannot be read: {e}\n"
        ))
    });

    let folder = format!("src/components/{}/{}", component.category, component.name);
    let files: Vec<SourceFile> = component
        .files()
        .into_iter()
        .map(|(file, content)| SourceFile {
            path: format!("{folder}/{file}"),
            content,
        })
        .collect();
    let support: Vec<SourceFile> = SUPPORT
        .iter()
        .map(|path| SourceFile {
            path: path.to_string(),
            content: crate::package::read(path),
        })
        .collect();
    let plan = plan_takeover(&files, &entries, &support);
    let names = own_names(&manifest, &component.name);

    if let Err(e) = std::fs::create_dir_all(&target) {
        fail(&format!("Could not create {shown}: {e}"));
    }
    let write = |file: &str, content: &str| {
        let path = target.join(file);
        if let Err(e) = std::fs::write(&path, content) {
            fail(&format!(
                "Could not write {}: {e}",
                crate::output::shown(&path.display().to_string())
            ));
        }
    };
    // The folder the copy goes to, as a whole path, for every part of the
    // advice: each read `--out` from the working directory before.
    let copy_at = crate::package::copy_folder(&target);
    let uses = crate::package::used_at(&copy_at);
    let written_as = |under: &str| -> Vec<String> {
        plan.replaced_entries
            .iter()
            .map(|e| format!("{under}{}", e.strip_prefix(package_name).unwrap_or(e)))
            .collect()
    };
    let imports = match &uses {
        Uses::ByName => imported_at(&copy_at, &written_as(package_name)),
        Uses::Alias { name, .. } => imported_at(&copy_at, &written_as(name)),
        _ => None,
    };
    for file in &plan.files {
        let content = rename(&file.content, &names);
        if uses == Uses::No && file.name.ends_with(".css") {
            write(&file.name, &for_the_page(&content, package_name));
        } else {
            write(&file.name, &content);
        }
    }
    let copy_fragment = fragment(&manifest, &component.name, &names);
    write(FRAGMENT, &format!("{}\n", copy_fragment.to_pretty()));
    let written: Vec<(String, SupportWrite)> = plan
        .support
        .iter()
        .map(|file| {
            let path = std::path::Path::new(base).join(&file.name);
            let path_shown = crate::output::shown(&path.display().to_string());
            let existing = std::fs::read_to_string(&path).ok();
            let action = support_write(existing.as_deref(), &file.content, overwrite);
            if action == SupportWrite::Replaced {
                let kept = std::path::Path::new(base).join(kept_name(&file.name));
                if let Err(e) = std::fs::write(&kept, existing.unwrap_or_default()) {
                    fail(&format!(
                        "Could not keep the old {path_shown} as {}: {e}",
                        crate::output::shown(&kept.display().to_string())
                    ));
                }
            }
            if matches!(action, SupportWrite::Write | SupportWrite::Replaced) {
                if let Err(e) = std::fs::write(&path, &file.content) {
                    fail(&format!("Could not write {path_shown}: {e}"));
                }
            }
            (path_shown, action)
        })
        .collect();

    let mut has = what_the_copy_has(&copy_fragment);
    if has.is_empty() {
        let new_names: Vec<String> = names.iter().map(|n| renamed(n)).collect();
        has = listed(&new_names);
    }
    let mut lines = vec![format!("Copied {} to {shown}/", component.name)];
    lines.extend(plan.files.iter().map(|f| format!("  {}", f.name)));
    lines.push(format!("  {FRAGMENT}"));
    // The host's package, as the jar's, beside another version the project
    // has: the copy and the imports it is built on can come from two. npx
    // runs the project's own in the folder that names it, and from a
    // monorepo's root the root's.
    if let Some((project, at, theirs)) = crate::package::other_installed(&copy_at) {
        let ours = package
            .get("version")
            .and_then(Json::as_str)
            .unwrap_or_default();
        let place = std::env::current_dir()
            .map(|here| from_here(&project, &here))
            .map_or_else(
                |_| shown_from_here(&project),
                |path| {
                    if path.as_os_str().is_empty() {
                        "here".to_string()
                    } else {
                        format!("{}/", crate::output::shown(&path.display().to_string()))
                    }
                },
            );
        lines.push(String::new());
        lines.push(format!(
            "The project has {package_name} {theirs} in {}, and the copy is from {ours}, the package this command line runs from. From {place}, npx lotek takeover {} copies from {theirs}.",
            shown_from_here(&at),
            component.name
        ));
    }
    let with = |wanted: SupportWrite| -> Vec<String> {
        written
            .iter()
            .filter(|(_, action)| *action == wanted)
            .map(|(path, _)| path.clone())
            .collect()
    };
    let fresh = with(SupportWrite::Write);
    if !fresh.is_empty() {
        lines.push(String::new());
        lines.push(format!(
            "Wrote {}, which the copy is built on, for the copies in the folder.",
            listed(&fresh)
        ));
    }
    let same = with(SupportWrite::Same);
    if !same.is_empty() {
        lines.push(String::new());
        lines.push(format!(
            "The copy is built on {}, which {} already there.",
            listed(&same),
            if same.len() == 1 { "is" } else { "are" }
        ));
    }
    for path in with(SupportWrite::Replaced) {
        lines.push(String::new());
        lines.push(format!(
            "Replaced {path}, which differed from the one in {package_name}, because of --overwrite. Every copy in the folder is built on it. The old one is kept as {}: bring back what you had changed from there.",
            kept_name(&path)
        ));
    }
    for path in with(SupportWrite::Kept) {
        lines.push(String::new());
        lines.push(format!(
            "{path} differs from the one in {package_name}, changed or from another version, and was left as it is. The copy is built on it. Run with --overwrite to replace it."
        ));
    }
    lines.push(String::new());
    lines.push(format!(
        "The component is now yours. Updates of {package_name} do not touch it."
    ));
    lines.push(String::new());
    lines.push(format!(
        "The copy has {has}, and can sit next to the original."
    ));
    lines.push("Switch to the new name in the markup where the copy is used. The".into());
    lines.push("variables from the theme (--lt-*) are the same.".into());
    let inside = kept_inside(&plan, &copy_fragment, &names);
    if !inside.is_empty() {
        lines.push(format!("Inside, the copy keeps LO-TEK's names: {inside}."));
    }

    // Without npm the stylesheet's references to the package are taken out.
    let rewrites: Vec<&Rewrite> = plan
        .files
        .iter()
        .filter(|f| !(uses == Uses::No && f.name.ends_with(".css")))
        .flat_map(|f| &f.rewrites)
        .collect();
    if !rewrites.is_empty() {
        lines.push(String::new());
        lines.push("References out of the folder now point to the package:".into());
        lines.extend(rewrites.iter().map(|r| format!("  {} → {}", r.from, r.to)));
    }

    let no_npm = matches!(uses, Uses::No | Uses::Unreadable(_));
    let project = Project {
        server: no_npm && server_at(&copy_at),
        imports,
        uses,
    };
    let served = Package {
        name: package_name,
        version: package.get("version").and_then(Json::as_str).unwrap_or(""),
        files: entry_files(package_name, package.get("exports").unwrap_or(&Json::Null)),
    };
    lines.extend(using_the_copy(&plan, &project, &served, &shown));

    if !plan.dependencies.is_empty() {
        lines.push(String::new());
        lines.push(format!(
            "The copy needs {} in your project.",
            plan.dependencies.join(", ")
        ));
    }

    lines.push(String::new());
    lines.push("Check the markup for the copy with:".into());
    lines.push(format!(
        "  lotek check --manifest={} <files…>",
        crate::output::shown(&target.join(FRAGMENT).display().to_string())
    ));

    error(&format!("{}\n", lines.join("\n")));
}

#[cfg(test)]
mod tests {
    use super::*;

    fn exports() -> Json {
        parse(
            r#"{
                ".": {"import": "./dist/index.js"},
                "./input": {"import": "./dist/components/css/input/input.js"},
                "./suggestion": {"import": "./dist/components/frame/suggestion/lt-suggestion.js"},
                "./field-core": {"import": "./dist/components/frame/field/field-core.js"},
                "./button.css": "./src/components/css/button/button.css",
                "./input.css": "./src/components/css/input/input.css"
            }"#,
        )
        .unwrap()
    }

    /// What the output says, for a project that uses the package so, with
    /// nothing known of its build and its sources.
    fn using(plan: &Plan, uses: &Uses, package_name: &str, folder: &str) -> Vec<String> {
        using_the_copy(
            plan,
            &Project {
                uses: uses.clone(),
                server: false,
                imports: None,
            },
            &Package {
                name: package_name,
                version: "1.2.3",
                files: entry_files(package_name, &exports()),
            },
            folder,
        )
    }

    fn entries() -> Vec<(String, String)> {
        entry_points("@lo-tek/interfaces", &exports())
    }

    fn file(path: &str, content: &str) -> SourceFile {
        SourceFile {
            path: path.into(),
            content: content.into(),
        }
    }

    fn own(paths: &[&str]) -> Vec<String> {
        paths.iter().map(|p| p.to_string()).collect()
    }

    #[test]
    fn leads_an_entry_point_back_to_its_source() {
        let e = entries();
        assert_eq!(
            lookup(&e, "src/components/css/input/input.ts"),
            Some("@lo-tek/interfaces/input")
        );
        assert_eq!(
            lookup(&e, "src/components/css/button/button.css"),
            Some("@lo-tek/interfaces/button.css")
        );
    }

    #[test]
    fn joins_a_relative_path_with_its_folder() {
        assert_eq!(
            resolve_path("src/components/css/button", "../shared.js"),
            "src/components/css/shared.js"
        );
        assert_eq!(
            resolve_path(
                "src/components/frame/suggestion",
                "../../css/input/input.css"
            ),
            "src/components/css/input/input.css"
        );
    }

    #[test]
    fn an_import_is_a_statement_and_not_a_word_in_a_text() {
        let found = |text: &str| {
            references(text)
                .into_iter()
                .map(|r| r.specifier)
                .collect::<Vec<_>>()
        };
        for text in [
            "/** The focus comes from \"Cancel the job\". */\n",
            "// moved from 'here'\n",
            "warn(\"was different from \" +\n  id)\n",
            "const help = `copy it\nfrom \"the page\"`\n",
            "/*\n@import \"old.css\";\n*/\n",
            "/*\nimport { a } from \"old\"\n*/\n",
        ] {
            assert!(found(text).is_empty(), "{text}: {:?}", found(text));
        }
        assert_eq!(found("import { a } from \"a\"\n"), ["a"]);
        assert_eq!(found("import a, * as b from 'a'\n"), ["a"]);
        assert_eq!(
            found("import {\n  type A,\n  b as c,\n} from \"lit/x.js\"\n"),
            ["lit/x.js"]
        );
        assert_eq!(found("const a = 1\nexport { a } from \"a\"\n"), ["a"]);
        assert_eq!(found("export type { A } from \"a\"\n"), ["a"]);
        assert_eq!(found("import \"a\"\nimport 'b'\n"), ["a", "b"]);
        assert_eq!(
            found("@import \"a.css\";\n  @import 'b.css';\n"),
            ["a.css", "b.css"]
        );
    }

    #[test]
    fn rewrites_references_out_of_the_folder() {
        let path = "src/components/css/search/search.ts";
        let planned = rewrite_references(
            &file(path, "import { input } from \"../input/input.js\"\n"),
            &entries(),
            &own(&[path]),
        );
        assert!(planned
            .content
            .contains("from \"@lo-tek/interfaces/input\""));
        assert_eq!(
            planned.rewrites,
            [Rewrite {
                from: "../input/input.js".into(),
                to: "@lo-tek/interfaces/input".into()
            }]
        );
    }

    #[test]
    fn leaves_a_neighbour_in_the_same_folder() {
        // The import points to ".js", the source is called ".ts". Without that
        // comparison the neighbour was rewritten to the package.
        let planned = rewrite_references(
            &file(
                "src/components/frame/field/lt-field.ts",
                "import { computeFieldAttributes } from \"./field-core.js\"\n",
            ),
            &entries(),
            &own(&[
                "src/components/frame/field/lt-field.ts",
                "src/components/frame/field/field-core.ts",
            ]),
        );
        assert!(planned.content.contains("from \"./field-core.js\""));
        assert!(planned.rewrites.is_empty());
    }

    #[test]
    fn rewrites_out_of_the_folder_even_when_the_file_name_is_there() {
        let planned = rewrite_references(
            &file(
                "src/components/css/search/search.ts",
                "import { input } from \"../input/input.js\"\n",
            ),
            &entries(),
            &own(&[
                "src/components/css/search/search.ts",
                "src/components/css/search/input.ts",
            ]),
        );
        assert!(planned
            .content
            .contains("from \"@lo-tek/interfaces/input\""));
    }

    #[test]
    fn rewrites_imports_in_style_sheets() {
        let path = "src/components/css/search/search.css";
        let planned = rewrite_references(
            &file(path, "@import \"../input/input.css\";\n\n@layer lotek {}\n"),
            &entries(),
            &own(&[path]),
        );
        assert!(planned
            .content
            .contains("@import \"@lo-tek/interfaces/input.css\";"));
    }

    #[test]
    fn names_dependencies_and_what_it_replaces() {
        // LO-TEK has no dependencies, so this is a made-up component.
        let plan = plan_takeover(
            &[file(
                "src/components/frame/suggestion/lt-suggestion.ts",
                "import { thing } from \"a-library\"\nimport { input } from \"../../css/input/input.js\"\n",
            )],
            &entries(),
            &support(),
        );
        assert_eq!(plan.dependencies, ["a-library"]);
        assert_eq!(plan.kept_imports, ["@lo-tek/interfaces/input"]);
        assert_eq!(plan.replaced_entries, ["@lo-tek/interfaces/suggestion"]);
    }

    #[test]
    fn says_what_the_copy_needs_where_the_package_is_not_installed() {
        // A Kotlin app runs the JVM command line, and a Go app may run npx,
        // without node_modules. They load the original with defineLt(), not
        // with the package's entry points, and the copy of a web component
        // is TypeScript they have nothing to build.
        let plan = plan_takeover(
            &[file(
                "src/components/frame/suggestion/lt-suggestion.ts",
                "import { input } from \"../../css/input/input.js\"\n",
            )],
            &entries(),
            &support(),
        );
        let without = using(&plan, &Uses::No, "@lo-tek/interfaces", "ui/suggestion").join("\n");
        assert!(
            !without.contains("@lo-tek/interfaces/suggestion"),
            "{without}"
        );
        assert!(without.contains("TypeScript"), "{without}");
        assert!(
            without.contains("Compile the copy's .ts files"),
            "{without}"
        );
        assert!(without.contains("stylesheet"), "{without}");
        // In an npm project the imports of the original are there to remove.
        let with = using(&plan, &Uses::ByName, "@lo-tek/interfaces", "ui/suggestion").join("\n");
        assert!(with.contains("These imports load the original"), "{with}");
        // Under an alias the project imports the original by the alias, and
        // the copy's imports of the package by name do not resolve.
        let package_json = std::path::PathBuf::from("package.json");
        let aliased = using(
            &plan,
            &Uses::Alias {
                name: "ui".into(),
                file: package_json.clone(),
            },
            "@lo-tek/interfaces",
            "ui/suggestion",
        )
        .join("\n");
        assert!(aliased.contains("  ui/suggestion"), "{aliased}");
        assert!(aliased.contains("under the name ui"), "{aliased}");
        assert!(aliased.contains("Change those imports to ui"), "{aliased}");
        // A package.json that cannot be read is named, and then the text
        // for a project without the package follows.
        let unreadable = using(
            &plan,
            &Uses::Unreadable(package_json),
            "@lo-tek/interfaces",
            "ui/suggestion",
        )
        .join("\n");
        assert!(
            unreadable.contains("package.json could not be read as JSON"),
            "{unreadable}"
        );
        assert!(unreadable.contains("Compile"), "{unreadable}");
        // A CSS component has nothing more to say, and nothing is promised.
        let css_only = using(
            &plan_takeover(
                &[file(
                    "src/components/css/button/button.css",
                    "@layer lotek {}\n",
                )],
                &entries(),
                &support(),
            ),
            &Uses::Unreadable(std::path::PathBuf::from("package.json")),
            "@lo-tek/interfaces",
            "ui/suggestion",
        )
        .join("\n");
        assert!(!css_only.contains("What follows"), "{css_only}");
        // Nor are imports to change under an alias, where the copy has none.
        let css_alias = using(
            &plan_takeover(
                &[file(
                    "src/components/css/tag/tag.ts",
                    "import { x } from \"../../lotek-shared.js\"\n",
                )],
                &entries(),
                &support(),
            ),
            &Uses::Alias {
                name: "ui".into(),
                file: std::path::PathBuf::from("package.json"),
            },
            "@lo-tek/interfaces",
            "ui/suggestion",
        )
        .join("\n");
        assert!(!css_alias.contains("Change those imports"), "{css_alias}");
        // A CSS component has nothing to build, and its stylesheet is
        // linked, which lotek.css does not have.
        let css = plan_takeover(
            &[file(
                "src/components/css/button/button.css",
                "@layer lotek {}\n",
            )],
            &entries(),
            &support(),
        );
        assert_eq!(
            using(&css, &Uses::No, "@lo-tek/interfaces", "ui/suggestion"),
            vec![
                String::new(),
                "Link lotek.css and the copy's button.css, in ui/suggestion/, from where the server serves them.".to_string()
            ]
        );
    }

    /// The stylesheet of `suggestion`, which builds on two others.
    fn suggestion_css() -> Plan {
        plan_takeover(
            &[file(
                "src/components/frame/suggestion/suggestion.css",
                "@import \"../../css/button/button.css\";\n@import \"../../css/input/input.css\";\n\n@layer lotek {\n  lt-suggestion {\n    display: block;\n  }\n}\n",
            )],
            &entries(),
            &support(),
        )
    }

    #[test]
    fn a_stylesheet_for_a_project_without_npm_imports_nothing_by_name() {
        // A browser reads `@import "@lo-tek/interfaces/input.css"` as a path
        // next to the stylesheet, and only a build step resolves the name.
        // Everything the copy imported is in lotek.css, which such a page
        // links.
        let plan = suggestion_css();
        let page = for_the_page(&plan.files[0].content, "@lo-tek/interfaces");
        assert!(!page.contains("@import"), "{page}");
        assert!(page.contains("button.css and input.css"), "{page}");
        assert!(page.contains("lotek.css"), "{page}");
        assert!(
            page.ends_with("@layer lotek {\n  lt-suggestion {\n    display: block;\n  }\n}\n"),
            "{page}"
        );
        // A stylesheet without such imports is left as it is.
        let plain = "@import \"./own.css\";\n@layer lotek {}\n";
        assert_eq!(for_the_page(plain, "@lo-tek/interfaces"), plain);
        let said = using(&plan, &Uses::No, "@lo-tek/interfaces", "ui/suggestion").join("\n");
        assert!(said.contains("button.css and input.css"), "{said}");
        assert!(said.contains("It does not import them"), "{said}");
        // The page links the copy's own stylesheet too, where it is.
        assert!(
            said.contains(
                "Link lotek.css and the copy's suggestion.css, in ui/suggestion/, from where the server serves them."
            ),
            "{said}"
        );
        // With npm a build step resolves them, and they stay.
        let with = using(&plan, &Uses::ByName, "@lo-tek/interfaces", "ui/suggestion").join("\n");
        assert!(!with.contains("lotek.css"), "{with}");
    }

    #[test]
    fn one_stylesheet_is_it_and_not_them() {
        let plan = plan_takeover(
            &[file(
                "src/components/css/search/search.css",
                "@import \"../input/input.css\";\n@layer lotek {}\n",
            )],
            &entries(),
            &support(),
        );
        let said = using(&plan, &Uses::No, "@lo-tek/interfaces", "ui/search").join("\n");
        assert!(said.contains("builds on input.css, which"), "{said}");
        assert!(said.contains("It does not import it,"), "{said}");
    }

    #[test]
    fn an_import_of_types_only_needs_nothing_in_the_browser() {
        let only = |text: &str| {
            let at = text.find("from").unwrap();
            type_only(text, at)
        };
        assert!(only("export type { A } from \"x\"\n"));
        assert!(only("const a = 1\nimport type {\n  A,\n} from \"x\"\n"));
        assert!(!only("import { type A, b } from \"x\"\n"));
        assert!(!only("export type A = 1\nimport { b } from \"x\"\n"));
        assert!(!only("import { typeOf } from \"x\"\n"));
        // A default import called `type`, and an import for its effect after
        // a type import.
        assert!(!only("import type from \"x\"\n"));
        let text = "import type { A } from \"a\"\nimport \"b\"\n";
        assert!(!type_only(text, text.find("import \"b\"").unwrap()));
    }

    #[test]
    fn names_the_imports_of_the_original_the_project_has_and_all_when_it_cannot_tell() {
        let plan = plan_takeover(
            &[
                file("src/components/css/search/search.ts", "export const a = 1\n"),
                file("src/components/css/search/search.css", "@layer lotek {}\n"),
            ],
            &entry_points(
                "@lo-tek/interfaces",
                &parse(r#"{"./search": {"import": "./dist/components/css/search/search.js"}, "./search.css": "./src/components/css/search/search.css"}"#).unwrap(),
            ),
            &support(),
        );
        let said = |imports: Option<Vec<String>>| {
            using_the_copy(
                &plan,
                &Project {
                    uses: Uses::ByName,
                    server: false,
                    imports,
                },
                &Package {
                    name: "@lo-tek/interfaces",
                    version: "1",
                    files: Vec::new(),
                },
                "ui/search",
            )
            .join("\n")
        };
        assert!(said(None).contains("  @lo-tek/interfaces/search\n  @lo-tek/interfaces/search.css"));
        let one = said(Some(vec!["@lo-tek/interfaces/search.css".into()]));
        assert!(one.ends_with(":\n  @lo-tek/interfaces/search.css"), "{one}");
        assert_eq!(said(Some(Vec::new())), "");
    }

    #[test]
    fn the_copy_names_its_elements_and_classes_apart_and_once() {
        let has = |json: &str| what_the_copy_has(&parse(json).unwrap());
        assert_eq!(
            has(r#"{"elements": {}, "classes": {"app-menu": {}, "app-menu__group": {}}}"#),
            "the classes app-menu and app-menu__group"
        );
        // The element and a class of the same name.
        assert_eq!(
            has(
                r#"{"elements": {"app-error-summary": {}}, "classes": {"app-error-summary": {}, "app-error-summary__title": {}}}"#
            ),
            "the element <app-error-summary> and the classes app-error-summary and app-error-summary__title"
        );
        assert_eq!(
            has(r#"{"elements": {"app-field": {}}, "classes": {}}"#),
            "the element <app-field>"
        );
        assert_eq!(
            has(r#"{"classes": {"app-button": {}}}"#),
            "the class app-button"
        );
        assert_eq!(has("{}"), "");
    }

    #[test]
    fn a_stylesheet_that_imports_the_package_by_name_is_named_under_an_alias() {
        let said = using(
            &suggestion_css(),
            &Uses::Alias {
                name: "ui".into(),
                file: std::path::PathBuf::from("package.json"),
            },
            "@lo-tek/interfaces",
            "ui/suggestion",
        )
        .join("\n");
        assert!(said.contains("Change those imports to ui"), "{said}");
    }

    fn support() -> Vec<SourceFile> {
        vec![
            file(
                SUPPORT[0],
                "export const HostElement = 1\nexport type { LtEventMap } from \"./events.js\"\n",
            ),
            file(SUPPORT[1], "export function attributes() {}\n"),
            file(SUPPORT[2], "export const DEFAULT_TEXTS = {}\n"),
        ]
    }

    fn names(plan: &Plan) -> Vec<&str> {
        plan.support.iter().map(|f| f.name.as_str()).collect()
    }

    #[test]
    fn a_package_json_is_shown_from_the_working_directory() {
        use std::path::{Path, PathBuf};
        let here = Path::new("/work/app");
        let path = |parts: &[&str]| parts.iter().collect::<PathBuf>();
        assert_eq!(
            from_here(Path::new("/work/app/package.json"), here),
            path(&["package.json"])
        );
        assert_eq!(
            from_here(Path::new("/work/app/web/package.json"), here),
            path(&["web", "package.json"])
        );
        assert_eq!(
            from_here(Path::new("/work/package.json"), here),
            path(&["..", "package.json"])
        );
        assert_eq!(
            from_here(Path::new("/package.json"), here),
            path(&["..", "..", "package.json"])
        );
        // --out=../site/ui: the folder is read as written, with `..`.
        assert_eq!(
            from_here(Path::new("/work/app/../site/package.json"), here),
            path(&["..", "site", "package.json"])
        );
    }

    #[test]
    fn a_copy_of_a_web_component_imports_its_own_host_element() {
        let plan = plan_takeover(
            &[file(
                "src/components/frame/dialog/lt-dialog.ts",
                "import { HostElement } from \"../../host-element.js\"\n",
            )],
            &entries(),
            &support(),
        );
        assert!(plan.files[0]
            .content
            .contains("from \"../lotek-host-element.js\""));
        assert!(plan.kept_imports.is_empty(), "{:?}", plan.kept_imports);
        assert_eq!(names(&plan), ["lotek-host-element.ts"]);
        // The types of the events stay the package's, from its main entry.
        let host = &plan.support[0].content;
        assert!(host.contains("from \"@lo-tek/interfaces\""));
        assert!(!host.contains("./events.js"));
    }

    #[test]
    fn a_copy_of_a_builder_imports_its_own_shared() {
        // `./shared` is not an entry point, so it can change without a new
        // major version, and the copy must not take it from the package.
        let path = "src/components/css/button/button.ts";
        let plan = plan_takeover(
            &[file(path, "import { attributes } from \"../shared.js\"\n")],
            &entries(),
            &support(),
        );
        assert!(plan.files[0]
            .content
            .contains("from \"../lotek-shared.js\""));
        assert!(plan.files[0].rewrites.is_empty());
        assert!(plan.kept_imports.is_empty(), "{:?}", plan.kept_imports);
        assert_eq!(names(&plan), ["lotek-shared.ts"]);
    }

    #[test]
    fn a_copy_two_levels_down_imports_its_own_shared_and_texts() {
        let plan = plan_takeover(
            &[file(
                "src/components/standalone/toast/lt-toast.ts",
                "import { attributes } from \"../../css/shared.js\"\nimport { DEFAULT_TEXTS } from \"../../default-texts.js\"\n",
            )],
            &entries(),
            &support(),
        );
        let content = &plan.files[0].content;
        assert!(content.contains("from \"../lotek-shared.js\""), "{content}");
        assert!(
            content.contains("from \"../lotek-default-texts.js\""),
            "{content}"
        );
        assert_eq!(names(&plan), ["lotek-shared.ts", "lotek-default-texts.ts"]);
    }

    #[test]
    fn a_copy_gets_only_the_support_files_it_uses() {
        let plan = plan_takeover(
            &[file(
                "src/components/css/divider/divider.css",
                "@layer lotek {}\n",
            )],
            &entries(),
            &support(),
        );
        assert!(plan.support.is_empty());
    }

    #[test]
    fn keeps_a_support_file_that_has_been_changed() {
        assert_eq!(support_write(None, "a", false), SupportWrite::Write);
        assert_eq!(support_write(Some("a"), "a", false), SupportWrite::Same);
        assert_eq!(support_write(Some("b"), "a", false), SupportWrite::Kept);
        // Replacing one that differs is said, not silent.
        assert_eq!(support_write(Some("b"), "a", true), SupportWrite::Replaced);
        assert_eq!(support_write(Some("a"), "a", true), SupportWrite::Same);
    }

    #[test]
    fn a_support_file_with_other_line_endings_is_the_same() {
        // Git with core.autocrlf checks the copy out with CRLF on Windows.
        let planned = "export const HostElement = 1\nexport type { LtEventMap } from \"@lo-tek/interfaces\"\n";
        let checked_out = planned.replace('\n', "\r\n");
        assert_eq!(
            support_write(Some(&checked_out), planned, false),
            SupportWrite::Same
        );
        assert_eq!(
            support_write(Some(&checked_out), planned, true),
            SupportWrite::Same
        );
        let changed = format!("{checked_out}// mine\r\n");
        assert_eq!(
            support_write(Some(&changed), planned, false),
            SupportWrite::Kept
        );
    }

    #[test]
    fn lists_names_as_a_sentence() {
        let l = |items: &[&str]| listed(&items.iter().map(|s| s.to_string()).collect::<Vec<_>>());
        assert_eq!(l(&["a"]), "a");
        assert_eq!(l(&["a", "b"]), "a and b");
        assert_eq!(l(&["a", "b", "c"]), "a, b and c");
    }

    #[test]
    fn every_copy_points_into_its_folder_its_support_files_or_an_entry_point() {
        let package = parse(&crate::package::read("package.json")).unwrap();
        let entries = entry_points("@lo-tek/interfaces", package.get("exports").unwrap());
        let support: Vec<SourceFile> = SUPPORT
            .iter()
            .map(|path| SourceFile {
                path: path.to_string(),
                content: crate::package::read(path),
            })
            .collect();
        let imports: Vec<String> = SUPPORT.iter().map(|p| support_import(p)).collect();
        let mut with_host = 0;
        let mut with_shared = 0;
        for component in components() {
            let folder = format!("src/components/{}/{}", component.category, component.name);
            let files: Vec<SourceFile> = component
                .files()
                .into_iter()
                .map(|(name, content)| SourceFile {
                    path: format!("{folder}/{name}"),
                    content,
                })
                .collect();
            let plan = plan_takeover(&files, &entries, &support);
            // The package has no dependencies, so a copy needs none either.
            assert!(
                plan.dependencies.is_empty(),
                "{} is said to need {:?}",
                component.name,
                plan.dependencies
            );
            with_host += usize::from(
                plan.support
                    .iter()
                    .any(|f| f.name == "lotek-host-element.ts"),
            );
            with_shared += usize::from(plan.support.iter().any(|f| f.name == "lotek-shared.ts"));
            let own_support: Vec<&str> = plan.support.iter().map(|f| f.name.as_str()).collect();
            let mut planned: Vec<&PlannedFile> = plan.files.iter().collect();
            planned.extend(plan.support.iter());
            for file in planned {
                for reference in references(&file.content) {
                    let s = reference.specifier;
                    let fine = if own_support.contains(&file.name.as_str()) {
                        !s.starts_with('.')
                    } else {
                        s.starts_with("./") || imports.contains(&s) || !s.starts_with('.')
                    };
                    assert!(fine, "{}/{} points to {s}", component.name, file.name);
                    for internal in ["host-element", "shared", "default-texts"] {
                        assert!(
                            !s.contains(&format!("interfaces/{internal}")),
                            "{}/{} imports {s}",
                            component.name,
                            file.name
                        );
                    }
                }
            }
        }
        assert!(
            with_host >= 10,
            "only {with_host} copies have a host-element.ts"
        );
        assert!(
            with_shared >= 40,
            "only {with_shared} copies have a shared.ts"
        );
    }

    #[test]
    fn every_component_is_read_and_owns_a_name() {
        // The names are the core's, which holds what they are
        // (`core/tests/takeover.rs`). Here it is the files: every component
        // has some, and they say the names the core gives it.
        use lotek_core::takeover::{own_names, rename, renamed};
        let manifest = parse(&crate::package::manifest()).unwrap();
        let components = components();
        assert!(components.len() > 40);
        for component in &components {
            let files = component.files();
            assert!(!files.is_empty(), "{} has no files", component.name);
            assert!(files.iter().all(|(f, _)| !f.contains(".test.")));
            let names = own_names(&manifest, &component.name);
            let copy: String = files.iter().map(|(_, c)| rename(c, &names)).collect();
            let original: String = files.iter().map(|(_, c)| c.as_str()).collect();
            assert!(
                names.iter().any(|n| original.contains(n.as_str())),
                "{} does not mention {names:?}",
                component.name
            );
            for name in &names {
                assert!(
                    copy.contains(&renamed(name)),
                    "{} did not get a new name",
                    component.name
                );
            }
        }
    }
}
