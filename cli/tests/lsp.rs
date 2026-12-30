//! `lotek lsp` run as the executable, as `cargo install` gives it, without
//! `LOTEK_PACKAGE`, which the editors set.

// The helpers unwrap too, as the tests may (see clippy.toml).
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
    let root_uri = format!("file://{}", root.display());
    let page = format!("{root_uri}/page.html");
    let text = text.replace('"', "\\\"");
    let mut input = Vec::new();
    input.extend(message(&format!(
        r#"{{"jsonrpc":"2.0","id":1,"method":"initialize","params":{{"rootUri":"{root_uri}","capabilities":{{}}}}}}"#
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
#[cfg(unix)]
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
#[cfg(unix)]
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
