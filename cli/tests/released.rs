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
            // The record against what this version writes, in the release itself (spec §8).
            let version = std::fs::read_to_string(released().join("version")).unwrap();
            let package = parse(
                &std::fs::read_to_string(repository().join("interfaces/package.json")).unwrap(),
            )
            .unwrap();
            // The release itself, as `prepare-version` leaves it: the same version, and nothing
            // under "Unreleased". The versions alone are equal until the next release is prepared.
            let changelog =
                std::fs::read_to_string(repository().join("interfaces/CHANGELOG.md")).unwrap();
            let unreleased = changelog
                .split_once("## Unreleased\n")
                .map_or("", |(_, after)| after);
            let empty = unreleased
                .lines()
                .take_while(|l| !l.starts_with("## "))
                .all(|l| l.trim().is_empty());
            if empty && package.get("version").and_then(Json::as_str) == Some(version.trim()) {
                if text != written() {
                    faults.push("promise › record › released/cli.json: differs from what LOTEK_RELEASED=write writes".to_string());
                }
                println!("promise › record: released/cli.json compared with what LOTEK_RELEASED=write writes, since released/version is the version.");
            }
        }
    }
    let accepted = accepted();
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
