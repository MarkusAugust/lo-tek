//! `lotek lsp` run as the executable, as `cargo install` gives it, without
//! `LOTEK_PACKAGE`, which the editors set.

// The helpers unwrap too, as the tests may (see clippy.toml). Every test
// makes links, which Windows gives only to an administrator.
#![cfg(unix)]
#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::io::Write;
use std::path::PathBuf;

fn message(json: &str) -> Vec<u8> {
    let mut out = format!("Content-Length: {}\r\n\r\n", json.len()).into_bytes();
    out.extend_from_slice(json.as_bytes());
    out
}

/// What the server writes for one document opened in `root`, started in
/// `root`.
fn opened(root: &std::path::Path, text: &str) -> String {
    opened_from(root, root, text)
}

/// What the server writes for one document opened in `root`, started in
/// `start`, as an editor starts it where it likes.
fn opened_from(start: &std::path::Path, root: &std::path::Path, text: &str) -> String {
    opened_in(start, &[root], &root.join("page.html"), text)
}

/// What the server writes for `page`, with these workspace folders, started
/// in `start`.
fn opened_in(
    start: &std::path::Path,
    roots: &[&std::path::Path],
    page: &std::path::Path,
    text: &str,
) -> String {
    let root_uri = format!("file://{}", roots[0].display());
    let folders: Vec<String> = roots
        .iter()
        .map(|r| format!(r#"{{"uri":"file://{}","name":"w"}}"#, r.display()))
        .collect();
    let folders = folders.join(",");
    let page = format!("file://{}", page.display());
    let text = text.replace('"', "\\\"");
    let mut input = Vec::new();
    input.extend(message(&format!(
        r#"{{"jsonrpc":"2.0","id":1,"method":"initialize","params":{{"rootUri":"{root_uri}","workspaceFolders":[{folders}],"capabilities":{{}}}}}}"#
    )));
    input.extend(message(
        r#"{"jsonrpc":"2.0","method":"initialized","params":{}}"#,
    ));
    input.extend(message(&format!(
        r#"{{"jsonrpc":"2.0","method":"textDocument/didOpen","params":{{"textDocument":{{"uri":"{page}","languageId":"html","version":1,"text":"{text}"}}}}}}"#
    )));
    input.extend(message(r#"{"jsonrpc":"2.0","id":2,"method":"shutdown"}"#));
    input.extend(message(r#"{"jsonrpc":"2.0","method":"exit"}"#));
    let mut child = std::process::Command::new(env!("CARGO_BIN_EXE_lotek"))
        .args(["lsp", "--stdio"])
        .env_remove("LOTEK_PACKAGE")
        .current_dir(start)
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .spawn()
        .unwrap();
    child.stdin.take().unwrap().write_all(&input).unwrap();
    String::from_utf8_lossy(&child.wait_with_output().unwrap().stdout).into_owned()
}

/// Under an npm alias the server checked nothing, while `lotek check` in
/// the same folder found the package (disproof 2026-12-30): it read only
/// the package the host gives, and the executable has none.
#[test]
fn the_server_reads_the_package_installed_under_an_alias() {
    let root = std::env::temp_dir().join(format!("lotek-lsp-alias-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&root);
    std::fs::create_dir_all(root.join("node_modules")).unwrap();
    std::fs::write(
        root.join("package.json"),
        r#"{"dependencies": {"ui": "npm:@lo-tek/interfaces@1"}}"#,
    )
    .unwrap();
    let package = PathBuf::from(concat!(env!("CARGO_MANIFEST_DIR"), "/../interfaces"));
    std::os::unix::fs::symlink(package, root.join("node_modules/ui")).unwrap();
    let said = opened(
        &root,
        r#"<button class="lt-button" data-variant="nope">Go</button>"#,
    );
    assert!(said.contains("invalid-class-value"), "{said}");
    std::fs::remove_dir_all(&root).unwrap();
}

/// A package above the workspace is not the project's, by name or under an
/// alias, wherever the editor starts the server: the server checked against
/// one when it looked from its working directory (disproof 2026-12-31).
#[test]
fn a_package_above_the_workspace_is_not_the_projects() {
    let package = PathBuf::from(concat!(env!("CARGO_MANIFEST_DIR"), "/../interfaces"));
    let text = r#"<button class="lt-button" data-variant="nope">Go</button>"#;
    for alias in [false, true] {
        let above =
            std::env::temp_dir().join(format!("lotek-lsp-above-{alias}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&above);
        std::fs::create_dir_all(above.join("site")).unwrap();
        if alias {
            std::fs::create_dir_all(above.join("node_modules")).unwrap();
            std::fs::write(
                above.join("package.json"),
                r#"{"dependencies": {"ui": "npm:@lo-tek/interfaces@1"}}"#,
            )
            .unwrap();
            std::os::unix::fs::symlink(&package, above.join("node_modules/ui")).unwrap();
        } else {
            std::fs::create_dir_all(above.join("node_modules/@lo-tek")).unwrap();
            std::os::unix::fs::symlink(&package, above.join("node_modules/@lo-tek/interfaces"))
                .unwrap();
        }
        for start in [above.join("site"), above.clone()] {
            let said = opened_from(&start, &above.join("site"), text);
            assert!(
                !said.contains("invalid-class-value"),
                "{alias} {start:?}: {said}"
            );
            assert!(said.contains("checks nothing"), "{alias} {start:?}: {said}");
        }
        std::fs::remove_dir_all(&above).unwrap();
    }
}

/// With the file system's root as the workspace, the alias was looked for
/// from the server's working directory: `/` became an empty, relative path.
/// And with an app's folder as a root inside another root, an alias hoisted
/// to the outer root was not found, where the package by name is (disproof
/// 2026-12-31).
#[test]
fn the_alias_is_looked_for_in_the_workspace_and_not_the_working_directory() {
    let package = PathBuf::from(concat!(env!("CARGO_MANIFEST_DIR"), "/../interfaces"));
    let text = r#"<button class="lt-button" data-variant="nope">Go</button>"#;
    let base = std::env::temp_dir().join(format!("lotek-lsp-roots-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&base);
    // A project with the alias, which the server starts in, and a page
    // elsewhere with nothing.
    let started = base.join("started");
    std::fs::create_dir_all(started.join("node_modules")).unwrap();
    std::fs::write(
        started.join("package.json"),
        r#"{"dependencies": {"ui": "npm:@lo-tek/interfaces@1"}}"#,
    )
    .unwrap();
    std::os::unix::fs::symlink(&package, started.join("node_modules/ui")).unwrap();
    std::fs::create_dir_all(base.join("other")).unwrap();
    let said = opened_in(
        &started,
        &[std::path::Path::new("/")],
        &base.join("other/page.html"),
        text,
    );
    assert!(!said.contains("invalid-class-value"), "{said}");

    // A monorepo and its app, both roots, the alias hoisted to the top.
    let mono = base.join("mono");
    std::fs::create_dir_all(mono.join("apps/web")).unwrap();
    std::fs::create_dir_all(mono.join("node_modules")).unwrap();
    std::fs::write(
        mono.join("apps/web/package.json"),
        r#"{"dependencies": {"ui": "npm:@lo-tek/interfaces@1"}}"#,
    )
    .unwrap();
    std::os::unix::fs::symlink(&package, mono.join("node_modules/ui")).unwrap();
    let said = opened_in(
        &base,
        &[&mono, &mono.join("apps/web")],
        &mono.join("apps/web/page.html"),
        text,
    );
    assert!(said.contains("invalid-class-value"), "{said}");
    std::fs::remove_dir_all(&base).unwrap();
}
