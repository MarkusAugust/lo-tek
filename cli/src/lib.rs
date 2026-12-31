//! The LO-TEK command line.
//!
//! Written once, and run wherever you are: as an executable from
//! `cargo install`, as a WASI module in Node (`npx @lo-tek/interfaces`), on
//! the JVM with Chicory (`java -jar`) and in wasmtime. The answers, texts and
//! exit codes are the same everywhere, and they were the same as in `cli.ts`
//! when it was written in TypeScript.
//!
//! A finding is printed as `file:line:column: error: message [rule]`, like a
//! compiler, and one finding is enough to exit with an error.
//!
//! It is a library with a thin `main.rs`, so a test can reach [parse] and
//! [flags]: `tests/released.rs` holds every command line the last release
//! accepted to what the arguments are read as now.

mod agent;
mod check;
mod check_theme;
mod fetch;
mod lookup;
mod lsp;
mod manifest;
mod output;
mod package;
mod takeover;
mod theme;

use output::{fail, log};

/// What the command can do, on one screen.
pub const HELP: &str = r#"lotek <command>

  check <file|address…> Checks the markup against LO-TEK, as the editor does.
                       Without files, standard input is read. One error
                       or warning gives an error code, and an info does not.
                       An address is fetched and checked as a whole page:
                       every id referred to must exist, and every field must
                       be wired. Each file is
                       checked against the manifest nearest to it, in
                       build/lotek/ or in node_modules, as lsp finds it,
                       with the package's own as a fallback. In a .ts or .js
                       file the HTML in the strings is checked
    --rendered         Check files and standard input as whole pages too
    --manifest=<file>  Also check a taken-over component, with the fragment
                       lotek takeover wrote next to the copy
    --css=<file>       Also check that the style sheets style the markup: a
                       class without a style sheet, and a value without a rule

  check-theme <file…>  Checks that a colour theme keeps the contrast promises.
                       Reads the --lt-color-* values in each block and says
                       which cell fails. One violation gives an error code

  agent                Writes the rulebook for coding agents to standard
    --framework=<name> output. No file is written anywhere. Without the flag,
                       the environment is read from package.json. Names:
                       astro, bundles, datastar, html, kotlin, react,
                       templates.
                       Vue, Svelte, Solid and Lit share "bundles"

  takeover <component> Copies the source of one component into the project,
                       with a new name (app-…), so it is yours to change
    --out=<folder>     Where the copy goes. Default: src/lotek
    --overwrite        Overwrite a copy that already exists, and a
                       support file in the folder that differs, as
                       lotek-shared.ts. The old one is kept with .old

  lsp                  The language server for editors, over standard input
                       and output. Reads the manifest in build/lotek/ or in
                       node_modules, with the package's own as a fallback

  manifest             Writes the manifest the check uses, with the fragments
    --manifest=<file>  from lotek takeover added
    --out=<file>       Write to a file instead of standard output

  theme                Builds a theme from your brand colours, font and shape
    --accent=<colour>              Links, buttons and focus
    --danger=<colour>              Errors and deletion
    --success=<colour>             Confirmations
    --warning=<colour>             Warnings
    --neutral=<colour>             Text and surfaces
    --visited=<colour>             Visited links
    --brand1=<colour>              Brand colour for surfaces and categories
    --brand2=<colour>              Second brand colour
    --brand3=<colour>              Third brand colour
    --font-family=<stack>          The font stack the theme uses
    --weights-button=<weight>      Font weight of the button text
    --button-radius=<size>         Corners on button, pagination, skip link
                                   and the places in the navigation
    --field-radius=<size>          Corners on input, text area and select
    --surface-radius=<size>        Corners on card, dialog, popover, alert,
                                   accordion, error summary, file upload,
                                   session timeout, suggestion list, toast,
                                   tooltip, term and navigation menu
    --button-border-width=<size>   Border width of the button
    --out=<file>                   Write to a file instead of standard output

Colours are written in hexadecimal, for example #7c3aed. A flag is the key
in the recipe, written with hyphens. The theme can also be read from a JSON
file, which is the only place for the other weights and the line heights:
lotek theme lotek.theme.json

--help after a command shows its part of this text, and --version the
version of LO-TEK.

The manifest, the colour contract, the rulebooks and the components are read
from @lo-tek/interfaces in node_modules, or from the folder LOTEK_PACKAGE
points to.

Examples:
  npx @lo-tek/interfaces check templates/*.html
  npx @lo-tek/interfaces check http://localhost:8080/form
  curl -s http://localhost:8080/form | npx @lo-tek/interfaces check --rendered
  npx @lo-tek/interfaces agent
  npx @lo-tek/interfaces takeover button --out=src/ui
  npx @lo-tek/interfaces theme --accent=#7c3aed --danger=#b3261e \
    --success=#2b6940 --warning=#8a5a00 --out=theme.css
"#;

/// Asks for the help anywhere in the arguments. `help` is a word, and may be a
/// file, so it only does as the first one.
const HELP_FLAGS: [&str; 2] = ["--help", "-h"];
const VERSION_FLAGS: [&str; 2] = ["--version", "-V"];
pub const COMMANDS: [&str; 7] = [
    "agent",
    "check",
    "check-theme",
    "takeover",
    "theme",
    "manifest",
    "lsp",
];

/// The flags with an equals sign, `--name=value`, and the rest as files.
///
/// A hyphen is part of the name: flags like `--button-radius` are otherwise
/// read as a file. Digits too: `--brand1` was read as a file name.
pub struct Arguments {
    pub flags: Vec<(String, String)>,
    pub files: Vec<String>,
}

impl Arguments {
    pub fn read(arguments: &[String]) -> Self {
        let mut flags: Vec<(String, String)> = Vec::new();
        let mut files = Vec::new();
        for part in arguments {
            match flag(part) {
                Some((name, value)) => match flags.iter_mut().find(|(n, _)| *n == name) {
                    Some(existing) => existing.1 = value,
                    None => flags.push((name, value)),
                },
                None => files.push(part.clone()),
            }
        }
        Arguments { flags, files }
    }

    pub fn flag(&self, name: &str) -> Option<&str> {
        self.flags
            .iter()
            .find(|(n, _)| n == name)
            .map(|(_, v)| v.as_str())
    }

    /// Whether a switch was given: a flag without a value, such as
    /// `--overwrite`, which is taken out of the files. A switch with a value
    /// is refused, since `--overwrite=no` would read as if the value
    /// mattered.
    pub fn switch(&mut self, name: &str) -> Result<bool, String> {
        if self.flag(name).is_some() {
            return Err(takes_no_value(name));
        }
        let bare = format!("--{name}");
        let before = self.files.len();
        self.files.retain(|file| *file != bare);
        Ok(self.files.len() != before)
    }

    /// The first "flag" without a value, like `--out src/ui`, which would
    /// otherwise be read as two file names.
    pub fn without_value(&self) -> Option<&str> {
        self.files
            .iter()
            .find(|f| f.starts_with("--"))
            .map(String::as_str)
    }
}

/// `/^--([a-z0-9-]+)=(.+)$/`
fn flag(part: &str) -> Option<(String, String)> {
    let rest = part.strip_prefix("--")?;
    let (name, value) = rest.split_once('=')?;
    let name_ok = !name.is_empty()
        && name
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');
    // `.` in a regular expression does not match a line break.
    let value_ok = !value.is_empty() && !value.contains(['\n', '\r', '\u{2028}', '\u{2029}']);
    (name_ok && value_ok).then(|| (name.to_string(), value.to_string()))
}

/// What a switch given a value is told.
pub fn takes_no_value(name: &str) -> String {
    format!("--{name} takes no value.\n\nWrite --{name}, without an equals sign.\n")
}

/// A flag without a value, which is refused.
pub fn without_value(arguments: &Arguments) -> Result<(), String> {
    match arguments.without_value() {
        Some(flag) => Err(no_value(flag)),
        None => Ok(()),
    }
}

/// What a flag that wants a value is told without one.
pub fn no_value(flag: &str) -> String {
    format!(
        "\"{flag}\" has no value.\n\nWrite {flag}=<value>, with an equals sign and no spaces.\n"
    )
}

/// Flags the command does not know, which are refused. A typo like
/// `--outt=src/ui` must not look as if the command did what you asked.
pub fn unknown_flags(arguments: &Arguments, known: &[&str]) -> Result<(), String> {
    let unknown: Vec<String> = arguments
        .flags
        .iter()
        .map(|(n, _)| n.as_str())
        .filter(|n| !known.contains(n))
        .map(|n| format!("--{n}"))
        .collect();
    if unknown.is_empty() {
        return Ok(());
    }
    Err(unknown_flag(&unknown, known))
}

/// What an unknown flag is told, with the ones the command knows.
pub fn unknown_flag(unknown: &[String], known: &[&str]) -> String {
    let all: Vec<String> = known.iter().map(|n| format!("--{n}")).collect();
    format!(
        "Unknown flag: {}\n\nKnown flags: {}\n\nFull overview: lotek --help\n",
        unknown.join(", "),
        all.join(", ")
    )
}

/// A flag a command reads: its name, and whether it takes a value
/// (`--out=<file>`) or is a switch (`--overwrite`). A hidden one is not in
/// `lotek --help`: it is for the program that runs the command, not for a
/// person, and is not promised.
pub struct Flag {
    pub name: String,
    pub value: bool,
    pub hidden: bool,
}

impl Flag {
    pub fn value(name: &str) -> Flag {
        Flag {
            name: name.to_string(),
            value: true,
            hidden: false,
        }
    }

    pub fn switch(name: &str) -> Flag {
        Flag {
            name: name.to_string(),
            value: false,
            hidden: false,
        }
    }

    pub fn hidden(self) -> Flag {
        Flag {
            hidden: true,
            ..self
        }
    }
}

/// The flags each command reads. Each command refuses every other flag, by
/// this list, so it is also what the command accepts.
pub fn flags(command: &str) -> Vec<Flag> {
    match command {
        "agent" => agent::flags(),
        "check" => check::flags(),
        "check-theme" => Vec::new(),
        "takeover" => takeover::flags(),
        "manifest" => manifest::flags(),
        "lsp" => lsp::flags(),
        "theme" => theme::flags(),
        _ => Vec::new(),
    }
}

/// The names of the flags that take a value, for [unknown_flags].
pub fn value_flags(flags: &[Flag]) -> Vec<&str> {
    flags
        .iter()
        .filter(|f| f.value)
        .map(|f| f.name.as_str())
        .collect()
}

/// Whether the command line takes these arguments, read as `main` reads
/// them, before anything is done: `Err` with what it says when it refuses
/// them. Nothing is read from the disk but the colour contract `theme`
/// knows its flags from.
pub fn parse(arguments: &[String]) -> Result<(), String> {
    if asks_for_help(arguments) || VERSION_FLAGS.contains(&arguments[0].as_str()) {
        return Ok(());
    }
    command(arguments)?;
    let rest = &arguments[1..];
    match arguments[0].as_str() {
        "agent" => agent::accepts(rest),
        "check" => check::accepts(rest),
        "check-theme" => check_theme::accepts(rest),
        "takeover" => takeover::accepts(rest),
        "manifest" => manifest::accepts(rest),
        "lsp" => lsp::accepts(rest),
        "theme" => theme::accepts(rest),
        _ => unreachable!("every command in COMMANDS has an arm"),
    }
}

/// The command, which comes first and is one of [COMMANDS].
fn command(arguments: &[String]) -> Result<(), String> {
    let first = arguments[0].as_str();
    // A flag first is not taken as `theme`. Then every flag before a
    // command would belong to the theme, and no flag could ever be for all
    // the commands.
    if first.starts_with('-') {
        return Err(format!(
            "A command comes before the flags, as in: {}\n\n{HELP}",
            command_first(arguments)
        ));
    }
    if !COMMANDS.contains(&first) {
        return Err(format!("Unknown command \"{first}\".\n\n{HELP}"));
    }
    Ok(())
}

/// The help for one command, in the words of [HELP]: its lines, a paragraph
/// that names it, as the one on the theme's JSON file, and its examples.
/// `lotek takeover --help` printed the help for every command.
pub fn command_help(command: &str) -> String {
    let paragraphs: Vec<&str> = HELP.split("\n\n").collect();
    let own = paragraphs
        .iter()
        .find(|p| p.starts_with(&format!("  {command} ")))
        .map_or(String::new(), |p| format!("{p}\n\n"));
    let about = paragraphs
        .iter()
        .filter(|p| !p.starts_with(' ') && !p.starts_with("Examples:"))
        .filter(|p| p.contains(&format!("lotek {command} ")))
        .map(|p| format!("{p}\n\n"))
        .collect::<String>();
    // An example is a line, or two when the first ends with a backslash.
    let mut examples = String::new();
    let mut continued = false;
    for line in HELP.lines() {
        let named = format!("npx @lo-tek/interfaces {command}");
        let example = line
            .split_once(&named)
            .is_some_and(|(_, after)| after.is_empty() || after.starts_with(' '));
        if continued || example {
            examples.push_str(line);
            examples.push('\n');
            continued = line.ends_with('\\');
        }
    }
    if !examples.is_empty() {
        examples = format!("Examples:\n{examples}\n");
    }
    format!("lotek {command}\n\n{own}{about}{examples}Full overview: lotek --help\n")
}

fn asks_for_help(arguments: &[String]) -> bool {
    match arguments.first() {
        None => true,
        Some(first) => {
            first == "help" || arguments.iter().any(|a| HELP_FLAGS.contains(&a.as_str()))
        }
    }
}

/// The version of the package the command reads, since the command itself has
/// none: the same program is in every version of it.
fn version() -> String {
    let found = package::dir().and_then(|_| {
        let manifest = lotek_core::json::parse(&package::manifest()).ok()?;
        Some(manifest.get("version")?.as_str()?.to_string())
    });
    match found {
        Some(version) => format!("lotek {version}"),
        None => "lotek, without @lo-tek/interfaces, which has the version".to_string(),
    }
}

/// The arguments with the command first: the one that is among them, as in
/// `lotek --rendered check page.html`, or `theme`, which was run when there
/// was none.
fn command_first(arguments: &[String]) -> String {
    let command = arguments
        .iter()
        .position(|a| COMMANDS.contains(&a.as_str()));
    let mut ordered: Vec<&str> = arguments.iter().map(String::as_str).collect();
    match command {
        Some(at) => {
            let name = ordered.remove(at);
            ordered.insert(0, name);
        }
        None => ordered.insert(0, "theme"),
    }
    format!("lotek {}", ordered.join(" "))
}

pub fn main() {
    // A WASI module starts in the folder `/`, so a relative path like
    // `package.json` would have been read from the root. The host says where
    // the working directory is, and the module goes there before anything
    // else.
    if let Ok(directory) = std::env::var("LOTEK_WORKDIR") {
        // A network folder on Windows (`\\\\server\\…`) is not open to the
        // module. It should be told so, not get "File not found" afterwards.
        if let Err(reason) = std::env::set_current_dir(&directory) {
            output::error(&format!(
                "Warning: the command line cannot go to the working directory \"{directory}\" ({reason}). Relative paths are read from the root. Use absolute paths, or run from a folder on a drive."
            ));
        }
    }
    let arguments: Vec<String> = std::env::args().skip(1).collect();

    // Without arguments, or when someone asks for help, the command says what
    // it can do. Here and not in each command: `agent -h` wrote the rulebook,
    // and `lsp --help` waited for an editor.
    if asks_for_help(&arguments) {
        match arguments.first().filter(|c| COMMANDS.contains(&c.as_str())) {
            Some(command) => output::write(&command_help(command)),
            None => log(HELP),
        }
        std::process::exit(0);
    }
    let first = arguments[0].as_str();
    if VERSION_FLAGS.contains(&first) {
        log(&version());
        std::process::exit(0);
    }
    if let Err(message) = command(&arguments) {
        fail(&message);
    }

    let rest = &arguments[1..];
    match first {
        "agent" => agent::run(rest),
        "check" => check::run(rest),
        "check-theme" => check_theme::run(rest),
        "takeover" => takeover::run(rest),
        "manifest" => manifest::run(rest),
        "lsp" => lsp::run(rest),
        "theme" => theme::run(rest),
        _ => unreachable!("every command in COMMANDS has an arm"),
    }
    std::process::exit(0);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_flag_first_is_answered_with_the_command_first() {
        let args = |list: &[&str]| list.iter().map(|a| a.to_string()).collect::<Vec<_>>();
        assert_eq!(
            command_first(&args(&["--accent=#7c3aed"])),
            "lotek theme --accent=#7c3aed"
        );
        assert_eq!(
            command_first(&args(&["--rendered", "check", "page.html"])),
            "lotek check --rendered page.html"
        );
    }

    #[test]
    fn reads_flags_like_the_regular_expression() {
        assert_eq!(
            flag("--button-radius=4px"),
            Some(("button-radius".into(), "4px".into()))
        );
        assert_eq!(
            flag("--brand1=#fff"),
            Some(("brand1".into(), "#fff".into()))
        );
        assert_eq!(
            flag("--neutral=a=b"),
            Some(("neutral".into(), "a=b".into()))
        );
        assert_eq!(flag("--Accent=#fff"), None);
        assert_eq!(flag("--out="), None);
        assert_eq!(flag("--out"), None);
        assert_eq!(flag("theme.json"), None);
    }

    #[test]
    fn help_is_asked_for_anywhere_but_the_word_only_first() {
        let asks =
            |list: &[&str]| asks_for_help(&list.iter().map(|w| w.to_string()).collect::<Vec<_>>());
        assert!(asks(&[]));
        assert!(asks(&["help"]));
        assert!(asks(&["-h"]));
        assert!(asks(&["check", "a.html", "--help"]));
        assert!(asks(&["lsp", "-h"]));
        assert!(!asks(&["check", "help"]));
        assert!(!asks(&["lsp", "--stdio"]));
    }

    /// `lotek takeover --help` printed the help for every command, and the
    /// flags of `takeover` were somewhere in the middle of it.
    #[test]
    fn each_command_has_its_own_help_in_the_words_of_the_whole() {
        for command in COMMANDS {
            let help = command_help(command);
            assert!(
                help.starts_with(&format!("lotek {command}\n\n  {command} ")),
                "{help}"
            );
            assert!(help.ends_with("Full overview: lotek --help\n"), "{help}");
            for line in help.lines().filter(|l| !l.is_empty()) {
                assert!(
                    HELP.lines().any(|h| h == line)
                        || line == format!("lotek {command}")
                        || line == "Full overview: lotek --help",
                    "{command}: \"{line}\" is not in the help"
                );
            }
            for other in COMMANDS.iter().filter(|c| **c != command) {
                assert!(
                    !help.contains(&format!("\n  {other} ")),
                    "the help for {command} has {other}: {help}"
                );
            }
        }
        let takeover = command_help("takeover");
        assert!(takeover.contains("--overwrite"), "{takeover}");
        assert!(
            takeover.contains("  npx @lo-tek/interfaces takeover button --out=src/ui\n"),
            "{takeover}"
        );
        assert!(!takeover.contains("--accent"), "{takeover}");
        // The theme's own paragraph and the example on two lines.
        let theme = command_help("theme");
        assert!(theme.contains("lotek theme lotek.theme.json"), "{theme}");
        assert!(theme.contains("--success=#2b6940"), "{theme}");
        assert!(command_help("agent").contains("  npx @lo-tek/interfaces agent\n"));
        let check = command_help("check");
        assert!(
            check.contains("curl -s http://localhost:8080/form"),
            "{check}"
        );
        assert!(!check.contains("--accent"), "{check}");
    }

    #[test]
    fn a_switch_is_a_flag_without_a_value() {
        let words = |list: &[&str]| list.iter().map(|w| w.to_string()).collect::<Vec<_>>();
        let mut given = Arguments::read(&words(&["button", "--overwrite", "--out=src/ui"]));
        assert_eq!(given.switch("overwrite"), Ok(true));
        assert_eq!(given.files, ["button"]);
        assert_eq!(given.without_value(), None);
        let mut left_out = Arguments::read(&words(&["button", "--out=src/ui"]));
        assert_eq!(left_out.switch("overwrite"), Ok(false));
        assert_eq!(left_out.files, ["button"]);
    }
}
