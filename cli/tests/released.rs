//! The command line's part of the promise in `interfaces/CHANGELOG.md`: the
//! commands and their flags.
//!
//! `released/cli.json` holds every command line the last release accepted:
//! each command alone, each with each flag it reads (a sample value where
//! the flag takes one), `--help` and `--version`. Each goes through
//! [lotek::parse], which is how `main` reads the arguments, and the run fails
//! when the command line as it is now refuses one: a command or a flag taken
//! away, a flag that wants a value now or no longer takes one.
//!
//! With `LOTEK_RELEASED=write` it writes `released/cli.json` instead, from
//! [lotek::COMMANDS] and [lotek::flags], and stops when they differ from what
//! `lotek --help` lists (spec §6). `prepare-version` runs it at a release:
//!
//! ```bash
//! (cd cli && LOTEK_RELEASED=write cargo test --test released)
//! ```

// The helpers unwrap too, as the tests may (see clippy.toml).
#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::path::PathBuf;

use lotek_core::json::{parse, Json};

fn repository() -> PathBuf {
    PathBuf::from(concat!(env!("CARGO_MANIFEST_DIR"), "/.."))
}

fn released() -> PathBuf {
    repository().join("released")
}

/// A flag a person writes: the hidden ones are for the hosts, and are not promised.
const LEFT_OUT: &str =
    "hidden flags (for the host, not in lotek --help): check --fetched, lsp --stdio";

/// The word a command needs to be taken at all: `check-theme` refuses to run without a file.
fn positional(command: &str) -> Vec<String> {
    match command {
        "check-theme" => vec!["theme.css".into()],
        "takeover" => vec!["button".into()],
        _ => Vec::new(),
    }
}

/// Words to give a command where its arguments go: files, addresses or a component.
fn words(command: &str) -> [&'static str; 3] {
    match command {
        "check" => ["page.html", "form.html", "list.html"],
        "check-theme" => ["theme.css", "dark.css", "print.css"],
        "theme" => ["lotek.theme.json", "brand.json", "other.json"],
        "takeover" => ["button", "card", "dialog"],
        _ => ["one", "two", "three"],
    }
}

/// The command lines of this version, and the count against `lotek --help`.
fn lines() -> (Vec<Vec<String>>, String) {
    let mut lines: Vec<Vec<String>> = vec![vec!["--help".into()], vec!["--version".into()]];
    let mut flags = 0;
    let mut from_code: Vec<(String, String, bool)> = Vec::new();
    for command in lotek::COMMANDS {
        let base: Vec<String> = std::iter::once(command.to_string())
            .chain(positional(command))
            .collect();
        lines.push(base.clone());
        // The arguments it takes besides flags, optional ones too, as its own parsing
        // takes them now: one word, two and three, kept where the command accepts them.
        // `lotek theme lotek.theme.json` is the documented use, and a recipe file
        // refused later was not seen without this (finding H2 of the evaluation).
        for count in 1..=3 {
            let line: Vec<String> = std::iter::once(command.to_string())
                .chain(words(command).iter().take(count).map(|w| w.to_string()))
                .collect();
            if !lines.contains(&line) && lotek::parse(&line).is_ok() {
                lines.push(line);
            }
        }
        for flag in lotek::flags(command).into_iter().filter(|f| !f.hidden) {
            let written = if flag.value {
                format!("--{}=x", flag.name)
            } else {
                format!("--{}", flag.name)
            };
            lines.push(base.iter().cloned().chain([written]).collect());
            from_code.push((command.to_string(), flag.name, flag.value));
            flags += 1;
        }
    }
    let from_help = help_flags();
    from_code.sort();
    assert_eq!(
        from_code, from_help,
        "The flags the commands read (left) are not the ones `lotek --help` lists (right). A flag in one and not the other is either not promised or not shown."
    );
    let commands_in_help = lotek::HELP
        .lines()
        .filter(|l| command_in(l).is_some())
        .count();
    assert_eq!(
        commands_in_help,
        lotek::COMMANDS.len(),
        "`lotek --help` and COMMANDS have different commands."
    );
    for line in &lines {
        assert_eq!(
            lotek::parse(line),
            Ok(()),
            "the command line as it is refuses `lotek {}`, which it is to release",
            line.join(" ")
        );
    }
    let counts = format!(
        "{} commands and {flags} flags, from COMMANDS and the flags each command reads, the same as lotek --help lists; {} command lines; {LEFT_OUT}.",
        lotek::COMMANDS.len(),
        lines.len()
    );
    (lines, counts)
}

/// The command a line of the help introduces: `  check <file|address…> Checks…`.
fn command_in(line: &str) -> Option<&str> {
    let word = line.strip_prefix("  ")?.split_whitespace().next()?;
    (!line.starts_with("   ") && lotek::COMMANDS.contains(&word)).then_some(word)
}

/// The flags `lotek --help` lists, by command, with whether each takes a value.
fn help_flags() -> Vec<(String, String, bool)> {
    let mut out = Vec::new();
    let mut command = None;
    for line in lotek::HELP.lines() {
        // A paragraph ends the commands, and the examples after it are not flags.
        if !line.is_empty() && !line.starts_with(' ') {
            command = None;
        }
        if let Some(c) = command_in(line) {
            command = Some(c.to_string());
            continue;
        }
        let Some(c) = &command else { continue };
        let Some(rest) = line.trim_start().strip_prefix("--") else {
            continue;
        };
        if !line.starts_with("    ") {
            continue;
        }
        let word = rest.split_whitespace().next().unwrap_or("");
        let (name, value) = match word.split_once('=') {
            Some((name, _)) => (name, true),
            None => (word, false),
        };
        out.push((c.clone(), name.to_string(), value));
    }
    out.sort();
    out
}

fn string(s: &str) -> String {
    Json::String(s.to_string()).to_pretty()
}

/// `released/cli.json` as this version writes it: one command line on each line.
fn written() -> String {
    let (lines, counts) = lines();
    let rows: Vec<String> = lines
        .iter()
        .map(|line| {
            format!(
                "    [{}]",
                line.iter()
                    .map(|a| string(a))
                    .collect::<Vec<_>>()
                    .join(", ")
            )
        })
        .collect();
    format!(
        "{{\n  \"counts\": {},\n  \"lines\": [\n{}\n  ]\n}}\n",
        string(&counts),
        rows.join(",\n")
    )
}

/// The faults accepted until the next release (spec §7).
fn accepted() -> Vec<String> {
    let Ok(text) = std::fs::read_to_string(released().join("accepted.json")) else {
        return Vec::new();
    };
    let json = parse(&text).expect("released/accepted.json is not JSON");
    json.as_array()
        .expect("released/accepted.json is not a list")
        .iter()
        .filter_map(|entry| {
            entry.get("fault").and_then(Json::as_str).map(|fault| {
                fault
                    .split(SEPARATOR)
                    .next()
                    .unwrap_or("")
                    .trim()
                    .to_string()
            })
        })
        .collect()
}

/// What to do, printed after each fault, in the same words as the other
/// sides (`interfaces/scripts/promise.ts`). It is not part of the fault: an
/// entry in `accepted.json` copied with it is read without it.
const WHAT_TO_DO: &str = "put the code back, or before 1.0.0 add the line to released/accepted.json with a reason and a \"Breaking\" entry in the changelog";
const SEPARATOR: &str = "  ← ";

fn git(args: &[&str]) -> Option<(i32, Vec<u8>)> {
    let out = std::process::Command::new("git")
        .args(args)
        .current_dir(repository())
        .stderr(std::process::Stdio::null())
        .output()
        .ok()?;
    Some((out.status.code().unwrap_or(-1), out.stdout))
}

/// `released/cli.json` against the release (spec §8, as corrected; the same rule as
/// `recordAgainstRelease` in `kotlin/promise`): the bytes at the tag
/// `v<released/version>` when it exists, here or on `origin`; what
/// `LOTEK_RELEASED=write` writes when `origin` has no such tag, as in the release
/// pull request; and one note when `origin` cannot be asked.
fn record(text: &str) -> Option<String> {
    let version = std::fs::read_to_string(released().join("version")).unwrap();
    let tag = format!("v{}", version.trim());
    let local = matches!(
        git(&["rev-parse", "-q", "--verify", &format!("refs/tags/{tag}")]),
        Some((0, _))
    );
    let tagged = local
        || match git(&[
            "ls-remote",
            "--exit-code",
            "--tags",
            "origin",
            &format!("refs/tags/{tag}"),
        ]) {
            Some((0, _)) => {
                if !matches!(
                    git(&["fetch", "-q", "--depth=1", "origin", "tag", &tag]),
                    Some((0, _))
                ) {
                    println!("promise › record: {tag} is on origin but could not be fetched, so released/cli.json was not compared with it.");
                    return None;
                }
                true
            }
            Some((2, _)) => false,
            _ => {
                println!("promise › record: origin could not be asked for {tag}, so released/cli.json was not compared with the release.");
                return None;
            }
        };
    if tagged {
        println!("promise › record: released/cli.json compared with the release {tag}.");
        return match git(&["show", &format!("{tag}:released/cli.json")]) {
            Some((0, bytes)) if bytes == text.as_bytes() => None,
            Some((0, _)) => Some(format!(
                "promise › record › released/cli.json: differs from the file at {tag}"
            )),
            _ => Some(format!(
                "promise › record › released/cli.json: is not in {tag}"
            )),
        };
    }
    println!("promise › record: released/cli.json compared with what LOTEK_RELEASED=write writes, since {tag} is not tagged yet.");
    (text != written()).then(|| {
        "promise › record › released/cli.json: differs from what LOTEK_RELEASED=write writes"
            .to_string()
    })
}

#[test]
fn every_command_line_the_last_release_accepted_is_accepted() {
    // The colour contract `theme` knows its flags from, as the hosts give it.
    std::env::set_var("LOTEK_PACKAGE", repository().join("interfaces"));
    if std::env::var("LOTEK_RELEASED").as_deref() == Ok("write") {
        let text = written();
        std::fs::create_dir_all(released()).unwrap();
        std::fs::write(released().join("cli.json"), &text).unwrap();
        let (_, counts) = lines();
        println!("Wrote released/cli.json: {counts}");
        return;
    }
    if !released().join("version").is_file() {
        println!(
            "promise › cli: no record yet. prepare-version writes the first one, at 1.0.0-rc.1."
        );
        return;
    }
    let mut faults = Vec::new();
    match std::fs::read_to_string(released().join("cli.json")) {
        Err(_) => faults.push("promise › cli › released/cli.json is missing".to_string()),
        Ok(text) => {
            let json = parse(&text).expect("released/cli.json is not JSON");
            let lines = json
                .get("lines")
                .and_then(Json::as_array)
                .expect("released/cli.json has no lines");
            assert!(
                !lines.is_empty(),
                "released/cli.json has no command lines, so nothing was checked"
            );
            for line in lines {
                let words: Vec<String> = line
                    .as_array()
                    .unwrap()
                    .iter()
                    .map(|w| w.as_str().unwrap().to_string())
                    .collect();
                if let Err(message) = lotek::parse(&words) {
                    faults.push(format!(
                        "promise › cli › lotek {}: {}",
                        words.join(" "),
                        message.lines().next().unwrap_or("")
                    ));
                }
            }
            println!(
                "promise › cli: {} released command lines through the parsing of the command line.",
                lines.len()
            );
            if let Some(fault) = record(&text) {
                faults.push(fault);
            }
        }
    }
    // A hand edit of the record is never accepted: the record is what the release was.
    let accepted: Vec<String> = accepted()
        .into_iter()
        .filter(|f| !f.starts_with("promise › record ›"))
        .collect();
    let mut matched: Vec<&String> = faults.iter().filter(|f| accepted.contains(f)).collect();
    matched.sort();
    matched.dedup();
    let build = repository().join("build");
    std::fs::create_dir_all(&build).unwrap();
    std::fs::write(
        build.join("promise-matched-cli.txt"),
        matched.iter().map(|f| format!("{f}\n")).collect::<String>(),
    )
    .unwrap();
    for fault in &matched {
        println!("accepted: {fault}");
    }
    let left: Vec<&String> = faults.iter().filter(|f| !accepted.contains(f)).collect();
    assert!(
        left.is_empty(),
        "{} broken promises:\n{}\n",
        left.len(),
        left.iter()
            .map(|f| format!("{f}{SEPARATOR}{WHAT_TO_DO}"))
            .collect::<Vec<_>>()
            .join("\n")
    );
}
