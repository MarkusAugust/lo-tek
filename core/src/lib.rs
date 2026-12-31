//! LO-TEK's diagnostics, one implementation for every host language.
//!
//! The core compiles to a WebAssembly module without imports. The same file
//! runs in Node, Bun and the browser, on the JVM through Chicory, and in
//! every other language that has a WebAssembly runtime.
//!
//! The interface is the smallest one every runtime understands, without
//! binding tools:
//!
//! 1. `alloc(length)` gives a pointer to a region of the module's memory.
//! 2. The host writes the HTML there as UTF-8.
//! 3. `diagnose_markup_raw(ptr, length)` or `diagnose_page_raw(…)` runs the
//!    check, frees the input and puts the response in the module's memory.
//! 4. `result_ptr()` and `result_len()` say where the response is: the
//!    findings as JSON, in UTF-8, with the same fields as `Finding` in
//!    TypeScript, plus `rule`, `line` and `column`.
//!
//! The core carries no data. The host gives it the vocabulary with
//! `load_manifest_raw(ptr, length)` and the colour contract with
//! `load_contract_raw(ptr, length)`, from the package it has. Every call that
//! reads, checks or builds answers 0, or 1 with `{"error": …}`, also when the
//! data is missing. `version_raw()` gives the core's version, the manifest's
//! or `null`, and the manifest format the core understands.
//!
//! The positions in the findings are UTF-16 indices, as in JavaScript and
//! Kotlin. `line` and `column` start at 1, and the column is counted in
//! UTF-16 units.

mod accessibility;
pub mod complete;
pub mod diagnose;
mod duplicates;
mod entities;
mod inline_style;
pub mod json;
pub mod manifest;
mod names;
mod nesting;
mod parts;
mod references;
pub mod strings;
pub mod styles;
mod suppress;
pub mod takeover;
pub mod text;
mod texts;
pub mod theme;
mod tree;
pub mod types;
mod wiring;

/// A file in the package, for the tests: from `interfaces/` next to this
/// directory. The build never reads it.
#[cfg(test)]
pub(crate) fn package_file(path: &str) -> String {
    std::fs::read_to_string(
        concat!(env!("CARGO_MANIFEST_DIR"), "/../interfaces/").to_owned() + path,
    )
    .unwrap_or_else(|e| panic!("the tests need {path} in the package: {e}"))
}

use std::cell::RefCell;

use text::{utf16, Utf16};
use types::{Finding, Reading, Severity, Vocabulary};

/// What `diagnoseMarkup` finds: the vocabulary, for a template or a fragment.
pub fn diagnose_markup(html: &[u16], vocabulary: &Vocabulary) -> Vec<Finding> {
    diagnose(html, vocabulary, None, Reading::Template)
}

/// What `diagnosePage` finds: the vocabulary and the wiring on a whole page.
pub fn diagnose_page(html: &[u16], vocabulary: &Vocabulary) -> Vec<Finding> {
    diagnose(html, vocabulary, None, Reading::Page)
}

/// The whole check, on a text read as `reading` says: the vocabulary, the
/// wiring when it is a whole page, and with `styles` also what the style
/// sheets do not style.
///
/// On a whole page, what is inside a `<template>`, a `<textarea>` or an
/// attribute value is not shown, and is checked against neither. The page is
/// read once for everything.
pub fn diagnose(
    html: &[u16],
    vocabulary: &Vocabulary,
    styles: Option<&styles::Styles>,
    reading: Reading,
) -> Vec<Finding> {
    let source: Utf16 = if reading.page() {
        references::page_source(html)
    } else {
        html.to_vec()
    };
    let visible = diagnose::without_hidden(&source, reading);
    // React's comments before a boundary still to come, which the blanking
    // takes away with the other comments. Only those that are comments in
    // the markup: in a template too, one in a value or a script is text.
    let boundaries = parts::boundaries_to_come(&references::page_source_with_comments(html));
    let mut findings = Vec::new();
    if let Some(styles) = styles {
        findings.extend(diagnose::check_styles_visible(
            &visible, vocabulary, styles, reading,
        ));
    }
    findings.extend(diagnose::diagnose_visible(
        visible,
        reading.page().then_some(html),
        &boundaries,
        vocabulary,
        styles,
        reading,
    ));
    if reading.page() {
        findings.extend(references::check_references(&source, html, vocabulary));
    }
    findings.sort_by_key(|f| f.start);
    // A formatting element the browser copies, as `<b>` in
    // `<p><b>a<p>b`, is read once more in each copy, and says the same again.
    let mut seen = std::collections::HashSet::new();
    findings.retain(|f| seen.insert((f.start, f.end, f.rule, f.message.clone())));
    if reading.page() {
        suppress::apply(&references::page_source_with_comments(html), findings)
    } else {
        suppress::apply(html, findings)
    }
}

/// Where each line starts, so the line and column of a finding are a lookup.
///
/// When every finding counted the line breaks from the start of the text,
/// the time grew with the square of the page length: 6000 findings on a
/// page with 3000 lines took a quarter of a second.
///
/// A line break is `\n`, `\r\n` or `\r` alone, as LSP requires. With only
/// `\n`, a document with `\r` line breaks became one long line, and a client
/// that sends the buffer as it is got the findings in the wrong place.
pub struct Lines {
    starts: Vec<usize>,
}

impl Lines {
    pub fn new(text: &[u16]) -> Self {
        const CR: u16 = b'\r' as u16;
        const LF: u16 = b'\n' as u16;
        let mut starts = vec![0];
        starts.extend(
            text.iter()
                .enumerate()
                // `\r` before `\n` is the same line break, and the line
                // starts after `\n`.
                .filter(|&(i, &c)| c == LF || (c == CR && text.get(i + 1) != Some(&LF)))
                .map(|(i, _)| i + 1),
        );
        Lines { starts }
    }

    /// Line and column for a UTF-16 position, both from 1.
    pub fn line_and_column(&self, at: usize) -> (usize, usize) {
        // The line is the last one that starts at or before `at`.
        let line = self.starts.partition_point(|&start| start <= at);
        (line, at - self.starts[line - 1] + 1)
    }
}

/// Line and column for one UTF-16 position, both from 1.
pub fn line_and_column(text: &[u16], at: usize) -> (usize, usize) {
    // The text is taken one character past `at`: a `\r` right before must
    // not count as a line break when it comes before `\n`.
    Lines::new(&text[..(at + 1).min(text.len())]).line_and_column(at)
}

/// The findings as JSON, in the same shape as `JSON.stringify` of
/// `Finding[]`, plus rule name, line and column.
pub fn to_json(findings: &[Finding], text: &[u16]) -> String {
    let lines = Lines::new(text);
    let mut out = String::from("[");
    for (i, f) in findings.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let (line, column) = lines.line_and_column(f.start);
        out.push_str(&format!(
            "{{\"start\":{},\"end\":{},\"line\":{line},\"column\":{column},\"severity\":{},\"rule\":{},\"link\":{},\"message\":{}",
            f.start,
            f.end,
            json_string(match f.severity {
                Severity::Error => "error",
                Severity::Warning => "warning",
                Severity::Info => "info",
            }),
            json_string(f.rule),
            json_string(&f.link),
            json_string(&f.message),
        ));
        if let Some(r) = &f.fix {
            let edits: Vec<String> = r
                .edits
                .iter()
                .map(|e| {
                    format!(
                        "{{\"start\":{},\"end\":{},\"text\":{}}}",
                        e.start,
                        e.end,
                        json_string(&e.text)
                    )
                })
                .collect();
            out.push_str(&format!(
                ",\"fix\":{{\"title\":{},\"edits\":[{}],\"preferred\":{}}}",
                json_string(&r.title),
                edits.join(","),
                r.preferred
            ));
        }
        out.push('}');
    }
    out.push(']');
    out
}

pub(crate) fn json_string(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

thread_local! {
    static RESPONSE: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

fn respond(json: String) {
    RESPONSE.with(|s| *s.borrow_mut() = json.into_bytes());
}

/// A region of `length` bytes in the module's memory, which the host writes the HTML to.
#[no_mangle]
pub extern "C" fn alloc(length: usize) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(length.max(1));
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

/// Frees a region from `alloc`.
///
/// # Safety
/// `ptr` and `length` must come from one and the same call to `alloc`.
#[no_mangle]
pub unsafe extern "C" fn dealloc(ptr: *mut u8, length: usize) {
    drop(Vec::from_raw_parts(ptr, 0, length.max(1)));
}

/// Reads the input, which `alloc` gave and the host filled, and frees it.
unsafe fn read_input(ptr: *mut u8, length: usize) -> String {
    let bytes = Vec::from_raw_parts(ptr, length, length.max(1));
    String::from_utf8_lossy(&bytes).into_owned()
}

/// Responds with an error, and returns 1. Without data the core must say
/// why, not answer with an empty list that looks like a page without findings.
fn refuse(error: &str) -> u32 {
    respond(format!("{{\"error\":{}}}", json_string(error)));
    1
}

const NO_MANIFEST: &str =
    "The core has not been given a manifest. Give it manifest.json from the package with load_manifest_raw first.";
const NO_CONTRACT: &str = theme::contract::NOT_LOADED;

/// # Safety
/// `ptr` and `length` must come from `alloc(length)`, filled with UTF-8.
#[no_mangle]
pub unsafe extern "C" fn diagnose_markup_raw(ptr: *mut u8, length: usize) -> u32 {
    let html = utf16(&read_input(ptr, length));
    let Some(vocabulary) = manifest::current() else {
        return refuse(NO_MANIFEST);
    };
    respond(to_json(&diagnose_markup(&html, &vocabulary), &html));
    0
}

/// # Safety
/// `ptr` and `length` must come from `alloc(length)`, filled with UTF-8.
#[no_mangle]
pub unsafe extern "C" fn diagnose_page_raw(ptr: *mut u8, length: usize) -> u32 {
    let html = utf16(&read_input(ptr, length));
    let Some(vocabulary) = manifest::current() else {
        return refuse(NO_MANIFEST);
    };
    respond(to_json(&diagnose_page(&html, &vocabulary), &html));
    0
}

/// The accessibility tree of a page the host has rendered: see
/// [`accessibility::accessibility_tree`] for the facts the host must write
/// on each element. Refuses, with the reason, when they are missing.
///
/// # Safety
/// `ptr` and `length` must come from `alloc(length)`, filled with UTF-8.
#[no_mangle]
pub unsafe extern "C" fn accessibility_tree_raw(ptr: *mut u8, length: usize) -> u32 {
    let html = utf16(&read_input(ptr, length));
    match accessibility::accessibility_tree(&html) {
        Ok(nodes) => {
            respond(accessibility::to_json(&nodes));
            0
        }
        Err(error) => refuse(&error),
    }
}

/// The facts the host must write on each element before it asks for the
/// accessibility tree, as a JSON list.
#[no_mangle]
pub extern "C" fn accessibility_facts_raw() {
    respond(accessibility::names_json(accessibility::FACTS));
}

/// The states the accessibility tree can give, as a JSON list.
#[no_mangle]
pub extern "C" fn accessibility_states_raw() {
    respond(accessibility::names_json(accessibility::STATES));
}

/// The WAI-ARIA roles the accessibility tree knows, as a JSON list.
#[no_mangle]
pub extern "C" fn accessibility_roles_raw() {
    respond(accessibility::names_json(&accessibility::roles()));
}

/// Gives the core the vocabulary: the manifest the host has written in.
///
/// # Safety
/// `ptr` and `length` must come from `alloc(length)`, filled with UTF-8.
#[no_mangle]
pub unsafe extern "C" fn load_manifest_raw(ptr: *mut u8, length: usize) -> u32 {
    match manifest::from_json(&read_input(ptr, length)) {
        Ok(vocabulary) => {
            manifest::set_current(vocabulary);
            respond("{\"ok\":true}".into());
            0
        }
        Err(error) => refuse(&error),
    }
}

/// Gives the core the colour contract the host has written in.
///
/// # Safety
/// `ptr` and `length` must come from `alloc(length)`, filled with UTF-8.
#[no_mangle]
pub unsafe extern "C" fn load_contract_raw(ptr: *mut u8, length: usize) -> u32 {
    match theme::contract::load(&read_input(ptr, length)) {
        Ok(()) => {
            respond("{\"ok\":true}".into());
            0
        }
        Err(error) => refuse(&error),
    }
}

fn json_object(entries: &[(String, String)]) -> String {
    let fields: Vec<String> = entries
        .iter()
        .map(|(k, v)| format!("{}:{}", json_string(k), json_string(v)))
        .collect();
    format!("{{{}}}", fields.join(","))
}

/// Promises that break, as a JSON array: the violations of a theme, and the
/// promises a brand colour would break as the fill.
fn json_violations(violations: &[theme::contract::Violation]) -> String {
    let entries: Vec<String> = violations
        .iter()
        .map(|v| {
            format!(
                "{{\"family\":{},\"promise\":{},\"ratio\":{},\"required\":{}}}",
                json_string(&v.family),
                json_string(&v.promise),
                theme::js_number(v.ratio),
                theme::js_number(v.required)
            )
        })
        .collect();
    format!("[{}]", entries.join(","))
}

fn json_brand_fill(fill: &theme::BrandFill) -> String {
    format!(
        "{{\"fill\":{},\"chromaKept\":{},\"breaks\":{}}}",
        json_string(&fill.fill),
        theme::js_number(fill.chroma_kept),
        json_violations(&fill.breaks)
    )
}

/// One row of `brands`: what became of a brand colour.
fn json_brand(b: &theme::Brand) -> String {
    let reasons: Vec<String> = b.reasons.iter().map(|r| json_string(r)).collect();
    format!(
        "{{\"family\":{},\"given\":{},\"light\":{},\"dark\":{},\"summary\":{},\"reasons\":[{}]}}",
        json_string(&b.family),
        json_string(&b.given),
        json_brand_fill(&b.light),
        json_brand_fill(&b.dark),
        json_string(&b.summary),
        reasons.join(",")
    )
}

/// Builds a theme from the recipe the host has written in, as JSON: the same
/// fields as `ThemeRecipe` in TypeScript. Answers 0 with the theme, or 1 with
/// `{"error": …}`, like `load_manifest_raw`.
///
/// # Safety
/// `ptr` and `length` must come from `alloc(length)`, filled with UTF-8.
#[no_mangle]
pub unsafe extern "C" fn build_theme_raw(ptr: *mut u8, length: usize) -> u32 {
    if !theme::contract::loaded() {
        return refuse(NO_CONTRACT);
    }
    let built = json::parse(&read_input(ptr, length)).and_then(|input| theme::build_theme(&input));
    match built {
        Ok(t) => {
            let brands: Vec<String> = t.brands.iter().map(json_brand).collect();
            respond(format!(
                "{{\"light\":{},\"dark\":{},\"violations\":{},\"brands\":[{}],\"css\":{}}}",
                json_object(&t.light),
                json_object(&t.dark),
                json_violations(&t.violations),
                brands.join(","),
                json_string(&t.css)
            ));
            0
        }
        Err(error) => refuse(&error),
    }
}

/// Says what is wrong with a recipe, all at once: a list of problems, each
/// with the `path` of its key as segments, its `kind` and the `message`.
/// Answers 0 with the list, empty exactly when `build_theme_raw` would take
/// the recipe, or 1 when the input is not JSON or the core has not been
/// given a colour contract.
///
/// # Safety
/// `ptr` and `length` must come from `alloc(length)`, filled with UTF-8.
#[no_mangle]
pub unsafe extern "C" fn check_recipe_raw(ptr: *mut u8, length: usize) -> u32 {
    if !theme::contract::loaded() {
        return refuse(NO_CONTRACT);
    }
    match json::parse(&read_input(ptr, length)) {
        Ok(input) => {
            let problems: Vec<String> = theme::check_recipe(&input)
                .iter()
                .map(|problem| {
                    let path: Vec<String> = problem.path.iter().map(|s| json_string(s)).collect();
                    format!(
                        "{{\"path\":[{}],\"kind\":{},\"message\":{}}}",
                        path.join(","),
                        json_string(problem.kind.as_str()),
                        json_string(&problem.message)
                    )
                })
                .collect();
            respond(format!("[{}]", problems.join(",")));
            0
        }
        Err(error) => refuse(&error),
    }
}

/// Says what a recipe gives, as the core reads it: a list with the `path` of
/// each key that has a value, as segments, and the value as `text`. Answers 0
/// with the list, or 1 when the input is not JSON or the core has not been
/// given a colour contract.
///
/// # Safety
/// `ptr` and `length` must come from `alloc(length)`, filled with UTF-8.
#[no_mangle]
pub unsafe extern "C" fn recipe_values_raw(ptr: *mut u8, length: usize) -> u32 {
    if !theme::contract::loaded() {
        return refuse(NO_CONTRACT);
    }
    match json::parse(&read_input(ptr, length)) {
        Ok(input) => {
            let values: Vec<String> = theme::recipe_values(&input)
                .iter()
                .map(|value| {
                    let path: Vec<String> = value.path.iter().map(|s| json_string(s)).collect();
                    format!(
                        "{{\"path\":[{}],\"text\":{}}}",
                        path.join(","),
                        json_string(&value.text)
                    )
                })
                .collect();
            respond(format!("[{}]", values.join(",")));
            0
        }
        Err(error) => refuse(&error),
    }
}

/// Says what became of each colour the core takes in a recipe, whatever else
/// in it is wrong: the rows of `brands`. Answers 0 with the list, or 1 when
/// the input is not JSON or the core has not been given a colour contract.
///
/// # Safety
/// `ptr` and `length` must come from `alloc(length)`, filled with UTF-8.
#[no_mangle]
pub unsafe extern "C" fn recipe_brands_raw(ptr: *mut u8, length: usize) -> u32 {
    if !theme::contract::loaded() {
        return refuse(NO_CONTRACT);
    }
    match json::parse(&read_input(ptr, length)) {
        Ok(input) => {
            let rows: Vec<String> = theme::recipe_brands(&input)
                .iter()
                .map(json_brand)
                .collect();
            respond(format!("[{}]", rows.join(",")));
            0
        }
        Err(error) => refuse(&error),
    }
}

/// Suggests palettes to go with the accent of a recipe: for each, its name,
/// what it is, and a colour for each family it has one for. Answers 0 with
/// the palettes, or with `null` when the recipe is not an object or its
/// accent is not a colour, and 1 when the input is not JSON or the core has
/// not been given a colour contract.
///
/// # Safety
/// `ptr` and `length` must come from `alloc(length)`, filled with UTF-8.
#[no_mangle]
pub unsafe extern "C" fn suggest_palettes_raw(ptr: *mut u8, length: usize) -> u32 {
    if !theme::contract::loaded() {
        return refuse(NO_CONTRACT);
    }
    match json::parse(&read_input(ptr, length)) {
        Ok(input) => {
            let Some(found) = theme::suggest_palettes(&input) else {
                respond("null".to_string());
                return 0;
            };
            let palettes: Vec<String> = found
                .palettes
                .iter()
                .map(|palette| {
                    let colors: Vec<String> = palette
                        .colors
                        .iter()
                        .map(|c| {
                            format!(
                                "{{\"family\":{},\"color\":{},\"kept\":{}}}",
                                json_string(&c.family),
                                json_string(&c.color),
                                c.kept
                            )
                        })
                        .collect();
                    format!(
                        "{{\"name\":{},\"description\":{},\"colors\":[{}]}}",
                        json_string(&palette.name),
                        json_string(&palette.description),
                        colors.join(",")
                    )
                })
                .collect();
            respond(format!(
                "{{\"from\":{},\"palettes\":[{}]}}",
                json_string(&found.from),
                palettes.join(",")
            ));
            0
        }
        Err(error) => refuse(&error),
    }
}

/// Checks a theme the host has written in, as CSS text. Returns 0 with the
/// report, or 1 when the core has not been given a colour contract.
///
/// # Safety
/// `ptr` and `length` must come from `alloc(length)`, filled with UTF-8.
#[no_mangle]
pub unsafe extern "C" fn inspect_theme_raw(ptr: *mut u8, length: usize) -> u32 {
    if !theme::contract::loaded() {
        return refuse(NO_CONTRACT);
    }
    let report = theme::check::inspect_theme(&read_input(ptr, length));
    let problems: Vec<String> = report
        .problems
        .iter()
        .map(|p| {
            format!(
                "{{\"selector\":{},\"message\":{}}}",
                json_string(&p.selector),
                json_string(&p.message)
            )
        })
        .collect();
    let verdict = theme::check::verdict(std::slice::from_ref(&report));
    respond(format!(
        "{{\"problems\":[{}],\"blocks\":{},\"declarations\":{},\"promises\":{},\"others\":{},\"verdict\":{{\"kind\":{},\"message\":{}}}}}",
        problems.join(","),
        report.blocks,
        report.declarations,
        report.promises,
        report.others,
        json_string(verdict.kind.as_str()),
        json_string(&verdict.message)
    ));
    0
}

/// What a style sheet styles: the classes, the attribute values and the
/// `@import` addresses.
///
/// # Safety
/// `ptr` and `length` must come from `alloc(length)`, filled with UTF-8.
#[no_mangle]
pub unsafe extern "C" fn inspect_styles_raw(ptr: *mut u8, length: usize) {
    respond(styles_json(&styles::read_styles(&read_input(ptr, length))));
}

/// The check with the style sheets: `{"html": "…", "css": ["…"], "page": true}`
/// in, the findings out, like `diagnose_page_raw`. Returns 0, or 1 with
/// `{"error": "…"}` when the input does not have that shape. An empty answer
/// must mean no findings, not that nothing was checked.
///
/// # Safety
/// `ptr` and `length` must come from `alloc(length)`, filled with UTF-8.
#[no_mangle]
pub unsafe extern "C" fn diagnose_styled_raw(ptr: *mut u8, length: usize) -> u32 {
    match styled_input(&read_input(ptr, length)) {
        Ok((html, styles, reading)) => {
            let Some(vocabulary) = manifest::current() else {
                return refuse(NO_MANIFEST);
            };
            respond(to_json(
                &diagnose(&html, &vocabulary, Some(&styles), reading),
                &html,
            ));
            0
        }
        Err(error) => refuse(&error),
    }
}

/// Reads the input to `diagnose_styled_raw`.
fn styled_input(text: &str) -> Result<(Utf16, styles::Styles, Reading), String> {
    let input = json::parse(text)?;
    let html = input
        .get("html")
        .and_then(json::Json::as_str)
        .ok_or("The input is missing \"html\" as text.")?;
    let sheets = input
        .get("css")
        .and_then(json::Json::as_array)
        .ok_or("The input is missing \"css\" as an array of style sheets.")?;
    let mut styles = styles::Styles::default();
    for (i, css) in sheets.iter().enumerate() {
        let css = css
            .as_str()
            .ok_or_else(|| format!("css[{i}] must be the text of a style sheet."))?;
        styles.extend(styles::read_styles(css));
    }
    let reading = match input.get("page") {
        None | Some(json::Json::Bool(false)) => Reading::Template,
        Some(json::Json::Bool(true)) => Reading::Page,
        Some(_) => return Err("\"page\" must be true or false.".into()),
    };
    Ok((utf16(html), styles, reading))
}

/// What the style sheets style, as JSON.
pub(crate) fn styles_json(styles: &styles::Styles) -> String {
    let classes: Vec<String> = styles.classes.iter().map(|c| json_string(c)).collect();
    let attributes: Vec<String> = styles
        .attributes
        .iter()
        .map(|(class, attribute, value)| match value {
            Some(v) => format!(
                "{{\"class\":{},\"attribute\":{},\"value\":{}}}",
                json_string(class),
                json_string(attribute),
                json_string(v)
            ),
            None => format!(
                "{{\"class\":{},\"attribute\":{}}}",
                json_string(class),
                json_string(attribute)
            ),
        })
        .collect();
    let imports: Vec<String> = styles.imports.iter().map(|i| json_string(i)).collect();
    format!(
        "{{\"classes\":[{}],\"attributes\":[{}],\"imports\":[{}]}}",
        classes.join(","),
        attributes.join(","),
        imports.join(",")
    )
}

/// The text and the cursor an editor asks about: `{"text": "…", "offset": 12}`,
/// where `offset` is a UTF-16 index.
fn editing_input(input: &str, shape: &str) -> Result<(Vec<u16>, usize, json::Json), String> {
    let wrong = || format!("The input must be {shape}, where offset is a UTF-16 index.");
    let root = json::parse(input).map_err(|error| format!("{} {error}", wrong()))?;
    let text = root
        .get("text")
        .and_then(json::Json::as_str)
        .ok_or_else(wrong)?;
    let offset = root
        .get("offset")
        .and_then(json::Json::as_f64)
        .filter(|n| *n >= 0.0 && n.fract() == 0.0)
        .ok_or_else(wrong)?;
    Ok((utf16(text), offset as usize, root))
}

/// Whether the editor has a service of its own for the elements, in `html`.
/// Left out, it has none.
fn editing_html(root: &json::Json, shape: &str) -> Result<bool, String> {
    match root.get("html") {
        None => Ok(false),
        Some(json::Json::Bool(html)) => Ok(*html),
        Some(_) => Err(format!(
            "The input must be {shape}, where html is true or false."
        )),
    }
}

/// What there is to write where the cursor is:
/// `{"text": "…", "offset": 12, "html": true}` in, see [`complete::complete`]
/// for `html`, which is false when it is left out. Answers 0 with the
/// suggestions, each with `label`, `kind`, `start` and `end`, and `detail`
/// and `documentation` when it has them, or 1 with `{"error": "…"}` when the
/// input does not have that shape or the core has not been given a manifest.
///
/// # Safety
/// `ptr` and `length` must come from `alloc(length)`, filled with UTF-8.
#[no_mangle]
pub unsafe extern "C" fn complete_raw(ptr: *mut u8, length: usize) -> u32 {
    let input = read_input(ptr, length);
    let Some(vocabulary) = manifest::current() else {
        return refuse(NO_MANIFEST);
    };
    let shape = "{\"text\": \"…\", \"offset\": 12, \"html\": true}";
    let (text, offset, root) = match editing_input(&input, shape) {
        Ok(read) => read,
        Err(error) => return refuse(&error),
    };
    let html = match editing_html(&root, shape) {
        Ok(html) => html,
        Err(error) => return refuse(&error),
    };
    let suggestions: Vec<String> = complete::complete(&text, offset, html, &vocabulary)
        .iter()
        .map(|s| {
            let optional = |name: &str, value: &Option<String>| {
                value
                    .as_ref()
                    .map(|v| format!("\"{name}\":{},", json_string(v)))
                    .unwrap_or_default()
            };
            format!(
                "{{\"label\":{},\"kind\":{},{}{}\"start\":{},\"end\":{}}}",
                json_string(&s.label),
                json_string(s.kind.as_str()),
                optional("detail", &s.detail),
                optional("documentation", &s.documentation),
                s.start,
                s.end
            )
        })
        .collect();
    respond(format!("[{}]", suggestions.join(",")));
    0
}

/// What there is to say about the word at the cursor:
/// `{"text": "…", "offset": 12, "html": true}` in, with `html` as in
/// `complete_raw`. Answers 0 with `text`, as Markdown, and the `start` and
/// `end` of the word, or with `null` when there is nothing to say, or 1 with
/// `{"error": "…"}` like `complete_raw`.
///
/// # Safety
/// `ptr` and `length` must come from `alloc(length)`, filled with UTF-8.
#[no_mangle]
pub unsafe extern "C" fn hover_raw(ptr: *mut u8, length: usize) -> u32 {
    let input = read_input(ptr, length);
    let Some(vocabulary) = manifest::current() else {
        return refuse(NO_MANIFEST);
    };
    let shape = "{\"text\": \"…\", \"offset\": 12, \"html\": true}";
    let (text, offset, root) = match editing_input(&input, shape) {
        Ok(read) => read,
        Err(error) => return refuse(&error),
    };
    let html = match editing_html(&root, shape) {
        Ok(html) => html,
        Err(error) => return refuse(&error),
    };
    respond(match complete::hover(&text, offset, html, &vocabulary) {
        Some(hover) => format!(
            "{{\"text\":{},\"start\":{},\"end\":{}}}",
            json_string(&hover.text),
            hover.start,
            hover.end
        ),
        None => "null".into(),
    });
    0
}

/// Puts the versions in the response, as JSON. The manifest's is `null` when
/// the host has not given a manifest.
#[no_mangle]
pub extern "C" fn version_raw() {
    let manifest_version = manifest::current()
        .map(|v| json_string(&v.version))
        .unwrap_or_else(|| "null".into());
    respond(format!(
        "{{\"core\":{},\"manifest\":{manifest_version},\"schemaVersion\":{}}}",
        json_string(env!("CARGO_PKG_VERSION")),
        manifest::SCHEMA_VERSION
    ));
}

/// Where the response from the last call is.
#[no_mangle]
pub extern "C" fn result_ptr() -> *const u8 {
    RESPONSE.with(|s| s.borrow().as_ptr())
}

/// How long the response from the last call is, in bytes.
#[no_mangle]
pub extern "C" fn result_len() -> usize {
    RESPONSE.with(|s| s.borrow().len())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn check(html: &str) -> Vec<Finding> {
        diagnose_page(&utf16(html), &manifest::for_tests())
    }

    #[test]
    fn gives_line_and_column_from_one() {
        let text = utf16("ab\nø🧾x");
        assert_eq!(line_and_column(&text, 0), (1, 1));
        assert_eq!(line_and_column(&text, 3), (2, 1));
        // "🧾" is two UTF-16 units.
        assert_eq!(line_and_column(&text, 6), (2, 4));
    }

    #[test]
    fn a_class_on_the_wrong_tag() {
        let html = utf16(r#"<div class="lt-button">Order</div>"#);
        let found = diagnose_markup(&html, &manifest::for_tests());
        assert_eq!(found.len(), 1, "{found:?}");
        assert_eq!(found[0].rule, "class-on-wrong-tag");
        assert_eq!(
            crate::text::lossy(&html[found[0].start..found[0].end]),
            "lt-button"
        );
    }

    #[test]
    fn a_class_on_one_of_its_tags() {
        let found = diagnose_markup(
            &utf16(r#"<button class="lt-button">Order</button>"#),
            &manifest::for_tests(),
        );
        assert!(found.is_empty(), "{found:?}");
    }

    #[test]
    fn a_button_class_on_a_link() {
        let found = diagnose_markup(
            &utf16(r#"<a class="lt-button" href="/jobs">Jobs</a>"#),
            &manifest::for_tests(),
        );
        assert!(found.is_empty(), "{found:?}");
    }

    /// A manifest with one element, `<lt-x>`, which creates the ids given.
    fn creating(ids: &str) -> Vocabulary {
        manifest::from_json(&format!(
            r#"{{"schemaVersion": 1, "version": "0", "elements": {{"lt-x": {{"link": "https://example.test/x/", "attributes": {{}}{ids}}}}}, "classes": {{}}}}"#
        ))
        .unwrap()
    }

    fn copied(html: &str, vocabulary: &Vocabulary) -> Vec<Finding> {
        diagnose_markup(&utf16(html), vocabulary)
            .into_iter()
            .filter(|f| f.rule == "id-from-component")
            .collect()
    }

    #[test]
    fn an_id_the_manifest_says_an_element_creates_is_reported_with_its_page() {
        let found = copied(
            r#"<p id="lt-x-note-a1b2c3d">Note</p>"#,
            &creating(r#", "generatedIds": ["lt-x-note"]"#),
        );
        assert_eq!(found.len(), 1, "{found:?}");
        assert_eq!(found[0].link, "https://example.test/x/");
    }

    #[test]
    fn an_id_no_element_creates_is_the_templates_own() {
        let html = r#"<p id="lt-x-note-a1b2c3d">Note</p>"#;
        assert!(copied(html, &creating("")).is_empty());
        // Nothing in the package creates an id that begins with this.
        let html = r#"<div id="lt-popover-a1b2c3d"></div>"#;
        assert!(copied(html, &manifest::for_tests()).is_empty());
    }

    #[test]
    fn an_id_from_the_package_is_reported_with_the_page_of_its_element() {
        let found = copied(
            r#"<h2 id="lt-dialog-title-a1b2c3d">Cancel?</h2>"#,
            &manifest::for_tests(),
        );
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(
            found[0].link.ends_with("/components/dialog/"),
            "{}",
            found[0].link
        );
    }

    #[test]
    fn only_the_form_the_component_gives_an_id_counts() {
        let creates = creating(r#", "generatedIds": ["lt-x-note"]"#);
        for own in [
            // Written by hand: a word, not seven characters.
            "lt-x-note-main",
            "lt-x-note",
            "lt-x-note-",
            "lt-x-notea1b2c3d",
            "lt-x-note--a1b2c3d",
            "lt-x-note-a1b2c3de",
            "lt-x-note-a1b2c3",
            "lt-x-note-A1B2C3D",
        ] {
            let html = format!(r#"<p id="{own}">Note</p>"#);
            assert!(copied(&html, &creates).is_empty(), "{own}");
        }
    }

    #[test]
    fn the_id_a_field_gives_its_control_is_reported_with_the_fields_page() {
        let found = copied(r#"<input id="lt-field-3-k2x9qa">"#, &manifest::for_tests());
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(
            found[0].link.ends_with("/components/field/"),
            "{}",
            found[0].link
        );
        for own in ["lt-field-3-main", "lt-field-x-k2x9qa", "lt-field-3-k2x9qa1"] {
            let html = format!(r#"<input id="{own}">"#);
            assert!(copied(&html, &manifest::for_tests()).is_empty(), "{own}");
        }
    }

    fn nesting(html: &str) -> Vec<String> {
        diagnose_markup(&utf16(html), &manifest::for_tests())
            .into_iter()
            .filter(|f| f.rule == "invalid-nesting")
            .map(|f| crate::text::lossy(&utf16(html)[f.start..f.end]))
            .collect()
    }

    #[test]
    fn a_form_inside_a_form() {
        assert_eq!(
            nesting(r#"<form method="dialog"><form action="/s"><input name="q"></form></form>"#),
            ["form"]
        );
    }

    #[test]
    fn interactive_content_inside_a_link_or_a_button() {
        assert_eq!(
            nesting(r#"<a href="/a"><button>x</button></a>"#),
            ["button"]
        );
        assert_eq!(nesting(r#"<button><a href="/a">x</a></button>"#), ["a"]);
        assert_eq!(
            nesting(r#"<button><span tabindex="0">x</span></button>"#),
            ["span"]
        );
        // An <a> is never inside an <a>, with href or without.
        assert_eq!(nesting(r#"<a href="/a"><a>x</a></a>"#), ["a"]);
    }

    #[test]
    fn nesting_in_a_template_condition() {
        // Each branch writes its own; only one is written.
        assert!(
            nesting(r#"{% if a %}<a href="/a">{% else %}<a href="/b">{% endif %}Jobs</a>"#)
                .is_empty()
        );
        assert!(nesting(
            r#"<form th:if="${a}" action="/a"><form th:unless="${a}" action="/b"></form>"#
        )
        .is_empty());
        assert!(nesting(r#"<template><form><form></form></form></template>"#).is_empty());
        // A bound value on the outer is no condition.
        assert_eq!(
            nesting(r#"<a href="{{ url }}"><button>x</button></a>"#),
            ["button"]
        );
    }

    #[test]
    fn what_html_allows_in_a_link_or_a_button() {
        // Not interactive: an <a> without href in a button, a hidden input, an
        // image without usemap, and a <details> elsewhere.
        assert!(nesting(
            r#"<button><a>x</a><input type="hidden" name="t"><img src="a.png" alt=""></button>"#
        )
        .is_empty());
        assert!(
            nesting(r#"<div><details><summary>x</summary><a href="/a">y</a></details></div>"#)
                .is_empty()
        );
        assert!(
            nesting(r#"<form><button>Send</button></form><form><input name="q"></form>"#)
                .is_empty()
        );
    }

    #[test]
    fn a_button_class_on_a_link_without_href() {
        let found = diagnose_markup(
            &utf16(r#"<a class="lt-button">Jobs</a>"#),
            &manifest::for_tests(),
        );
        assert_eq!(found.len(), 1, "{found:?}");
        assert_eq!(found[0].rule, "class-on-wrong-tag");
        assert!(found[0].message.contains("href"), "{}", found[0].message);
    }

    #[test]
    fn a_checkbox_class_on_a_text_field() {
        let found = diagnose_markup(
            &utf16(r#"<input class="lt-checkbox" type="text" id="a"><label for="a">A</label>"#),
            &manifest::for_tests(),
        );
        assert_eq!(found.len(), 1, "{found:?}");
        assert_eq!(found[0].rule, "class-on-wrong-tag");
    }

    #[test]
    fn a_checkbox_class_on_a_checkbox_and_on_an_input_without_type() {
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        let right =
            markup(r#"<input class="lt-checkbox" type="checkbox" id="a"><label for="a">A</label>"#);
        assert!(right.is_empty(), "{right:?}");
        // Without type, HTML makes it a text field.
        let bare = markup(r#"<input class="lt-checkbox" id="a"><label for="a">A</label>"#);
        assert_eq!(bare.len(), 1, "{bare:?}");
        assert_eq!(bare[0].rule, "class-on-wrong-tag");
    }

    #[test]
    fn a_class_on_a_component_is_not_judged() {
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        for html in [
            r#"<Card class="lt-button">Order</Card>"#,
            r#"<Link class="lt-button">Order</Link>"#,
        ] {
            let found = markup(html);
            assert!(found.is_empty(), "{html}: {found:?}");
        }
    }

    #[test]
    fn a_class_on_a_custom_element_that_is_not_lotek() {
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        let foreign = markup(r#"<my-button class="lt-button">Order</my-button>"#);
        assert!(foreign.is_empty(), "{foreign:?}");
        let own = markup(
            r#"<lt-field class="lt-button"><label for="a">A</label><input id="a"></lt-field>"#,
        );
        assert_eq!(
            own.iter()
                .filter(|f| f.rule == "class-on-wrong-tag")
                .count(),
            1,
            "{own:?}"
        );
    }

    #[test]
    fn a_class_on_a_dynamic_component_in_vue() {
        let found = diagnose_markup(
            &utf16(r#"<component :is="tag" class="lt-button">Order</component>"#),
            &manifest::for_tests(),
        );
        assert!(found.is_empty(), "{found:?}");
    }

    #[test]
    fn a_bound_type_is_not_judged_but_the_tag_is() {
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        for input in [
            r#"<input class="lt-checkbox" :type="kind" id="a">"#,
            r#"<input class="lt-checkbox" v-bind:type="kind" id="a">"#,
            r#"<input class="lt-checkbox" type={kind} id="a">"#,
            r#"<input class="lt-checkbox" type="{{ .Kind }}" id="a">"#,
            r#"<input class="lt-checkbox" th:type="${kind}" id="a">"#,
            r#"<input class="lt-checkbox" data-attr:type="$kind" id="a">"#,
        ] {
            let found = markup(&format!(r#"{input}<label for="a">A</label>"#));
            assert!(found.is_empty(), "{input}: {found:?}");
        }
        let tag = markup(r#"<div class="lt-checkbox" :type="kind"></div>"#);
        assert_eq!(tag.len(), 1, "{tag:?}");
    }

    #[test]
    fn a_spread_can_give_the_type() {
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        for input in [
            r#"<input class="lt-checkbox" {...props} id="a">"#,
            r#"<input class="lt-checkbox" v-bind="attrs" id="a">"#,
            r#"<input class="lt-checkbox" x-bind="attrs" id="a">"#,
        ] {
            let found = markup(&format!(r#"{input}<label for="a">A</label>"#));
            assert!(found.is_empty(), "{input}: {found:?}");
        }
        let tag = markup(r#"<div class="lt-checkbox" {...props}></div>"#);
        assert_eq!(tag.len(), 1, "{tag:?}");
    }

    #[test]
    fn class_values_the_core_does_not_read_are_left_alone() {
        // Regression: none of these reach the rule. `className` is not
        // read as a class, which is a known blind spot shared with
        // unknown-class; `motion.div` is not a tag to the core; a class
        // from an expression is not known.
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        for html in [
            r#"<div className="lt-button">Order</div>"#,
            r#"<motion.div class="lt-button">Order</motion.div>"#,
            r#"<div class={classes}>Order</div>"#,
            r#"<div class="lt-button {{ .Extra }}">Order</div>"#,
        ] {
            let found = markup(html);
            assert!(found.is_empty(), "{html}: {found:?}");
        }
    }

    #[test]
    fn a_taken_over_class_on_the_wrong_tag() {
        let fragment = r#"{"schemaVersion": 1, "version": "0", "classes": {"app-button": {"title": "Button", "link": "https://lo-tek.sobernetics.no/components/button/", "attributes": {}, "tags": [{"tag": "button"}]}}}"#;
        let vocabulary = manifest::with_fragments(&manifest::test_text(), &[fragment]).unwrap();
        let found = diagnose_markup(
            &utf16(r#"<div class="app-button">Order</div>"#),
            &vocabulary,
        );
        assert_eq!(found.len(), 1, "{found:?}");
        assert_eq!(found[0].rule, "class-on-wrong-tag");
    }

    #[test]
    fn a_class_for_any_tag() {
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        for html in [
            r#"<span class="lt-sr-only">Sorted</span>"#,
            r#"<table class="lt-table"><caption>Orders<span class="lt-sr-only">, sortable</span></caption><thead></thead><tbody></tbody></table>"#,
            r#"<p class="lt-sr-only">Hidden</p>"#,
        ] {
            let found = markup(html);
            assert!(found.is_empty(), "{html}: {found:?}");
        }
    }

    #[test]
    fn a_tag_with_no_allowed_values_is_refused_when_read() {
        let fragment = r#"{"schemaVersion": 1, "version": "0", "classes": {"app-box": {"title": "Box", "link": "", "attributes": {}, "tags": [{"tag": "input", "attributes": {"type": []}}]}}}"#;
        let read = manifest::with_fragments(&manifest::test_text(), &[fragment]);
        let error = read.expect_err("an empty list of values must be refused");
        assert!(error.contains("app-box"), "{error}");
    }

    #[test]
    fn upper_case_attribute_names_are_the_same_attribute() {
        let found = diagnose_markup(
            &utf16(r#"<input class="lt-checkbox" TYPE="text" id="a"><label for="a">A</label>"#),
            &manifest::for_tests(),
        );
        assert_eq!(found.len(), 1, "{found:?}");
    }

    #[test]
    fn a_disabled_link_is_told_what_it_lacks_and_not_href() {
        let found = diagnose_markup(
            &utf16(r#"<a class="lt-button" role="link" aria-disabled="true">Jobs</a>"#),
            &manifest::for_tests(),
        );
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(
            found[0].message.contains("tabindex"),
            "{}",
            found[0].message
        );
        assert!(
            !found[0].message.contains("Give it href"),
            "{}",
            found[0].message
        );
    }

    #[test]
    fn the_markup_to_write_passes_the_rule() {
        let found = diagnose_markup(
            &utf16(r#"<span class="lt-link">More</span>"#),
            &manifest::for_tests(),
        );
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(
            found[0]
                .message
                .contains(r#"Write <a class="lt-link" href="…">"#),
            "{}",
            found[0].message
        );
    }

    #[test]
    fn a_button_class_on_an_input_that_is_a_button() {
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        for kind in ["submit", "button", "reset"] {
            let found = markup(&format!(
                r#"<input class="lt-button" type="{kind}" value="Send">"#
            ));
            assert!(found.is_empty(), "{kind}: {found:?}");
        }
        assert_eq!(markup(r#"<input class="lt-button" type="text">"#).len(), 1);
    }

    #[test]
    fn attributes_set_in_bulk_can_give_href() {
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        for html in [
            r#"<a class="lt-button" th:attr="href=@{/jobs}">Jobs</a>"#,
            r#"<a class="lt-button" data-attr="{href: $url}">Jobs</a>"#,
            r#"<a class="lt-link" ${attributes}>Jobs</a>"#,
            r#"<a class="lt-link" {{ .Attributes }}>Jobs</a>"#,
            r#"<a class="lt-link" {% if url %}href="{{ url }}"{% endif %}>Jobs</a>"#,
            r#"<input class="lt-checkbox" ${attributes} aria-label="Select the job">"#,
        ] {
            let found = markup(html);
            assert!(found.is_empty(), "{html}: {found:?}");
        }
        assert_eq!(
            markup(r#"<div class="lt-button" th:attr="href=@{/jobs}">Jobs</div>"#).len(),
            1
        );
    }

    #[test]
    fn true_on_a_boolean_attribute_of_an_element_is_the_attribute_on() {
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        // As a framework writes a boolean it is given as true on a custom
        // element: in small letters, and nothing else.
        let html = r#"<lt-popover open="true"></lt-popover>"#;
        let found = markup(html);
        assert!(found.is_empty(), "{html}: {found:?}");
        // Every other value turns it on too, and reads as if it did not.
        // `True` is how a template in the Python family prints a boolean,
        // and a space is not trimmed away.
        for value in [
            "false", "FALSE", "True", "TRUE", "tRue", " true", "true ", "truee", "1", "yes",
        ] {
            let html = format!(r#"<lt-popover open="{value}"></lt-popover>"#);
            let found = markup(&html);
            assert_eq!(found.len(), 1, "{html}: {found:?}");
            assert_eq!(found[0].rule, "boolean-with-value");
            assert!(
                found[0].message.contains("open is a boolean attribute"),
                "{}",
                found[0].message
            );
            assert!(found[0].fix.is_some(), "{html}");
        }
        // A flag on a class takes the same, see
        // `a_flag_on_a_class_takes_true_and_nothing_else`.
    }

    #[test]
    fn a_flag_on_a_class_takes_true_and_nothing_else() {
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        // `data-optional={true}` written by hand in Astro comes out as
        // `="true"`, and is the flag turned on. In small letters only.
        for html in [
            r#"<label class="lt-label" data-optional="true">Navn</label>"#,
            r#"<article class="lt-card" data-interactive="true">Krav</article>"#,
        ] {
            let found = markup(html);
            assert!(found.is_empty(), "{html}: {found:?}");
        }
        for value in [
            "false", "FALSE", "True", "TRUE", "tRue", " true", "true ", "truee", "1", "yes",
        ] {
            let html = format!(r#"<label class="lt-label" data-optional="{value}">Navn</label>"#);
            let found = markup(&html);
            assert_eq!(found.len(), 1, "{html}: {found:?}");
            assert_eq!(found[0].rule, "boolean-with-value");
            assert!(
                found[0].message.contains("flag on label"),
                "{}",
                found[0].message
            );
            assert!(found[0].fix.is_some(), "{html}");
        }
    }

    #[test]
    fn a_flag_on_a_class_takes_no_value() {
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        assert!(markup(r#"<label class="lt-label" data-optional>Navn</label>"#).is_empty());
        assert!(markup(r#"<label class="lt-label" data-optional="">Navn</label>"#).is_empty());
        let found = markup(r#"<label class="lt-label" data-optional="false">Navn</label>"#);
        assert_eq!(found.len(), 1, "{found:?}");
        assert_eq!(found[0].rule, "boolean-with-value");
        assert!(
            found[0].message.contains("flag on label"),
            "{}",
            found[0].message
        );
        let fix = found[0].fix.as_ref().unwrap();
        assert_eq!(fix.edits[0].text, "");
    }

    #[test]
    fn skips_comments_in_template_languages() {
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        for comment in [
            "{{-- <lt-feil> --}}",
            "{{/* <lt-feil> */}}",
            "{# <lt-feil> #}",
            "{#- <lt-feil> -#}",
            "@* <lt-feil> *@",
            "<%-- <lt-feil> --%>",
        ] {
            assert!(markup(comment).is_empty(), "{comment}");
        }
        // `{#if}` in Svelte is a block, not a comment, and an unclosed
        // comment does not blank the rest.
        assert_eq!(markup("{#if x}<lt-feil></lt-feil>{/if}").len(), 1);
        assert_eq!(markup("{{-- <lt-feil>").len(), 1);
    }

    #[test]
    fn checks_the_color_of_a_dialog() {
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        assert!(markup(
            r#"<dialog class="lt-dialog" data-color="danger" aria-label="Delete"></dialog>"#
        )
        .is_empty());
        let found =
            markup(r#"<dialog class="lt-dialog" data-color="red" aria-label="Delete"></dialog>"#);
        assert_eq!(found.len(), 1, "{found:?}");
        assert_eq!(found[0].rule, "invalid-class-value");
    }

    #[test]
    fn looks_up_lines_like_counting_them() {
        let text = utf16("\n\nab\n\ncd\n");
        let lines = Lines::new(&text);
        for at in 0..=text.len() {
            let before = &text[..at];
            let line = 1 + before.iter().filter(|&&c| c == b'\n' as u16).count();
            let column = match before.iter().rposition(|&c| c == b'\n' as u16) {
                Some(newline) => at - newline,
                None => at + 1,
            };
            assert_eq!(lines.line_and_column(at), (line, column), "at {at}");
        }
    }

    #[test]
    fn counts_every_line_break_lsp_knows() {
        // `\r\n` is one line break, and `\r` alone is one.
        let text = utf16("a\r\nb\rc\nd\r\re");
        let lines = Lines::new(&text);
        let expected = [
            (1, 1),
            (1, 2),
            (1, 3),
            (2, 1),
            (2, 2),
            (3, 1),
            (3, 2),
            (4, 1),
            (4, 2),
            (5, 1),
            (6, 1),
        ];
        for (at, want) in expected.iter().enumerate() {
            assert_eq!(lines.line_and_column(at), *want, "at {at}");
            assert_eq!(line_and_column(&text, at), *want, "at {at}, alone");
        }
        let found = check("<div>\r<div>\r<span class=\"lt-buton\">x</span></div></div>");
        let (line, column) = line_and_column(
            &utf16("<div>\r<div>\r<span class=\"lt-buton\">x</span></div></div>"),
            found[0].start,
        );
        assert_eq!((line, column), (3, 14));
    }

    #[test]
    fn for_on_an_output_gets_the_advice_for_an_output() {
        let page = |html: &str| diagnose_page(&utf16(html), &manifest::for_tests());
        let found = page(r#"<output for="a b">1</output>"#);
        assert_eq!(found.len(), 2, "{found:?}");
        assert_eq!(
            found[0].message,
            r#"for="a b" points at the id "a", which does not exist on the page. The <output> is then not tied to the field it shows the result of. Write that id on the field, or take it out of for."#
        );
        // On a label it is still the advice for a label.
        let found = page(r#"<label class="lt-label" for="gone">A</label>"#);
        assert!(
            found
                .iter()
                .any(|f| f.rule == "id-not-found" && f.message.contains("Write for on the label")),
            "{found:?}"
        );
    }

    #[test]
    fn an_id_list_is_split_on_whitespace_as_chromium_reads_it() {
        // Chromium splits aria-describedby and aria-labelledby on U+3000,
        // U+2005, U+000B and more of JavaScript's whitespace, and gave no
        // description for an id with one, though HTML splits only on ASCII
        // whitespace (Chromium 148, 2026-12-13). The builder
        // functions refuse such an id, and the check reports the list.
        let found: Vec<String> = diagnose_page(
            &utf16("<input id=\"c\" aria-label=\"Name\" aria-describedby=\"a\u{3000}b\"><p id=\"a\u{3000}b\">Help</p>"),
            &manifest::for_tests(),
        )
        .into_iter()
        .filter(|f| f.rule == "id-not-found")
        .map(|f| f.message)
        .collect();
        assert_eq!(found.len(), 2, "{found:?}");
    }

    #[test]
    fn for_on_a_label_and_popovertarget_name_one_id_each() {
        // Only for on an <output> is a list. On a label, and in
        // popovertarget, the browser looks the whole value up as one id: a
        // label with for="a b" labels the field with id="a b" (seen in
        // three engines).
        let missing = |html: &str| -> Vec<String> {
            diagnose_page(&utf16(html), &manifest::for_tests())
                .into_iter()
                .filter(|f| f.rule == "id-not-found")
                .map(|f| f.message)
                .collect()
        };
        for html in [
            r#"<label class="lt-label" for="a b">Name</label><input id="a b" name="n">"#,
            r#"<button type="button" popovertarget="a b">Open</button><div id="a b" popover>Panel</div>"#,
        ] {
            assert_eq!(missing(html), Vec::<String>::new(), "{html}");
        }
        // Missing, it is one id that is missing, not two.
        let found =
            missing(r#"<label class="lt-label" for="a b">Name</label><input id="c" name="n">"#);
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(
            found[0].starts_with(r#"for="a b" points at the id "a b", which does not exist"#),
            "{}",
            found[0]
        );
    }

    #[test]
    fn a_text_is_wired_only_by_a_field() {
        let page = |html: &str| diagnose_page(&utf16(html), &manifest::for_tests());
        const NOTE: &str = r#"<p class="lt-help-text" id="note">Prices in EB.</p>"#;
        for other in [
            r#"<table class="lt-table" aria-describedby="note"><caption>Jobs</caption><tbody><tr><td>1</td></tr></tbody></table>"#,
            r#"<div aria-describedby="note">Jobs</div>"#,
            r#"<input type="hidden" name="n" aria-describedby="note">"#,
            r#"<form aria-describedby="note"><input class="lt-input" aria-label="A"></form>"#,
            r#"<div contenteditable="false" aria-describedby="note">Jobs</div>"#,
        ] {
            let found = page(&format!("{NOTE}{other}"));
            assert_eq!(
                found.iter().filter(|f| f.rule == "text-not-wired").count(),
                1,
                "{other}: {found:?}"
            );
        }
        let mut fields = vec![
            r#"<input class="lt-input" aria-label="A" aria-describedby="note">"#.to_string(),
            r#"<select aria-label="A" aria-describedby="note"><option>One</option></select>"#.into(),
            r#"<textarea aria-label="A" aria-describedby="note"></textarea>"#.into(),
            r#"<button class="lt-button" aria-describedby="note">Save</button>"#.into(),
            r#"<fieldset class="lt-fieldset" aria-describedby="note"><legend class="lt-legend">Delivery</legend></fieldset>"#.into(),
        ];
        fields.push(r#"<div role="button" tabindex="0" aria-describedby="note">Save</div>"#.into());
        fields.push(r#"<div contenteditable aria-label="A" aria-describedby="note"></div>"#.into());
        for role in [
            "menuitemcheckbox",
            "menuitemradio",
            "combobox",
            "textbox",
            "searchbox",
            "spinbutton",
            "slider",
            "listbox",
            "radiogroup",
            "checkbox",
            "switch",
            "radio",
            "group",
        ] {
            fields.push(format!(
                r#"<div role="{role}" aria-label="A" aria-describedby="note"></div>"#
            ));
        }
        for field in fields {
            let found = page(&format!("{NOTE}{field}"));
            assert!(
                found.iter().all(|f| f.rule != "text-not-wired"),
                "{field}: {found:?}"
            );
        }
    }

    #[test]
    fn an_error_that_shows_is_on_a_field_that_is_invalid() {
        let page = |html: &str| {
            diagnose_page(&utf16(html), &manifest::for_tests())
                .into_iter()
                .filter(|f| f.rule == "error-without-invalid")
                .collect::<Vec<_>>()
        };
        const TEXT: &str = r#"<p class="lt-error-text" id="e">Enter an address.</p>"#;
        let field = |more: &str| {
            format!(
                r#"<label for="a">A</label><input class="lt-input" id="a" aria-describedby="h e" {more}>{TEXT}"#
            )
        };
        for wrong in ["", r#"aria-invalid="false""#, r#"aria-invalid="""#] {
            let found = page(&field(wrong));
            assert_eq!(found.len(), 1, "{wrong}: {found:?}");
            assert_eq!(found[0].severity, Severity::Info);
            assert!(found[0].message.contains("<input>"), "{found:?}");
        }
        for right in [
            r#"aria-invalid="true""#,
            r#"aria-invalid="spelling""#,
            // What a script decides, the source does not say.
            r#"data-attr:aria-invalid="$wrong""#,
            r#"data-attr="{'aria-invalid': $wrong}""#,
        ] {
            assert!(page(&field(right)).is_empty(), "{right}");
        }
        let with = |text: &str| {
            page(&format!(
                r#"<label for="a">A</label><input class="lt-input" id="a" aria-describedby="e">{text}"#
            ))
        };
        for quiet in [
            r#"<p class="lt-error-text" id="e" hidden>Enter an address.</p>"#,
            r#"<p class="lt-error-text" id="e"></p>"#,
            r#"<p class="lt-error-text" id="e" data-variant="warning">Over budget.</p>"#,
            r#"<p class="lt-error-text" id="e" data-show="$wrong">Enter an address.</p>"#,
            r#"<p class="lt-error-text" id="e" :hidden="!wrong">Enter an address.</p>"#,
            r#"<div style="display: none"><p class="lt-error-text" id="e">Enter an address.</p></div>"#,
            r#"<p class="lt-error-text" id="e" style="visibility:hidden">Enter an address.</p>"#,
            r#"<p class="lt-error-text hidden" id="e">Enter an address.</p>"#,
            r#"<div class="d-none"><p class="lt-error-text" id="e">Enter an address.</p></div>"#,
            r#"<p class="lt-error-text" id="e" :class="{hidden: !wrong}">Enter an address.</p>"#,
            r#"<p class="lt-error-text" id="e" data-style:display="$wrong ? 'block' : 'none'">Enter an address.</p>"#,
            r#"<p class="lt-error-text" id="e" x-cloak>Enter an address.</p>"#,
            r#"<p class="lt-error-text" id="e" v-else-if="wrong">Enter an address.</p>"#,
            r#"<noscript><p class="lt-error-text" id="e">Enter an address.</p></noscript>"#,
            r#"<p class="lt-help-text" id="e">An address with an @.</p>"#,
        ] {
            assert!(with(quiet).is_empty(), "{quiet}: {:?}", with(quiet));
        }
        // <lt-field> writes aria-invalid itself while the text shows.
        assert!(page(&format!("<lt-field>{}</lt-field>", field(""))).is_empty());
        // One text about several fields: one of them is the wrong one.
        let two = |first: &str| {
            page(&format!(
                r#"<input aria-label="From" aria-describedby="e" {first}><input aria-label="To" aria-describedby="e">{TEXT}"#
            ))
        };
        assert!(two(r#"aria-invalid="true""#).is_empty());
        assert_eq!(two("").len(), 1);
        // aria-invalid is not for a group, a radio button or a button.
        for other in [
            r#"<fieldset aria-describedby="e"><legend>A</legend></fieldset>"#,
            r#"<input type="radio" aria-label="A" aria-describedby="e">"#,
            r#"<button aria-describedby="e">Save</button>"#,
        ] {
            assert!(page(&format!("{other}{TEXT}")).is_empty(), "{other}");
        }
    }

    #[test]
    fn a_field_marked_required_is_required() {
        let page = |html: &str| {
            diagnose_page(&utf16(html), &manifest::for_tests())
                .into_iter()
                .filter(|f| f.rule == "marker-without-required")
                .collect::<Vec<_>>()
        };
        let field = |marker: &str, more: &str| {
            page(&format!(
                r#"<label class="lt-label" for="a" {marker}>A</label><input class="lt-input" id="a" {more}>"#
            ))
        };
        // Razor writes data-required="" for a null, and the star shows. On
        // a page read from the browser, data-required alone is the same.
        for marker in [
            r#"data-required="symbol""#,
            r#"data-required="text""#,
            r#"data-required="""#,
            "data-required",
        ] {
            let found = field(marker, "");
            assert_eq!(found.len(), 1, "{marker}: {found:?}");
            assert_eq!(found[0].severity, Severity::Info);
            for required in [
                "required",
                r#"aria-required="true""#,
                r#":required="needed""#,
                "{...props}",
                // Cannot be filled in, so it cannot be required either.
                "disabled",
                "readonly",
                r#"type="range""#,
                r#"type="hidden""#,
            ] {
                assert!(field(marker, required).is_empty(), "{marker} {required}");
            }
            // What ASP.NET's asp-for writes for [Required]: its validation
            // script stops the form, but a screen reader is not told that
            // the field is required (the owner, 2026-12-29), and the
            // message says what to write beside asp-for.
            let found = field(
                marker,
                r#"data-val="true" data-val-required="The A field is required.""#,
            );
            assert_eq!(found.len(), 1, "{marker}");
            assert!(
                found[0].message.contains("beside asp-for")
                    && found[0].message.contains("data-val-required"),
                "{found:?}"
            );
            // The script reads data-val-required only beside data-val="true".
            let found = field(marker, r#"data-val-required="A""#);
            assert_eq!(found.len(), 1, "{marker}");
            assert!(!found[0].message.contains("asp-for"), "{found:?}");
            assert_eq!(
                field(marker, r#"data-val="false" data-val-required="A""#).len(),
                1,
                "{marker}"
            );
            // Nor on a checkbox (jquery.validate.unobtrusive 4.0.0, the
            // adapter for "required"), where ASP.NET writes it for a bool:
            // the message does not say that the script requires it.
            let found = field(
                marker,
                r#"type="checkbox" data-val="true" data-val-required="A""#,
            );
            assert_eq!(found.len(), 1, "{marker}");
            assert!(!found[0].message.contains("asp-for"), "{found:?}");
        }
        assert!(field("", "").is_empty());
        assert!(field("data-optional", "").is_empty());
        // Around the field, and in <lt-field>, which does not write required.
        let around = r#"<label class="lt-label" data-required="symbol">A <select class="lt-select"><option>B</option></select></label>"#;
        assert_eq!(page(around).len(), 1);
        assert_eq!(page(&format!("<lt-field>{around}</lt-field>")).len(), 1);
        // A field in a disabled group cannot be filled in.
        assert!(page(&format!(
            "<fieldset disabled><legend>B</legend>{around}</fieldset>"
        ))
        .is_empty());
        // required on one radio button is required on the group.
        assert!(page(
            r#"<label class="lt-label" for="a" data-required="symbol">A</label><input type="radio" id="a" name="n"><input type="radio" name="n" aria-label="B" required>"#
        )
        .is_empty());
        // A disabled one is not.
        assert_eq!(
            page(
                r#"<label class="lt-label" for="a" data-required="symbol">A</label><input type="radio" id="a" name="n"><input type="radio" name="n" aria-label="B" disabled>"#
            )
            .len(),
            1
        );
    }

    #[test]
    fn a_group_marked_required_has_a_choice_to_make() {
        let notes = |html: &str| {
            diagnose_page(&utf16(html), &manifest::for_tests())
                .into_iter()
                .filter(|f| f.rule == "marker-without-required")
                .collect::<Vec<_>>()
        };
        let radio = |id: &str, more: &str| {
            format!(
                r#"<input type="radio" id="{id}" name="n" {more}><label for="{id}">{id}</label>"#
            )
        };
        let group = |on: &str, legend: &str, content: &str| {
            format!(
                r#"<fieldset class="lt-fieldset" {on}><legend class="lt-legend" {legend}>A</legend>{content}</fieldset>"#
            )
        };
        const MARKED: &str = r#"data-required="symbol""#;
        let plain = format!("{}{}", radio("a", ""), radio("b", ""));

        let found = notes(&group("", MARKED, &plain));
        assert_eq!(found.len(), 1, "{found:?}");
        assert_eq!(found[0].severity, Severity::Info);
        // The outer mark is about the choice in the inner group.
        let nested = group("", MARKED, &group("", "", &plain));
        assert_eq!(notes(&nested).len(), 1);
        // A disabled button, a hidden field and a button are no answer.
        let beside = format!(
            r#"{}{}<input type="hidden" name="h"><button type="button">B</button>"#,
            radio("a", ""),
            radio("b", "disabled")
        );
        assert_eq!(notes(&group("", MARKED, &beside)).len(), 1);

        for (why, quiet) in [
            ("not marked", group("", "", &plain)),
            (
                "one is required",
                group(
                    "",
                    MARKED,
                    &format!("{}{}", radio("a", ""), radio("b", "required")),
                ),
            ),
            (
                "one is chosen",
                group(
                    "",
                    MARKED,
                    &format!("{}{}", radio("a", "checked"), radio("b", "")),
                ),
            ),
            (
                "bound to a script",
                group("", MARKED, &radio("a", r#":required="needed""#)),
            ),
            (
                "from a spread",
                group("", MARKED, &radio("a", "{...props}")),
            ),
            (
                "checkboxes",
                group("", MARKED, r#"<input type="checkbox" aria-label="B">"#),
            ),
            (
                "a text field too",
                group("", MARKED, &format!(r#"{plain}<input aria-label="B">"#)),
            ),
            (
                "a web component",
                group("", MARKED, &format!("{plain}<my-date></my-date>")),
            ),
            ("disabled", group("disabled", MARKED, &plain)),
            (
                "in a disabled group",
                group("disabled", "", &group("", MARKED, &plain)),
            ),
            (
                "said to a screen reader",
                group(r#"role="radiogroup" aria-required="true""#, MARKED, &plain),
            ),
            ("all disabled", group("", MARKED, &radio("a", "disabled"))),
            ("empty", group("", MARKED, "")),
        ] {
            assert!(notes(&quiet).is_empty(), "{why}: {:?}", notes(&quiet));
        }
    }

    #[test]
    fn an_empty_for_and_an_empty_id_are_not_a_label() {
        let rules = |html: &str| {
            diagnose_page(&utf16(html), &manifest::for_tests())
                .iter()
                .map(|f| f.rule)
                .collect::<Vec<_>>()
        };
        assert_eq!(
            rules(r#"<label class="lt-label" for="">A</label><input class="lt-input" id="">"#),
            ["for-points-nowhere", "without-name"]
        );
    }

    #[test]
    fn an_expression_in_a_tag_is_one_attribute() {
        for tag in [
            r#"<label class="lt-label" @Html.Raw("data-required=\"symbol\"") for="a">A</label>"#,
            r#"<label class="lt-label" @(Model.Required ? Html.Raw("data-required=\"symbol\"") : null) for="a">A</label>"#,
            r#"<input class="lt-input" @Html.Raw(Model.Invalid ? "data-state=\"invalid\"" : "")>"#,
            // Blade, with a blank in the parentheses, and before them.
            r#"<button class="lt-button" type="button" @disabled($order->total > 10)>Order</button>"#,
            r#"<button class="lt-button" type="button" @disabled ($order->total > 10)>Order</button>"#,
        ] {
            let found = diagnose_markup(&utf16(tag), &manifest::for_tests());
            assert!(found.is_empty(), "{tag}: {found:?}");
        }
        // One that does not close swallows nothing after it, also when there is
        // a parenthesis further down.
        for open in [
            r#"<label class="lt-label" @Html.Raw( data-required="stjerne">A</label>"#,
            r#"<label class="lt-label" @Html.Raw( data-required="stjerne">A</label><p>later ) text</p>"#,
        ] {
            let found = diagnose_markup(&utf16(open), &manifest::for_tests());
            assert_eq!(found.len(), 1, "{open}: {found:?}");
            assert_eq!(found[0].rule, "invalid-class-value");
        }
    }

    #[test]
    fn a_duplicate_id_says_what_points_at_it() {
        let page = |html: &str| diagnose_page(&utf16(html), &manifest::for_tests());
        const FIELD: &str = "https://lo-tek.sobernetics.no/components/field/";
        const GENERAL: &str = "https://lo-tek.sobernetics.no/markup-and-behaviour/";
        for (html, says, link) in [
            (
                r#"<div id="dup"></div><span id="dup"></span>"#,
                r#"id="dup" appears more than once on the page. Anything that points at it reaches the first one. Every id must be unique."#,
                GENERAL,
            ),
            (
                r#"<label class="lt-label" for="a">A</label><input class="lt-input" id="a"><p id="a">Again</p>"#,
                r#"id="a" appears more than once on the page. On this page, for points at the first of them. Every id must be unique."#,
                FIELD,
            ),
            (
                r#"<h2 id="t">Jobs</h2><section aria-labelledby="t"><p>Open jobs.</p></section><h2 id="t">Again</h2>"#,
                r#"id="t" appears more than once on the page. On this page, aria-labelledby points at the first of them. Every id must be unique."#,
                GENERAL,
            ),
            (
                r##"<button class="lt-button" aria-controls="menu">Menu</button><ul id="menu"><li>One</li></ul><a href="#menu">To the menu</a><div id="menu"></div>"##,
                r##"id="menu" appears more than once on the page. On this page, aria-controls and a link to "#menu" point at the first of them. Every id must be unique."##,
                GENERAL,
            ),
            (
                r##"<svg aria-hidden="true"><symbol id="i"><path d="M0 0"/></symbol><symbol id="i"><path d="M1 1"/></symbol><use href="#i"/></svg>"##,
                r#"id="i" appears more than once on the page. Anything that points at it reaches the first one. Every id must be unique."#,
                GENERAL,
            ),
        ] {
            let found: Vec<_> = page(html)
                .into_iter()
                .filter(|f| f.rule == "duplicate-id")
                .collect();
            assert_eq!(found.len(), 1, "{html}: {found:?}");
            assert_eq!(found[0].message, says, "{html}");
            assert_eq!(found[0].link, link, "{html}");
        }
    }

    #[test]
    fn an_error_or_help_text_without_text_is_not_reported() {
        let page = |html: &str| diagnose_page(&utf16(html), &manifest::for_tests());
        const FIELD: &str =
            r#"<label class="lt-label" for="a">A</label><input class="lt-input" id="a">"#;
        for text in [
            r#"<p class="lt-error-text"></p>"#,
            "<p class=\"lt-error-text\">  \n </p>",
            r#"<p class="lt-error-text" data-variant="warning"></p>"#,
            // Blanks written as character references, as `textContent` reads them.
            r#"<p class="lt-error-text">&nbsp;</p>"#,
            r#"<p class="lt-error-text">&#160;</p>"#,
            r#"<p class="lt-error-text">&#x20;</p>"#,
            r#"<p class="lt-error-text">&#32;</p>"#,
            "<p class=\"lt-error-text\">\u{a0}</p>",
        ] {
            let found = page(&format!("{FIELD}{text}"));
            assert!(found.is_empty(), "{text}: {found:?}");
        }
        let found = page(&format!(r#"{FIELD}<p class="lt-error-text">&amp;</p>"#));
        assert_eq!(found.len(), 1, "{found:?}");
        // A help text without text is silent too, the owner's choice
        // (2026-12-29): <lt-field> does not wire an empty one either.
        for text in [
            r#"<p class="lt-help-text"></p>"#,
            "<p class=\"lt-help-text\"> &nbsp; </p>",
        ] {
            let found = page(&format!("{FIELD}{text}"));
            assert!(found.is_empty(), "{text}: {found:?}");
        }
        // An image with a text alternative is not empty.
        for text in [
            r#"<p class="lt-help-text"><img src="i.png" alt="Help"></p>"#,
            r#"<p class="lt-error-text"><img src="i.png" alt="Wrong"></p>"#,
        ] {
            let found = page(&format!("{FIELD}{text}"));
            assert_eq!(found.len(), 1, "{text}: {found:?}");
        }
        let found = page(&format!(r#"{FIELD}<p class="lt-help-text">Help</p>"#));
        assert_eq!(found.len(), 1, "{found:?}");
        assert_eq!(found[0].rule, "text-not-wired");
    }

    #[test]
    fn a_warning_nothing_points_at_is_told_of_the_field_and_its_own_option() {
        let page = |html: &str| diagnose_page(&utf16(html), &manifest::for_tests());
        const BUILDER: &str = "If the code that renders the markup can call a builder function, lt.field({ id, warning: true }) or Lt.field(id = ..., warning = true) writes both the id and aria-describedby.";
        for (attributes, write) in [
            (
                "",
                "Write an id on the text and the same id in aria-describedby on the field",
            ),
            (
                r#" id="a-text""#,
                "Write that id in aria-describedby on the field",
            ),
        ] {
            let html = format!(
                r#"<label class="lt-label" for="a">A</label><input class="lt-input" id="a"><p class="lt-error-text" data-variant="warning"{attributes}>Text</p>"#
            );
            let found = page(&html);
            assert_eq!(found.len(), 1, "{html}: {found:?}");
            assert_eq!(found[0].rule, "text-not-wired");
            let ends = format!(
                "{write}, or put the field and the text in <lt-field>, which wires them in the browser. {BUILDER}"
            );
            assert!(found[0].message.ends_with(&ends), "{}", found[0].message);
            assert!(
                !found[0].message.contains("describedBy"),
                "{}",
                found[0].message
            );
        }
    }

    #[test]
    fn an_error_text_and_a_warning_are_two_parts_of_a_field() {
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        const ERROR: &str = r#"<p class="lt-error-text" hidden>Wrong</p>"#;
        const WARNING: &str = r#"<p class="lt-error-text" data-variant="warning">Much</p>"#;
        let field = |texts: &str| {
            format!(r#"<lt-field><label for="a">A</label><input id="a">{texts}</lt-field>"#)
        };
        for texts in [format!("{ERROR}{WARNING}"), format!("{WARNING}{ERROR}")] {
            let found = markup(&field(&texts));
            assert!(found.is_empty(), "{texts}: {found:?}");
        }
        for (texts, part) in [
            (format!("{WARNING}{WARNING}"), "warning"),
            (format!("{ERROR}{ERROR}{WARNING}"), "error"),
        ] {
            let found = markup(&field(&texts));
            assert_eq!(found.len(), 1, "{texts}: {found:?}");
            assert_eq!(found[0].rule, "part-repeated");
            assert!(
                found[0]
                    .message
                    .contains(&format!("the part \"{part}\" more than once")),
                "{}",
                found[0].message
            );
        }
    }

    #[test]
    fn a_text_in_the_legend_of_a_fieldset_is_part_of_the_groups_name() {
        let page = |html: &str| diagnose_page(&utf16(html), &manifest::for_tests());
        let not_wired = |html: &str| -> Vec<String> {
            page(html)
                .into_iter()
                .filter(|f| f.rule == "text-not-wired")
                .map(|f| f.message)
                .collect()
        };
        const GROUP: &str =
            " If it is about the whole group, aria-describedby on the <fieldset> is where the id goes.";
        // In the fieldset's first legend child the text is read as part of
        // the group's name (HTML-AAM): there is nothing to wire.
        for html in [
            r#"<fieldset class="lt-fieldset"><legend class="lt-legend">Contact <span class="lt-help-text">Pick one</span></legend><label><input type="radio" name="c"> Mail</label></fieldset>"#,
            // The first legend child, also when another element comes first.
            r#"<fieldset class="lt-fieldset"><div></div><legend class="lt-legend">Contact <span class="lt-help-text">Pick one</span></legend><label><input type="radio" name="c"> Mail</label></fieldset>"#,
        ] {
            assert_eq!(not_wired(html), Vec::<String>::new(), "{html}");
        }
        // A second legend names nothing, so its text is reported, in the
        // group.
        let found = not_wired(
            r#"<fieldset class="lt-fieldset"><legend class="lt-legend">Contact</legend><legend><span class="lt-help-text">Pick one</span></legend><label><input type="radio" name="c"> Mail</label></fieldset>"#,
        );
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(found[0].ends_with(GROUP), "{}", found[0]);
        // A legend outside a fieldset names nothing either.
        let found = not_wired(
            r#"<legend>Contact <span class="lt-help-text">Pick one</span></legend><label><input type="radio" name="c"> Mail</label>"#,
        );
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(
            !found[0].contains("If it is about the whole group"),
            "{}",
            found[0]
        );
        // In the fieldset and outside its legend: reported, with the
        // sentence on the group.
        let found = not_wired(
            r#"<fieldset class="lt-fieldset"><legend class="lt-legend">Contact</legend><label><input type="radio" name="c"> Mail</label><p class="lt-help-text">Pick one</p></fieldset>"#,
        );
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(found[0].ends_with(GROUP), "{}", found[0]);
    }

    #[test]
    fn a_text_in_an_element_with_a_group_role_gets_the_word_on_its_group() {
        let page = |html: &str| diagnose_page(&utf16(html), &manifest::for_tests());
        let last = |html: &str| -> String {
            let found: Vec<_> = page(html)
                .into_iter()
                .filter(|f| f.rule == "text-not-wired")
                .collect();
            assert_eq!(found.len(), 1, "{html}: {found:?}");
            found[0].message.clone()
        };
        let role = |name: &str| {
            format!(
                r#" If it is about the whole group, aria-describedby on the element with role="{name}" is where the id goes."#
            )
        };
        const FIELDSET: &str =
            " If it is about the whole group, aria-describedby on the <fieldset> is where the id goes.";
        for name in ["group", "radiogroup"] {
            let says = last(&format!(
                r#"<div role="{name}" aria-label="Contact"><label><input type="radio" name="c"> Mail</label><label><input type="radio" name="c"> Phone</label><p class="lt-help-text">Pick one</p></div>"#
            ));
            assert!(says.ends_with(&role(name)), "{name}: {says}");
            assert!(says.contains("together with the field."), "{says}");
        }
        // The nearest group is the one named.
        let says = last(
            r#"<div role="group" aria-label="Order"><fieldset class="lt-fieldset"><legend class="lt-legend">Contact</legend><label><input type="radio" name="c"> Mail</label><p class="lt-help-text">Pick one</p></fieldset></div>"#,
        );
        assert!(says.ends_with(FIELDSET), "{says}");
        let says = last(
            r#"<fieldset class="lt-fieldset"><legend class="lt-legend">Order</legend><div role="radiogroup" aria-label="Contact"><label><input type="radio" name="c"> Mail</label><p class="lt-help-text">Pick one</p></div></fieldset>"#,
        );
        assert!(says.ends_with(&role("radiogroup")), "{says}");
        // Another role is no group, and gets no word on one.
        let says = last(
            r#"<div role="region" aria-label="Contact"><label for="m">Mail</label><input id="m"><p class="lt-help-text">Pick one</p></div>"#,
        );
        assert!(!says.contains("If it is about the whole group"), "{says}");
    }

    #[test]
    fn the_group_word_goes_by_the_first_role_token_the_core_knows() {
        let page = |html: &str| diagnose_page(&utf16(html), &manifest::for_tests());
        let last = |html: &str| -> String {
            let found: Vec<_> = page(html)
                .into_iter()
                .filter(|f| f.rule == "text-not-wired")
                .collect();
            assert_eq!(found.len(), 1, "{html}: {found:?}");
            found[0].message.clone()
        };
        let inside = |roles: &str| {
            format!(
                r#"<div role="{roles}" aria-label="C"><label><input type="radio" name="c"> Mail</label><label><input type="radio" name="c"> Phone</label><p class="lt-help-text">Pick one</p></div>"#
            )
        };
        // The element's role is its first known token: none, and region, are
        // no group, whatever comes after them.
        for roles in ["none radiogroup", "region group"] {
            let says = last(&inside(roles));
            assert!(
                !says.contains("If it is about the whole group"),
                "{roles}: {says}"
            );
        }
        // A token the core does not know is passed over, so the first known
        // one is radiogroup.
        let says = last(&inside("unknownthing radiogroup"));
        assert!(
            says.ends_with(
                r#" If it is about the whole group, aria-describedby on the element with role="radiogroup" is where the id goes."#
            ),
            "{says}"
        );
    }

    #[test]
    fn an_element_is_a_field_by_the_first_role_token_the_core_knows() {
        let page = |html: &str| diagnose_page(&utf16(html), &manifest::for_tests());
        let not_wired = |roles: &str| -> usize {
            let html = format!(
                r#"<div role="{roles}" aria-label="Contact" aria-describedby="h"><label><input type="radio" name="c"> Mail</label><label><input type="radio" name="c"> Phone</label></div><p class="lt-help-text" id="h">Pick one</p>"#
            );
            page(&html)
                .into_iter()
                .filter(|f| f.rule == "text-not-wired")
                .count()
        };
        // The first known token is none: the element is no field, and its
        // aria-describedby wires nothing.
        assert_eq!(not_wired("none radiogroup"), 1, "none radiogroup");
        // A token the core does not know is passed over, and a role is read
        // without regard to case: these are radiogroups, and wire the text.
        assert_eq!(
            not_wired("unknownthing radiogroup"),
            0,
            "unknownthing radiogroup"
        );
        assert_eq!(not_wired("RadioGroup"), 0, "RadioGroup");
    }

    #[test]
    fn a_text_in_the_first_legend_is_not_reported_whatever_aria_the_fieldset_has() {
        let page = |html: &str| diagnose_page(&utf16(html), &manifest::for_tests());
        let not_wired = |html: &str| -> Vec<String> {
            page(html)
                .into_iter()
                .filter(|f| f.rule == "text-not-wired")
                .map(|f| f.message)
                .collect()
        };
        let fieldset = |attributes: &str| {
            format!(
                r#"<h2 id="h">Contact</h2><fieldset class="lt-fieldset"{attributes}><legend class="lt-legend" id="l">Contact <span class="lt-help-text">Pick one</span></legend><label><input type="radio" name="c"> Mail</label></fieldset>"#
            )
        };
        // The rule does not work out the fieldset's name. A text in the first
        // legend child is passed, also when aria-label or aria-labelledby may
        // name the fieldset instead (or name it by the legend itself): a
        // finding missed in a rare case, never a false one.
        for attributes in [
            r#" aria-label="Contact""#,
            r#" aria-labelledby="h""#,
            r#" aria-labelledby="l""#,
            r#" aria-label="""#,
        ] {
            assert_eq!(
                not_wired(&fieldset(attributes)),
                Vec::<String>::new(),
                "{attributes}"
            );
        }
    }

    #[test]
    fn an_unclosed_brace_in_a_tag_does_not_swallow_the_rest() {
        let page = |html: &str| -> Vec<&'static str> {
            diagnose_page(&utf16(html), &manifest::for_tests())
                .iter()
                .map(|f| f.rule)
                .collect()
        };
        let open = r#"<lt-field><label class="lt-label" for="a">N</label><input class="lt-input" {oops id="a" name="a"></lt-field>"#;
        assert!(
            !rules_in(open).contains(&"control-without-wiring"),
            "{:?}",
            rules_in(open)
        );
        assert!(!page(open).contains(&"id-not-found"), "{:?}", page(open));
        // A backtick in a JSX comment opens a quote that never closes, so
        // the braces never close either, and the comment is read as a plain
        // attribute name.
        let comment = r#"<lt-field><label class="lt-label" for="a">N</label><input {/* see `props */} class="lt-input" id="a"></lt-field>"#;
        assert!(
            !rules_in(comment).contains(&"control-without-wiring"),
            "{:?}",
            rules_in(comment)
        );
        // What comes after the brace is still read.
        let after = r#"<button {x class="lt-button" data-variant="nope">Go</button>"#;
        assert!(
            rules_in(after).contains(&"invalid-class-value"),
            "{:?}",
            rules_in(after)
        );
    }

    /// The rules a piece of markup gives, in markup mode.
    fn rules_in(html: &str) -> Vec<&'static str> {
        diagnose_markup(&utf16(html), &manifest::for_tests())
            .iter()
            .map(|f| f.rule)
            .collect()
    }

    #[test]
    fn a_spread_or_a_shorthand_with_spaces_in_its_braces_is_read_as_one() {
        for (html, rule) in [
            (
                r#"<input class="lt-checkbox" { ...props }>"#,
                "class-on-wrong-tag",
            ),
            (
                r#"<lt-field disabled><label for="a">N</label><input class="lt-input" id="a" { ...rest }></lt-field>"#,
                "disabled-not-on-control",
            ),
            (
                r#"<lt-field><label className="lt-label" { ...field.label }>N</label><input className="lt-input" { ...field.control } /></lt-field>"#,
                "control-without-wiring",
            ),
            // Svelte's shorthand with spaces is the attribute itself.
            (
                r#"<lt-field><label for="x">N</label><input class="lt-input" { id }></lt-field>"#,
                "control-without-wiring",
            ),
        ] {
            assert!(
                !rules_in(html).contains(&rule),
                "{rule}: {html}: {:?}",
                rules_in(html)
            );
        }
    }

    #[test]
    fn a_name_in_braces_that_is_no_identifier_is_no_shorthand() {
        // `{invalid}` is Svelte's `invalid={invalid}`, an attribute lt-field
        // no longer has; `{required-marker}` cannot be one.
        assert!(rules_in(
            r#"<lt-field {invalid}><label for="a">N</label><input id="a"></lt-field>"#
        )
        .contains(&"removed-attribute"));
        let rules = rules_in(
            r#"<lt-field {required-marker}><label for="a">N</label><input id="a"></lt-field>"#,
        );
        assert!(!rules.contains(&"removed-attribute"), "{rules:?}");
    }

    #[test]
    fn a_class_the_core_cannot_read_on_a_field_label_is_left_to_the_template() {
        let quiet = |attributes: &str| {
            for html in [
                format!(
                    r#"<label {attributes} for="a">N</label><lt-field><input id="a"></lt-field>"#
                ),
                format!(
                    r#"<lt-field><div><label {attributes} for="a">N</label></div><input id="a"></lt-field>"#
                ),
            ] {
                let rules = rules_in(&html);
                assert!(!rules.contains(&"label-without-class"), "{html}: {rules:?}");
            }
        };
        for attributes in [
            r#"className="lt-label""#,
            r#"className={cx("lt-label")}"#,
            r#"class:lt-label={true}"#,
            r#"class:list={["lt-label"]}"#,
            r#"data-class:lt-label="true""#,
        ] {
            quiet(attributes);
        }
        // A label that is the first direct <label> of some <lt-field> is
        // reached by label.css, also when a later field finds it through
        // for, as with ids written twice.
        let rules = rules_in(
            r#"<lt-field><label for="a">N</label><input id="a"></lt-field><lt-field><input id="a"></lt-field>"#,
        );
        assert!(!rules.contains(&"label-without-class"), "{rules:?}");
    }

    #[test]
    fn an_id_from_a_binding_before_a_literal_id_still_wins() {
        // Datastar and Alpine write their attributes once the script runs,
        // over a literal written after them.
        for html in [
            r#"<lt-field><label for="x">N</label><input data-attr="{id: $fid}" id="b"></lt-field>"#,
            r#"<lt-field><label for="x">N</label><input x-bind="attrs" id="b"></lt-field>"#,
        ] {
            let rules = rules_in(html);
            assert!(
                !rules.contains(&"control-without-wiring"),
                "{html}: {rules:?}"
            );
        }
        // A spread does not: the literal after it is what stands.
        let rules =
            rules_in(r#"<lt-field><label for="x">N</label><input {...p} id="b"></lt-field>"#);
        assert!(rules.contains(&"control-without-wiring"), "{rules:?}");
    }

    #[test]
    fn a_field_label_label_css_cannot_reach_needs_lt_label_in_the_template() {
        // label.css gives the label its look before registration only when
        // it is the first <label> directly in <lt-field>. Any other label
        // the component takes gets the class at registration, and the form
        // moves when the script arrives.
        let found = |html: &str, page: bool| -> Vec<Finding> {
            let source = utf16(html);
            let all = if page {
                diagnose_page(&source, &manifest::for_tests())
            } else {
                diagnose_markup(&source, &manifest::for_tests())
            };
            all.into_iter()
                .filter(|f| f.rule == "label-without-class")
                .collect()
        };
        for html in [
            r#"<label for="a">N</label><lt-field><input id="a"></lt-field>"#,
            r#"<lt-field><div><label for="a">N</label></div><input id="a"></lt-field>"#,
        ] {
            for page in [false, true] {
                let found = found(html, page);
                assert_eq!(found.len(), 1, "{html} (page: {page}): {found:?}");
                // On the label.
                let at = html.find("<label").expect("a label") + 1;
                assert_eq!(found[0].start, at, "{html}");
                assert_eq!(found[0].severity, Severity::Warning);
                let message = &found[0].message;
                assert!(message.contains("lt-label"), "{message}");
                assert!(message.contains("registered"), "{message}");
                assert!(message.contains(r#"class="lt-label""#), "{message}");
            }
        }
        for html in [
            // label.css covers the first label directly in the field.
            r#"<lt-field><label for="a">N</label><input id="a"></lt-field>"#,
            // The class written by the template.
            r#"<label class="lt-label" for="a">N</label><lt-field><input id="a"></lt-field>"#,
            r#"<lt-field><div><label class="lt-label" for="a">N</label></div><input id="a"></lt-field>"#,
            // A class the template decides.
            r#"<label :class="c" for="a">N</label><lt-field><input id="a"></lt-field>"#,
            r#"<label class={c} for="a">N</label><lt-field><input id="a"></lt-field>"#,
            r#"<lt-field><div><label {...props}>N</label></div><input id="a"></lt-field>"#,
            // No control: the component leaves the field alone.
            r#"<lt-field><div><label>N</label></div><div contenteditable>Text</div></lt-field>"#,
        ] {
            for page in [false, true] {
                let messages: Vec<String> =
                    found(html, page).into_iter().map(|f| f.message).collect();
                assert_eq!(messages, Vec::<String>::new(), "{html} (page: {page})");
            }
        }
        // A condition only decides whether the label is there: when it is,
        // it is the field's, and further in (the owner, 2026-12-29).
        let conditional = r#"<lt-field>{% if a %}<div><label for="a">N</label></div>{% endif %}<input id="a"></lt-field>"#;
        assert_eq!(found(conditional, false).len(), 1, "{conditional}");
    }

    #[test]
    fn a_disabled_field_writes_disabled_on_its_control_in_the_template() {
        // Before the script runs, disabled on <lt-field> disables nothing.
        // The component writes it on the control at registration, so the
        // template must, as with for and id.
        let found = |html: &str, page: bool| -> Vec<Finding> {
            let source = utf16(html);
            let all = if page {
                diagnose_page(&source, &manifest::for_tests())
            } else {
                diagnose_markup(&source, &manifest::for_tests())
            };
            all.into_iter()
                .filter(|f| f.rule == "disabled-not-on-control")
                .collect()
        };
        for control in [
            r#"<input class="lt-input" id="a">"#,
            r#"<textarea class="lt-textarea" id="a"></textarea>"#,
            r#"<select class="lt-select" id="a"><option>One</option></select>"#,
        ] {
            let html =
                format!(r#"<lt-field disabled><label for="a">N</label>{control}</lt-field>"#);
            for page in [false, true] {
                let found = found(&html, page);
                assert_eq!(found.len(), 1, "{html} (page: {page}): {found:?}");
                // On the host's tag name.
                assert_eq!(found[0].start, 1, "{html}");
                assert_eq!(found[0].end, "<lt-field".len(), "{html}");
                assert_eq!(found[0].severity, Severity::Warning);
                assert!(
                    found[0].message.contains("disabled"),
                    "{}",
                    found[0].message
                );
                assert!(found[0].message.contains("control"), "{}", found[0].message);
            }
        }
        let field = |host: &str, control: &str| {
            format!(
                r#"<lt-field{host}><label for="a">N</label><input class="lt-input" id="a"{control}></lt-field>"#
            )
        };
        // Reported too: a host value the component reads as disabled, and a
        // control that names disabled without being disabled.
        for html in [
            // Astro writes disabled={true} so, and boolean-with-value leaves
            // it alone.
            field(r#" disabled="true""#, ""),
            field(" disabled", r#" aria-disabled="true""#),
            field(" disabled", r#" hx-disabled-elt="this""#),
        ] {
            for page in [false, true] {
                assert_eq!(found(&html, page).len(), 1, "{html} (page: {page})");
            }
        }
        for html in [
            // The control is disabled in the markup.
            field(" disabled", " disabled"),
            field(" disabled", r#" disabled="""#),
            field(" disabled", r#" disabled="disabled""#),
            // The field is not disabled.
            field("", ""),
            // The template decides whether the control is disabled.
            field(" disabled", r#" :disabled="x""#),
            field(" disabled", " disabled={x}"),
            field(" disabled", r#" x-bind:disabled="x""#),
            field(" disabled", r#" [disabled]="x""#),
            field(" disabled", r#" th:disabled="${x}""#),
            // A shorthand or a spread may give disabled too.
            field(" disabled", " {disabled}"),
            field(" disabled", " {...rest}"),
            field(" disabled", r#" v-bind="attrs""#),
            field(" disabled", r#" x-bind="attrs""#),
            field(" disabled", " @disabled($d)"),
            field(" disabled", r#" data-attr:disabled="$d""#),
            field(" disabled", r#" data-attr="{disabled: $d}""#),
            // A disabled fieldset disables the control without JavaScript.
            format!(
                "<fieldset disabled><legend>L</legend>{}</fieldset>",
                field(" disabled", "")
            ),
            // The template decides whether the field is disabled.
            field(" disabled={x}", ""),
            field(r#" :disabled="x""#, ""),
            // A spread or a binding next to disabled on the host may take it
            // away.
            field(" disabled {...rest}", ""),
            field(r#" disabled v-bind="attrs""#, ""),
            field(r#" disabled x-bind="attrs""#, ""),
            field(r#" disabled @attributes="Extra""#, ""),
            field(r#" disabled :disabled="off""#, ""),
            field(r#" disabled data-attr:disabled="$off""#, ""),
            // A value boolean-with-value tells to remove: no second finding.
            field(r#" disabled="false""#, ""),
            field(r#" disabled=" ""#, ""),
            // Template syntax in the host's tag.
            r#"<lt-field <?= $off ? 'disabled' : '' ?>><label for="a">N</label><input class="lt-input" id="a"></lt-field>"#
                .to_string(),
            r#"<lt-field disabled <?= $attrs ?>><label for="a">N</label><input class="lt-input" id="a"></lt-field>"#
                .to_string(),
            // No control: the component leaves the field alone.
            r#"<lt-field disabled><label>N</label><div contenteditable>Text</div></lt-field>"#
                .to_string(),
            // In each branch the control has disabled.
            r#"<lt-field disabled><label for="a">N</label>{% if a %}<input class="lt-input" id="a" disabled>{% else %}<textarea class="lt-textarea" id="a" disabled></textarea>{% endif %}</lt-field>"#
                .to_string(),
        ] {
            for page in [false, true] {
                let messages: Vec<String> =
                    found(&html, page).into_iter().map(|f| f.message).collect();
                assert_eq!(messages, Vec::<String>::new(), "{html} (page: {page})");
            }
        }
        let rules = |html: &str| -> Vec<&str> {
            diagnose_markup(&utf16(html), &manifest::for_tests())
                .iter()
                .map(|f| f.rule)
                .collect()
        };
        // The blank value is boolean-with-value's alone.
        assert_eq!(
            rules(&field(r#" disabled=" ""#, "")),
            ["boolean-with-value"]
        );
        // A condition only decides whether the control is there: in the
        // branch without disabled the field can be used (the owner,
        // 2026-12-29).
        assert_eq!(
            rules(
                r#"<lt-field disabled><label for="a">N</label>{% if a %}<input class="lt-input" id="a">{% else %}<input class="lt-input" id="a" disabled>{% endif %}</lt-field>"#
            ),
            ["disabled-not-on-control"]
        );
        // A bound host is quiet because the template decides, not because
        // boolean-with-value takes the value.
        for host in [" disabled={x}", r#" :disabled="x""#] {
            assert_eq!(rules(&field(host, "")), Vec::<&str>::new(), "{host}");
        }
    }

    #[test]
    fn a_text_in_a_label_is_part_of_the_fields_name() {
        let page = |html: &str| diagnose_page(&utf16(html), &manifest::for_tests());
        let not_wired = |html: &str| -> usize {
            page(html)
                .into_iter()
                .filter(|f| f.rule == "text-not-wired")
                .count()
        };
        // In the <label> the text is read as part of the field's name: there
        // is nothing to wire, also when it stands deeper in the label.
        for html in [
            r#"<label for="x">Name <span class="lt-help-text">As in your passport</span></label><input id="x">"#,
            r#"<label>Name <span><span class="lt-error-text">Required</span></span><input></label>"#,
            r#"<label for="x">Name <span class="lt-error-text" data-variant="warning">Check the spelling</span></label><input id="x">"#,
        ] {
            assert_eq!(not_wired(html), 0, "{html}");
        }
        // Beside the label it is in no name, and is reported.
        assert_eq!(
            not_wired(
                r#"<label for="x">Name</label><span class="lt-help-text">As in your passport</span><input id="x">"#
            ),
            1
        );
        // The class lt-label does not make an element a label.
        assert_eq!(
            not_wired(
                r#"<span class="lt-label">Name <span class="lt-help-text">As in your passport</span></span><input id="x">"#
            ),
            1
        );
    }

    #[test]
    fn a_spread_on_the_label_or_the_control_of_a_field_is_its_wiring() {
        let unwired = |html: &str| -> Vec<String> {
            diagnose_markup(&utf16(html), &manifest::for_tests())
                .into_iter()
                .filter(|f| f.rule == "control-without-wiring")
                .map(|f| f.message)
                .collect()
        };
        // lt.field() spread in Astro, JSX and Svelte writes for and id.
        for html in [
            r#"<lt-field><label for="x">Codename</label><input {...props} /></lt-field>"#,
            r#"<lt-field><label {...codename.label}>Codename</label><input id="x"></lt-field>"#,
            r#"<lt-field>
      <label {...codename.label}>Codename</label>
      <input {...lt.input({ type: "text" })} {...codename.control} name="codename" required />
      <p {...lt.errorText()} {...codename.error}>Enter a codename.</p>
    </lt-field>"#,
        ] {
            assert_eq!(unwired(html), Vec::<String>::new(), "{html}");
        }
        // A label and a control written out that do not meet are reported.
        let found =
            unwired(r#"<lt-field><label for="x">Codename</label><input id="y"></lt-field>"#);
        assert_eq!(found.len(), 1, "{found:?}");
        // A literal after a spread wins in JSX, Astro and Svelte, so the id
        // or for written after it is the one that counts. And a shorthand
        // or a comment in braces is no spread.
        for html in [
            r#"<lt-field><label for="x">Codename</label><input {...rest} id="y"></lt-field>"#,
            r#"<lt-field><label {...rest} for="x">Codename</label><input id="y"></lt-field>"#,
            r#"<lt-field><label for="x">Codename</label><input id="y" {value}></lt-field>"#,
            r#"<lt-field><label for="x">Codename</label><input id="y" {/* note */}></lt-field>"#,
        ] {
            assert_eq!(unwired(html).len(), 1, "{html}");
        }
        // A spread after the literal may write the attribute over it, and a
        // Svelte shorthand of the attribute itself gives it.
        for html in [
            r#"<lt-field><label for="x">Codename</label><input id="y" {...rest}></lt-field>"#,
            r#"<lt-field><label for="x">Codename</label><input {id}></lt-field>"#,
            r#"<lt-field><label {for}>Codename</label><input id="y"></lt-field>"#,
        ] {
            assert_eq!(unwired(html), Vec::<String>::new(), "{html}");
        }
    }

    #[test]
    fn a_spread_on_a_popover_panel_may_give_its_id() {
        let found = diagnose_markup(
            &utf16(
                r#"<lt-popover><button class="lt-button" type="button">Menu</button><div class="lt-popover" popover {...rest}>Contents</div></lt-popover>"#,
            ),
            &manifest::for_tests(),
        );
        assert!(
            !found.iter().any(|f| f.rule == "panel-without-id"),
            "{:?}",
            found.iter().map(|f| f.rule).collect::<Vec<_>>()
        );
    }

    #[test]
    fn a_text_beside_a_button_alone_gets_the_advice_for_the_button() {
        let page = |html: &str| diagnose_page(&utf16(html), &manifest::for_tests());
        let not_wired = |html: &str| -> Vec<String> {
            page(html)
                .into_iter()
                .filter(|f| f.rule == "text-not-wired")
                .map(|f| f.message)
                .collect()
        };
        // The text's parent holds one control, and it is a <button>.
        // <lt-field> and lt.field() wire fields, not buttons, so the advice
        // is aria-describedby on the button.
        for html in [
            r#"<div><button type="button">Send</button><p class="lt-help-text">We answer within a day.</p></div>"#,
            r#"<div><button type="button">Send</button><p class="lt-error-text">The message did not go.</p></div>"#,
        ] {
            let found = not_wired(html);
            assert_eq!(found.len(), 1, "{html}: {found:?}");
            assert!(found[0].contains("aria-describedby"), "{}", found[0]);
            assert!(found[0].contains("<button>"), "{}", found[0]);
            assert!(!found[0].contains("<lt-field>"), "{}", found[0]);
            assert!(!found[0].contains("lt.field("), "{}", found[0]);
        }
        // A field in the same parent, or two controls: the advice for a
        // field, with <lt-field> and lt.field().
        for html in [
            r#"<div><label for="m">Message</label><input id="m"><button type="button">Send</button><p class="lt-help-text">We answer within a day.</p></div>"#,
            r#"<div><button type="button">Send</button><button type="button">Save</button><p class="lt-help-text">We answer within a day.</p></div>"#,
        ] {
            let found = not_wired(html);
            assert_eq!(found.len(), 1, "{html}: {found:?}");
            assert!(found[0].contains("<lt-field>"), "{}", found[0]);
            assert!(found[0].contains("lt.field("), "{}", found[0]);
        }
        // With an id on the text the message says where the id is missing:
        // on the button, not on "any field".
        let found = not_wired(
            r#"<div><button type="button">Send</button><p class="lt-help-text" id="h">We answer within a day.</p></div>"#,
        );
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(
            found[0].contains(r#"its id "h" is not in aria-describedby on the <button>."#),
            "{}",
            found[0]
        );
        assert!(!found[0].contains("on any field"), "{}", found[0]);
        // An <input> that is a button, alone in the parent, gets the advice
        // for a button, named with its type.
        for kind in ["submit", "button", "reset"] {
            let html = format!(
                r#"<div><input type="{kind}" value="Send"><p class="lt-help-text">We answer within a day.</p></div>"#
            );
            let found = not_wired(&html);
            assert_eq!(found.len(), 1, "{html}: {found:?}");
            let named = format!(r#"aria-describedby on the <input type="{kind}">"#);
            assert!(found[0].contains(&named), "{named}: {}", found[0]);
            assert!(!found[0].contains("<lt-field>"), "{}", found[0]);
            assert!(!found[0].contains("lt.field("), "{}", found[0]);
        }
        let found = not_wired(
            r#"<div><input type="image" src="send.png" alt="Send"><p class="lt-help-text">We answer within a day.</p></div>"#,
        );
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(
            found[0].contains(r#"aria-describedby on the <input type="image">"#),
            "{}",
            found[0]
        );
    }

    #[test]
    fn a_text_gets_the_advice_for_a_field_and_in_a_fieldset_a_word_on_the_group() {
        let page = |html: &str| diagnose_page(&utf16(html), &manifest::for_tests());
        // The first text in each, and the message it gets, to the letter.
        for (html, says) in [
            (
                r##"<fieldset class="lt-fieldset"><legend class="lt-legend">Crew</legend><label for="a">Runner</label><input id="a" name="a"><p class="lt-help-text" id="h">The one who carries it.</p><label for="b">Fixer</label><input id="b" name="b"><p class="lt-help-text">The one who pays.</p></fieldset>"##,
                r##"The help text is not wired to any field: its id "h" is not in aria-describedby on any field. A screen reader does not announce it together with the field. Write that id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, help: true }) or Lt.field(id = ..., help = true) writes both the id and aria-describedby. If it is about the whole group, aria-describedby on the <fieldset> is where the id goes."##,
            ),
            (
                r##"<fieldset class="lt-fieldset"><legend class="lt-legend">Delivery</legend><div><label><input type="radio" name="d"> Drone</label><label><input type="radio" name="d"> Van</label><p class="lt-error-text">Choose one.</p></div></fieldset>"##,
                r##"The error text is not wired to any field: it has no id, so no aria-describedby can point at it. A screen reader does not announce it together with the field. Write an id on the text and the same id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, error: true, invalid: true }) or Lt.field(id = ..., error = true, invalid = true) writes both the id and aria-describedby. If it is about the whole group, aria-describedby on the <fieldset> is where the id goes."##,
            ),
            (
                r##"<fieldset class="lt-fieldset"><legend class="lt-legend">Delivery</legend><p class="lt-help-text">Choose how it comes.</p></fieldset>"##,
                r##"The help text is not wired to any field: it has no id, so no aria-describedby can point at it. A screen reader does not announce it together with the field. Write an id on the text and the same id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, help: true }) or Lt.field(id = ..., help = true) writes both the id and aria-describedby. If it is about the whole group, aria-describedby on the <fieldset> is where the id goes."##,
            ),
            (
                r##"<fieldset class="lt-fieldset"><legend class="lt-legend">Who</legend><div><label for="q">Name</label><input id="q"><button type="button">Clear</button><p class="lt-help-text" id="h">Full name.</p></div></fieldset>"##,
                r##"The help text is not wired to any field: its id "h" is not in aria-describedby on any field. A screen reader does not announce it together with the field. Write that id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, help: true }) or Lt.field(id = ..., help = true) writes both the id and aria-describedby. If it is about the whole group, aria-describedby on the <fieldset> is where the id goes."##,
            ),
            (
                r##"<fieldset class="lt-fieldset"><legend class="lt-legend">Budget</legend><label for="b">Budget</label><input id="b" name="b"><p class="lt-error-text" data-variant="warning">More than the crew has taken before.</p></fieldset>"##,
                r##"The error text is not wired to any field: it has no id, so no aria-describedby can point at it. A screen reader does not announce it together with the field. Write an id on the text and the same id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, warning: true }) or Lt.field(id = ..., warning = true) writes both the id and aria-describedby. If it is about the whole group, aria-describedby on the <fieldset> is where the id goes."##,
            ),
            (
                r##"<form><label for="a">A</label><input id="a"><p class="lt-help-text" id="h">Help.</p><button>Go</button></form>"##,
                r##"The help text is not wired to any field: its id "h" is not in aria-describedby on any field. A screen reader does not announce it together with the field. Write that id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, help: true }) or Lt.field(id = ..., help = true) writes both the id and aria-describedby. If it belongs to no field, it is ordinary text: class="lt-paragraph" with data-variant="muted" and data-size="small", which has the same colour and is one size larger."##,
            ),
            (
                r##"<fieldset class="lt-fieldset"><legend class="lt-legend">Delivery</legend><label><input type="checkbox" name="d"> By drone</label></fieldset><p class="lt-error-text">Choose how it comes.</p>"##,
                r##"The error text is not wired to any field: it has no id, so no aria-describedby can point at it. A screen reader does not announce it together with the field. Write an id on the text and the same id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, error: true, invalid: true }) or Lt.field(id = ..., error = true, invalid = true) writes both the id and aria-describedby."##,
            ),
        ] {
            let found: Vec<_> = page(html)
                .into_iter()
                .filter(|f| f.rule == "text-not-wired")
                .collect();
            assert!(!found.is_empty(), "{html}");
            assert_eq!(found[0].message, says, "{html}");
            assert_eq!(
                found[0].link, "https://lo-tek.sobernetics.no/components/field/",
                "{html}"
            );
        }
        // Named by the fieldset, or in an <lt-field>: nothing to say.
        for html in [
            r#"<fieldset class="lt-fieldset" aria-describedby="t"><legend class="lt-legend">Delivery</legend><label><input type="checkbox" name="d"> By drone</label><p class="lt-error-text" id="t">Choose.</p></fieldset>"#,
            r#"<fieldset class="lt-fieldset"><legend class="lt-legend">Address</legend><lt-field><label for="g">Street</label><input id="g" name="g"><p class="lt-help-text">With the number</p></lt-field></fieldset>"#,
        ] {
            let found = page(html);
            assert!(found.is_empty(), "{html}: {found:?}");
        }
    }

    #[test]
    fn a_missing_id_gives_a_message_without_trailing_space() {
        for (attribute, ends) in [
            ("for", "Lt.field(id = ...) does it."),
            (
                "aria-describedby",
                "Write that id on the text that describes this element, or take it out of aria-describedby.",
            ),
            (
                "aria-labelledby",
                "Write that id on the element that names this one, or take it out of aria-labelledby.",
            ),
            ("aria-controls", "the wiring to what the element controls."),
            (
                "popovertarget",
                "opens nothing when the button is pressed. Write that id on the panel.",
            ),
        ] {
            // The browser reads popovertarget only on a button.
            let tag = if attribute == "popovertarget" { "button" } else { "label" };
            let html = format!(r#"<{tag} class="lt-label" {attribute}="borte">x</{tag}>"#);
            let findings = check(&html);
            let found = findings
                .iter()
                .find(|f| f.rule == "id-not-found")
                .unwrap_or_else(|| panic!("{attribute}: {findings:?}"));
            assert!(
                found.message.ends_with(ends),
                "{attribute}: \"{}\"",
                found.message
            );
        }
    }

    #[test]
    fn names_the_rule() {
        let findings = check(r#"<button class="lt-buton">Send</button>"#);
        assert_eq!(findings[0].rule, "unknown-class");
        assert!(findings.iter().all(|f| types::RULES.contains(&f.rule)));
    }

    #[test]
    fn a_comment_that_is_text_suppresses_nothing_on_a_page() {
        let found = |html: &str| diagnose_page(&utf16(html), &manifest::for_tests());
        // The comment is inside a textarea and is text, so the finding on
        // the field after it stays.
        let in_textarea =
            found(r#"<textarea><!-- lotek-ignore-next --></textarea><input class="lt-inptu">"#);
        let rules: Vec<&str> = in_textarea.iter().map(|f| f.rule).collect();
        assert_eq!(rules, ["without-name", "unknown-class"], "{rules:?}");
        // A real comment suppresses as before.
        assert!(found(r#"<!-- lotek-ignore-next --><input class="lt-inptu">"#).is_empty());
    }

    #[test]
    fn checks_against_another_manifest() {
        let html = utf16("<lt-kart sone=\"oslo\"></lt-kart>");
        assert_eq!(
            diagnose_markup(&html, &manifest::for_tests())[0].rule,
            "unknown-element"
        );
        let mut vocabulary = (*manifest::for_tests()).clone();
        vocabulary.elements.push(types::Element {
            tag: "lt-kart".into(),
            description: String::new(),
            attribute_descriptions: Vec::new(),
            link: String::new(),
            attributes: vec![("sone".into(), types::Attribute::Text)],
            parts: Vec::new(),
            removed: Vec::new(),
            named: None,
            texts: Vec::new(),
            generated_ids: Vec::new(),
        });
        assert!(diagnose_markup(&html, &vocabulary).is_empty());
    }

    #[test]
    fn checks_a_taken_over_component_and_nothing_else() {
        let vocabulary = manifest::with_fragments(&manifest::test_text(), &[r#"{
            "schemaVersion": 1, "version": "0",
            "elements": {"app-dialog": {"link": "", "attributes": {"open": {"type": "flag"}}}},
            "classes": {
                "app-button": {"title": "Button", "link": "", "attributes": {"data-variant": {"values": ["primary"]}}},
                "app-button__icon": {"title": "Button", "link": "", "attributes": {}}
            }
        }"#])
        .unwrap();
        let found = |html: &str| diagnose_markup(&utf16(html), &vocabulary);
        assert!(
            found(r#"<button class="app-button app-button__icon app-header">x</button>"#)
                .is_empty()
        );
        let wrong = found(r#"<button class="app-button__ikon">x</button>"#);
        assert_eq!(wrong[0].rule, "unknown-class");
        assert_eq!(
            wrong[0].fix.as_ref().unwrap().edits[0].text,
            "app-button__icon"
        );
        assert_eq!(
            found(r#"<button class="app-button" data-variant="secondary">x</button>"#).len(),
            1
        );
        assert_eq!(found(r#"<app-dialog lukket></app-dialog>"#).len(), 1);
        assert!(found(r#"<app-dialog open></app-dialog><app-dialogs></app-dialogs>"#).is_empty());
    }

    #[test]
    fn says_what_the_style_sheets_do_not_style() {
        let styles = styles::read_styles(
            r#".lt-button { } .lt-button[data-variant="ghost"] { }
            .lt-input[data-state="invalid"] { } .lt-search { }
            .lt-label[data-optional] { }"#,
        );
        let found = |html: &str| {
            super::diagnose(
                &utf16(html),
                &manifest::for_tests(),
                Some(&styles),
                Reading::Template,
            )
        };
        assert!(found(r#"<button class="lt-button" data-variant="ghost">x</button>"#).is_empty());
        // The default value needs no rule.
        assert!(found(r#"<button class="lt-button" data-variant="primary">x</button>"#).is_empty());

        let unstyled = found(r#"<button class="lt-button" data-variant="danger">x</button>"#);
        assert_eq!(unstyled.len(), 1);
        assert_eq!(unstyled[0].rule, "unstyled-value");

        let missing = found(r#"<div class="lt-card">x</div>"#);
        assert_eq!(missing[0].rule, "unstyled-class");
        assert!(missing[0].message.contains("lt-card"));

        // The state on lt-search is styled on lt-input, on the same element.
        assert!(found(
            r#"<input class="lt-search lt-input" type="search" data-state="invalid" aria-label="Search">"#
        )
        .is_empty());
        // A flag is styled by a selector that asks whether it is present.
        assert!(found(r#"<label class="lt-label" data-optional>x</label>"#).is_empty());
        // Classes outside LO-TEK are not the check's business.
        assert!(found(r#"<div class="kort">x</div>"#).is_empty());
        // Markup that is not shown on a whole page is not checked against the style sheets.
        let page = |html: &str| {
            super::diagnose(
                &utf16(html),
                &manifest::for_tests(),
                Some(&styles),
                Reading::Page,
            )
        };
        assert!(page(r#"<template><div class="lt-card"></div></template><textarea><div class="lt-card"></div></textarea><button data-x='<div class="lt-card">'>x</button>"#)
            .iter()
            .all(|f| !f.rule.starts_with("unstyled")));
        assert_eq!(
            page(r#"<div class="lt-card"></div>"#)[0].rule,
            "unstyled-class"
        );
        // And a comment suppresses, as for the other rules.
        assert!(
            found("<!-- lotek-ignore-next unstyled-class -->\n<div class=\"lt-card\">x</div>")
                .is_empty()
        );
    }

    #[test]
    fn styled_input_says_what_is_wrong() {
        assert!(styled_input(r#"{"html": "<b></b>", "css": [".lt-x {}"], "page": true}"#).is_ok());
        assert!(styled_input(r#"{"html": "<b></b>", "css": []}"#).is_ok());
        for wrong in [
            "not json",
            r#"{"css": []}"#,
            r#"{"html": "x"}"#,
            r#"{"html": "x", "css": [42]}"#,
            r#"{"html": "x", "css": [], "page": "ja"}"#,
        ] {
            assert!(styled_input(wrong).is_err(), "{wrong}");
        }
    }

    #[test]
    fn a_text_template_in_a_flag_is_always_on() {
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        for value in [
            "{{ .Optional }}",
            "{% if optional %}data-optional{% endif %}",
            "<?= $optional ?>",
            "<%= optional %>",
        ] {
            let found = markup(&format!(
                r#"<label class="lt-label" data-optional="{value}">Navn</label>"#
            ));
            assert_eq!(found.len(), 1, "{value}: {found:?}");
            assert_eq!(found[0].rule, "boolean-with-value");
            assert!(
                found[0].message.contains("flag on label"),
                "{}",
                found[0].message
            );

            let found = markup(&format!(r#"<lt-popover open="{value}"></lt-popover>"#));
            assert_eq!(found.len(), 1, "{value}: {found:?}");
            assert_eq!(found[0].rule, "boolean-with-value");
        }
    }

    #[test]
    fn a_template_that_drops_a_false_flag_is_left_alone() {
        // Astro, Svelte, JSX, Razor and JTE remove the attribute themselves.
        let markup = |html: &str| diagnose_markup(&utf16(html), &manifest::for_tests());
        // Razor does too in a .razor file, and what the core is given here has no
        // name. In a .cshtml file it does not: see `tests/reading.rs`.
        for value in [
            "{optional}",
            "@optional",
            "${optional}",
            "@(Model.Optional)",
        ] {
            let html = format!(
                r#"<label class="lt-label" data-optional="{value}">Navn</label><lt-popover open="{value}"></lt-popover>"#
            );
            assert!(markup(&html).is_empty(), "{value}: {:?}", markup(&html));
        }
        // When the attribute is already inside a condition, the template in the value is harmless.
        for html in [
            r#"<lt-popover {{ if .Open }} open="{{ .Open }}" {{ end }}></lt-popover>"#,
            r#"<label class="lt-label" {% if optional %} data-optional="{{ optional }}" {% endif %}>Navn</label>"#,
        ] {
            assert!(markup(html).is_empty(), "{html}: {:?}", markup(html));
        }
        // A template in a value that is not a flag is no error.
        assert!(
            markup(r#"<label class="lt-label" data-required="{{ .Required }}">Navn</label>"#)
                .is_empty()
        );
    }

    #[test]
    fn bootstrap_font_sizes_are_not_ours() {
        for n in 1..=6 {
            let found = check(&format!(r#"<p class="lt-{n}">Tekst</p>"#));
            assert!(found.is_empty(), "lt-{n}: {found:?}");
        }
        // A number with something after it is still a typo for us.
        assert_eq!(check(r#"<p class="lt-1x">Tekst</p>"#).len(), 1);
    }

    #[test]
    fn knows_the_newer_global_attributes() {
        let found = check(
            r#"<lt-popover writingsuggestions="false" autocorrect="off" headingoffset="1"></lt-popover>"#,
        );
        assert!(found.is_empty(), "{found:?}");
    }

    #[test]
    fn a_disabled_link_with_href_can_still_be_followed() {
        for html in [
            r#"<a class="lt-link" aria-disabled="true" href="/small-print">Read the small print</a>"#,
            r#"<a class="lt-button" href="/next" aria-disabled=" TRUE ">Next</a>"#,
        ] {
            let found = check(html);
            assert_eq!(found.len(), 1, "{html}: {found:?}");
            assert_eq!(found[0].rule, "disabled-with-href");
        }
        for html in [
            r#"<a class="lt-link" role="link" tabindex="0" aria-disabled="true">Read the small print</a>"#,
            r#"<a class="lt-link" aria-disabled="false" href="/small-print">Read the small print</a>"#,
            r#"<a class="app-link" aria-disabled="true" href="/small-print">Read the small print</a>"#,
        ] {
            assert!(check(html).is_empty(), "{html}: {:?}", check(html));
        }
    }

    #[test]
    fn a_progress_bar_needs_a_name() {
        // WAI-ARIA 1.2: progressbar has "Accessible Name Required: True",
        // and its name never comes from its content, so a <progress>
        // without content is not one waiting to be filled.
        let rules = |html: &str| -> Vec<&str> {
            diagnose_markup(&utf16(html), &manifest::for_tests())
                .iter()
                .map(|f| f.rule)
                .filter(|r| *r == "without-name")
                .collect()
        };
        for html in [
            r#"<progress class="lt-progress" value="72" max="100"></progress>"#,
            r#"<progress class="lt-progress"></progress>"#,
            r#"<progress class="lt-progress" value="3" max="10" aria-label="  "></progress>"#,
        ] {
            assert_eq!(rules(html), ["without-name"], "{html}");
        }
        for html in [
            r#"<progress class="lt-progress" value="72" max="100" aria-label="Installing the ICE update"></progress>"#,
            r#"<h2 id="t">Scanning</h2><progress class="lt-progress" aria-labelledby="t"></progress>"#,
            r#"<label for="p">Upload</label><progress class="lt-progress" id="p"></progress>"#,
            r#"<progress class="lt-progress" :aria-label="t('scan')"></progress>"#,
            r#"<progress value="3" max="10"></progress>"#,
        ] {
            assert!(rules(html).is_empty(), "{html}: {:?}", rules(html));
        }
        // Empty, and filled later by the server, as a Datastar or htmx patch
        // does: what the content brings is not known yet, so nothing is
        // reported, as before 0.50.
        for html in [
            r#"<lt-dialog id="confirm" aria-labelledby="confirm-title"></lt-dialog>"#,
            r#"<dialog class="lt-dialog" id="confirm"></dialog>"#,
            r#"<dialog></dialog>"#,
            r#"<section class="lt-card" aria-labelledby="orders-title"></section>"#,
        ] {
            assert!(rules(html).is_empty(), "{html}: {:?}", rules(html));
        }
    }

    #[test]
    fn a_progress_bar_can_have_its_label_in_another_part_of_the_page() {
        // <progress> is labelable: in a piece of a page a <label for> in
        // another piece can name it by its id. Without an id nothing can.
        let found = |html: &str, page: bool| -> Vec<Finding> {
            let f = if page {
                diagnose_page(&utf16(html), &manifest::for_tests())
            } else {
                diagnose_markup(&utf16(html), &manifest::for_tests())
            };
            f.into_iter().filter(|f| f.rule == "without-name").collect()
        };
        let alone = r#"<progress class="lt-progress" id="p" value="3" max="10"></progress>"#;
        assert!(found(alone, false).is_empty(), "{:?}", found(alone, false));
        let labelled =
            r#"<label for="p">Scanning</label><progress class="lt-progress" id="p"></progress>"#;
        assert!(
            found(labelled, true).is_empty(),
            "{:?}",
            found(labelled, true)
        );
        let reported = found(
            r#"<progress class="lt-progress" value="3" max="10"></progress>"#,
            false,
        );
        assert_eq!(reported.len(), 1, "{reported:?}");
        let message = &reported[0].message;
        assert!(
            message.contains("<label") && message.contains("title"),
            "{message}"
        );
        // On a whole page there is no other piece: the id alone is no name.
        let page = found(alone, true);
        assert_eq!(page.len(), 1, "{page:?}");
        let fix = page[0].fix.as_ref().expect("a fix");
        assert_eq!(fix.title, "Add a label");
        assert_eq!(fix.edits[0].text, r#"<label for="p">Label</label>"#);
    }

    #[test]
    fn a_file_field_without_a_label_is_told_to_get_a_label() {
        // The tree calls it a button (HTML-AAM 3.5.64), but it is a field
        // with nothing inside to name it: the advice is the label's.
        let found: Vec<Finding> = diagnose_page(
            &utf16(r#"<input class="lt-file-upload" type="file" id="f">"#),
            &manifest::for_tests(),
        )
        .into_iter()
        .filter(|f| f.rule == "without-name")
        .collect();
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(
            found[0].message.starts_with(
                "<input> has no label: no <label for> pointing at it, no <label> around it, and no aria-label or aria-labelledby."
            ),
            "{}",
            found[0].message
        );
        let fix = found[0].fix.as_ref().expect("a fix");
        assert_eq!(fix.title, "Add a label");
        assert_eq!(fix.edits[0].text, r#"<label for="f">Label</label>"#);
    }

    #[test]
    fn an_icon_alone_needs_a_name() {
        let rules = |html: &str| -> Vec<&str> {
            diagnose_markup(&utf16(html), &manifest::for_tests())
                .iter()
                .map(|f| f.rule)
                .filter(|r| *r == "without-name")
                .collect()
        };
        let svg = r#"<svg class="lt-icon" aria-hidden="true"><path d="M0 0"/></svg>"#;
        for html in [
            format!("<button>{svg}</button>"),
            format!(r#"<a href="/hjem"> {svg} </a>"#),
            format!("<button>{svg}<span aria-hidden=\"true\">x</span></button>"),
            r#"<button><img src="x.svg" alt=""></button>"#.to_string(),
            r#"<button><svg><path d="M0 0"></path></svg></button>"#.to_string(),
            format!("<button aria-label=\"  \">{svg}</button>"),
            format!("<button>&nbsp;{svg}&#160;</button>"),
            format!(
                r#"<button type="button" class="lt-button" data-variant="ghost" onclick="slett()">{svg}</button>"#
            ),
            format!(r#"<button data-testid="slett">{svg}</button>"#),
            // Hidden now, and without a name once it is shown.
            format!("<button hidden>{svg}</button>"),
        ] {
            assert_eq!(rules(&html), ["without-name"], "{html}");
        }
        for html in [
            format!("<button>{svg} Slett</button>"),
            format!("<button aria-label=\"Slett\">{svg}</button>"),
            format!("<button aria-labelledby=\"t\">{svg}</button>"),
            format!("<button title=\"Slett\">{svg}</button>"),
            format!("<button>{svg}<span class=\"lt-sr-only\">Slett</span></button>"),
            r#"<button><svg role="img" aria-label="Slett"></svg></button>"#.to_string(),
            r#"<button><svg><title>Slett</title></svg></button>"#.to_string(),
            r#"<button><img src="x.svg" alt="Slett"></button>"#.to_string(),
            format!("<a>{svg}</a>"),
            "<button></button>".to_string(),
            format!("<button>{{{{ .Navn }}}}{svg}</button>"),
            format!("<button aria-label=\"{{{{ .Navn }}}}\">{svg}</button>"),
            format!(r#"<button :aria-label="t('slett')">{svg}</button>"#),
            format!(r#"<button v-bind:title="t('slett')">{svg}</button>"#),
            format!(r#"<button x-bind:aria-label="name">{svg}</button>"#),
            format!(r#"<button data-attr:aria-label="$navn">{svg}</button>"#),
            format!(r#"<button [attr.aria-label]="name">{svg}</button>"#),
            format!(r##"<button th:title="#{{slett}}">{svg}</button>"##),
            format!("<BUTTON ARIA-LABEL=\"Slett\">{svg}</BUTTON>"),
            r#"<button><IMG SRC="x.svg" ALT="Slett"></button>"#.to_string(),
            format!("<button {{...props}}>{svg}</button>"),
            format!("<button class=\"lt-button\">{svg}<slot /></button>"),
            format!("<button>{svg}<span x-text=\"navn\"></span></button>"),
            format!("<button>{svg}<span data-text=\"$navn\"></span></button>"),
            format!("<button>{svg}<Trans id=\"slett\" /></button>"),
            format!("<button>{svg}<app-tekst></app-tekst></button>"),
            r#"<button><svg {...lt.icon({ label })}></svg></button>"#.to_string(),
            format!("<label for=\"b\">Slett</label><button id=\"b\">{svg}</button>"),
            format!(r#"<a :href="url">{svg}</a>"#),
            format!("<button><span :hidden=\"x\"></span>{svg}</button>"),
            format!(r#"<button v-bind="$attrs">{svg}</button>"#),
            format!(r#"<button x-bind="trigger">{svg}</button>"#),
            format!(r#"<button data-attr="{{'aria-label': $name}}">{svg}</button>"#),
            format!(r#"<button th:attr="aria-label=${{label}}">{svg}</button>"#),
            format!(r#"<button @attributes="Extra">{svg}</button>"#),
            format!("<button {{title}}>{svg}</button>"),
            format!(r#"<button title="" :title="t('slett')">{svg}</button>"#),
            format!(r#"<button>{svg}<span v-t="'slett'"></span></button>"#),
            format!(r#"<button>{svg}<span data-i18n="slett"></span></button>"#),
            format!(r#"<button>{svg}<span translate="slett"></span></button>"#),
            format!("<label>Slett <button>{svg}</button></label>"),
            r#"<button><svg v-bind="ikon"></svg></button>"#.to_string(),
            r#"<button><svg x-bind="ikon"></svg></button>"#.to_string(),
            r#"<button><svg><clipPath id="c"><rect /></clipPath><title>Slett</title></svg></button>"#.to_string(),
        ] {
            assert!(rules(&html).is_empty(), "{html}: {:?}", rules(&html));
        }
    }
}
