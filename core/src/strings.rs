//! The HTML in the strings of a TypeScript or JavaScript file, as a Datastar
//! or htmx server writes it.
//!
//! Each string is a template of its own, the way IntelliJ reads them: it is
//! taken out of the file with its escapes undone, checked like any other
//! template, and the positions are carried back to the file. A hole, `${…}`,
//! stands as template syntax, which the rules already step back from, and
//! what is written inside it cannot be misread as markup. A string inside a
//! hole is a string for itself.
//!
//! What counts as HTML:
//!
//! - a template literal tagged `html`;
//! - a string with `/* HTML */` or `// language=HTML` before it, whatever its
//!   quotes. Both are comments editors already use;
//! - any other string that begins with a tag and has an `<lt-…>` element or an
//!   `lt-` class in it, but not a template literal with another tag, as `css`.
//!
//! A string ends in a hole, since what it leaves open goes on in another one.

use crate::text::*;
use crate::types::{Finding, Hover, Suggestion};

/// What stands for a hole. It is template syntax to the rules, and reads as
/// an expression left out when a message quotes it.
const HOLE: &str = "${…}";

/// One string with HTML in it.
pub struct Markup {
    /// The HTML, with the escapes undone and a [`HOLE`] for each expression.
    pub text: Utf16,
    /// Where each unit of `text` stands in the file, and where the string ends.
    at: Vec<usize>,
    /// The holes, as positions in `text`.
    holes: Vec<(usize, usize)>,
    quote: u16,
    /// Whether the string ends. One that is still being written is completed
    /// in, but not checked: it holds the rest of the file.
    closed: bool,
}

impl Markup {
    fn new(start: usize, quote: u16) -> Self {
        Markup {
            text: Vec::new(),
            at: vec![start],
            holes: Vec::new(),
            quote,
            closed: false,
        }
    }

    /// One unit of the HTML, written in the file up to `end`.
    fn push(&mut self, unit: u16, end: usize) {
        self.text.push(unit);
        self.at.push(end);
    }

    /// A hole that ends at `end` in the file. All of it stands where it begins.
    fn push_hole(&mut self, end: usize) {
        let from = self.text.len();
        let start = self.at[from];
        self.text.extend(utf16(HOLE));
        self.at.resize(self.text.len(), start);
        self.at.push(end);
        self.holes.push((from, self.text.len()));
    }

    fn in_file(&self, at: usize) -> usize {
        self.at[at.min(self.text.len())]
    }

    /// Where a position in the file is in the HTML, or `None` outside the
    /// string and inside a hole.
    fn of_file(&self, offset: usize) -> Option<usize> {
        if offset < self.at[0] || offset > self.at[self.text.len()] {
            return None;
        }
        // The first of them: right before a hole, all of the hole stands there.
        let at = self.at.partition_point(|&a| a < offset);
        (self.at[at] == offset).then_some(at)
    }

    /// A text as it is written inside this string.
    fn escaped(&self, text: &str) -> String {
        let quote = char::from(self.quote as u8);
        let mut out = String::with_capacity(text.len());
        let mut chars = text.chars().peekable();
        while let Some(c) = chars.next() {
            match c {
                '\n' if quote != '`' => out.push_str("\\n"),
                '$' if quote == '`' && chars.peek() == Some(&'{') => out.push_str("\\$"),
                c if c == '\\' || c == quote => {
                    out.push('\\');
                    out.push(c);
                }
                c => out.push(c),
            }
        }
        out
    }

    /// The finding with its positions in the file.
    fn finding(&self, mut finding: Finding) -> Finding {
        for edit in finding.fix.iter_mut().flat_map(|fix| &mut fix.edits) {
            edit.start = self.in_file(edit.start);
            edit.end = self.in_file(edit.end);
            edit.text = self.escaped(&edit.text);
        }
        finding.start = self.in_file(finding.start);
        finding.end = self.in_file(finding.end);
        finding
    }

    /// Whether the string is HTML for LO-TEK, when nothing says what it is.
    fn looks_like_lotek(&self) -> bool {
        let mut from = 0;
        loop {
            while self.text.get(from).is_some_and(|&c| is_space(c)) {
                from += 1;
            }
            match self.holes.iter().find(|h| h.0 == from) {
                Some(hole) => from = hole.1,
                None => break,
            }
        }
        let tag = self.text.get(from) == Some(&LT)
            && self
                .text
                .get(from + 1)
                .is_some_and(|&c| is_ascii_letter(c) || c == SLASH || c == b'!' as u16);
        if !tag {
            return false;
        }
        let class = contains_ci(&self.text, "class");
        (0..self.text.len()).any(|i| {
            starts_at_ci(&self.text, i, "lt-")
                && i > 0
                && match self.text[i - 1] {
                    LT | SLASH => true,
                    c => {
                        class && (is_space(c) || matches!(c, DOUBLE_QUOTE | SINGLE_QUOTE | EQUALS))
                    }
                }
        })
    }
}

/// What is known of a string when it begins.
#[derive(Clone, Copy, PartialEq)]
enum Said {
    /// Tagged `html`, or marked with a comment.
    Html,
    /// Tagged with something else.
    Other,
    Nothing,
}

/// A template literal that is open, with the brace depth of the hole being read.
struct Open {
    markup: Markup,
    said: Said,
    depth: usize,
}

/// The token before the current place.
#[derive(Clone, Copy, PartialEq)]
enum Before {
    /// A name, with where it begins and ends.
    Name(usize, usize),
    /// What a value ends with: a number, a string, `)` or `]`.
    Value,
    /// `}`, which ends a value or a block.
    Brace,
    Operator,
}

/// The words after which a value begins, so they are not a tag on the
/// template literal after them, and a `/` after them begins an expression.
const KEYWORDS: &[&str] = &[
    "await",
    "case",
    "default",
    "delete",
    "do",
    "else",
    "extends",
    "in",
    "instanceof",
    "new",
    "of",
    "return",
    "throw",
    "typeof",
    "void",
    "yield",
];

/// The strings with HTML in a TypeScript or JavaScript file, in the order
/// they end, and whether the file has JSX in it. JSX is markup outside the
/// strings, and is not among them.
pub fn strings_with_html(source: &[u16]) -> (Vec<Markup>, bool) {
    let mut out = Vec::new();
    let mut jsx = false;
    let mut open: Vec<Open> = Vec::new();
    let mut before = Before::Operator;
    let mut marked = false;
    let is = |i: usize, c: u8| source.get(i) == Some(&(c as u16));
    let is_name = |c: u16| is_word(c) || c == b'$' as u16 || c >= 0x80 && !is_space(c);
    let mut i = 0;
    // Whether what is read next is the text of the innermost template
    // literal, and not code.
    let mut in_text = false;
    while i < source.len() {
        let c = source[i];
        if in_text {
            #[expect(clippy::expect_used, reason = "in_text is set with one open")]
            let template = open.last_mut().expect("the text of a template is in one");
            if c == BACKTICK {
                #[expect(clippy::expect_used, reason = "in_text is set with one open")]
                let mut done = open.pop().expect("the text of a template is in one");
                done.markup.closed = true;
                i += 1;
                finish(&mut out, done.markup, done.said);
                before = Before::Value;
                in_text = false;
            } else if c == b'$' as u16 && is(i + 1, b'{') {
                template.depth = 0;
                i += 2;
                before = Before::Operator;
                marked = false;
                in_text = false;
            } else {
                i = read_unit(source, i, &mut template.markup);
            }
            continue;
        }
        if is_space(c) {
            i += 1;
        } else if c == SLASH && is(i + 1, b'/') {
            let end = line_end(source, i);
            marked |= is_marker(&source[i + 2..end]);
            i = end;
        } else if c == SLASH && is(i + 1, b'*') {
            let end = find_at(source, i + 2, "*/").unwrap_or(source.len());
            marked |= is_marker(&source[i + 2..end]);
            i = (end + 2).min(source.len());
        } else if c == SLASH {
            let value = ends_a_value(source, before);
            if value && is(i + 1, b'>') {
                jsx = true;
            }
            let expression = (!value || before == Before::Brace)
                .then(|| regular_expression_end(source, i))
                .flatten();
            i = expression.unwrap_or(i + 1);
            before = match expression {
                Some(_) => Before::Value,
                None => Before::Operator,
            };
        } else if c == BACKTICK {
            let said = match before {
                _ if marked => Said::Html,
                Before::Name(from, to) if equals(&source[from..to], "html") => Said::Html,
                Before::Name(from, to) if !is_keyword(&source[from..to]) => Said::Other,
                Before::Value => Said::Other,
                _ => Said::Nothing,
            };
            let markup = Markup::new(i + 1, BACKTICK);
            marked = false;
            open.push(Open {
                markup,
                said,
                depth: 0,
            });
            in_text = true;
            i += 1;
        } else if c == DOUBLE_QUOTE || c == SINGLE_QUOTE {
            let mut markup = Markup::new(i + 1, c);
            i += 1;
            // Such a string ends with its line. An apostrophe in the text of
            // JSX would otherwise take the rest of the file with it.
            while i < source.len() && source[i] != c && source[i] != b'\n' as u16 {
                i = read_unit(source, i, &mut markup);
            }
            markup.closed = source.get(i) == Some(&c);
            i += usize::from(markup.closed);
            let said = if marked { Said::Html } else { Said::Nothing };
            marked = false;
            finish(&mut out, markup, said);
            before = Before::Value;
        } else if is_name(c) {
            let from = i;
            while i < source.len() && is_name(source[i]) {
                i += 1;
            }
            // After a dot a keyword is the name of a property, as in
            // `counts.new`, but not after the three of a spread.
            let property = from > 0 && is(from - 1, b'.') && !(from > 1 && is(from - 2, b'.'));
            before = if is_digit(c) || (property && is_keyword(&source[from..i])) {
                Before::Value
            } else {
                Before::Name(from, i)
            };
        } else {
            i += 1;
            before = match c as u8 as char {
                ')' | ']' => Before::Value,
                '+' | '-' if source.get(i) == Some(&c) => {
                    i += 1;
                    Before::Value
                }
                // TypeScript's `job.cents!` is the value before it. Before a
                // value, `!` is an operator, and so is `!=`.
                '!' if !is(i, b'=') && ends_a_value(source, before) => before,
                '{' => {
                    if let Some(template) = open.last_mut() {
                        template.depth += 1;
                    }
                    Before::Operator
                }
                '}' => {
                    match open.last_mut() {
                        Some(template) if template.depth == 0 => {
                            template.markup.push_hole(i);
                            in_text = true;
                        }
                        Some(template) => template.depth -= 1,
                        None => {}
                    }
                    Before::Brace
                }
                '<' if is(i, b'/') => {
                    jsx = true;
                    Before::Operator
                }
                ';' => {
                    marked = false;
                    Before::Operator
                }
                _ => Before::Operator,
            };
        }
    }
    for template in open {
        finish(&mut out, template.markup, template.said);
    }
    (out, jsx)
}

/// Keeps the string if it is HTML. What it leaves open goes on in another
/// string, joined with `+`, in a list or in the next write to the answer, so
/// the string ends in a hole.
fn finish(out: &mut Vec<Markup>, mut markup: Markup, said: Said) {
    let html = match said {
        Said::Html => true,
        Said::Other => false,
        Said::Nothing => markup.looks_like_lotek(),
    };
    if html {
        let end = markup.in_file(markup.text.len());
        markup.push_hole(end);
        out.push(markup);
    }
}

/// Whether a value can end with the token.
fn ends_a_value(source: &[u16], token: Before) -> bool {
    match token {
        Before::Name(from, to) => !is_keyword(&source[from..to]),
        Before::Value | Before::Brace => true,
        Before::Operator => false,
    }
}

fn is_keyword(name: &[u16]) -> bool {
    KEYWORDS.iter().any(|k| equals(name, k))
}

/// `/* HTML */`, and `// language=HTML` with what may follow it.
fn is_marker(comment: &[u16]) -> bool {
    let comment = trimmed(comment);
    if starts_at_ci(comment, 0, "html") && comment.len() == 4 {
        return true;
    }
    const LANGUAGE: &str = "language=html";
    starts_at_ci(comment, 0, LANGUAGE) && comment.get(LANGUAGE.len()).is_none_or(|&c| is_space(c))
}

fn line_end(source: &[u16], from: usize) -> usize {
    find_unit(source, from, b'\n' as u16).unwrap_or(source.len())
}

/// Just after the regular expression that begins at `from`, or `None` when
/// no expression ends on the line, and the `/` divides.
fn regular_expression_end(source: &[u16], from: usize) -> Option<usize> {
    let mut class = false;
    let mut i = from + 1;
    while i < source.len() && source[i] != b'\n' as u16 {
        match char::from_u32(source[i].into()) {
            Some('\\') => i += 1,
            Some('[') => class = true,
            Some(']') => class = false,
            Some('/') if !class => return Some(i + 1),
            _ => {}
        }
        i += 1;
    }
    None
}

/// Reads one character of a string, with its escape undone, and says where
/// the next one begins.
fn read_unit(source: &[u16], i: usize, markup: &mut Markup) -> usize {
    if source[i] != b'\\' as u16 {
        markup.push(source[i], i + 1);
        return i + 1;
    }
    let Some(&escaped) = source.get(i + 1) else {
        return i + 1;
    };
    let after = i + 2;
    let hex = |from: usize, to: usize| {
        let digits = lossy(source.get(from..to)?);
        // `from_str_radix` takes a leading `+`, which is no digit here.
        (!digits.is_empty() && digits.bytes().all(|b| b.is_ascii_hexdigit()))
            .then(|| u32::from_str_radix(&digits, 16).ok())
            .flatten()
    };
    let (character, end) = match escaped as u8 as char {
        _ if escaped >= 0x80 => (None, after),
        'n' => (Some(0x0A), after),
        'r' => (Some(0x0D), after),
        't' => (Some(0x09), after),
        // A line break that is escaped is not in the string. It stands as a
        // space, which is nothing to the markup around it.
        '\n' => (Some(0x20), after),
        '\r' if source.get(after) == Some(&(b'\n' as u16)) => (Some(0x20), after + 1),
        'x' => (hex(after, after + 2), after + 2),
        'u' if source.get(after) == Some(&(b'{' as u16)) => {
            let end = find_unit(source, after, b'}' as u16).unwrap_or(after);
            (hex(after + 1, end.max(after + 1)), end + 1)
        }
        'u' => (hex(after, after + 4), after + 4),
        _ => (None, after),
    };
    match character {
        Some(c) if c < 0x1_0000 => markup.push(c as u16, end),
        Some(c) => {
            let mut units = [0; 2];
            let units = char::from_u32(c)
                .unwrap_or('\u{FFFD}')
                .encode_utf16(&mut units);
            // All of it stands where the escape begins, until its last unit.
            for (n, unit) in units.iter().enumerate() {
                markup.push(*unit, if n + 1 == units.len() { end } else { i });
            }
        }
        None => {
            markup.push(escaped, after);
            return after;
        }
    }
    end
}

/// What `check` finds in each of the strings, with the positions in the file.
pub fn diagnose_strings(
    strings: &[Markup],
    check: impl Fn(&[u16]) -> Vec<Finding>,
) -> Vec<Finding> {
    let mut findings: Vec<Finding> = strings
        .iter()
        .filter(|markup| markup.closed)
        .flat_map(|markup| check(&markup.text).into_iter().map(|f| markup.finding(f)))
        .collect();
    findings.sort_by_key(|f| f.start);
    findings
}

/// The string the position is in, with the position in it. The innermost,
/// since a string in a hole of another one begins after it.
fn string_at(strings: &[Markup], offset: usize) -> Option<(&Markup, usize)> {
    strings
        .iter()
        .filter_map(|markup| Some((markup, markup.of_file(offset)?)))
        .max_by_key(|(markup, _)| markup.at[0])
}

/// What `complete` suggests in the string the cursor is in.
pub fn complete_in_strings(
    source: &[u16],
    offset: usize,
    complete: impl Fn(&[u16], usize) -> Vec<Suggestion>,
) -> Vec<Suggestion> {
    let (strings, _) = strings_with_html(source);
    let Some((markup, at)) = string_at(&strings, offset) else {
        return Vec::new();
    };
    let mut suggestions = complete(&markup.text, at);
    for s in &mut suggestions {
        s.start = markup.in_file(s.start);
        s.end = markup.in_file(s.end);
    }
    suggestions
}

/// What `hover` says in the string the pointer is in.
pub fn hover_in_strings(
    source: &[u16],
    offset: usize,
    hover: impl Fn(&[u16], usize) -> Option<Hover>,
) -> Option<Hover> {
    let (strings, _) = strings_with_html(source);
    let (markup, at) = string_at(&strings, offset)?;
    let mut found = hover(&markup.text, at)?;
    found.start = markup.in_file(found.start);
    found.end = markup.in_file(found.end);
    Some(found)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{complete, diagnose_markup, manifest};

    /// What the check finds in a file: the rule, and the text it covers there.
    fn found(source: &str) -> Vec<(String, String)> {
        let source = utf16(source);
        let vocabulary = manifest::for_tests();
        let (strings, _) = strings_with_html(&source);
        diagnose_strings(&strings, |text| diagnose_markup(text, &vocabulary))
            .iter()
            .map(|f| (f.rule.to_string(), lossy(&source[f.start..f.end])))
            .collect()
    }

    fn covers(source: &str) -> Vec<String> {
        found(source).into_iter().map(|(_, text)| text).collect()
    }

    /// The file with the first fix applied.
    fn fixed(source: &str) -> String {
        let mut text = utf16(source);
        let vocabulary = manifest::for_tests();
        let (strings, _) = strings_with_html(&text);
        let findings = diagnose_strings(&strings, |text| diagnose_markup(text, &vocabulary));
        let fix = findings.into_iter().find_map(|f| f.fix).expect("a fix");
        for e in fix.edits.iter().rev() {
            text.splice(e.start..e.end, utf16(&e.text));
        }
        lossy(&text)
    }

    const BAD: &str = r#"<b class="lt-buton">x</b>"#;

    #[test]
    fn a_template_tagged_html_is_checked() {
        assert_eq!(covers(&format!("const a = html`{BAD}`")), ["lt-buton"]);
        assert_eq!(
            covers(&format!("return lit.html`\n  {BAD}\n`")),
            ["lt-buton"]
        );
        // Also one LO-TEK is not in, as in an HTML file.
        assert_eq!(
            found("html`<button><svg></svg></button>`"),
            [("without-name".into(), "button".into())]
        );
    }

    #[test]
    fn a_string_with_lotek_in_it_is_checked() {
        for source in [
            format!("stream.patchElements(`{BAD}`)"),
            format!("return `{BAD}`"),
            format!("const row = () => `\n  {BAD}`"),
            format!("const row = `${{head}} {BAD}`"),
            format!("const row = '{BAD}'"),
            format!("const row = \"{}\"", BAD.replace('"', "\\\"")),
        ] {
            assert_eq!(covers(&source), ["lt-buton"], "{source}");
        }
    }

    #[test]
    fn a_string_that_is_not_html_is_left_alone() {
        for source in [
            // Nothing of LO-TEK, and nobody says it is HTML.
            "const a = `<button><svg></svg></button>`",
            // Another tag says what it is.
            "css`<b class=\"lt-buton\">x</b>`",
            "styled(Card)`<b class=\"lt-buton\">x</b>`",
            // Prose about the markup.
            "throw new Error(`Put the control in <lt-feild>`)",
            "log('the class lt-buton is gone')",
            "querySelector('.lt-buton')",
            // Comments, and expressions with a quote in them.
            "// `<b class=\"lt-buton\">x</b>`",
            "/* `<b class=\"lt-buton\">x</b>` */",
            "const a = /[`]<b class=\"lt-buton\">[`]/",
        ] {
            assert_eq!(found(source), [], "{source}");
        }
    }

    #[test]
    fn a_comment_says_that_a_string_is_html() {
        let icon = "<button><svg></svg></button>";
        for source in [
            format!("const a = /* HTML */ `{icon}`"),
            format!("// language=HTML\nconst a = `{icon}`"),
            format!("// language=html\nconst a = \"{icon}\""),
            format!("/* language=HTML */\nconst a = (id) => `{icon}`"),
        ] {
            assert_eq!(covers(&source), ["button"], "{source}");
        }
        // Only the next string, and not past its statement.
        assert_eq!(
            covers(&format!("/* HTML */ `<p></p>`; f(`{icon}`)")),
            [""; 0]
        );
        assert_eq!(
            covers(&format!("// language=HTML\nf(); g(`{icon}`)")),
            [""; 0]
        );
        assert_eq!(
            covers(&format!("// language=HTMLX\nconst a = `{icon}`")),
            [""; 0]
        );
    }

    #[test]
    fn a_hole_never_gives_a_finding() {
        for source in [
            "html`<button class=\"lt-button ${on ? \"lt-on\" : 'x'}\">${label}</button>`",
            "html`<button class=\"${n > 2 ? \"a\" : \"b\"}\" data-variant=\"${variant}\">x</button>`",
            "html`<button class=\"lt-button\" data-variant=${variant} ?disabled=${off} @click=${() => go(\"<b>\")}>x</button>`",
            "html`<button class=\"lt-${kind}\">x</button>`",
            "html`<lt-field>${label}${control}</lt-field>`",
            "html`<lt-field ${attributes}><label class=\"lt-label\" for=\"${id}\">N</label><input id=\"${id}\" class=\"lt-input\"></lt-field>`",
            "html`<lt-popover ?open=${open} .open=${open} placement=\"${where}\">${button}${panel}</lt-popover>`",
            "html`<button class=\"lt-button\">${icon}</button>`",
            "html`<button class=\"lt-button\" aria-label=\"${name}\"><svg></svg></button>`",
            "html`<${tag} class=\"lt-button\">x</${tag}>`",
            "html`<lt-tabs><ul class=\"lt-tabs__list\" aria-label=\"Jobs\">${jobs.map((j) => html`<li><a href=\"#${j.id}\">${j.name}</a></li>`)}</ul>${panels}</lt-tabs>`",
            "html`<input class=\"lt-input\" id=\"${id}\" ${invalid ? `aria-invalid=\"true\"` : \"\"}>`",
            "html`<p>${`}`}</p><p>${{ a: { b: \"`\" } }.a.b}</p>`",
        ] {
            assert_eq!(found(source), [], "{source}");
        }
    }

    #[test]
    fn a_string_in_a_hole_is_checked_for_itself() {
        let source =
            "html`<ul>${rows.map((r) => html`<li class=\"lt-lisst\">${r}</li>`)}</ul><b class=\"lt-buton\"></b>`";
        let (strings, _) = strings_with_html(&utf16(source));
        assert_eq!(strings.len(), 2);
        assert!(covers(source).contains(&"lt-buton".to_string()));
        assert!(
            covers("html`<p>${a ? `<b class=\"lt-buton\">x</b>` : \"\"}</p>`")
                .contains(&"lt-buton".to_string())
        );
    }

    #[test]
    fn strings_that_are_joined_are_pieces() {
        for source in [
            "'<lt-field>' + label + control + '</lt-field>'",
            "'<button class=\"lt-button\"><svg></svg>' + name + '</button>'",
            "['<lt-field><label class=\"lt-label\">N</label>', control, '</lt-field>'].join('')",
            "out.write('<button class=\"lt-button\"><svg></svg>'); out.write('Save</button>')",
            "a = `<lt-field><label class=\"lt-label\">N</label>`; a += `${control}</lt-field>`",
        ] {
            assert_eq!(found(source), [], "{source}");
        }
        assert_eq!(
            covers("'<button class=\"lt-buton\">' + name + '</button>'"),
            ["lt-buton"]
        );
    }

    #[test]
    fn the_code_around_the_strings_is_read_as_code() {
        let after = format!("\nconst b = html`{BAD}`");
        for source in [
            "const a = b / c / d // `",
            "const a = (b + c) / 2, d = '`'",
            "const a = /`/.test(x)",
            "const a = x.split(/['\"`/]/)",
            "const a = i++ / 2",
            "const a = i-- / 2, c = '/'",
            "const a = html`<p>${job.cents! / 100}</p>`",
            "const a = b! / 2 // the `price`",
            "const a = (b)! / c[0]! / 2 // `",
            "if (a !== b && !/`/.test(c)) d()",
            "return !/`/.test(c)",
            "const a = `${counts.new / counts.total}` + b?.in / 2",
            "const a = [...new Set(b)], c = [...typeof /`/]",
            "const a = /Я`/",
            "if (a) { b() }\n/`/.test(c)",
            "const a = 'it\\'s `'",
            "const a = <p>Don't</p>",
            "const a = `${b / 2}/${c}`",
        ] {
            assert_eq!(
                covers(&format!("{source}{after}")),
                ["lt-buton"],
                "{source}"
            );
        }
    }

    #[test]
    fn a_value_that_is_said_to_be_there_is_still_a_value() {
        assert_eq!(
            covers("html`<p class=\"lt-paragrap\">${job.cents! / 100}</p>`"),
            ["lt-paragrap"]
        );
        assert_eq!(
            found("const a = html`<form>${job.cents! / 100}</form>`\n// The <form> above.\nconst b = html`<form></form>`"),
            []
        );
    }

    #[test]
    fn jsx_is_seen() {
        let jsx = |source: &str| strings_with_html(&utf16(source)).1;
        assert!(jsx("const a = <p>x</p>"));
        assert!(jsx("const a = <lt-toast />"));
        assert!(jsx("const a = <Card {...b}/>"));
        assert!(!jsx("const a = html`<p>x</p><br/>`, b = '</p>', c = d < e"));
        assert!(!jsx(
            "const a = new Map<string, Array<number>>(), b = x.replace(/>/g, \"\")"
        ));
    }

    #[test]
    fn the_positions_are_in_the_file_also_after_an_escape_and_a_hole() {
        let source = r#"const a = "<p>\u{1F9FE} \x41\n</p><b class=\"lt-buton\">x</b>""#;
        assert_eq!(covers(source), ["lt-buton"]);
        assert_eq!(
            covers(r#"const å = `<p>🧾${"a longer expression"}</p>${b}<b class="lt-buton"></b>`"#),
            ["lt-buton"]
        );
    }

    #[test]
    fn a_fix_is_written_as_the_string_is() {
        assert_eq!(
            fixed(r#"const a = html`<b class="lt-buton">${x}</b>`"#),
            r#"const a = html`<b class="lt-button">${x}</b>`"#
        );
        let tabs = |q: &str| {
            format!("<lt-tabs><ul class={q}lt-tabs__list{q}><li><a href={q}#a{q}>A</a></li></ul><section class={q}lt-tabs__panel{q} id={q}a{q}></section></lt-tabs>")
        };
        let written = fixed(&format!("const a = \"{}\"", tabs("'")));
        assert!(
            written.contains(r#"<ul aria-label=\"Case sections\" class"#),
            "{written}"
        );
        let written = fixed(&format!("const a = `{}`", tabs("\"")));
        assert!(
            written.contains(r#"<ul aria-label="Case sections" class"#),
            "{written}"
        );
    }

    #[test]
    fn a_fix_that_would_copy_an_expression_is_not_given() {
        // Two fixes write an id from the markup into `for`. Where the id is
        // an expression, the core has nothing to say.
        for source in [
            "html`<progress class=\"lt-progress\" id=\"${id}\"></progress>`",
            "html`<lt-field><label class=\"lt-label\">N</label><input class=\"lt-input\" name=\"${name}\"></lt-field>`",
        ] {
            let source = utf16(source);
            let vocabulary = manifest::for_tests();
            let (strings, _) = strings_with_html(&source);
            for f in diagnose_strings(&strings, |text| diagnose_markup(text, &vocabulary)) {
                assert!(f.fix.is_none(), "{:?}", f.fix);
            }
        }
    }

    #[test]
    fn a_fix_takes_the_whole_of_an_expression() {
        assert_eq!(
            fixed("html`<lt-field invalid=\"${a ? \"b\" : \"c\"}\"><label class=\"lt-label\">N<input></label></lt-field>`"),
            "html`<lt-field><label class=\"lt-label\">N<input></label></lt-field>`"
        );
    }

    #[test]
    fn a_string_that_is_not_closed_is_not_checked() {
        assert_eq!(found(&format!("const a = html`{BAD}\nconst b = 1")), []);
    }

    fn completed(marked: &str) -> Vec<Suggestion> {
        let offset = length(&marked[..marked.find('|').expect("a cursor")]);
        let source = utf16(&marked.replacen('|', "", 1));
        let vocabulary = manifest::for_tests();
        complete_in_strings(&source, offset, |text, at| {
            complete::complete(text, at, false, &vocabulary)
        })
    }

    #[test]
    fn completes_in_a_string_and_nowhere_else() {
        let source = "const a = html`<p>${b}</p><button class=\"lt-bu|\"></button>`";
        let suggestions = completed(source);
        let button = suggestions
            .iter()
            .find(|s| s.label == "lt-button")
            .expect("lt-button");
        let at = source.find("lt-bu").unwrap();
        assert_eq!((button.start, button.end), (at, at + 5));
        // While it is being written, with nothing after it.
        assert!(!completed("const a = html`<button class=\"lt-|").is_empty());
        assert!(!completed("const a = `<lt-|`").is_empty());
        // In a string in a hole, and not in the hole itself.
        assert!(!completed("html`<p class=\"${x}\">${html`<b class=\"|\">`}</p>`").is_empty());
        for source in [
            "html`<p class=\"${lt-|}\"></p>`",
            "const a: Array<lt-| = b",
            "const a = b < lt-|",
            "html`<p>x</p>`; a <lt-|",
        ] {
            assert_eq!(completed(source), [], "{source}");
        }
    }

    #[test]
    fn says_what_a_class_is_in_a_string() {
        let source = utf16("const a = \"<p>\\n</p><b class=\\\"lt-button\\\">\"");
        let vocabulary = manifest::for_tests();
        let at = find_at(&source, 0, "lt-button").unwrap();
        let hover = |offset| {
            hover_in_strings(&source, offset, |text, i| {
                complete::hover(text, i, false, &vocabulary)
            })
        };
        let found = hover(at + 2).expect("an answer");
        assert_eq!((found.start, found.end), (at, at + 9));
        assert_eq!(hover(3), None);
    }
}
