//! `lotek theme`: a colour theme from your brand colours, font and shape.
//!
//! ```bash
//! lotek theme --accent=#7c3aed --danger=#b3261e --out=theme.css
//! lotek theme lotek.theme.json --out=theme.css
//! ```
//!
//! The core builds the theme, and the promises hold by construction. If a
//! pair still fails, the run exits with an error rather than delivering a
//! theme that looks right. A flag or a key that does not exist stops the run:
//! a typo must not look as if the command did what you asked.

use crate::output::{error, fail, log, shown};
use crate::{unknown_flags, without_value, Arguments, Flag};
use lotek_core::json::{parse, Json};
use lotek_core::theme::contract::contract;
use lotek_core::theme::{
    block_value_keys, build_theme, check_recipe, moved_keys, moved_sentence, Brand, RecipeKind,
};

/// The order the colour flags are listed in, as in `lotek --help`. Which
/// families exist is the contract's to say, not this list's.
const SHOWN: [&str; 9] = [
    "accent", "danger", "success", "warning", "neutral", "visited", "brand1", "brand2", "brand3",
];

/// The flags for the keys in `typography` and `shape` that have one, as the
/// flag and the path of the key. The flag is the path without the block,
/// written with hyphens: `buttonBorderWidth` is `--button-border-width`, and
/// `weights.button` is `--weights-button`. Which keys there are is the
/// core's to say. The other weights and the line heights are set only from
/// a file.
fn block_flags() -> Vec<(String, Vec<&'static str>)> {
    block_value_keys()
        .into_iter()
        .map(|path| (flag_of(&path[1..]), path))
        .collect()
}

/// The path of a key as a flag: `weights`, `button` as `weights-button`.
fn flag_of(path: &[impl AsRef<str>]) -> String {
    path.iter()
        .map(|segment| hyphenated(segment.as_ref()))
        .collect::<Vec<_>>()
        .join("-")
}

/// Sets a key by its path, in the objects between, which are made where the
/// file has none.
fn set_at(object: &mut Object, path: &[&str], value: Json) {
    match path {
        [] => {}
        [key] => set(object, key, value),
        [key, rest @ ..] => {
            let mut inner = keys_of(object.iter().find(|(k, _)| k == key).map(|(_, v)| v));
            set_at(&mut inner, rest, value);
            set(object, key, Json::Object(inner));
        }
    }
}

/// `buttonBorderWidth` as `button-border-width`.
fn hyphenated(key: &str) -> String {
    let mut flag = String::new();
    for c in key.chars() {
        if c.is_ascii_uppercase() {
            flag.push('-');
            flag.push(c.to_ascii_lowercase());
        } else {
            flag.push(c);
        }
    }
    flag
}

type Object = Vec<(String, Json)>;

fn set(object: &mut Object, key: &str, value: Json) {
    match object.iter_mut().find(|(k, _)| k == key) {
        Some(existing) => existing.1 = value,
        None => object.push((key.to_string(), value)),
    }
}

/// The keys a block of the recipe file has, to set the flags on top of. A
/// block that is not an object has none: the core says what it is.
fn keys_of(value: Option<&Json>) -> Object {
    match value {
        Some(Json::Object(entries)) => entries.clone(),
        _ => Vec::new(),
    }
}

/// The recipe in a JSON file, or an explanation and an error code.
fn read_recipe(file: &str) -> Object {
    let path = shown(file);
    let Ok(bytes) = std::fs::read(file) else {
        fail(&format!(
            "File not found: \"{path}\".\n\nGive a JSON file with the colours, or set them as flags. See `lotek --help`.\n"
        ));
    };
    match parse(&String::from_utf8_lossy(&bytes)) {
        Ok(Json::Object(entries)) => entries,
        // `null`, a list and a text are all valid JSON, and none of them is
        // a recipe. The core says so, and the file is named before it.
        Ok(other) => {
            crate::package::load_contract();
            let said: Vec<String> = check_recipe(&other)
                .into_iter()
                .map(|p| p.message)
                .collect();
            fail(&format!("\"{path}\": {}\n", said.join(" ")))
        }
        Err(reason) => fail(&format!("\"{path}\" is not valid JSON: {reason}\n")),
    }
}

/// What became of each brand colour, as the lines the run writes: the
/// core's summary, and its reasons under it. The sentences are the core's.
fn brand_lines(brands: &[Brand]) -> Vec<String> {
    let mut lines = Vec::new();
    for brand in brands {
        lines.push(brand.summary.clone());
        lines.extend(brand.reasons.iter().map(|reason| format!("  {reason}")));
    }
    lines
}

/// The flags `lotek theme` reads: a colour family for each one the contract
/// has, a key of `typography` and `shape` for each one that has a flag, and
/// `out`. The flag, the recipe key and the family have the same name, and
/// the contract says which exist. `SHOWN` is only the order they are listed
/// in when a flag is unknown, the one in the help text. A family the
/// contract has and `SHOWN` lacks comes after them. The colour contract must
/// be loaded.
fn known() -> Vec<String> {
    let contract = contract();
    let families = || contract.families.iter().map(String::as_str);
    SHOWN
        .into_iter()
        .filter(|shown| families().any(|family| family == *shown))
        .chain(families().filter(|family| !SHOWN.contains(family)))
        .map(str::to_string)
        .chain(block_flags().into_iter().map(|(flag, _)| flag))
        .chain(["out".to_string()])
        .collect()
}

/// The flags `lotek theme` reads, all with a value. Reads the colour
/// contract from the package.
pub fn flags() -> Vec<Flag> {
    crate::package::load_contract();
    known().iter().map(|name| Flag::value(name)).collect()
}

/// One recipe at most, and every flag with a value.
fn shape(arguments: &Arguments) -> Result<(), String> {
    // `--out theme.css` without an equals sign was read as two file names
    // after the recipe. The theme then went to standard output, and no file
    // was written.
    without_value(arguments)?;
    if arguments.files.len() > 1 {
        let files: Vec<String> = arguments
            .files
            .iter()
            .map(|f| format!("\"{}\"", shown(f)))
            .collect();
        return Err(format!(
            "A theme is built from one recipe, but got {} files: {}.\n\nMerge them into one JSON file, or set the rest as flags. See `lotek --help`.\n",
            files.len(),
            files.join(", ")
        ));
    }
    Ok(())
}

/// The flags against the ones the theme has: a flag for a key that has moved
/// is told where it went, and an unknown one is refused. The colour contract
/// must be loaded.
fn known_flags(arguments: &Arguments) -> Result<(), String> {
    let flags = block_flags();
    // A flag for a key that has moved: the core says where the key went, and
    // this says what the flag is now. It is not left to "unknown flag".
    for (old, new) in moved_keys() {
        let old_flag = flag_of(&old[1..]);
        let new_flag = flags
            .iter()
            .find(|(_, path)| path.iter().eq(new.iter()))
            .map(|(flag, _)| flag.as_str());
        if let (Some(sentence), Some(new_flag), Some(_)) =
            (moved_sentence(&old), new_flag, arguments.flag(&old_flag))
        {
            return Err(format!(
                "{sentence} The flag is --{new_flag}, not --{old_flag}.\n\nFull overview: lotek --help\n"
            ));
        }
    }
    let known = known();
    let known: Vec<&str> = known.iter().map(String::as_str).collect();
    unknown_flags(arguments, &known)
}

/// The arguments as `lotek theme` takes them, or what it says when it does
/// not. The recipe file is read when the theme is built.
pub fn accepts(arguments: &[String]) -> Result<(), String> {
    let arguments = Arguments::read(arguments);
    shape(&arguments)?;
    crate::package::load_contract();
    known_flags(&arguments)
}

pub fn run(arguments: &[String]) {
    let arguments = Arguments::read(arguments);
    if let Err(message) = shape(&arguments) {
        fail(&message);
    }
    let recipe: Object = match arguments.files.first() {
        Some(path) => read_recipe(path),
        None => Vec::new(),
    };
    let from_file = Json::Object(recipe.clone());

    // The keys in the recipe file, which can come from another repository,
    // where a typo is harder to spot than one on the command line. The core
    // knows the keys, and is asked before the flags are, so a mistake in the
    // recipe is reported before an unknown flag.
    crate::package::load_contract();
    let in_file = check_recipe(&from_file);
    let unknown = in_file
        .iter()
        .any(|problem| problem.kind == RecipeKind::Unknown);
    if unknown {
        // The core's own refusal of the file as it is: it names every key
        // the recipe does not have.
        let refusal = build_theme(&from_file).err().unwrap_or_default();
        fail(&format!("{refusal}\n\nFull overview: lotek --help\n"));
    }

    // The flags after the recipe, so a mistake in the recipe is reported first.
    if let Err(message) = known_flags(&arguments) {
        fail(&message);
    }
    let contract = contract();
    let flags = block_flags();

    // The recipe goes to the core as it is written, and a flag wins over the
    // same key in the file.
    let mut input = recipe;
    for family in &contract.families {
        if let Some(v) = arguments.flag(family) {
            set(&mut input, family, Json::String(v.to_string()));
        }
    }
    for block in ["typography", "shape"] {
        let mut keys = keys_of(from_file.get(block));
        let mut flagged = false;
        for (flag, path) in flags.iter().filter(|(_, path)| path[0] == block) {
            if let Some(v) = arguments.flag(flag) {
                set_at(&mut keys, &path[1..], Json::String(v.to_string()));
                flagged = true;
            }
        }
        // A block of the file the core refuses is left as it is, for the
        // core to refuse: a flag does not paper over it. Whether it does is
        // the core's to say. Any other block is an object or not given, and
        // the flags are set on the keys it has.
        let broken = in_file.iter().any(|problem| {
            problem.kind == RecipeKind::Refused
                && (problem.path == [block.to_string()]
                    || problem.path == [block.to_string(), "weights".to_string()])
        });
        if flagged && !broken {
            set(&mut input, block, Json::Object(keys));
        }
    }

    let theme = match build_theme(&Json::Object(input)) {
        Ok(theme) => theme,
        // The core says what is wrong, and what a colour is where that is
        // the mistake. Nothing is added here.
        Err(message) => fail(&format!("\n{message}\n")),
    };

    if !theme.violations.is_empty() {
        let lines: Vec<String> = theme
            .violations
            .iter()
            .map(|v| format!("  {}", v.summary()))
            .collect();
        fail(&format!(
            "\nThe theme does not meet the contrast requirement:\n\n{}\n",
            lines.join("\n")
        ));
    }

    let became = brand_lines(&theme.brands);
    for line in &became {
        error(line);
    }

    match arguments.flag("out") {
        Some(path) => {
            if let Err(e) = std::fs::write(path, &theme.css) {
                fail(&format!("Could not write {}: {e}", shown(path)));
            }
            // The blank line sets the message apart when it stands alone.
            // After the lines about the brand colours it belongs with them.
            error(&format!(
                "{}Wrote {}. {} colours in each theme, every promise holds.",
                if became.is_empty() { "\n" } else { "" },
                shown(path),
                theme.light.len()
            ));
        }
        None => log(&theme.css),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_flag_is_its_recipe_key_written_with_hyphens() {
        assert_eq!(
            block_flags(),
            [
                ("font-family".to_string(), vec!["typography", "fontFamily"]),
                (
                    "weights-button".to_string(),
                    vec!["typography", "weights", "button"]
                ),
                ("button-radius".to_string(), vec!["shape", "buttonRadius"]),
                ("field-radius".to_string(), vec!["shape", "fieldRadius"]),
                ("surface-radius".to_string(), vec!["shape", "surfaceRadius"]),
                (
                    "button-border-width".to_string(),
                    vec!["shape", "buttonBorderWidth"]
                ),
            ]
        );
    }

    #[test]
    fn the_help_lists_every_flag_of_theme_and_no_other() {
        let section = crate::HELP
            .split("\n  theme ")
            .nth(1)
            .expect("the help has a section for theme");
        let section = &section[..section.find("\n\n").unwrap_or(section.len())];
        let listed: Vec<String> = section
            .lines()
            .filter_map(|line| line.trim().strip_prefix("--"))
            .filter_map(|line| line.split_once('=').map(|(name, _)| name.to_string()))
            .collect();
        let known: Vec<String> = SHOWN
            .iter()
            .map(|family| family.to_string())
            .chain(block_flags().into_iter().map(|(flag, _)| flag))
            .chain(["out".to_string()])
            .collect();
        assert_eq!(listed, known);
    }
}
