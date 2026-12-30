//! The vocabulary: elements, attributes, classes and values.
//!
//! The rules were first written in TypeScript, in `diagnostics.ts`, and were
//! translated here function by function with the same messages. The
//! TypeScript version is gone: the core is the one implementation, and
//! TypeScript, Kotlin and the editors call it. Every regular expression from
//! that time is written out as a loop, with the same answer.

use std::collections::HashMap;

use crate::references::{class_names, name_of};
use crate::styles::Styles;
use crate::text::*;
use crate::types::*;

pub const DOCS: &str = "https://lo-tek.sobernetics.no/components/";

const GLOBAL: &[&str] = &[
    "accesskey",
    "autocapitalize",
    "autocorrect",
    "autofocus",
    "class",
    "contenteditable",
    "dir",
    "draggable",
    "enterkeyhint",
    "exportparts",
    "headingoffset",
    "hidden",
    "id",
    "inert",
    "inputmode",
    "is",
    "itemid",
    "itemprop",
    "itemref",
    "itemscope",
    "itemtype",
    "lang",
    "nonce",
    "part",
    "popover",
    "role",
    "slot",
    "spellcheck",
    "style",
    "tabindex",
    "title",
    "translate",
    "writingsuggestions",
    "xmlns",
];

/// What React takes on every element and never writes as an attribute, and
/// `className`, which it writes as `class`.
const REACTS_OWN: &[&str] = &[
    "children",
    "classname",
    "dangerouslysetinnerhtml",
    "key",
    "ref",
    "suppresscontenteditablewarning",
    "suppresshydrationwarning",
];

/// Whether the language of the file takes the attribute itself, as `ref` in
/// JSX and Vue, so the component never sees it.
fn is_the_languages(name: &[u16], reading: Reading) -> bool {
    let own = match reading {
        Reading::Jsx => REACTS_OWN,
        Reading::Svelte | Reading::Vue => &["key", "ref"],
        _ => &[],
    };
    own.iter().any(|n| equals(name, n))
}

fn is_global(name: &[u16]) -> bool {
    GLOBAL.iter().any(|g| equals(name, g))
        || equals(name, "_")
        || ["data-", "aria-", "on", "hx-", "x-", "v-", "i18n"]
            .iter()
            .any(|p| starts_at(name, 0, p))
        || name
            .iter()
            .any(|&c| c < 0x80 && b":@*[](){}%$#?".contains(&(c as u8)))
}

/// `/\{\{|\{%|\{#|<\?|<%|\$\{|@\(/`: Go, Jinja, PHP, ASP, JS templates and Razor.
pub fn is_templated(t: &[u16]) -> bool {
    ["{{", "{%", "{#", "<?", "<%", "${", "@("]
        .iter()
        .any(|m| contains_str(t, m))
}

/// A template that writes the value as text: Go, Jinja, Handlebars, PHP and
/// ERB/ASP. There a boolean attribute stays even when the template writes
/// "false" or nothing.
///
/// Not `{…}` and `${…}`: Astro, Svelte, JSX and JTE remove a boolean
/// attribute with a false value themselves. Razor does too, but not one that
/// begins with `data-`: see [`always_written`].
pub fn is_text_template(t: &[u16]) -> bool {
    ["{{", "{%", "<?", "<%"].iter().any(|m| contains_str(t, m))
}

/// Whether a Razor view writes the attribute whatever its value is. It leaves
/// out an attribute whose value is `null` or `false`, but not one that begins
/// with `data-`: `data-optional="@false"` comes out as
/// `data-optional="False"`, and `null` as `data-optional=""` (tried in .NET
/// 9.0, 2026-12-04).
fn always_written(reading: Reading, a: &ReadAttribute, value: &[u16]) -> bool {
    reading == Reading::Razor
        && starts_at(&a.name, 0, "data-")
        && value.iter().find(|&&c| !is_space(c)) == Some(&(b'@' as u16))
}

/// Whether the tag has a condition in the template language outside the
/// values, like `{{ if .Open }} open="{{ .Open }}" {{ end }}`. Then the
/// attribute is inside the condition, and the template in the value is not
/// what turns the flag on. A condition inside the value does not help: the
/// attribute is there regardless.
fn has_condition(body: &[u16], offset: usize, attributes: &[ReadAttribute]) -> bool {
    // The values, in the order of the text: read alongside it, and not each
    // for every character, which made a tag with many values quadratic.
    let values: Vec<(usize, usize)> = attributes
        .iter()
        .filter_map(|a| {
            a.value
                .as_ref()
                .map(|v| (a.value_start, a.value_start + v.len()))
        })
        .collect();
    let mut k = 0;
    let mut compact: Utf16 = Vec::new();
    for (i, &c) in body.iter().enumerate() {
        let at = i + offset;
        while values.get(k).is_some_and(|&(_, end)| end <= at) {
            k += 1;
        }
        let inside = values.get(k).is_some_and(|&(start, _)| start <= at);
        if !is_space(c) && !inside {
            compact.push(c);
        }
    }
    [
        "{{if",
        "{{-if",
        "{{#if",
        "{{#unless",
        "{{^",
        "{%if",
        "{%-if",
        "<%if",
        "<?phpif",
        "<?if",
        "@if",
    ]
    .iter()
    .any(|m| contains_str(&compact, m))
}

/// Template syntax in the value, or a value that begins with an expression:
/// `/^\s*[@{]/`. The class check reads the classes of a value that only
/// has an expression further in one by one.
fn begins_templated(t: &[u16]) -> bool {
    is_templated(t)
        || t.iter()
            .find(|&&c| !is_space(c))
            .is_some_and(|&c| c == b'@' as u16 || c == b'{' as u16)
}

/// Whether the value has an expression in it, so the template decides it:
/// template syntax ([`is_templated`]), a value that begins with `@` or `{`
/// (Razor, Astro, Svelte), and an expression further in, as Svelte and
/// Razor read one, in any reading. The wiring, where a value that is only
/// text is a fault the component warns of, asks [`expression_in_value`].
///
/// Svelte reads `{…}` wherever it stands in a value, as in `href="page/{p}"`
/// (documented: svelte.dev/docs/svelte/basic-markup, "Attribute values can
/// contain JavaScript expressions"). Razor reads `@` as code wherever it
/// stands, except in an e-mail address, where a letter or a digit comes
/// before it, and in `@@`, which writes an `@` (documented:
/// learn.microsoft.com/aspnet/core/mvc/views/razor, "HTML attributes and
/// content containing email addresses don't treat the @ symbol as a
/// transition character", and `Age@joe.Age` "is treated as an email
/// address").
pub fn is_templated_value(t: &[u16]) -> bool {
    begins_templated(t) || braces_inside(t) || razor_inside(t)
}

/// Whether the value has an expression in it in this reading. Only Svelte
/// reads `{…}` inside a quoted value, and only Razor `@`: Vue's docs say
/// "Mustaches cannot be used inside HTML attributes" (vuejs.org/guide/
/// essentials/template-syntax), in Astro and JSX it is a string, and a page
/// has no template. A text whose language the name does not say, as `.html`
/// or a Blazor component (`.razor`), can be either, and is left to it.
pub(crate) fn expression_in_value(t: &[u16], reading: Reading) -> bool {
    begins_templated(t)
        || match reading {
            Reading::Svelte => braces_inside(t),
            Reading::Razor => razor_inside(t),
            Reading::Template | Reading::Blade => braces_inside(t) || razor_inside(t),
            Reading::Page | Reading::Vue | Reading::Astro | Reading::Jsx => false,
        }
}

/// `{…}` further in the value, as Svelte reads it.
fn braces_inside(t: &[u16]) -> bool {
    let last_close = t.iter().rposition(|&c| c == b'}' as u16);
    t.iter()
        .enumerate()
        .any(|(i, &c)| c == b'{' as u16 && last_close.is_some_and(|close| i < close))
}

/// Razor's `@` further in the value: not after a letter or a digit, and
/// not `@@`.
fn razor_inside(t: &[u16]) -> bool {
    let at = b'@' as u16;
    let mut i = 0;
    while i < t.len() {
        if t[i] == at && t.get(i + 1) == Some(&at) {
            i += 2;
            continue;
        }
        if t[i] == at {
            let after_word = i > 0 && t[i - 1] < 0x80 && (t[i - 1] as u8).is_ascii_alphanumeric();
            let code = t
                .get(i + 1)
                .is_some_and(|&n| is_ascii_letter(n) || n == b'_' as u16 || n == b'(' as u16);
            if code && !after_word {
                return true;
            }
        }
        i += 1;
    }
    false
}

/// Template syntax in the content, outside the values of its tags: an
/// include, an expression, a condition, a loop or code.
pub(crate) fn is_templated_content(t: &[u16]) -> bool {
    !template_blocks(t).is_empty()
}

/// What a piece of template syntax does, from what is inside it: whether it
/// adds markup, and whether it decides what is written out.
type Reads = fn(&str) -> (bool, bool);

/// One piece of template syntax in a piece of markup.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) struct Block {
    /// Where it begins in the markup.
    pub at: usize,
    /// Whether it can write markup where it stands: an include, an
    /// expression, which can be markup, as Go's `template.HTML`, WTForms'
    /// `{{ form.email }}` and Razor's `IHtmlContent` are, or code.
    pub adds: bool,
    /// Whether it can leave out or repeat what is written out beside it: a
    /// condition, a loop, or code.
    pub decides: bool,
    /// What it does to the markup after it, up to its end.
    pub nest: Nest,
}

/// What a piece of template syntax does to the markup after it: a
/// condition or a loop opens, and its end closes, with the branches of a
/// condition between. Code opens too: it can leave out or repeat what comes
/// after it, and only its end, when it has one, says how far. In `parts`
/// these give the regions of a host whose markup may be left out or
/// repeated; what is in them is still read as markup.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) enum Nest {
    /// Writes or does nothing to the markup around it.
    Flat,
    Open(Opens),
    /// A branch after the first, as `{{else}}` or `{% elif %}`.
    Mid,
    Close,
    /// Stands where the name of an element is, and decides the element.
    Element,
}

/// What a piece of template syntax that opens does to what it holds.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) enum Opens {
    /// Writes it once or not at all.
    Condition,
    /// Writes it once for each pass, or not at all.
    Loop,
    /// Code, which can do either.
    Code,
    /// Keeps it to write somewhere else, as a macro, a snippet or Go's
    /// `{{define}}`: it is not on the page where it is written.
    Apart,
}

/// The template syntax in the content, outside the values of its tags, in
/// order. A value gives only that attribute its value: `title="{{ .Hint }}"`
/// or Thymeleaf's `th:text="${name}"` writes no element. And an include or
/// an expression can only add to what is written out beside it: read as a
/// condition, `value="{{.Email}}"` on a field or `{{.Hint}}` in a help text
/// silenced the label with the wrong `for` beside them (blind testers,
/// 2026-12-17 and 2026-12-18). What a Thymeleaf attribute does to its
/// element is read by its name, in `parts`.
pub(crate) fn template_blocks(t: &[u16]) -> Vec<Block> {
    let (v, tags) = &without_values(t);
    // In a start tag, outside the values, template syntax writes
    // attributes, which [`writes`] reads for the rules that ask about them,
    // and no markup. Right after the name it can write the name itself, as
    // `<lt-tabs${inner}>`, and decides the element.
    let tag_at = |at: usize| {
        let k = tags.partition_point(|&(start, _, _)| start < at);
        (k > 0 && at < tags[k - 1].2).then(|| tags[k - 1].1)
    };
    let mut out = Vec::new();
    let mut i = 0;
    while i + 1 < v.len() {
        let (close, kind): (&str, Reads) = match [v[i], v[i + 1]] {
            [0x7b, 0x7b] => ("}}", in_braces),        // {{
            [0x7b, 0x25] => ("%}", in_statement),     // {%
            [0x3c, 0x25] => ("%>", in_scriptlet),     // <%
            [0x3c, 0x3f] => ("?>", in_php),           // <?
            [0x24, 0x7b] => ("}", |_| (true, false)), // ${…}
            [0x40, 0x28] => (")", |_| (true, false)), // Razor's @(…)
            [0x7b, 0x23] => ("}", in_hash),           // {#…}
            _ => {
                i += 1;
                continue;
            }
        };
        let end = find_at(v, i + 2, close);
        let inner = lossy(&v[i + 2..end.unwrap_or(v.len())]);
        let (adds, decides) = if end.is_some() {
            kind(&inner)
        } else {
            (true, true)
        };
        let nest = if end.is_some() {
            nest_of([v[i], v[i + 1]], &inner)
        } else {
            Nest::Open(Opens::Code)
        };
        let (adds, decides, nest) = match tag_at(i) {
            Some(name_end) if name_end == i && adds => (true, true, Nest::Element),
            Some(_) => (false, false, Nest::Flat),
            None => (adds, decides, if decides { nest } else { Nest::Flat }),
        };
        out.push(Block {
            at: i,
            adds,
            decides,
            nest,
        });
        match end {
            Some(end) => i = end + close.len(),
            None => break,
        }
    }
    // Razor, Blade and JTE write `@` and a name, or Razor's `@{ … }`, after a
    // blank and outside the tags: `/(^|\s)@[A-Za-z{]/` once the tags are
    // gone, `text.replace(/<[^>]*>/g, " ")`.
    let mut blank_before = true;
    // After the last `>`, a `<` begins no tag: looked for once, and not to
    // the end of the text from every `<` in tags that never end.
    let last_gt = v.iter().rposition(|&c| c == GT);
    let mut i = 0;
    while i < v.len() {
        if v[i] == LT && last_gt.is_some_and(|g| g > i) {
            if let Some(gt) = find_unit(v, i + 1, GT) {
                blank_before = true;
                i = gt + 1;
                continue;
            }
        }
        if v[i] == b'@' as u16
            && blank_before
            && v.get(i + 1)
                .is_some_and(|&c| is_ascii_letter(c) || c == b'{' as u16)
        {
            let (adds, decides) = after_at(&v[i + 1..(i + 61).min(v.len())]);
            let nest = if decides {
                nest_after_at(&v[i + 1..(i + 61).min(v.len())])
            } else {
                Nest::Flat
            };
            out.push(Block {
                at: i,
                adds,
                decides,
                nest,
            });
        }
        blank_before = is_space(v[i]);
        i += 1;
    }
    out.sort_by_key(|b| b.at);
    out
}

/// What a piece of template syntax that begins with `open` does to the
/// markup after it, from what is inside it. Read from the words the
/// languages use: Go's `if`, `with`, `range` and `end`, Handlebars' `#`,
/// `^`, `else` and `/`, Jinja's, Twig's, Django's and Liquid's `if`, `for`,
/// `else` and `end…`, ERB's and JSP's `if`, `each … do`, `else`, `end` and
/// `}`, PHP's `if`, `foreach`, `else`, `endif` and `}`, and Svelte's `{#if}`
/// and `{#each}`. What it cannot tell is code.
fn nest_of(open: [u16; 2], inner: &str) -> Nest {
    let loop_or = |w: &str, condition: &[&str], loops: &[&str]| {
        if loops.contains(&w) {
            Nest::Open(Opens::Loop)
        } else if condition.contains(&w) {
            Nest::Open(Opens::Condition)
        } else {
            Nest::Open(Opens::Code)
        }
    };
    match open {
        [0x7b, 0x7b] => {
            let text = inner
                .trim_start()
                .trim_start_matches(['-', '~'])
                .trim_start();
            if let Some(rest) = text.strip_prefix('#') {
                // `{{#*inline "x"}}` keeps a partial to write elsewhere.
                if rest.starts_with('*') {
                    return Nest::Open(Opens::Apart);
                }
                return loop_or(&first_word(rest, &[]), &["if", "unless", "with"], &["each"]);
            }
            if text.starts_with('/') {
                return Nest::Close;
            }
            if let Some(rest) = text.strip_prefix('^') {
                return if rest
                    .trim_end()
                    .trim_end_matches(['-', '~'])
                    .trim()
                    .is_empty()
                {
                    Nest::Mid
                } else {
                    Nest::Open(Opens::Condition)
                };
            }
            match first_word(text, &[]).as_str() {
                "if" | "with" => Nest::Open(Opens::Condition),
                "range" => Nest::Open(Opens::Loop),
                "define" => Nest::Open(Opens::Apart),
                "else" => Nest::Mid,
                "end" => Nest::Close,
                "break" | "continue" => Nest::Flat,
                _ => Nest::Open(Opens::Code),
            }
        }
        [0x7b, 0x25] => match first_word(inner, &['-', '+', '~']).as_str() {
            "elif" | "elsif" | "else" | "empty" | "when" => Nest::Mid,
            w if w.starts_with("end") => Nest::Close,
            // A macro, or what `capture` and a `set` with a body keep, is
            // written where it is called.
            "macro" | "capture" => Nest::Open(Opens::Apart),
            "set" if !inner.contains('=') => Nest::Open(Opens::Apart),
            w => loop_or(
                w,
                &["if", "unless", "case", "with", "ifchanged"],
                &["for", "tablerow"],
            ),
        },
        [0x3c, 0x25] | [0x3c, 0x3f] => {
            // ERB's `<%- … -%>` trims the blanks round it.
            let code = inner
                .strip_prefix("php")
                .unwrap_or(inner)
                .trim()
                .trim_matches('-')
                .trim();
            if let Some(rest) = code.strip_prefix('}') {
                return if first_word(rest, &[]).starts_with("else") {
                    Nest::Mid
                } else {
                    Nest::Close
                };
            }
            match first_word(code, &[]).as_str() {
                "else" | "elsif" | "elseif" | "when" | "case" | "default" => Nest::Mid,
                w if w.starts_with("end") => Nest::Close,
                "if" | "unless" | "switch" => Nest::Open(Opens::Condition),
                "for" | "foreach" | "while" | "until" | "do" => Nest::Open(Opens::Loop),
                // A block in Ruby: a loop when it is one of the methods that
                // loop, kept for elsewhere with `content_for`, and code
                // otherwise, as `form_with … do |f|`.
                _ if ruby_block(code) => {
                    if [
                        ".each", ".times", ".map", ".upto", ".downto", ".step", "loop do",
                    ]
                    .iter()
                    .any(|w| code.contains(w))
                    {
                        Nest::Open(Opens::Loop)
                    } else if ["content_for", "capture", "provide"]
                        .contains(&first_word(code, &[]).as_str())
                    {
                        Nest::Open(Opens::Apart)
                    } else {
                        Nest::Open(Opens::Code)
                    }
                }
                _ if code.contains(".each") => Nest::Open(Opens::Loop),
                _ => Nest::Open(Opens::Code),
            }
        }
        [0x7b, 0x23] => {
            // A Jinja comment, `{# … #}`, ends with `#`.
            if inner.trim_end().ends_with('#') {
                return Nest::Flat;
            }
            if first_word(inner, &[]) == "snippet" {
                return Nest::Open(Opens::Apart);
            }
            loop_or(&first_word(inner, &[]), &["if", "await", "key"], &["each"])
        }
        _ => Nest::Flat,
    }
}

/// What follows an `@` in Razor, Blade and JTE does to the markup after it,
/// as [`nest_of`] does for the others. Razor's own blocks are in braces,
/// which `parts` reads; here is only the word.
fn nest_after_at(after: &[u16]) -> Nest {
    if after.first() == Some(&(b'{' as u16)) {
        return Nest::Open(Opens::Code);
    }
    match first_word(&lossy(after), &[]).as_str() {
        "else" | "elseif" | "elif" | "case" | "default" | "break" | "continue" | "catch"
        | "finally" | "empty" => Nest::Mid,
        w if w.starts_with("end") => Nest::Close,
        "for" | "foreach" | "forelse" | "while" | "do" => Nest::Open(Opens::Loop),
        "if" | "switch" | "unless" | "isset" | "auth" | "guest" | "can" | "cannot" | "env"
        | "production" | "once" | "error" => Nest::Open(Opens::Condition),
        _ => Nest::Open(Opens::Code),
    }
}

/// The content with the value of every attribute blanked, in the tags that
/// begin with a name, and where each of those tags is: its `<`, the end of
/// its name, and its `>`. `<?php … ?>` and `<% … %>` are left as they are.
fn without_values(t: &[u16]) -> (Utf16, Vec<(usize, usize, usize)>) {
    let mut out = t.to_vec();
    let mut tags = Vec::new();
    let mut ends = TagEnds::default();
    let mut i = 0;
    while i < t.len() {
        if t[i] != LT || !t.get(i + 1).is_some_and(|&c| is_ascii_letter(c)) {
            i += 1;
            continue;
        }
        let mut name_end = i + 2;
        while name_end < t.len() && is_name_char(t[name_end]) {
            name_end += 1;
        }
        let Some(end) = ends.at(t, name_end) else {
            i = name_end;
            continue;
        };
        for a in read_attributes(&t[name_end..end], name_end) {
            if let Some(value) = &a.value {
                blank(&mut out[a.value_start..a.value_start + value.len()]);
            }
        }
        tags.push((i, name_end, end));
        i = end + 1;
    }
    (out, tags)
}

/// The first word, after the marks that trim whitespace.
fn first_word(text: &str, marks: &[char]) -> String {
    text.trim_start()
        .trim_start_matches(marks)
        .trim_start()
        .chars()
        .take_while(|c| c.is_ascii_alphanumeric() || *c == '_')
        .collect()
}

/// What `{{ … }}` does, as (adds, decides). Go's `if`, `else`, `end`,
/// `range`, `with`, `block` and `define`, and a Handlebars block, `{{#…}}`,
/// `{{/…}}`, `{{^…}}` or `{{else}}`, decide. A comment, `{{/* … */}}` or
/// `{{! … }}`, does nothing. Anything else writes what it gives: an
/// expression in Go, Jinja, Twig, Blade or Handlebars, Go's `template`,
/// Hugo's `partial` and a Handlebars partial `{{> name}}`.
fn in_braces(inner: &str) -> (bool, bool) {
    let text = inner
        .trim_start()
        .trim_start_matches(['-', '~'])
        .trim_start();
    if text.starts_with("/*") || text.starts_with('!') {
        return (false, false);
    }
    // A condition, a loop and their ends write nothing, nor what keeps
    // markup for elsewhere; another block, as a partial block `{{#> x}}`
    // or a helper of the app's own, can write.
    if let Some(rest) = text.strip_prefix('#') {
        let word = first_word(rest, &[]);
        let writes =
            !rest.starts_with('*') && !["if", "unless", "each", "with"].contains(&word.as_str());
        return (writes, true);
    }
    if text.starts_with('/') || text.starts_with('^') {
        return (false, true);
    }
    match first_word(text, &[]).as_str() {
        "if" | "else" | "end" | "range" | "with" | "define" | "break" | "continue" => (false, true),
        // Go's `{{block "x" .}}` writes the template of that name.
        "block" => (true, true),
        _ => (true, false),
    }
}

/// What `{% … %}` does, in Jinja, Twig, Django, Nunjucks and Liquid. An
/// `include` or a `render` writes another file, and a few tags write a
/// text; `set` and `import` write nothing; a condition and a loop decide;
/// anything else, as `block` or `extends`, can do both.
fn in_statement(inner: &str) -> (bool, bool) {
    match first_word(inner, &['-', '+', '~']).as_str() {
        "include" | "render" | "csrf_token" | "static" | "url" | "trans" | "translate" => {
            (true, false)
        }
        "set" if !inner.contains('=') => (false, true),
        "set" | "import" | "from" | "do" | "comment" | "endcomment" => (false, false),
        "if" | "elif" | "elsif" | "else" | "unless" | "for" | "empty" | "case" | "when"
        | "macro" | "capture" => (false, true),
        w if w.starts_with("end") => (false, true),
        _ => (true, true),
    }
}

/// What `<% … %>` does: `<%=` and `<%-` write an expression, as EJS'
/// `include()` and Rails' `render` do, `<%#` is a comment, JSP's
/// `<%@ include %>` writes another file and its other directives nothing,
/// and anything else is code, which can do both.
fn in_scriptlet(inner: &str) -> (bool, bool) {
    if inner.starts_with('-') && controls(inner.trim_matches('-')) {
        (false, true)
    } else if inner.starts_with('=') || inner.starts_with('-') {
        (true, false)
    } else if inner.starts_with('#') {
        (false, false)
    } else if let Some(directive) = inner.strip_prefix('@') {
        (first_word(directive, &[]) == "include", false)
    } else if controls(inner) {
        (false, true)
    } else {
        (true, true)
    }
}

/// Whether code in `<% … %>` or `<?php … ?>` is a condition, a loop, a
/// branch or an end, which writes nothing itself: ERB's `if`, `each … do`
/// and `end`, JSP's `if (x) {` and `}`, PHP's `if (…):` and `endif`. ERB's
/// `<%- if a -%>` trims the blanks round it, and EJS' `<%-` writes, but
/// never an `if`.
fn controls(code: &str) -> bool {
    let code = code.trim().trim_matches('-').trim();
    let word = first_word(code, &[]);
    let opener = matches!(
        word.as_str(),
        "if" | "unless"
            | "else"
            | "elsif"
            | "elseif"
            | "for"
            | "foreach"
            | "while"
            | "until"
            | "switch"
            | "case"
            | "when"
            | "default"
    );
    // Only what opens, branches or ends, and no statement that writes as
    // well, as `if ($l) { echo $label; }` or `if l then concat(label) end`.
    let bare_end = matches!(
        code.trim_end_matches(';').trim(),
        "end" | "endif" | "endforeach" | "endfor" | "endwhile" | "endswitch" | "}"
    );
    let opens = code.ends_with('{') || code.ends_with(':');
    bare_end
        || ruby_block(code)
        || (code.starts_with('}') && (opens || code.trim_start_matches('}').trim().is_empty()))
        || (opener && opens)
        || (opener
            && !code.contains(';')
            && !code.contains('{')
            && !code.contains(" then ")
            && !code.ends_with(" end"))
}

/// Whether Ruby's code opens a block, as `items.each do |item|`.
fn ruby_block(code: &str) -> bool {
    let code = code.trim().trim_matches('-').trim();
    code.ends_with(" do") || code.contains(" do |")
}

/// What `{#…}` does: Svelte's `{#if}`, `{#each}`, `{#await}` and `{#key}`
/// decide, and `{#snippet}` keeps markup for elsewhere, all of them writing
/// nothing; a Jinja comment, `{# … #}`, does nothing.
fn in_hash(inner: &str) -> (bool, bool) {
    if inner.trim_end().ends_with('#') {
        return (false, false);
    }
    let writes =
        !["if", "each", "await", "key", "snippet"].contains(&first_word(inner, &[]).as_str());
    (writes, true)
}

/// What `<? … ?>` does: `<?=` writes an expression, as do PHP's `include`,
/// `require`, `echo` and `print`, and anything else is code.
fn in_php(inner: &str) -> (bool, bool) {
    if inner.starts_with('=') {
        return (true, false);
    }
    let code = inner.strip_prefix("php").unwrap_or(inner);
    match first_word(code, &[]).as_str() {
        "include" | "include_once" | "require" | "require_once" | "echo" | "print" => (true, false),
        _ if controls(code) => (false, true),
        _ => (true, true),
    }
}

/// What follows an `@` in Razor, Blade and JTE does. A condition, a loop
/// and their ends decide, as `@if`, `@foreach`, `@endif` and `@else`; code,
/// as Razor's `@{ … }`, Blade's `@php` and `@extends`, can do both; anything
/// else writes what it gives, as `@Model.Name`, `@Html.PartialAsync(…)`,
/// `@await Component.InvokeAsync(…)`, Blade's `@include` and `@csrf` and
/// JTE's `@template.`.
fn after_at(after: &[u16]) -> (bool, bool) {
    if after.first() == Some(&(b'{' as u16)) {
        return (true, true);
    }
    let word = first_word(&lossy(after), &[]);
    match word.as_str() {
        "if" | "else" | "elseif" | "elif" | "for" | "foreach" | "forelse" | "while" | "do"
        | "switch" | "case" | "default" | "try" | "catch" | "finally" | "lock" | "unless"
        | "isset" | "empty" | "auth" | "guest" | "can" | "cannot" | "env" | "production"
        | "once" | "error" => (false, true),
        w if w.starts_with("end") => (false, true),
        "php" | "extends" | "section" | "functions" | "code" | "helper" | "using" | "verbatim"
        | "push" | "prepend" => (true, true),
        _ => (true, false),
    }
}

/// The name without hyphens and upper case, to recognise typos.
fn normalized(t: &[u16]) -> Utf16 {
    lowercase(t)
        .into_iter()
        .filter(|&c| c != b'-' as u16 && c != b'_' as u16)
        .collect()
}

/// The edit distance, with a swap of two adjacent characters counting as one.
fn distance(a: &[u16], b: &[u16]) -> usize {
    let mut before: Vec<usize> = vec![0; b.len() + 1];
    let mut previous: Vec<usize> = (0..=b.len()).collect();
    for i in 1..=a.len() {
        let mut current = vec![i; b.len() + 1];
        for j in 1..=b.len() {
            let mut d = (previous[j] + 1)
                .min(current[j - 1] + 1)
                .min(previous[j - 1] + usize::from(a[i - 1] != b[j - 1]));
            if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] {
                d = d.min(before[j - 2] + 1);
            }
            current[j] = d;
        }
        before = previous;
        previous = current;
    }
    previous[b.len()]
}

fn common_prefix(a: &[u16], b: &[u16]) -> usize {
    a.iter().zip(b).take_while(|(x, y)| x == y).count()
}

pub type Cache = HashMap<Utf16, Option<(String, bool)>>;

/// The closest known name, when it is close enough to be a typo.
pub fn closest(
    name: &[u16],
    candidates: &[&str],
    cache: Option<&mut Cache>,
) -> Option<(String, bool)> {
    if let Some(h) = &cache {
        if let Some(respond) = h.get(name) {
            return respond.clone();
        }
    }
    let respond = find_closest(name, candidates);
    if let Some(h) = cache {
        h.insert(name.to_vec(), respond.clone());
    }
    respond
}

fn find_closest(name: &[u16], candidates: &[&str]) -> Option<(String, bool)> {
    let wanted = normalized(name);
    if let Some(same) = candidates.iter().find(|k| normalized(&utf16(k)) == wanted) {
        return Some((same.to_string(), true));
    }
    let lower = lowercase(name);
    let max = if name.len() >= 8 { 2 } else { 1 };
    let mut best: Option<(&str, Utf16)> = None;
    let mut best_distance = max + 1;
    for &candidate in candidates {
        let k = utf16(candidate);
        if k.len().abs_diff(lower.len()) > max {
            continue;
        }
        let d = distance(&lower, &k);
        let better = d < best_distance
            || (d == best_distance
                && best
                    .as_ref()
                    .is_some_and(|(_, b)| common_prefix(&lower, &k) > common_prefix(&lower, b)));
        if better {
            best_distance = d;
            best = Some((candidate, k));
        }
    }
    best.map(|(name, _)| (name.to_string(), false))
}

/// `[\s\S]*?` up to the first match of `end`, or to the end of the text.
fn blank_range(out: &mut [u16], from: usize, to: usize) {
    blank(&mut out[from..to]);
}

/// `<script` and `<style`: the name ignoring case, and after it no
/// character a custom element's name can go on with: an ASCII letter, a
/// digit, `_`, `-`, `.`, or any character outside ASCII.
/// `<style-guide>` is a custom element, and hid the text up to the next
/// `</style>`. Not the tokenizer's end of a name, which is only a blank,
/// `/` or `>`: in a template `<script{{ .Attrs }}>` is still a script.
fn opens(t: &[u16], i: usize, name: &str) -> bool {
    starts_at(t, i, "<")
        && starts_at_ci(t, i + 1, name)
        && t.get(i + 1 + name.len())
            .is_none_or(|&c| c < 0x80 && !is_word(c) && c != b'-' as u16 && c != b'.' as u16)
}

/// The first end tag `</name` from `from`, followed by a blank, `/` or `>`
/// as the tokenizer reads one, with the index after its `>`. It can have
/// attributes: `</style x>` ends a style sheet, and the check read only
/// `</name\s*>`, which hid the rest of the text.
fn closer(t: &[u16], from: usize, name: &str) -> Option<(usize, usize)> {
    let mut i = from;
    while i < t.len() {
        if t[i] == LT
            && starts_at(t, i + 1, "/")
            && starts_at_ci(t, i + 2, name)
            && t.get(i + 2 + name.len())
                .is_some_and(|&c| is_space(c) || c == SLASH || c == GT)
        {
            let end = tag_end(t, i + 2 + name.len()).unwrap_or(t.len().saturating_sub(1));
            return Some((i, end + 1));
        }
        i += 1;
    }
    None
}

/// The comments in the template languages: what is inside them is not rendered.
///
/// Blade `{{-- --}}`, Go `{{/* */}}`, Jinja, Twig and Nunjucks `{# #}`, Razor
/// `@* *@`, and JSP and ASP `<%-- --%>`. Unlike an HTML comment they are
/// only blanked when they are closed: `{#` also opens a block in Svelte,
/// like `{#if}`, and an unclosed comment would then blank the rest of the file.
const TEMPLATE_COMMENTS: [(&str, &str); 5] = [
    ("{{--", "--}}"),
    ("{{/*", "*/}}"),
    ("{#", "#}"),
    ("@*", "*@"),
    ("<%--", "--%>"),
];

/// The script between the two `---` at the top of an Astro file. It is not
/// markup, and neither is a tag in a text or a type in it.
fn blank_frontmatter(out: &mut [u16]) {
    let start = out.iter().position(|&c| !is_space(c)).unwrap_or(0);
    if !starts_at(out, start, "---") {
        return;
    }
    if let Some(end) = find_at(out, start + 3, "\n---") {
        blank_range(out, start, end + 4);
    }
}

/// The comments in the script around the markup, as `// The <form> sends …`
/// in a `.tsx` file: one that begins its line, one that stands alone in
/// braces as `{/* … */}` does in JSX, and a `//` after code on its line.
/// `//` and `/*` elsewhere can be part of an address, a regular expression,
/// a string or the text of an element, and only a reader of the whole
/// language can always tell. A `//` after code is taken for a comment only
/// where nothing before it on the line can make it part of something else:
/// see [`Line`]. A `/*` after code is read, since one in a regular
/// expression, as `/\/*$/`, hid the file down to the next comment.
fn blank_script_comments(out: &mut [u16]) {
    let mut line_start = true;
    let mut line = Line::default();
    // Once no comment ends after a place, none does after a later one.
    let (mut ends, mut ends_in_braces) = (true, true);
    let mut i = 0;
    while i < out.len() {
        let c = out[i];
        let end = if ends_in_braces && starts_at(out, i, "{/*") {
            let end = find_at(out, i + 3, "*/}").map(|e| e + 3);
            ends_in_braces = end.is_some();
            end
        } else if ends && line_start && starts_at(out, i, "/*") {
            let end = find_at(out, i + 2, "*/").map(|e| e + 2);
            ends = end.is_some();
            end
        } else if line_start && starts_at(out, i, "//") {
            Some(find_unit(out, i, b'\n' as u16).unwrap_or(out.len()))
        } else if line.after_code() && starts_at(out, i, "//") {
            let end = find_unit(out, i, b'\n' as u16).unwrap_or(out.len());
            // `{done(a)} // {total}</a>` is text, and the tag closes the
            // element.
            (!contains_str(&out[i..end], "</")).then_some(end)
        } else {
            None
        };
        if let Some(end) = end {
            blank_range(out, i, end);
            i = end;
            continue;
        }
        line_start = c == b'\n' as u16 || (line_start && is_space(c));
        line.read(c);
        i += 1;
    }
}

/// What stands before a place on its line in a script with markup, for a
/// `//` after code.
#[derive(Default)]
struct Line {
    /// A sign only code has: `=`, `;`, a parenthesis or a bracket.
    code: bool,
    /// A `<` or `>`: a tag, a type or a comparison, after which the line can
    /// be the text of an element.
    tag: bool,
    /// A `/`, which can begin a regular expression the `//` is in.
    slash: bool,
    /// The quote that is open, if one is.
    quote: Option<u16>,
    last: u16,
}

impl Line {
    fn read(&mut self, c: u16) {
        if c == b'\n' as u16 {
            *self = Line::default();
            return;
        }
        match self.quote {
            Some(q) if c == q && self.last != b'\\' as u16 => self.quote = None,
            Some(_) => {}
            None if matches!(c, DOUBLE_QUOTE | SINGLE_QUOTE | BACKTICK) => self.quote = Some(c),
            None => {
                self.tag |= c == LT || c == GT;
                self.slash |= c == SLASH;
                self.code |= c < 0x80 && b"=;()[]".contains(&(c as u8));
            }
        }
        self.last = c;
    }

    /// Whether a `//` here follows code, and nothing on the line can make
    /// it part of an address, a regular expression, a string or a text.
    fn after_code(&self) -> bool {
        self.code && !self.tag && !self.slash && self.quote.is_none() && self.last != b':' as u16
    }
}

/// The markup of a Vue file: what is in the `<template>` at the top of it.
/// The other blocks are not markup, nor is one in another language, as
/// `lang="pug"`. A piece without a `<template>` is markup as it stands.
///
/// A `<template>` further in with a directive, as `v-if`, `v-for` or `#title`,
/// is never on the page: Vue puts what it holds there. It is read as the
/// element `<fragment>`, so the rules go through it. One without a directive
/// is HTML's, and what it holds is not on the page.
fn read_vue(out: &mut Utf16) {
    /// What each open `<template>` is.
    #[derive(PartialEq)]
    enum Open {
        Top,
        Fragment,
        Inert,
    }
    const FRAGMENT: &str = "fragment";
    let mut open: Vec<Open> = Vec::new();
    let mut found = false;
    // The markup, as ranges, and where the one that is open begins.
    let mut markup: Vec<(usize, usize)> = Vec::new();
    let mut from: Option<usize> = None;
    // Only the name of a `<template>` changes below, which no end depends on.
    let mut ends = TagEnds::default();
    let mut i = 0;
    while i < out.len() {
        let Some((closes, start, end)) = crate::references::tag_at(out, i) else {
            i += 1;
            continue;
        };
        let Some(tag) = ends.at(out, end) else {
            break;
        };
        let at = std::mem::replace(&mut i, tag + 1);
        if lossy(&lowercase(&out[start..end])) != "template" {
            continue;
        }
        let name = |out: &mut Utf16| {
            for (unit, c) in out[start..end].iter_mut().zip(FRAGMENT.encode_utf16()) {
                *unit = c;
            }
        };
        if closes {
            match open.pop() {
                Some(Open::Top) => markup.extend(from.take().map(|from| (from, at))),
                Some(Open::Fragment) => name(out),
                _ => {}
            }
            continue;
        }
        let attributes = read_attributes(tag_body(out, end, tag), end);
        let kind = if open.is_empty() {
            found = true;
            let other = attributes.iter().any(|a| {
                equals(&a.name, "lang") && !a.value.as_ref().is_some_and(|v| equals(v, "html"))
            });
            from = (!other).then_some(tag + 1);
            Open::Top
        } else if attributes
            .iter()
            .any(|a| starts_at(&a.name, 0, "v-") || starts_at(&a.name, 0, "#"))
        {
            name(out);
            Open::Fragment
        } else {
            Open::Inert
        };
        if out[tag - 1] == SLASH {
            from = from.filter(|_| kind != Open::Top);
        } else {
            open.push(kind);
        }
    }
    if !found {
        return;
    }
    markup.extend(from.map(|from| (from, out.len())));
    let mut end = 0;
    for (from, to) in markup {
        blank_range(out, end, from);
        end = to;
    }
    let length = out.len();
    blank_range(out, end, length);
}

/// The text without comments, scripts and style sheets, with the same length.
pub fn without_hidden(text: &[u16], reading: Reading) -> Utf16 {
    let mut out = text.to_vec();
    if reading == Reading::Astro {
        blank_frontmatter(&mut out);
    }
    // In a Vue file the script is in an element of its own, and `//` in the
    // markup is text.
    if reading.compiled() && reading != Reading::Vue {
        blank_script_comments(&mut out);
    }
    // The comments first, then the scripts and style sheets in what is left.
    let mut i = 0;
    while let Some(start) = find_at(&out, i, "<!--") {
        let (_, end) = comment_end(&out, start);
        blank_range(&mut out, start, end);
        i = end.max(start + 1);
    }
    for (open, close) in TEMPLATE_COMMENTS {
        let mut i = 0;
        while let Some(start) = find_at(&out, i, open) {
            i = start + 1;
            // `{#if}` in Svelte is no comment: Jinja writes a space or `-`
            // after `{#`.
            if open == "{#"
                && !out
                    .get(start + 2)
                    .is_some_and(|&c| is_space(c) || c == b'-' as u16)
            {
                continue;
            }
            let Some(end) = find_at(&out, start + open.len(), close) else {
                continue;
            };
            let end = end + close.len();
            blank_range(&mut out, start, end);
            i = end;
        }
    }
    // In SVG and MathML a `<script>` or a `<style>` holds markup, as the
    // page reads it, unless it stands where they let HTML in: the page's
    // reading, which follows the foreign elements, has left its content
    // there. Only on a whole page: in a template the `<svg>` can be in a
    // template comment, in one branch of a condition or in another file, so
    // a template keeps every script as text, as it did.
    let page = reading.page().then(|| crate::references::page_source(text));
    let holds_markup = |from: usize, to: usize| {
        page.as_ref().is_some_and(|page| {
            (from..to.min(page.len())).any(|k| !is_space(page[k]) && page[k] == text[k])
        })
    };
    for name in ["script", "style"] {
        let mut i = 0;
        // The closing tag found last, and where its search began: the first
        // one after a later start is the same while it lies at or after that
        // start, and none stays none. A script kept in SVG goes on from its
        // content, and each `<script/>` there searched to the end again.
        let mut found: Option<(usize, Option<(usize, usize)>)> = None;
        // Another tag is passed whole: `<style>` in one of its values, as
        // `placeholder="<style> or <link>"`, is text, and hid the rest of a
        // template. The ends of the tags after a blanked script do not
        // depend on it, since each is read forward.
        let mut ends = TagEnds::default();
        while i < out.len() {
            if out[i] == LT
                && out.get(i + 1).is_some_and(|&c| is_ascii_letter(c))
                && !opens(&out, i, name)
            {
                match ends.at(&out, i) {
                    Some(end) => i = end + 1,
                    None => i += 1,
                }
                continue;
            }
            if opens(&out, i, name) {
                let from = i + 1 + name.len();
                let closing = match found {
                    Some((at, closing)) if at <= from && closing.is_none_or(|(c, _)| c >= from) => {
                        closing
                    }
                    _ => {
                        let closing = closer(&out, from, name);
                        found = Some((from, closing));
                        closing
                    }
                };
                let end = closing.map_or(out.len(), |(_, e)| e);
                let content = tag_end(&out, i).map_or(end, |e| e + 1);
                let close = closing.map_or(out.len(), |(c, _)| c);
                if holds_markup(content, close) {
                    i = content.max(i + 1);
                    continue;
                }
                blank_range(&mut out, i, end);
                i = end.max(i + 1);
            } else {
                i += 1;
            }
        }
    }
    if reading == Reading::Vue {
        read_vue(&mut out);
    }
    out
}

/// Where the tag that starts at `from` ends: the index of `>`.
///
/// A `>` in braces is part of an expression, as in `onClick={() => save()}`
/// and `{{ if gt .Count 1 }}`. A brace that never closes, as while it is
/// being typed, is a character like any other.
///
/// It reads forward from `from`, which is quick when the end is near. When it
/// has to read the rest of the text, the answer comes from [`Ends`], which
/// does that once. A loop over the tags of one text uses [`TagEnds`].
pub fn tag_end(t: &[u16], from: usize) -> Option<usize> {
    match forward(t, from) {
        Forward::Found(end) => end,
        Forward::Slow => Ends::new(t, from).tag(from),
    }
}

/// What reading a tag forward found.
enum Forward {
    /// The end, or that there is none, before the rest of the text was read.
    Found(Option<usize>),
    /// It read to the end of the text: for a brace that never closes, for a
    /// `<?` or `<%` that never closes, or for a `>` that never comes.
    Slow,
}

/// Whether the quote at `i` in a tag opens a value: the nearest character
/// before it that is not a blank is `=`, and that `=` is not in a value
/// without quotes, as in `aria-label=a="b`. Anywhere else HTML reads a quote
/// as part of a name or of a value without quotes, as `"id"=a` and `for=a"b`
/// (13.2.5.33 and 13.2.5.38), and the check opened a quote there that hid
/// the `>` of the tag, and the tags after it. Read without the states of the
/// tokenizer: `a="x" ="y"` and `a=b ="y"` open a quote here, where the
/// browser reads a name `="y"`. Both are parse errors.
pub(crate) fn opens_value(t: &[u16], i: usize) -> bool {
    let mut j = i;
    while j > 0 && is_space(t[j - 1]) {
        j -= 1;
    }
    if j == 0 || t[j - 1] != EQUALS {
        return false;
    }
    // The name before the `=`, back to a blank, a quote or the end of an
    // expression: another `=` there makes this one part of a value.
    let mut k = j - 1;
    while k > 0 {
        let c = t[k - 1];
        if c == EQUALS {
            return false;
        }
        if is_space(c) || matches!(c, DOUBLE_QUOTE | SINGLE_QUOTE | LT | GT) || c == b'}' as u16 {
            break;
        }
        k -= 1;
    }
    true
}

fn forward(t: &[u16], from: usize) -> Forward {
    let mut quote: Option<u16> = None;
    let mut i = from;
    while i < t.len() {
        let c = t[i];
        if let Some(q) = quote {
            if c == q {
                quote = None;
            }
            i += 1;
            continue;
        }
        if (c == DOUBLE_QUOTE || c == SINGLE_QUOTE) && opens_value(t, i) {
            quote = Some(c);
        } else if c == LT && (starts_at(t, i + 1, "?") || starts_at(t, i + 1, "%")) {
            let close = [t[i + 1], GT];
            let Some(found) = (i + 2..t.len().saturating_sub(1)).find(|&k| t[k..k + 2] == close)
            else {
                return Forward::Slow;
            };
            i = found + 1;
        } else if opens_expression(t, i) {
            let Some(end) = braces_close(t, i) else {
                return Forward::Slow;
            };
            i = end;
            continue;
        } else if c == b'@' as u16 && is_space(t[i - 1]) {
            if let Some(end) = expression_end(t, i) {
                i = end;
                continue;
            }
        } else if c == GT {
            return Forward::Found(Some(i));
        }
        i += 1;
    }
    Forward::Slow
}

/// The tags that stand in another tag, in a loop over the tags of one text.
///
/// A `<` in a tag begins a tag only in an attribute, as `render={() => <b />}`
/// in JSX does. Anywhere else in the tag, HTML reads `<div` as the name of an
/// attribute, and the tree in `references.rs` goes on after the `>`. Read as
/// tags, `<div <div <div … >>>` gave each one all the text up to the `>`,
/// and the classes in it were reported once for every tag around them.
#[derive(Default)]
pub(crate) struct Inside {
    /// The tags read that have a `<` in them, the innermost last.
    open: Vec<OpenTag>,
}

/// A tag with a `<` in it.
struct OpenTag {
    /// Where its name is.
    name: (usize, usize),
    /// Its `>`.
    end: usize,
    /// Its attributes, in order.
    spans: Vec<(usize, usize)>,
}

impl Inside {
    /// The name of the tag read before that the tag at `at` stands in,
    /// outside its attributes, if it does.
    pub(crate) fn around(&mut self, at: usize) -> Option<(usize, usize)> {
        while self.open.last().is_some_and(|tag| at > tag.end) {
            self.open.pop();
        }
        let tag = self.open.last()?;
        let k = tag.spans.partition_point(|&(start, _)| start <= at);
        (k == 0 || at >= tag.spans[k - 1].1).then_some(tag.name)
    }

    /// A tag that was read, with its name at `name`, which ends at `end`,
    /// with a `<` in its body.
    pub(crate) fn read(&mut self, name: (usize, usize), end: usize, attributes: &[ReadAttribute]) {
        self.open.push(OpenTag {
            name,
            end,
            spans: attributes.iter().map(|a| (a.start, a.value_end)).collect(),
        });
    }
}

/// `tag-in-tag`: a tag that begins in another tag, outside its attributes,
/// after a blank, as when the `>` of the tag before is missing. HTML calls
/// it a parse error (unexpected-character-in-attribute-name): the browser
/// reads `<p` as the name of an attribute of the tag around it, and the
/// element is not there. A `<` straight after a value is the value's, and a
/// name with a colon, as JSP's `<c:if>`, is not a tag here.
fn tag_in_tag(
    source: &[u16],
    at: usize,
    name_end: usize,
    outer: (usize, usize),
) -> Option<Finding> {
    if !at.checked_sub(1).is_some_and(|b| is_space(source[b])) {
        return None;
    }
    let inner = lossy(&source[at + 1..name_end]);
    let outer = lossy(&source[outer.0..outer.1]);
    Some(Finding {
        start: at + 1,
        end: name_end,
        severity: Severity::Error,
        link: "https://lo-tek.sobernetics.no/markup-and-behaviour/".into(),
        message: format!(
            "<{inner}> begins inside the tag <{outer}>, which has no > before it. The browser reads <{inner} as the name of an attribute of <{outer}>, so there is no <{inner}> element. End the tag <{outer} with >."
        ),
        fix: None,
        rule: "tag-in-tag",
    })
}

/// [`tag_end`] for each tag of one text, in order: forward while that is
/// quick, and from the first tag that reads to the end of the text, from
/// [`Ends`], worked out once for the rest. A text with many tags that never
/// end, or with many braces that never close, then costs one reading and not
/// one per tag, and any other text costs nothing more.
///
/// The text is the same at every call, from where the table begins, in what
/// decides an end: quotes, braces, `<`, `>`, `?`, `%`, `@`, `=` and blanks.
#[derive(Default)]
pub(crate) struct TagEnds {
    ends: Option<Ends>,
}

impl TagEnds {
    pub(crate) fn at(&mut self, t: &[u16], from: usize) -> Option<usize> {
        if let Some(ends) = self.ends.as_ref().filter(|e| from >= e.from) {
            return ends.tag(from);
        }
        // A tag whose end is far away, as one after a brace that closes at
        // the end of the text, says that the next can be as far.
        const FAR: usize = 4096;
        match forward(t, from) {
            Forward::Found(end) if end.is_none_or(|e| e - from <= FAR) => end,
            _ => {
                let ends = Ends::new(t, from);
                let end = ends.tag(from);
                self.ends = Some(ends);
                end
            }
        }
    }
}

/// Whether the brace at `i` in a tag begins an expression, as `{...props}`
/// or `onClick={…}`, and not a brace in a value or a name. `{{`, `{%` and
/// `${` are a template's wherever they stand, also right after a value, as
/// in `value="gt"{{if eq .Op ">"}} selected{{end}}`: a quote in them opens
/// no value of the tag.
fn opens_expression(t: &[u16], i: usize) -> bool {
    t[i] == b'{' as u16
        && i > 0
        && (is_space(t[i - 1])
            || t[i - 1] == EQUALS
            || t[i - 1] == b'$' as u16
            || matches!(t.get(i + 1), Some(&c) if c == b'{' as u16 || c == b'%' as u16))
}

/// [`tag_end`] and [`braces_close`] for every place in a text from `from`,
/// worked out once from the end of the text backwards.
///
/// Each of the two reads forward from one place, and a tag that never ends,
/// or a brace that never closes, is read to the end of the text. A loop over
/// every tag of a text with many of them, or a tag with many such braces,
/// then read the rest of the text once for each: several hundred kB of `{`
/// that never close took over twelve seconds. Read from the end, the answer
/// at a place is the answer at a place after it, so each is one step.
pub(crate) struct Ends {
    from: usize,
    /// The index of the `>` that ends a tag read from each place.
    tag: Vec<u32>,
    /// Just after the `}` that closes the level of braces open at each
    /// place, as [`braces_close`] reads it from the brace before.
    level: Vec<u32>,
}

const NOWHERE: u32 = u32::MAX;

impl Ends {
    pub(crate) fn new(t: &[u16], from: usize) -> Ends {
        let n = t.len();
        let from = from.min(n);
        let size = n - from + 1;
        let (mut tag, mut level) = (vec![NOWHERE; size], vec![NOWHERE; size]);
        // The nearest of each quote after the place, and the nearest `?>`
        // and `%>` that begins two or more after it.
        let mut quotes = [NOWHERE; 3];
        let mut closes = [NOWHERE; 2];
        let at = |table: &[u32], k: u32| -> u32 {
            if k == NOWHERE {
                NOWHERE
            } else {
                table[k as usize - from]
            }
        };
        for p in (from..n).rev() {
            for (q, &mark) in [DOUBLE_QUOTE, SINGLE_QUOTE, BACKTICK].iter().enumerate() {
                if t.get(p + 1) == Some(&mark) {
                    quotes[q] = (p + 1) as u32;
                }
            }
            for (k, mark) in [b'?' as u16, b'%' as u16].into_iter().enumerate() {
                if t.get(p + 2) == Some(&mark) && t.get(p + 3) == Some(&GT) {
                    closes[k] = (p + 2) as u32;
                }
            }
            let quote = |c: u16| match c {
                DOUBLE_QUOTE => Some(quotes[0]),
                SINGLE_QUOTE => Some(quotes[1]),
                BACKTICK => Some(quotes[2]),
                _ => None,
            };
            let after = |k: u32| if k == NOWHERE { NOWHERE } else { k + 1 };
            let c = t[p];
            level[p - from] = if c == b'}' as u16 {
                (p + 1) as u32
            } else if let Some(k) = quote(c) {
                at(&level, after(k))
            } else if c == b'{' as u16 {
                at(&level, at(&level, (p + 1) as u32))
            } else {
                level[p + 1 - from]
            };
            let next = tag[p + 1 - from];
            tag[p - from] = if let (DOUBLE_QUOTE | SINGLE_QUOTE, Some(k), true) =
                (c, quote(c), opens_value(t, p))
            {
                at(&tag, after(k))
            } else if c == LT
                && matches!(t.get(p + 1), Some(&m) if m == b'?' as u16 || m == b'%' as u16)
            {
                let k = closes[usize::from(t[p + 1] == b'%' as u16)];
                if k == NOWHERE {
                    NOWHERE
                } else {
                    at(&tag, k + 2)
                }
            } else if opens_expression(t, p) {
                match level[p + 1 - from] {
                    NOWHERE => next,
                    end => at(&tag, end),
                }
            } else if c == b'@' as u16 && p > 0 && is_space(t[p - 1]) {
                expression_end(t, p).map_or(next, |end| at(&tag, end as u32))
            } else if c == GT {
                p as u32
            } else {
                next
            };
        }
        Ends { from, tag, level }
    }

    /// [`tag_end`] from `from`, which is at or after where the table begins.
    pub(crate) fn tag(&self, from: usize) -> Option<usize> {
        let k = self.tag[from - self.from];
        (k != NOWHERE).then_some(k as usize)
    }

    /// [`braces_close`] for the brace at `at`.
    fn braces_close(&self, at: usize) -> Option<usize> {
        let k = self.level[at + 1 - self.from];
        (k != NOWHERE).then_some(k as usize)
    }
}

#[derive(Clone, Debug)]
pub struct ReadAttribute {
    pub name: Utf16,
    pub value: Option<Utf16>,
    pub start: usize,
    /// Where the name ends.
    pub end: usize,
    /// Where the whole attribute ends, with value and quotes.
    pub value_end: usize,
    /// Where the whitespace before the attribute starts.
    pub space_start: usize,
    /// Where the value itself is, without quotes.
    pub value_start: usize,
}

impl ReadAttribute {
    pub fn non_empty_value(&self) -> Option<&Utf16> {
        self.value.as_ref().filter(|v| !v.is_empty())
    }
}

/// The attributes in a tag, read from the text between the name and `>`.
pub fn read_attributes(body: &[u16], offset: usize) -> Vec<ReadAttribute> {
    let mut out = Vec::new();
    // Made at the first brace that never closes, which reads the rest.
    let mut ends: Option<Ends> = None;
    let mut i = 0;
    let skip_space = |i: &mut usize| {
        while *i < body.len() && is_space(body[*i]) {
            *i += 1;
        }
    };
    while i < body.len() {
        let space_start = i;
        skip_space(&mut i);
        let name_start = i;
        // An attribute in braces, such as `{ ...props }` or `{ id }`, is one
        // attribute to its closing brace, blanks and all. A brace that does
        // not close in the tag, as while it is being typed, is read as a
        // plain name, so it does not swallow the attributes after it.
        if body.get(i) == Some(&(b'{' as u16)) {
            let close = match &ends {
                Some(ends) => ends.braces_close(i),
                None => braces_close(body, i),
            };
            match close {
                Some(end) => i = end,
                None => {
                    ends.get_or_insert_with(|| Ends::new(body, i));
                }
            }
        }
        // `@Html.Raw("…")`, `@(…)` and Blade's `@disabled(…)` the same way.
        if let Some(end) = expression_end(body, i) {
            i = end;
        }
        // A quote is part of the name, as HTML reads it. A `<` ends it here,
        // where HTML goes on: `<div <lt-field>` is a tag in a tag for
        // `tag-in-tag`, and JSX's `render={() => <b />}` a tag in a value.
        while i < body.len() && !is_space(body[i]) && !matches!(body[i], EQUALS | LT | GT | SLASH) {
            i += 1;
        }
        if i == name_start {
            i += 1;
            continue;
        }
        let name = &body[name_start..i];
        let mut value: Option<Utf16> = None;
        let mut value_start = i;
        let after_name = i;
        skip_space(&mut i);
        if i < body.len() && body[i] == EQUALS {
            i += 1;
            skip_space(&mut i);
            let open = body.get(i).copied();
            if let Some(quote @ (DOUBLE_QUOTE | SINGLE_QUOTE)) = open {
                let close = find_unit(body, i + 1, quote);
                value_start = i + 1;
                let to = close.unwrap_or(body.len());
                value = Some(body[value_start.min(to)..to].to_vec());
                i = close.map_or(body.len(), |l| l + 1);
            } else if open == Some(b'{' as u16) {
                value_start = i;
                i = braces_end(body, i);
                value = Some(body[value_start..i].to_vec());
            } else {
                // Without quotes a value ends at a blank or `>`: a quote, `=`
                // and a backtick are part of it, as `href=?q=1&p=2`. A `<`
                // ends it here, as it ends a name.
                value_start = i;
                while i < body.len() && !is_space(body[i]) && !matches!(body[i], LT | GT) {
                    i += 1;
                }
                value = Some(body[value_start..i].to_vec());
            }
        } else {
            i = after_name;
        }
        let has_value = value.is_some();
        out.push(ReadAttribute {
            name: lowercase(name),
            value,
            start: offset + name_start,
            end: offset + name_start + name.len(),
            value_end: offset + if has_value { i } else { after_name },
            space_start: offset + space_start,
            value_start: offset + if has_value { value_start } else { after_name },
        });
    }
    out
}

/// The directives Blade takes with a blank before the parenthesis, as Laravel's
/// own code writes `@if ($wide)`. Only these: in Angular, what stands after
/// `@slide (click)="…"` is an attribute of its own.
const BLADE: &[&str] = &[
    "@if",
    "@elseif",
    "@unless",
    "@isset",
    "@empty",
    "@can",
    "@cannot",
    "@class",
    "@style",
    "@checked",
    "@selected",
    "@disabled",
    "@readonly",
    "@required",
    "@error",
];

/// Just after the parenthesis that closes an expression in Razor or Blade
/// where an attribute would be: `@Html.Raw("…")`, `@(wide ? … : null)`,
/// `@disabled($total > 10)`. `None` for anything else at `from`, as Vue's
/// `@click`, and for a parenthesis that does not close in the tag, as while
/// it is being typed: one that meets another tag, or is longer than any
/// expression that belongs there.
fn expression_end(t: &[u16], from: usize) -> Option<usize> {
    const LONGEST: usize = 1024;
    if t.get(from) != Some(&(b'@' as u16)) {
        return None;
    }
    let name = t[from + 1..]
        .iter()
        .take_while(|&&c| {
            is_ascii_letter(c)
                || (c < 0x80 && (c as u8).is_ascii_digit())
                || c == b'.' as u16
                || c == b'_' as u16
        })
        .count();
    let mut open = from + 1 + name;
    if BLADE.iter().any(|d| equals(&t[from..open], d)) {
        while t.get(open).is_some_and(|&c| is_space(c)) {
            open += 1;
        }
    }
    if t.get(open) != Some(&(b'(' as u16)) {
        return None;
    }
    let mut depth = 0i32;
    let mut quote: Option<u16> = None;
    let mut escaped = false;
    for (i, &c) in t.iter().enumerate().skip(open).take(LONGEST) {
        if let Some(q) = quote {
            if escaped {
                escaped = false;
            } else if c == b'\\' as u16 {
                escaped = true;
            } else if c == q {
                quote = None;
            }
        } else if c == DOUBLE_QUOTE || c == SINGLE_QUOTE {
            quote = Some(c);
        } else if c == b'(' as u16 {
            depth += 1;
        } else if c == b')' as u16 {
            depth -= 1;
            if depth == 0 {
                return Some(i + 1);
            }
        } else if c == LT
            && t.get(i + 1)
                .is_some_and(|&n| is_ascii_letter(n) || n == SLASH)
        {
            return None;
        }
    }
    None
}

fn braces_end(t: &[u16], from: usize) -> usize {
    braces_close(t, from).unwrap_or(t.len())
}

/// Just after the brace that closes the one at `from`, if one does.
fn braces_close(t: &[u16], from: usize) -> Option<usize> {
    let mut depth = 0i32;
    let mut quote: Option<u16> = None;
    for (i, &c) in t.iter().enumerate().skip(from) {
        if let Some(q) = quote {
            if c == q {
                quote = None;
            }
            continue;
        }
        if c == DOUBLE_QUOTE || c == SINGLE_QUOTE || c == BACKTICK {
            quote = Some(c);
        } else if c == b'{' as u16 {
            depth += 1;
        } else if c == b'}' as u16 {
            depth -= 1;
            if depth == 0 {
                return Some(i + 1);
            }
        }
    }
    None
}

fn list<'a>(names: impl IntoIterator<Item = &'a str>) -> String {
    names.into_iter().collect::<Vec<_>>().join(", ")
}

/// `Number(value)` in JavaScript, and empty is not a number.
fn is_number(value: &[u16]) -> bool {
    let t = trimmed(value);
    if t.is_empty() || t.iter().any(|&c| c >= 0x80) {
        return false;
    }
    let s: String = t.iter().map(|&c| c as u8 as char).collect();
    let b = s.as_bytes();
    // Hexadecimal, octal and binary, without a sign.
    if b.len() > 2 && b[0] == b'0' {
        let siffer = &s[2..];
        let valid = match b[1] {
            b'x' | b'X' => siffer.bytes().all(|c| c.is_ascii_hexdigit()),
            b'o' | b'O' => siffer.bytes().all(|c| (b'0'..=b'7').contains(&c)),
            b'b' | b'B' => siffer.bytes().all(|c| c == b'0' || c == b'1'),
            _ => return is_decimal(&s),
        };
        return valid;
    }
    is_decimal(&s)
}

/// StrDecimalLiteral: sign, `Infinity`, digits with a point and an exponent.
fn is_decimal(s: &str) -> bool {
    let s = s.strip_prefix(['+', '-']).unwrap_or(s);
    if s == "Infinity" {
        return true;
    }
    let (mantissa, exponent) = match s.find(['e', 'E']) {
        Some(i) => (&s[..i], Some(&s[i + 1..])),
        None => (s, None),
    };
    let (integer, fraction) = match mantissa.find('.') {
        Some(i) => (&mantissa[..i], &mantissa[i + 1..]),
        None => (mantissa, ""),
    };
    let digits = |x: &str| x.bytes().all(|c| c.is_ascii_digit());
    if !digits(integer) || !digits(fraction) || (integer.is_empty() && fraction.is_empty()) {
        return false;
    }
    match exponent {
        None => true,
        Some(e) => {
            let e = e.strip_prefix(['+', '-']).unwrap_or(e);
            !e.is_empty() && digits(e)
        }
    }
}

fn find_attribute<'a>(element: &'a Element, name: &[u16]) -> Option<&'a Attribute> {
    element
        .attributes
        .iter()
        .find(|(n, _)| equals(name, n))
        .map(|(_, a)| a)
}

fn check_attribute(
    tag: &str,
    element: &Element,
    a: &ReadAttribute,
    templated_tag: bool,
    conditional: bool,
    reading: Reading,
) -> Option<Finding> {
    let name = lossy(&a.name);
    let findings = |rule, severity, message: String, fix| Finding {
        start: a.start,
        end: a.end,
        severity,
        link: element.link.clone(),
        message,
        fix,
        rule,
    };
    let Some(known) = find_attribute(element, &a.name) else {
        let norm = normalized(&a.name);
        if let Some((meant, _)) = element
            .attributes
            .iter()
            .find(|(k, _)| normalized(&utf16(k)) == norm)
        {
            return Some(findings(
                "unknown-attribute",
                Severity::Warning,
                format!("<{tag}> has no attribute \"{name}\". Did you mean {meant}?"),
                Some(Fix::one(
                    format!("Change to {meant}"),
                    a.start,
                    a.end,
                    meant.clone(),
                    true,
                )),
            ));
        }
        if templated_tag || is_global(&a.name) || is_the_languages(&a.name, reading) {
            return None;
        }
        return Some(findings(
            "unknown-attribute",
            Severity::Warning,
            format!(
                "<{tag}> has no attribute \"{name}\", and the component does not read it. The attributes are {}.",
                list(element.attributes.iter().map(|(n, _)| n.as_str()))
            ),
            None,
        ));
    };
    if a.value.as_deref().is_some_and(is_templated_value) {
        if matches!(known, Attribute::Flag)
            && !conditional
            && a.value.as_deref().is_some_and(is_text_template)
        {
            return Some(findings(
                "boolean-with-value",
                Severity::Warning,
                format!(
                    "{name} is a boolean attribute, and the template writes the value as text: \"false\" and an empty value turn it on too. Write the whole attribute inside a condition in the template."
                ),
                None,
            ));
        }
        return None;
    }
    match known {
        Attribute::Flag => {
            let value = a.value.as_deref()?;
            if name == "hidden" && equals(value, "until-found") {
                return None;
            }
            // `true`, in lowercase and nothing else, is what Astro writes for
            // `optional={true}` on a custom element, and it turns the
            // attribute on, as meant. `True` is how a Python template prints a
            // boolean it writes as text, and stays a finding.
            if !flag_as_written(&a.name, value) {
                let v = lossy(value);
                return Some(findings(
                    "boolean-with-value",
                    Severity::Warning,
                    format!(
                        "{name} is a boolean attribute: it is either there or not. {name}=\"{v}\" means the same as {name}. Remove it to turn it off."
                    ),
                    Some(Fix::one(
format!("Remove {name}"),
a.space_start,
a.value_end,
String::new(),
true,
)),
                ));
            }
            None
        }
        Attribute::Values(values) => {
            let valid = a
                .value
                .as_deref()
                .is_some_and(|v| values.iter().any(|k| equals(v, k)));
            if valid {
                return None;
            }
            let v = a.value.as_deref().map(lossy).unwrap_or_default();
            Some(findings(
                "invalid-value",
                Severity::Error,
                format!(
                    "{name} cannot be \"{v}\". Valid values: {}.",
                    list(values.iter().map(String::as_str))
                ),
                None,
            ))
        }
        Attribute::Number => match a.value.as_deref() {
            Some(v) if !is_number(v) => Some(findings(
                "not-a-number",
                Severity::Error,
                format!("{name} must be a number, not \"{}\".", lossy(v)),
                None,
            )),
            _ => None,
        },
        Attribute::Text => None,
    }
}

/// `/<(input|textarea|select)(?=[\s/>])/gi`, and the first control that is
/// not `type="hidden"`.
fn find_control(content: &[u16]) -> Option<Vec<ReadAttribute>> {
    let mut ends = TagEnds::default();
    let mut i = 0;
    while i < content.len() {
        if content[i] != LT {
            i += 1;
            continue;
        }
        let hit = ["input", "textarea", "select"].into_iter().find(|name| {
            starts_at_ci(content, i + 1, name) && followed_by_end(content, i + 1 + name.len())
        });
        let Some(name) = hit else {
            i += 1;
            continue;
        };
        let from = i + 1 + name.len();
        i = from;
        let Some(to) = ends.at(content, from) else {
            continue;
        };
        let attributes = read_attributes(&content[from..to], 0);
        let type_ = attributes
            .iter()
            .find(|a| equals(&a.name, "type"))
            .and_then(|a| a.value.as_deref());
        if name == "input" && type_.is_some_and(|t| lowercase(t) == utf16("hidden")) {
            continue;
        }
        return Some(attributes);
    }
    None
}

/// `(?=[\s/>])`
pub fn followed_by_end(t: &[u16], i: usize) -> bool {
    t.get(i)
        .is_some_and(|&c| is_space(c) || c == SLASH || c == GT)
}

/// `/<name(?=[\s/>])/i`
fn has_tag(t: &[u16], name: &str) -> bool {
    (0..t.len()).any(|i| {
        t[i] == LT && starts_at_ci(t, i + 1, name) && followed_by_end(t, i + 1 + name.len())
    })
}

/// Whether something in the content is given by another file, which can give
/// the control or the dialog: a component, and in a template the names with a
/// dot or a colon, which the template language reads itself, as
/// `<form.Field />`, `<svelte:element>`, JSP's `<c:if>`, Razor's `<vc:email>`
/// and `<livewire:email />`. In Blade also `<x-input />`, and where a
/// compiler reads the tags anything else that [`is_filled_elsewhere`]. In
/// Razor also `<component type=… />`, and in any template what
/// [`crate::parts::fills_from_elsewhere`] knows, as Razor's `<partial>`.
/// Where a compiler reads the tags, an expression, as
/// `{children}`, is one too, but not Svelte's blocks, which only decide. An
/// expression in a `<label>` is its text. On the
/// page the server sent, an element is what it is.
fn has_unknown_markup(content: &[u16], reading: Reading) -> bool {
    let mut ends = TagEnds::default();
    let mut label = false;
    let mut i = 0;
    while i < content.len() {
        let c = content[i];
        if c == LT {
            let from = i + 1 + usize::from(content.get(i + 1) == Some(&SLASH));
            let mut end = from;
            while content.get(end).is_some_and(|&c| is_name_char(c)) {
                end += 1;
            }
            let name = name_of(&content[from..end], reading);
            let dotted = end > from
                && content
                    .get(end)
                    .is_some_and(|&c| c == b'.' as u16 || c == b':' as u16);
            // A custom element is filled by the compiler, and in Blade
            // `<x-input />`; in any other template it is sent as it is.
            // `<slot>`, `<component>` and `<fragment>` are the compilers'.
            let elsewhere = match reading {
                Reading::Blade => name.starts_with("x-"),
                // Razor's component tag helper, `<component type=… />`,
                // renders a component on the server (blind tester, 2026-12-17).
                Reading::Razor => name == "component",
                _ => reading.compiled() && is_filled_elsewhere(&name),
            };
            if is_component(&name) || (!reading.page() && (dotted || elsewhere)) {
                return true;
            }
            if name == "label" {
                label = from == i + 1;
            }
            let tag_end = ends.at(content, end);
            // Razor's `<partial>` and Thymeleaf's `th:replace` give another
            // file's markup, in a template; on the page it is already there.
            if !reading.page()
                && crate::parts::fills_from_elsewhere(
                    &name,
                    &read_attributes(&content[end..tag_end.unwrap_or(end).max(end)], 0),
                )
            {
                return true;
            }
            i = tag_end.map_or(end.max(i + 1), |e| e + 1);
            continue;
        }
        // Svelte's `{#if}`, `{:else}` and `{/if}`, and a comment in JSX,
        // `{/* … */}`, write nothing themselves.
        let control = content
            .get(i + 1)
            .is_some_and(|&n| n == b'#' as u16 || n == b':' as u16 || n == SLASH);
        if c == b'{' as u16 && reading.compiled() && !label && !control {
            return true;
        }
        i += 1;
    }
    false
}

/// `field-without-control`: an `<lt-field>` with nothing to wire. Whether the
/// control has a label is `without-name`'s.
fn check_field(
    tag: &str,
    name_start: usize,
    name_end: usize,
    content: &[u16],
    link: &str,
    reading: Reading,
    filled: bool,
) -> Vec<Finding> {
    let has_element = (0..content.len())
        .any(|i| content[i] == LT && content.get(i + 1).is_some_and(|&c| is_ascii_letter(c)));
    if !has_element
        || filled
        || find_control(content).is_some()
        || has_unknown_markup(content, reading)
    {
        return vec![];
    }
    vec![Finding {
        start: name_start,
        end: name_end,
        severity: Severity::Warning,
        link: link.to_string(),
        message: format!(
            "<{tag}> found no control to wire up. The label, help text and error text have no field, so the wiring cannot be made. Add an <input>, <textarea> or <select>."
        ),
        fix: None,
        rule: "field-without-control",
    }]
}

fn check_session_timeout(
    tag: &str,
    name_start: usize,
    name_end: usize,
    content: &[u16],
    link: &str,
    reading: Reading,
    filled: bool,
) -> Vec<Finding> {
    if filled || has_tag(content, "dialog") || has_unknown_markup(content, reading) {
        return vec![];
    }
    vec![Finding {
        start: name_start,
        end: name_end,
        severity: Severity::Warning,
        link: link.to_string(),
        message: format!(
            "<{tag}> found no <dialog>. The warning cannot be shown, and the session times out without warning."
        ),
        fix: None,
        rule: "timeout-without-dialog",
    }]
}

/// Whether a class should be checked against the vocabulary.
///
/// Everything that starts with `lt-` is LO-TEK's. A taken-over component has
/// another name, like `app-button`, and then only that block is checked, with
/// elements and variants: the rest of the project's `app-*` classes are not
/// LO-TEK's business.
fn checked_class(vocabulary: &Vocabulary, token: &[u16]) -> bool {
    if starts_at(token, 0, "lt-") {
        // Bootstrap's `lt-1` to `lt-6` (font size) are not ours.
        let rest = &token[3..];
        return !(!rest.is_empty()
            && rest
                .iter()
                .all(|&c| (b'0' as u16..=b'9' as u16).contains(&c)));
    }
    vocabulary
        .classes
        .iter()
        .filter(|c| !c.name.starts_with("lt-"))
        .any(|c| {
            let block = crate::takeover::block(&c.name);
            starts_at(token, 0, block)
                && (token.len() == block.encode_utf16().count()
                    || starts_at(token, block.encode_utf16().count(), "--")
                    || starts_at(token, block.encode_utf16().count(), "__"))
        })
}

/// Whether a tag that starts at `at` is one of the elements in the vocabulary
/// not named `lt-…`, like a taken-over `<app-dialog>`.
fn own_element_at(vocabulary: &Vocabulary, source: &[u16], at: usize) -> bool {
    vocabulary
        .elements
        .iter()
        .filter(|e| !e.tag.starts_with("lt-"))
        .any(|e| {
            let end = at + e.tag.encode_utf16().count();
            starts_at_ci(source, at, &e.tag) && source.get(end).is_none_or(|&c| !is_name_char(c))
        })
}

fn find_class<'a>(vocabulary: &'a Vocabulary, name: &[u16]) -> Option<&'a Class> {
    vocabulary.classes.iter().find(|k| equals(name, &k.name))
}

// Kept out of line, so `diagnose_visible` stays under what the JVM command
// line can compile to one Java method (Chicory's limit).
#[inline(never)]
fn check_classes(
    vocabulary: &Vocabulary,
    tag: &[u16],
    attributes: &[ReadAttribute],
    conditional: bool,
    reading: Reading,
    cache: &mut Cache,
) -> Vec<Finding> {
    let mut findings = Vec::new();
    let Some(class_attribute) = attributes.iter().find(|a| equals(&a.name, "class")) else {
        return findings;
    };
    let Some(value) = class_attribute.non_empty_value() else {
        return findings;
    };
    if begins_templated(value) {
        return findings;
    }
    let name: Vec<&str> = vocabulary.classes.iter().map(|k| k.name.as_str()).collect();
    let mut present: Vec<&Class> = Vec::new();
    for (from, to, token) in class_names(value) {
        let token = &token[..];
        let start = class_attribute.value_start + from;
        let end = class_attribute.value_start + to;
        if !checked_class(vocabulary, token)
            || token.iter().any(|&c| c == b'{' as u16 || c == b'}' as u16)
            || is_templated_value(token)
        {
            continue;
        }
        if let Some(info) = find_class(vocabulary, token) {
            present.push(info);
            if let Some(message) = wrong_tag(vocabulary, info, tag, attributes) {
                findings.push(Finding {
                    start,
                    end,
                    severity: Severity::Error,
                    link: info.link.clone(),
                    message,
                    fix: None,
                    rule: "class-on-wrong-tag",
                });
            }
            continue;
        }
        let meant = closest(token, &name, Some(cache));
        let t = lossy(token);
        findings.push(Finding {
            start,
            end,
            severity: Severity::Warning,
            link: meant
                .as_ref()
                .and_then(|(m, _)| find_class(vocabulary, &utf16(m)))
                .map_or(DOCS.to_string(), |class| class.link.clone()),
            message: {
                // A taken-over component is no longer LO-TEK's.
                let place = if starts_at(token, 0, "lt-") {
                    "in LO-TEK"
                } else {
                    "in the manifest for the copy"
                };
                match &meant {
                    Some((m, _)) => {
                        format!("The class \"{t}\" does not exist {place}. Did you mean {m}?")
                    }
                    None => format!("The class \"{t}\" does not exist {place}."),
                }
            },
            fix: meant.map(|(m, sure)| Fix::one(format!("Change to {m}"), start, end, m, sure)),
            rule: "unknown-class",
        });
    }
    for a in attributes {
        let Some(value) = a.non_empty_value() else {
            continue;
        };
        if is_templated_value(value) {
            let razor = always_written(reading, a, value);
            if (is_text_template(value) || razor) && !conditional {
                let flag = present.iter().find(|info| {
                    info.attributes
                        .iter()
                        .any(|(n, t)| equals(&a.name, n) && t.flag)
                });
                if let Some(info) = flag {
                    findings.push(Finding {
                        start: a.start,
                        end: a.value_end,
                        severity: Severity::Warning,
                        link: info.link.clone(),
                        message: format!(
                            "{} is a flag on {}, and {}",
                            lossy(&a.name),
                            lossy(&lowercase(&utf16(&info.title))),
                            if razor {
                                format!(
                                    "Razor always writes an attribute that begins with data- in a .cshtml file: false and null turn it on too. {}",
                                    if attributes.iter().any(|a| starts_at(&a.name, 0, "asp-")) {
                                        "Write the element in an @if, once with the attribute and once without: a tag helper takes no expression between its attributes.".to_string()
                                    } else {
                                        format!("Write the whole attribute in an expression, @(condition ? Html.Raw(\"{}\") : null).", lossy(&a.name))
                                    }
                                )
                            } else {
                                "the template writes the value as text: \"false\" and an empty value turn it on too. Write the whole attribute inside a condition in the template.".to_string()
                            }
                        ),
                        fix: None,
                        rule: "boolean-with-value",
                    });
                }
            }
            continue;
        }
        for info in &present {
            let Some((_, takes)) = info.attributes.iter().find(|(n, _)| equals(&a.name, n)) else {
                continue;
            };
            if takes.flag {
                // The style sheet only asks whether the flag is there, so
                // `="false"` turns it on. The same as for a boolean attribute
                // on an element, `true` in lowercase included: Astro writes
                // `data-optional={true}` that way.
                if !flag_as_written(&a.name, value) {
                    let name = lossy(&a.name);
                    let v = lossy(value);
                    findings.push(Finding {
                        start: a.start,
                        end: a.value_end,
                        severity: Severity::Warning,
                        link: info.link.clone(),
                        message: format!(
                            "{name} is a flag on {}: it is either there or not. {name}=\"{v}\" means the same as {name}. Remove it to turn it off.",
                            lossy(&lowercase(&utf16(&info.title)))
                        ),
                        fix: Some(Fix::one(
                            format!("Remove {name}"),
                            a.space_start,
                            a.value_end,
                            String::new(),
                            true,
                        )),
                        rule: "boolean-with-value",
                    });
                }
                break;
            }
            if takes.values.iter().any(|v| equals(value, v))
                || takes
                    .default_value
                    .as_deref()
                    .is_some_and(|d| equals(value, d))
            {
                continue;
            }
            let mut candidates: Vec<&str> = takes.values.iter().map(String::as_str).collect();
            candidates.extend(takes.default_value.as_deref());
            let meant = closest(value, &candidates, None);
            let shown = collapse_spaces(value);
            let name = lossy(&a.name);
            let end = match takes.default_value.as_deref() {
                Some(d) => format!(", and {d} without the attribute."),
                None => ".".into(),
            };
            findings.push(Finding {
                start: a.start,
                end: a.value_end,
                severity: Severity::Warning,
                link: info.link.clone(),
                message: format!(
                    "{name} cannot be \"{shown}\" on {}. Valid values: {}{end}",
                    lossy(&lowercase(&utf16(&info.title))),
                    list(takes.values.iter().map(String::as_str))
                ),
                fix: meant.map(|(m, sure)| {
                    Fix::one(
                        format!("Change to {m}"),
                        a.value_start,
                        a.value_start + value.len(),
                        m,
                        sure,
                    )
                }),
                rule: "invalid-class-value",
            });
            break;
        }
    }
    // A class of the app's own beside LO-TEK's can be what reads an attribute.
    if !has_own_class(attributes) {
        findings.extend(
            attributes
                .iter()
                .filter_map(|a| check_unread(vocabulary, &present, a)),
        );
    }
    findings.extend(check_disabled_link(&present, attributes));
    findings
}

/// Whether the attributes give a class the core does not read, or may: JSX's
/// `className`, `:class` in Vue, `x-bind:class` in Alpine, `class:name` in
/// Svelte, `class:list` in Astro, `data-class` in Datastar, and a spread.
pub(crate) fn class_from_elsewhere(attributes: &[ReadAttribute]) -> bool {
    attributes.iter().any(|a| {
        is_spread(a)
            || may_write(a, "class")
            || (!equals(&a.name, "class") && contains_str(&a.name, "class"))
    })
}

/// Whether the element has a class that is not LO-TEK's, or may have one.
pub(crate) fn has_own_class(attributes: &[ReadAttribute]) -> bool {
    class_from_elsewhere(attributes)
        || attributes
            .iter()
            .find(|a| equals(&a.name, "class"))
            .and_then(|a| a.value.as_deref())
            .is_some_and(|v| {
                is_templated_value(v)
                    || class_names(v)
                        .iter()
                        .any(|(_, _, t)| !starts_at(t, 0, "lt-"))
            })
}

/// `removed-attribute` and `unread-attribute`: an attribute that does nothing
/// on any of the classes, since it has been removed from one, or is only
/// another class's, as `data-size="small"` on `lt-badge`.
///
/// A `data-*` attribute is the app's own to use, so only a value LO-TEK gives
/// the attribute on some class counts: `data-state="open"` on `lt-button` is
/// from something else. The classes that take no attribute are left out, since
/// the components write some on them, as `data-color` on `lt-toast__message`.
fn check_unread(vocabulary: &Vocabulary, present: &[&Class], a: &ReadAttribute) -> Option<Finding> {
    let value = a.value.as_deref()?;
    if is_templated_value(value) {
        return None;
    }
    let takes = |info: &Class| info.attributes.iter().any(|(n, _)| equals(&a.name, n));
    let info = present.iter().find(|info| !info.attributes.is_empty())?;
    if present.iter().any(|info| takes(info)) {
        return None;
    }
    let name = lossy(&a.name);
    let removed = present
        .iter()
        .find_map(|info| Some((info, info.removed.iter().find(|(n, _)| *n == name)?)));
    let (info, message, rule) = if let Some((info, (_, note))) = removed {
        (
            info,
            format!(
                "{name} has been removed from {}. {}",
                lossy(&lowercase(&utf16(&info.title))),
                note.replace('`', "")
            ),
            "removed-attribute",
        )
    } else {
        let anothers = vocabulary.classes.iter().any(|c| {
            c.attributes
                .iter()
                .any(|(n, t)| *n == name && t.values.iter().any(|v| equals(value, v)))
        });
        if !anothers {
            return None;
        }
        (
            info,
            format!(
                "{name} does nothing on {}. It takes {}.",
                lossy(&lowercase(&utf16(&info.title))),
                list(info.attributes.iter().map(|(n, _)| n.as_str()))
            ),
            "unread-attribute",
        )
    };
    Some(Finding {
        start: a.start,
        end: a.value_end,
        severity: Severity::Warning,
        link: info.link.clone(),
        message,
        fix: Some(Fix::one(
            format!("Remove {name}"),
            a.space_start,
            a.value_end,
            String::new(),
            true,
        )),
        rule,
    })
}

/// A value no rule is written for, on an attribute any element can have. A
/// warning and not an error: another library can have an attribute of the
/// same name.
fn check_global(vocabulary: &Vocabulary, attributes: &[ReadAttribute]) -> Vec<Finding> {
    attributes
        .iter()
        .filter_map(|a| {
            let known = vocabulary
                .attributes
                .iter()
                .find(|k| equals(&a.name, &k.name))?;
            let value = a.non_empty_value()?;
            if is_templated_value(value) || known.values.iter().any(|v| equals(value, v)) {
                return None;
            }
            let candidates: Vec<&str> = known.values.iter().map(String::as_str).collect();
            Some(Finding {
                start: a.start,
                end: a.value_end,
                severity: Severity::Warning,
                link: known.link.clone(),
                message: format!(
                    "{} cannot be \"{}\". Valid values: {}.",
                    known.name,
                    collapse_spaces(value),
                    list(candidates.iter().copied())
                ),
                fix: closest(value, &candidates, None).map(|(meant, sure)| {
                    Fix::one(
                        format!("Change to {meant}"),
                        a.value_start,
                        a.value_start + value.len(),
                        meant,
                        sure,
                    )
                }),
                rule: "invalid-value",
            })
        })
        .collect()
}

/// `class-on-wrong-tag`: what is wrong when the class is on a tag its
/// `tags` do not allow, or on one that lacks an attribute it requires. A
/// class without `tags`, from a manifest before the field, is not checked.
// Kept out of line, so `diagnose_visible` stays under what the JVM command
// line can compile to one Java method (Chicory's limit).
#[inline(never)]
fn wrong_tag(
    vocabulary: &Vocabulary,
    info: &Class,
    tag: &[u16],
    attributes: &[ReadAttribute],
) -> Option<String> {
    // A component renders a tag of its own, which is not in the source.
    if info.tags.is_empty() || is_component_name(tag) {
        return None;
    }
    let tag = lowercase(tag);
    // A custom element that is not LO-TEK's can be one of its components
    // registered under another name, as defineLtToast("my-toast") does, or
    // a component in Blade or Vue. What it is, the core cannot tell.
    let own = starts_at(&tag, 0, "lt-") || vocabulary.elements.iter().any(|e| equals(&tag, &e.tag));
    if tag.contains(&(b'-' as u16)) && !own {
        return None;
    }
    // `<component :is="…">` in Vue becomes whatever tag `is` names.
    if equals(&tag, "component") && attribute(attributes, "is").is_some() {
        return None;
    }
    let mut same: Vec<&Tag> = info.tags.iter().filter(|t| equals(&tag, &t.tag)).collect();
    if same.is_empty() {
        same.extend(info.tags.iter().find(|t| t.tag == "*"));
    }
    // How a tag is written in a message: `<input type="checkbox">`, `<a href>`.
    let written = |t: &Tag, class: bool| {
        let mut out = format!("<{}", t.tag);
        if class {
            out.push_str(&format!(" class=\"{}\"", info.name));
        }
        for (name, values) in &t.attributes {
            out.push_str(&format!(" {name}=\"{}\"", values[0]));
        }
        // In the markup to write, a required attribute gets a value to fill
        // in, so the suggestion passes the rule.
        for name in &t.requires {
            out.push_str(&if class {
                format!(" {name}=\"…\"")
            } else {
                format!(" {name}")
            });
        }
        out.push('>');
        out
    };
    let alternatives = || {
        let all: Vec<String> = info.tags.iter().map(|t| written(t, false)).collect();
        match all.split_last() {
            Some((last, [])) => last.clone(),
            Some((last, rest)) => format!("{} or {last}", rest.join(", ")),
            None => String::new(),
        }
    };
    let write = format!("Write {}.", written(&info.tags[0], true));
    let shown = lossy(&tag);
    if same.is_empty() {
        return Some(format!(
            "{} is on <{shown}>, and belongs on {}. {write}",
            info.name,
            alternatives()
        ));
    }
    // A value bound by a framework, or written by the template, is not known
    // here, and only the tag is judged.
    fn unlike<'a>(t: &'a Tag, attributes: &[ReadAttribute]) -> Option<&'a str> {
        t.attributes.iter().find_map(|(name, values)| {
            // Razor's `asp-for` writes the type from the model when none is
            // written, `type="checkbox"` for a `bool`.
            let from_model = name == "type"
                && attribute(attributes, "type").is_none()
                && attributes.iter().any(|a| equals(&a.name, "asp-for"));
            let has = from_model
                || attribute(attributes, name).is_some_and(|a| match a.value.as_deref() {
                    _ if !equals(&a.name, name) => true,
                    Some(v) if is_templated_value(v) => true,
                    Some(v) => values.iter().any(|w| equals(&lowercase(v), w)),
                    None => false,
                });
            (!has).then_some(name.as_str())
        })
    }
    fn missing<'a>(t: &'a Tag, attributes: &[ReadAttribute]) -> Option<&'a String> {
        t.requires
            .iter()
            .find(|name| attribute(attributes, name).is_none())
    }
    // A spread can give any attribute, so only the tag is judged.
    if spread(attributes)
        || same
            .iter()
            .any(|t| unlike(t, attributes).is_none() && missing(t, attributes).is_none())
    {
        return None;
    }
    // Of the variants of this tag, the one the markup comes closest to, as
    // the disabled link with role="link" is closer to <a role="link"
    // tabindex="0" aria-disabled="true"> than to <a href>. On a tie, the first.
    let met = |t: &Tag| {
        t.attributes
            .iter()
            .filter(|(name, _)| attribute(attributes, name).is_some())
            .count()
            + t.requires
                .iter()
                .filter(|name| attribute(attributes, name).is_some())
                .count()
    };
    let closest = same
        .iter()
        .copied()
        .rev()
        .max_by_key(|t| met(t))
        .unwrap_or(same[0]);
    if let Some(name) = unlike(closest, attributes) {
        let actual = attributes
            .iter()
            .find(|a| equals(&a.name, name))
            .and_then(|a| a.value.as_deref())
            .map(|v| format!(" {name}=\"{}\"", lossy(v)))
            .unwrap_or_default();
        return Some(format!(
            "{} is on <{shown}{actual}>, and belongs on {}. {write}",
            info.name,
            alternatives()
        ));
    }
    let name = missing(closest, attributes)?;
    Some(format!(
        "{} is on <{shown}> without {name}. Give it {name}.",
        info.name
    ))
}

/// A disabled link that still has `href`.
///
/// `aria-disabled` tells the screen reader, and the style turns off the mouse
/// with `pointer-events: none`, but Enter still follows `href`. The link must
/// be written without it, with `role="link"` and `tabindex="0"` so it is
/// still a link in the tab order. That is what `lt.link({ disabled: true })`
/// gives.
fn check_disabled_link(present: &[&Class], attributes: &[ReadAttribute]) -> Option<Finding> {
    let info = present
        .iter()
        .find(|info| info.name == "lt-link" || info.name == "lt-button")?;
    attributes.iter().find(|a| {
        equals(&a.name, "aria-disabled")
            && a.value.as_deref().is_some_and(|v| {
                let v: Utf16 = v.iter().copied().filter(|&c| !is_space(c)).collect();
                equals(&lowercase(&v), "true")
            })
    })?;
    let href = attributes.iter().find(|a| equals(&a.name, "href"))?;
    Some(Finding {
        start: href.start,
        end: href.value_end,
        severity: Severity::Warning,
        link: info.link.clone(),
        message: format!(
            "{} is disabled with aria-disabled but has href, and Enter still follows it. Remove href, and write role=\"link\" and tabindex=\"0\" so it is still a link in the tab order.",
            info.name
        ),
        fix: None,
        rule: "disabled-with-href",
    })
}

/// `value.replace(/\s+/g, " ")`
fn collapse_spaces(t: &[u16]) -> String {
    let mut out = Vec::with_capacity(t.len());
    let mut i = 0;
    while i < t.len() {
        if is_space(t[i]) {
            while i < t.len() && is_space(t[i]) {
                i += 1;
            }
            out.push(b' ' as u16);
        } else {
            out.push(t[i]);
            i += 1;
        }
    }
    lossy(&out)
}

/// Whether a boolean attribute's value is one `boolean-with-value` leaves
/// alone: none, its own name, or `true` in lowercase, which Astro writes for
/// `={true}` on a custom element.
pub(crate) fn flag_as_written(name: &[u16], value: &[u16]) -> bool {
    value.is_empty() || lowercase(value) == name || equals(value, "true")
}

/// Whether the attribute is a spread, which can give any attribute:
/// `{...props}` in JSX and Svelte, `v-bind` in Vue, `x-bind` in Alpine,
/// `@attributes` in Razor, `data-attr` with an object in Datastar, and
/// template syntax where an attribute would be that can write any, as
/// `${attributes}`, `{{ .Attributes }}` and `@Html.Raw(…)` ([`writes`]).
/// Not `th:attr`, which names what it writes, nor `{{if .R}} required{{end}}`,
/// nor `{value}`, Svelte's shorthand for one attribute, nor a JSX comment.
pub(crate) fn is_spread(a: &ReadAttribute) -> bool {
    is_spread_name(&a.name) || writes(&a.name, a.value.as_deref()) == Some(Writes::Any)
}

/// Whether an attribute is a spread by its name alone, whatever its value.
pub(crate) fn is_spread_name(name: &[u16]) -> bool {
    braced(name).is_some_and(|inner| inner.starts_with("..."))
        || ["v-bind", "x-bind", "@attributes", "data-attr"]
            .iter()
            .any(|n| equals(name, n))
}

/// What an attribute can write in place of itself.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum Writes {
    /// These attributes, or none of them.
    Names(Vec<String>),
    /// Any attribute.
    Any,
}

/// What an attribute written as template syntax can write, or Thymeleaf's
/// `th:attr`, `th:attrappend` and `th:attrprepend`, which name what they
/// write in their value: `None` for an ordinary attribute.
///
/// In a start tag, after a blank, template syntax writes attributes, and
/// only those: `{{if .Required}} required{{end}}` writes `required`, Jinja's
/// `{{ 'hidden' if not error }}` writes `hidden`, Razor's
/// `@(Model.Required ? "required" : "")` writes `required`. A condition
/// writes nothing itself, and an expression writes the words in its quotes,
/// or anything when it has none, as `{{ .Attrs }}`. Read as a spread, any
/// of them silenced the rules about the element, as an id beside a `for`
/// that names another (blind tester, 2026-12-18).
pub(crate) fn writes(name: &[u16], value: Option<&[u16]>) -> Option<Writes> {
    let text = lossy(name).to_ascii_lowercase();
    if matches!(
        text.as_str(),
        "th:attr"
            | "data-th-attr"
            | "th:attrappend"
            | "th:attrprepend"
            | "data-th-attrappend"
            | "data-th-attrprepend"
    ) {
        return Some(match value {
            Some(v) => thymeleaf_names(&lossy(v)),
            None => Writes::Any,
        });
    }
    if link_helper(&text) {
        return Some(Writes::Names(vec!["href".into()]));
    }
    // Razor's `@Html.Raw(…)` writes anything; `@click` in Vue and Alpine,
    // and Blazor's `@onclick`, are not template syntax that writes.
    if text.starts_with("@html.") {
        return Some(Writes::Any);
    }
    if !is_templated(name) {
        return None;
    }
    let mut names: Vec<String> = Vec::new();
    let mut literal = String::new();
    let chars: Vec<char> = text.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let rest: String = chars[i..].iter().collect();
        let (open, close, kind): (usize, &str, Reads) = if rest.starts_with("{{") {
            (2, "}}", in_braces)
        } else if rest.starts_with("{%") {
            (2, "%}", in_statement)
        } else if rest.starts_with("<%") {
            (2, "%>", in_scriptlet)
        } else if rest.starts_with("<?") {
            (2, "?>", in_php)
        } else if rest.starts_with("${") {
            (2, "}", |_| (true, false))
        } else if rest.starts_with("@(") {
            (2, ")", |_| (true, false))
        } else {
            literal.push(chars[i]);
            i += 1;
            continue;
        };
        let inner_start = i + open;
        let inner: String = chars[inner_start..].iter().collect();
        let Some(end) = inner.find(close) else {
            return Some(Writes::Any);
        };
        let inner = &inner[..end];
        if kind(inner).0 {
            match quoted_names(inner) {
                Some(found) => names.extend(found),
                None => return Some(Writes::Any),
            }
        }
        literal.push(' ');
        i = inner_start + inner.chars().count() + close.chars().count();
    }
    names.extend(
        literal
            .split_whitespace()
            .map(|w| w.split('=').next().unwrap_or(w).to_string())
            .filter(|w| !w.is_empty()),
    );
    Some(Writes::Names(names))
}

/// The attributes the quoted words in an expression name, as `'hidden'` or
/// `"required"`: `None` when it has no quotes, and can write anything.
fn quoted_names(expression: &str) -> Option<Vec<String>> {
    let mut names = Vec::new();
    let mut quoted = false;
    let mut chars = expression.chars();
    while let Some(c) = chars.next() {
        if c == '"' || c == '\'' {
            quoted = true;
            let word: String = chars.by_ref().take_while(|&d| d != c).collect();
            names.extend(
                word.split_whitespace()
                    .map(|w| w.split('=').next().unwrap_or(w).to_string())
                    .filter(|w| !w.is_empty()),
            );
        }
    }
    quoted.then_some(names)
}

/// The attributes a value of Thymeleaf's `th:attr` names:
/// `data-required=${required} ? 'symbol'` names `data-required`. A part
/// without `=` can be anything.
fn thymeleaf_names(value: &str) -> Writes {
    let mut names = Vec::new();
    let mut depth = 0i32;
    let mut quote: Option<char> = None;
    let mut part = String::new();
    let mut parts = Vec::new();
    for c in value.chars() {
        match quote {
            Some(q) if c == q => quote = None,
            Some(_) => {}
            None if c == '\'' || c == '"' => quote = Some(c),
            None if c == '{' || c == '(' || c == '[' => depth += 1,
            None if c == '}' || c == ')' || c == ']' => depth -= 1,
            None if c == ',' && depth == 0 => {
                parts.push(std::mem::take(&mut part));
                continue;
            }
            None => {}
        }
        part.push(c);
    }
    parts.push(part);
    for p in parts {
        match p.split_once('=') {
            Some((name, _)) if !name.trim().is_empty() => {
                names.push(name.trim().to_ascii_lowercase())
            }
            _ => return Writes::Any,
        }
    }
    Writes::Names(names)
}

/// Whether the attribute, written as template syntax or as `th:attr`, can
/// write `name`.
pub(crate) fn may_write(a: &ReadAttribute, name: &str) -> bool {
    match writes(&a.name, a.value.as_deref()) {
        Some(Writes::Any) => true,
        Some(Writes::Names(names)) => names.iter().any(|n| n == name),
        None => false,
    }
}

/// What an attribute in braces holds, without the braces and the blanks:
/// `{...props}` and `{ ...props }`, `{id}` and `{ id }` alike.
fn braced(name: &[u16]) -> Option<String> {
    let name = lossy(name);
    let inner = name.strip_prefix('{')?.strip_suffix('}')?;
    Some(inner.trim().to_string())
}

/// The attribute Svelte's shorthand `{value}` writes: `value={value}`. Only
/// a name: `{required-marker}` is no shorthand.
pub(crate) fn shorthand(a: &ReadAttribute) -> Option<String> {
    let inner = braced(&a.name)?;
    let mut chars = inner.chars();
    let starts = chars
        .next()
        .is_some_and(|c| c.is_ascii_alphabetic() || c == '_' || c == '$');
    (starts && chars.all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '$'))
        .then(|| inner.to_ascii_lowercase())
}

/// Whether the attributes have a spread.
pub(crate) fn spread(attributes: &[ReadAttribute]) -> bool {
    attributes.iter().any(is_spread)
}

/// An attribute by name, also when bound by a framework, or written by
/// template syntax or a tag helper. `:aria-label`,
/// `x-bind:aria-label`, `data-attr:aria-label`, `[attr.aria-label]` and
/// `th:title` become the same attribute on the page, and case is ignored.
pub(crate) fn attribute<'a>(
    attributes: &'a [ReadAttribute],
    name: &str,
) -> Option<&'a ReadAttribute> {
    attributes.iter().find(|a| {
        equals(&lowercase(&a.name), name)
            || binds(a, name)
            || writes(&a.name, a.value.as_deref()).is_some_and(
                |w| matches!(w, Writes::Names(names) if names.iter().any(|n| n == name)),
            )
            || (name == "href" && writes_href(a))
    })
}

/// Whether the attribute is one of the anchor tag helper's in Razor, which
/// write `href` from a route: `asp-action`, `asp-controller`, `asp-page`,
/// `asp-area`, `asp-route` and `asp-route-*`, `asp-page-handler`,
/// `asp-fragment`, `asp-host` and `asp-protocol`. `<a class="lt-link"
/// asp-action="Index">` was reported as a link without `href` (blind tester,
/// 2026-12-18).
fn writes_href(a: &ReadAttribute) -> bool {
    let name = lossy(&a.name);
    matches!(
        name.as_str(),
        "asp-action"
            | "asp-controller"
            | "asp-page"
            | "asp-area"
            | "asp-route"
            | "asp-page-handler"
            | "asp-fragment"
            | "asp-host"
            | "asp-protocol"
    ) || name.starts_with("asp-route-")
}

/// Whether the attribute binds `name`, which then has the value a framework
/// gives it on the page: `:name`, `v-bind:name`, `x-bind:name`,
/// `data-attr:name`, `[name]`, `[attr.name]`, `th:name`, Svelte's `{name}`,
/// and the forms with a hyphen, Thymeleaf's `data-th-name` and the
/// `data-attr-name` of Datastar before 1.0. Case is ignored.
pub(crate) fn binds(a: &ReadAttribute, name: &str) -> bool {
    let full = lossy(&lowercase(&a.name));
    let n = full.strip_suffix(']').unwrap_or(&full);
    n.strip_suffix(name)
        .is_some_and(|p| p.ends_with([':', '.', '[']) || p == "data-th-" || p == "data-attr-")
        || shorthand(a).as_deref() == Some(name)
}

/// `/<([a-z][a-z0-9-]*)(?=[\s/>])/gi` at `i`: where the name ends.
pub fn tag_name_end(t: &[u16], i: usize) -> Option<usize> {
    if t.get(i) != Some(&LT) || !t.get(i + 1).is_some_and(|&c| is_ascii_letter(c)) {
        return None;
    }
    let mut j = i + 2;
    while j < t.len() && is_name_char(t[j]) {
        j += 1;
    }
    followed_by_end(t, j).then_some(j)
}

/// The body of a tag, without one trailing `/`.
fn tag_body(t: &[u16], from: usize, to: usize) -> &[u16] {
    let b = &t[from..to];
    b.strip_suffix(&[SLASH]).unwrap_or(b)
}

/// `/\bclass\s*=/i`
fn has_class_attribute(b: &[u16]) -> bool {
    (0..b.len()).any(|i| {
        starts_at_ci(b, i, "class") && (i == 0 || !is_word(b[i - 1])) && {
            let mut j = i + 5;
            while j < b.len() && is_space(b[j]) {
                j += 1;
            }
            b.get(j) == Some(&EQUALS)
        }
    })
}

/// `field-without-control` and `timeout-without-dialog`, on the text of each
/// host that is its own: up to the closing tag that closes it, matched by
/// nesting, and without what is in a host of the same kind inside it, as
/// the component takes its parts. A field whose only control is in a field
/// inside it has none, as the component warns. A session timeout is read
/// only when its closing tag is written. Both are silent while the host
/// holds a place where a script puts the part later, as the components are.
// Kept out of line, as `check_needed_parts` is: inlined, it grew
// `diagnose_visible` past what the JVM command line can compile to one Java
// method (Chicory's limit).
#[inline(never)]
fn check_own_text(
    source: &[u16],
    vocabulary: &Vocabulary,
    nodes: &[crate::references::Node],
    to_come: &crate::parts::ToCome,
    reading: Reading,
) -> Vec<Finding> {
    let mut findings = Vec::new();
    for (h, node) in nodes.iter().enumerate() {
        let tag = node.name.as_str();
        let timeout = tag == "lt-session-timeout";
        if tag != "lt-field" && !timeout {
            continue;
        }
        if (timeout && node.after == node.close) || to_come.in_host(nodes, h) {
            continue;
        }
        let Some(element) = vocabulary.elements.iter().find(|e| e.tag == tag) else {
            continue;
        };
        let is_host = |n: &crate::references::Node| n.name == tag;
        // An empty host has no nodes of its own, and its text is all there is.
        let (own, text) =
            crate::parts::host_content(source, nodes, h, &is_host).unwrap_or_else(|| {
                (
                    Vec::new(),
                    vec![(node.end + 1, node.close.max(node.end + 1))],
                )
            });
        // What the template puts in where the part can stand, and not in a
        // help text or a paragraph, can be it.
        let parsed: Vec<_> = element
            .parts
            .iter()
            .map(|p| crate::parts::parse(&p.selector))
            .collect();
        let template = crate::parts::templated_host(
            source,
            nodes,
            &own,
            &text,
            &crate::parts::is_any_part(nodes, h, &parsed),
            reading.page(),
        );
        let filled = template.can_give_a_part();
        // What another file or `th:text` takes the place of is not on the
        // page: a control written there is not the field's.
        let mut content: Utf16 = Vec::new();
        for &(a, b) in &text {
            let at = content.len();
            content.extend_from_slice(&source[a..b]);
            for &(p, q) in &template.placeholders {
                let from = nodes[p].name_start.saturating_sub(1).max(a);
                let to = (p..=q).map(|m| nodes[m].after).max().unwrap_or(from).min(b);
                if from < to {
                    blank(&mut content[at + from - a..at + to - a]);
                }
            }
        }
        let check = if timeout {
            check_session_timeout
        } else {
            check_field
        };
        findings.extend(check(
            tag,
            node.name_start,
            node.name_end,
            &content,
            &element.link,
            reading,
            filled,
        ));
    }
    findings
}

/// Whether something in the node can give it one of `names`, which the
/// source does not show: a spread, a binding (`:class`, `[attr.role]`,
/// `data-attr:popover`, `th:class`, and Thymeleaf's `th:classappend` for a
/// class), template syntax in place of an attribute, or in the value of one
/// of them. Then only the page says whether the node is the part. Template
/// syntax in another value, as `th:text="${hint}"`, gives none of them, and
/// once silenced the rule for the whole host (blind tester, 2026-12-17).
pub(crate) fn may_be_given(node: &crate::references::Node, names: &[&str]) -> bool {
    spread(&node.attributes)
        || node.attributes.iter().any(|a| {
            names.iter().any(|&name| may_write_on(node, a, name))
                || names.iter().any(|&name| {
                    binds(a, name)
                        || (equals(&a.name, name)
                            && a.value.as_deref().is_some_and(is_templated_value))
                        || (name == "class"
                            && (equals(&a.name, "th:classappend")
                                || equals(&a.name, "data-th-classappend")))
                })
        })
}

/// A number of seconds as `<lt-session-timeout>` reads it, when the
/// attribute is written as one: `None` when it is something else, which the
/// component replaces with its default and `not-a-number` reports.
fn seconds(value: &[u16]) -> Option<f64> {
    let text = lossy(value);
    let n: f64 = text.trim().parse().ok()?;
    (n.is_finite() && n >= 0.0).then_some(n)
}

/// Whether the attribute is Angular's router or an ASP.NET anchor tag
/// helper, which write the `href` of a link, `<a>` or `<area>`, and nothing
/// on another element: on a `<button>` or a `<form>` the tag helpers are
/// the form's and write `formaction` or `action`.
/// Documented: "Represents an `href` attribute value applied to a host
/// element, when a host element is an `<a>`/`<area>` tag or a compatible
/// custom element. For other tags, the value is `null`."
/// (packages/router/src/directives/router_link.ts in angular/angular), and
/// "The rendered anchor element's `href` attribute value is determined by
/// the values of the `asp-` attributes."
/// (learn.microsoft.com/aspnet/core/mvc/views/tag-helpers/built-in/anchor-tag-helper).
pub(crate) fn link_helper(name: &str) -> bool {
    matches!(name, "routerlink" | "[routerlink]")
        || name.strip_prefix("asp-").is_some_and(|rest| {
            matches!(
                rest,
                "action"
                    | "controller"
                    | "area"
                    | "page"
                    | "page-handler"
                    | "fragment"
                    | "host"
                    | "protocol"
                    | "route"
                    | "all-route-data"
            ) || rest.starts_with("route-")
        })
}

/// Whether the attribute may write `name` on the node: [`may_write`], but
/// a link helper on anything but a link writes no `href`.
pub(crate) fn may_write_on(node: &crate::references::Node, a: &ReadAttribute, name: &str) -> bool {
    may_write(a, name)
        && !(name == "href"
            && node.name != "a"
            && node.name != "area"
            && link_helper(&lossy(&a.name).to_ascii_lowercase()))
}

/// What `<lt-dialog>`, `<lt-popover>`, `<lt-suggestion>` and `<lt-tabs>`
/// cannot work without, a field and a list in a suggestion and the tabs
/// among them, found in the
/// host's own nodes as the component finds its parts,
/// and a `<lt-session-timeout>` whose warning cannot come before the session
/// ends. Each component says the same in the console: these are the faults
/// where it cannot do its job at all, certain from the host's own text, as
/// for `field-without-control` and `timeout-without-dialog`. A part LO-TEK
/// only prefers, such as the status of a suggestion, is the console's.
///
/// Silent when the host is empty, a region the server has not filled yet as
/// the components see it, and when it holds a place where a script puts a
/// part later ([`crate::parts::ToCome`]), except for the suggestion's list,
/// which its component reports all the same; when it has no closing tag, when the template
/// decides its content, when another file can give a part, and when a part
/// can get its attribute from a spread or a binding.
// Kept out of line: inlined into its caller, the function grew past what the
// JVM command line can compile to one Java method (Chicory's limit).
#[inline(never)]
fn check_needed_parts(
    source: &[u16],
    vocabulary: &Vocabulary,
    nodes: &[crate::references::Node],
    to_come: &crate::parts::ToCome,
    reading: Reading,
) -> Vec<Finding> {
    use crate::parts::{host_content, is_any_part, matches, parse, templated_host};
    let mut findings = Vec::new();
    for (h, node) in nodes.iter().enumerate() {
        let tag = node.name.as_str();
        if ![
            "lt-dialog",
            "lt-popover",
            "lt-suggestion",
            "lt-session-timeout",
            "lt-tabs",
        ]
        .contains(&tag)
        {
            continue;
        }
        let Some(element) = vocabulary.elements.iter().find(|e| e.tag == tag) else {
            continue;
        };
        let warn = |rule: &'static str, message: String| Finding {
            start: node.name_start,
            end: node.name_end,
            severity: Severity::Warning,
            link: element.link.clone(),
            message,
            fix: None,
            rule,
        };
        if tag == "lt-session-timeout" {
            // The warning can never come: certain from the tag when both
            // numbers are written out, or one is and the other is left to
            // its default, 1500 and 1800 seconds.
            if spread(&node.attributes) || may_be_given(node, &["warn-at", "expires-at"]) {
                continue;
            }
            let read = |name: &str, default: f64| match crate::references::value(node, name) {
                None => Some(default),
                Some(a) => a.value.as_deref().and_then(seconds),
            };
            if let (Some(warn_at), Some(expires_at)) =
                (read("warn-at", 1500.0), read("expires-at", 1800.0))
            {
                if warn_at >= expires_at {
                    // A number left out is named with its default.
                    let shown = |name: &str, n: f64| match crate::references::value(node, name) {
                        Some(_) => format!("{name}=\"{}\"", crate::theme::js_number(n)),
                        None => {
                            format!("{name}, {} when it is left out", crate::theme::js_number(n))
                        }
                    };
                    findings.push(warn(
                        "warning-after-expiry",
                        format!(
                            "<{tag}> has {}, which is not less than {}. The warning never comes before the session expires. Make warn-at smaller than expires-at.",
                            shown("warn-at", warn_at),
                            shown("expires-at", expires_at)
                        ),
                    ));
                }
            }
            continue;
        }
        if node.after == node.close {
            continue;
        }
        let is_host = |n: &crate::references::Node| n.name == tag;
        let Some((own, text)) = host_content(source, nodes, h, &is_host) else {
            continue;
        };
        let content: Utf16 = text
            .iter()
            .flat_map(|&(a, b)| source[a..b].iter().copied())
            .collect();
        let parsed: Vec<_> = element.parts.iter().map(|p| parse(&p.selector)).collect();
        if own.is_empty()
            || (tag != "lt-suggestion" && to_come.in_host(nodes, h))
            || templated_host(
                source,
                nodes,
                &own,
                &text,
                &is_any_part(nodes, h, &parsed),
                reading.page(),
            )
            .can_give_a_part()
            || own.iter().any(|&n| crate::parts::loads_markup(&nodes[n]))
            || has_unknown_markup(&content, reading)
        {
            continue;
        }
        let part = |name: &str| -> Vec<usize> {
            let Some(k) = element.parts.iter().position(|p| p.name == name) else {
                return Vec::new();
            };
            let Some(list) = &parsed[k] else {
                return Vec::new();
            };
            own.iter()
                .copied()
                .filter(|&n| matches(nodes, n, h, list))
                .collect()
        };
        let unsure = |names: &[&str]| own.iter().any(|&n| may_be_given(&nodes[n], names));
        match tag {
            "lt-suggestion" => {
                // The field as the component finds it. Like field's control,
                // it is not reported while a script puts a part in later.
                if part("control").is_empty() {
                    if !to_come.in_host(nodes, h) && !unsure(&["role", "type"]) {
                        findings.push(warn(
                            "suggestion-without-field",
                            format!(
                                "<{tag}> found no field: neither an <input> nor a [role=\"combobox\"]. The component does not know which field to listen to, and neither filtering nor the arrow keys work. Write the field in <{tag}>, as lt.suggestion() gives it."
                            ),
                        ));
                    }
                } else if part("list").is_empty() && !unsure(&["role", "class"]) {
                    findings.push(warn(
                        "suggestion-without-list",
                        format!(
                            "<{tag}> found no list: neither a [role=\"listbox\"] nor a .lt-suggestion__list. The options cannot be shown, filtered or chosen with the keyboard. Write the list in the field, as lt.suggestion() gives it."
                        ),
                    ));
                }
            }
            "lt-tabs" => {
                // As the component finds its tabs: links to a panel in the
                // tab list, or links with role="tab".
                if part("tab").is_empty() && !unsure(&["role", "class", "href"]) {
                    findings.push(warn(
                        "tabs-without-tabs",
                        format!(
                            "<{tag}> found no tabs. The tab list needs a .lt-tabs__list with links to the panels, such as <a href=\"#attachments\">; without them a screen reader says \"link\" where it should say \"tab, 2 of 3, selected\", and the arrow keys do nothing. Write the tab list in <{tag}>, as lt.tabs() gives it."
                        ),
                    ));
                }
            }
            "lt-dialog" => {
                if part("dialog").is_empty() {
                    let deeper = own.iter().any(|&n| nodes[n].name == "dialog");
                    findings.push(warn(
                        "dialog-without-dialog",
                        if deeper {
                            format!("<{tag}> found no <dialog> as a direct child: the <dialog> is inside another element. Nothing can open as a modal, and the content stays on the page as a plain box. Put the <dialog> directly in <{tag}>.")
                        } else {
                            format!("<{tag}> found no <dialog>. Nothing can open as a modal, and the content stays on the page as a plain box. Write a <dialog> directly in <{tag}>.")
                        },
                    ));
                }
            }
            "lt-popover" => {
                let panels = part("panel");
                let Some(&panel) = panels.first() else {
                    if !unsure(&["popover", "class"]) {
                        findings.push(warn(
                            "popover-without-panel",
                            format!("<{tag}> found no panel: an element with popover or the class lt-popover. Without one there is nothing to open or position. Write the panel in <{tag}>, with an id the button points at."),
                        ));
                    }
                    continue;
                };
                // As the component finds its button: one that points at the
                // panel with aria-controls or popovertarget, otherwise a
                // button outside the panel that points at nothing else.
                let inside = |n: usize| n > panel && n <= nodes[panel].last;
                let id = crate::references::non_empty(&nodes[panel], "id")
                    .map(|v| crate::references::decode(v));
                let points = |n: usize, name: &str| {
                    id.as_ref().is_some_and(|id| {
                        crate::references::non_empty(&nodes[n], name)
                            .is_some_and(|v| &crate::references::decode(v) == id)
                    })
                };
                let found = own.iter().any(|&n| points(n, "aria-controls"))
                    || part("trigger").into_iter().any(|n| {
                        !inside(n)
                            && (points(n, "popovertarget")
                                || crate::references::value(&nodes[n], "aria-controls").is_none())
                    });
                if !found && !unsure(&["role", "aria-controls", "popovertarget"]) {
                    findings.push(warn(
                        "popover-without-button",
                        format!("<{tag}> found no button: neither one with aria-controls pointing to the panel nor a <button> outside the panel. Nothing opens the popover. Write a <button> in <{tag}> with aria-controls and popovertarget set to the panel's id."),
                    ));
                }
            }
            _ => {}
        }
    }
    findings
}

/// All findings in the text, in the order they appear.
///
/// `source` is the text as [`without_hidden`] gives it, and on a whole page
/// `original` the text it was made from, whose attribute values the
/// components are read with, see `references::values_from`. `boundaries`
/// where React's comments before a boundary still to come were, as
/// `parts::boundaries_to_come` finds them. On a whole page the
/// ids the components create themselves are correct; in a template they have
/// been copied in from DevTools.
pub fn diagnose_visible(
    source: Utf16,
    original: Option<&[u16]>,
    boundaries: &[usize],
    vocabulary: &Vocabulary,
    styles: Option<&Styles>,
    reading: Reading,
) -> Vec<Finding> {
    let mut findings = Vec::new();
    let mut cache = Cache::new();
    let mut ends = TagEnds::default();
    let mut inside = Inside::default();
    // Where a `<` stands in another tag, and is not a tag.
    let mut in_tags: Vec<usize> = Vec::new();

    // The classes, and the attributes any element can have, on every tag.
    let mut i = 0;
    while i < source.len() {
        let Some(name_end) = tag_name_end(&source, i) else {
            i += 1;
            continue;
        };
        if let Some(outer) = inside.around(i) {
            findings.extend(tag_in_tag(&source, i, name_end, outer));
            in_tags.push(i);
            i = name_end;
            continue;
        }
        let tag_start = i + 1;
        let tag = &source[i + 1..name_end];
        i = name_end;
        let Some(end) = ends.at(&source, name_end) else {
            continue;
        };
        let b = tag_body(&source, name_end, end);
        let nested = b.contains(&LT);
        let global = vocabulary
            .attributes
            .iter()
            .any(|a| contains_str(b, &a.name));
        if !global && !nested && !has_class_attribute(b) {
            continue;
        }
        let attributes = read_attributes(b, name_end);
        if nested {
            inside.read((tag_start, name_end), end, &attributes);
        }
        if !global && !has_class_attribute(b) {
            continue;
        }
        findings.extend(check_global(vocabulary, &attributes));
        findings.extend(check_classes(
            vocabulary,
            tag,
            &attributes,
            has_condition(b, name_end, &attributes),
            reading,
            &mut cache,
        ));
    }

    let mut i = 0;
    while i < source.len() {
        let is_lt = source[i] == LT
            && (starts_at_ci(&source, i + 1, "lt-") || own_element_at(vocabulary, &source, i + 1));
        if !is_lt {
            i += 1;
            continue;
        }
        let mut j = i + 1;
        while j < source.len() && is_name_char(source[j]) {
            j += 1;
        }
        if !followed_by_end(&source, j) || in_tags.binary_search(&i).is_ok() {
            i += 1;
            continue;
        }
        let name_start = i + 1;
        let name_end = j;
        i = j;
        let tag = lossy(&lowercase(&source[name_start..name_end]));
        let Some(element) = vocabulary.elements.iter().find(|e| e.tag == tag) else {
            findings.push(Finding {
                start: name_start,
                end: name_end,
                severity: Severity::Error,
                link: DOCS.into(),
                message: format!(
                    "<{tag}> does not exist in LO-TEK. The elements are {}.",
                    list(vocabulary.elements.iter().map(|e| e.tag.as_str()))
                ),
                fix: None,
                rule: "unknown-element",
            });
            continue;
        };
        let Some(end) = ends.at(&source, name_end) else {
            continue;
        };
        let b = tag_body(&source, name_end, end);
        let templated_tag = is_templated(b);
        let attributes = read_attributes(b, name_end);
        let conditional = has_condition(b, name_end, &attributes);
        for a in &attributes {
            // An attribute that has been removed, with a note on what to use
            // instead, from `removed` in the manifest. Before
            // `unknown-attribute`, which would otherwise suggest the closest
            // name. Also when bound, like `data-attr:invalid` in Datastar or
            // `:invalid` in Vue: that is how the old recipe wrote it.
            let removed = element
                .removed
                .iter()
                .find(|(n, _)| attribute(std::slice::from_ref(a), n).is_some());
            if let Some((name, note)) = removed {
                let written = lossy(&a.name);
                findings.push(Finding {
                    start: a.start,
                    end: a.end,
                    severity: Severity::Warning,
                    link: element.link.clone(),
                    message: format!(
                        "{name} has been removed from <{tag}>. {}",
                        note.replace('`', "")
                    ),
                    fix: Some(Fix::one(
                        format!("Remove {written}"),
                        a.space_start,
                        a.value_end,
                        String::new(),
                        true,
                    )),
                    rule: "removed-attribute",
                });
                continue;
            }
            findings.extend(check_attribute(
                &tag,
                element,
                a,
                templated_tag,
                conditional,
                reading,
            ));
        }
    }
    // The tree is built once and shared by the rules that need it. Only when
    // there is something from LO-TEK in the text, or a button or a link,
    // which need a name with or without LO-TEK: on a page with thousands of
    // tags and none of them, the tree cost more than the rest of the check.
    let ours = contains_str(&source, "lt-")
        || vocabulary
            .elements
            .iter()
            .any(|e| contains_str(&source, &e.tag));
    // `has_tag` and `contains_ci` ignore case: `<LT-FIELD>` is the element too.
    // A form inside a form needs the tree as well, and the class of a builder
    // function in Astro, where nothing else on the page need be LO-TEK's.
    let nested = has_tag(&source, "form");
    let built = reading == Reading::Astro && contains_str(&source, "...lt.");
    if ours
        || contains_ci(&source, "lt-")
        || has_tag(&source, "button")
        || has_tag(&source, "a")
        || nested
        || built
    {
        let mut nodes = match original {
            Some(original) => crate::tree::walk_page(&source, original).0,
            None => crate::references::tree(&source, reading),
        };
        // On a whole page, the values as they are written.
        if let Some(original) = original {
            crate::references::values_from(&mut nodes, original);
        }
        let to_come = crate::parts::ToCome::new(&source, &nodes, boundaries);
        findings.extend(check_own_text(
            &source, vocabulary, &nodes, &to_come, reading,
        ));
        findings.extend(check_needed_parts(
            &source, vocabulary, &nodes, &to_come, reading,
        ));
        // What HTML forbids in the markup, so the tags as they are written:
        // the browser leaves out a <form> in a <form>, and closes an <a>
        // before another <a>.
        if reading.page() {
            let written = crate::references::tree_as_written(&source, reading);
            findings.extend(crate::nesting::check_nesting_on_page(
                &source, &written, &nodes,
            ));
            findings.extend(crate::nesting::check_nesting_in_copies(&source, &nodes));
        } else {
            findings.extend(crate::nesting::check_nesting(&source, &nodes));
        }
        findings.extend(crate::duplicates::check_duplicates(
            &source, &nodes, reading,
        ));
        if !reading.page() {
            findings.extend(crate::wiring::loop_ids(&source, &nodes, reading));
        }
        if ours {
            findings.extend(crate::parts::check_parts(
                &source,
                vocabulary,
                &nodes,
                reading.page(),
            ));
            findings.extend(crate::parts::check_part_values(
                &source, vocabulary, &nodes, styles,
            ));
            findings.extend(crate::wiring::check_wiring(
                &source, vocabulary, &nodes, reading,
            ));
            findings.extend(crate::texts::check_texts(&nodes, vocabulary));
        }
        findings.extend(crate::names::check_names(
            &source, original, vocabulary, &nodes, reading,
        ));
    }
    findings.sort_by_key(|f| f.start);
    findings
}

/// What the style sheets do not style: a class none of them mentions, and a
/// value no selector has a rule for.
///
/// The first is a style sheet that is not loaded, or loaded after a rewrite.
/// The second is usually a variant added to the manifest for a taken-over
/// component without the CSS getting it: the markup is valid, but looks like
/// the default.
pub fn check_styles(text: &[u16], vocabulary: &Vocabulary, styles: &Styles) -> Vec<Finding> {
    check_styles_visible(
        &without_hidden(text, Reading::Template),
        vocabulary,
        styles,
        Reading::Template,
    )
}

/// Like [`check_styles`], on text already read with [`without_hidden`].
pub fn check_styles_visible(
    source: &[u16],
    vocabulary: &Vocabulary,
    styles: &Styles,
    reading: Reading,
) -> Vec<Finding> {
    let mut findings = Vec::new();
    let mut ends = TagEnds::default();
    let mut inside = Inside::default();
    let mut i = 0;
    while i < source.len() {
        let Some(name_end) = tag_name_end(source, i) else {
            i += 1;
            continue;
        };
        let skip = inside.around(i).is_some();
        let tag_start = i + 1;
        i = name_end;
        if skip {
            continue;
        }
        let Some(end) = ends.at(source, name_end) else {
            continue;
        };
        let b = tag_body(source, name_end, end);
        let nested = b.contains(&LT);
        if !nested && !has_class_attribute(b) {
            continue;
        }
        let attributes = read_attributes(b, name_end);
        if nested {
            inside.read((tag_start, name_end), end, &attributes);
        }
        let Some(class_attribute) = attributes.iter().find(|a| equals(&a.name, "class")) else {
            continue;
        };
        let Some(value) = class_attribute.non_empty_value() else {
            continue;
        };
        if is_templated_value(value) {
            continue;
        }
        let classes = class_names(value);
        let tokens: Vec<String> = classes.iter().map(|(_, _, t)| lossy(t)).collect();
        let mut styled: Vec<&Class> = Vec::new();
        for (from, to, token) in &classes {
            let token = &token[..];
            if !checked_class(vocabulary, token) {
                continue;
            }
            let Some(info) = find_class(vocabulary, token) else {
                continue;
            };
            let name = lossy(token);
            if styles.classes.contains(&name) {
                styled.push(info);
                continue;
            }
            let start = class_attribute.value_start + from;
            let end = class_attribute.value_start + to;
            findings.push(Finding {
                start,
                end,
                severity: Severity::Warning,
                link: info.link.clone(),
                message: format!(
                    "The class \"{name}\" is in the markup, but none of the style sheets styles it. Is lotek.css, or the style sheet for {}, loaded?",
                    lossy(&lowercase(&utf16(&info.title)))
                ),
                fix: None,
                rule: "unstyled-class",
            });
        }
        for a in &attributes {
            let value = a.non_empty_value();
            if value.is_some_and(|v| is_templated_value(v)) {
                continue;
            }
            for info in &styled {
                let Some((attribute, takes)) =
                    info.attributes.iter().find(|(n, _)| equals(&a.name, n))
                else {
                    continue;
                };
                let wanted = if takes.flag {
                    None
                } else {
                    let Some(value) = value else { break };
                    let known = takes.values.iter().any(|v| equals(value, v));
                    let default = takes
                        .default_value
                        .as_deref()
                        .is_some_and(|d| equals(value, d));
                    // An unknown value is reported by the vocabulary check,
                    // and the default value needs no rule.
                    if !known || default {
                        break;
                    }
                    Some(lossy(value))
                };
                // The value can be styled on another class on the same
                // element, like the state on lt-search, which is styled on
                // lt-input.
                if tokens
                    .iter()
                    .any(|t| styles.styles_value(t, attribute, wanted.as_deref()))
                {
                    break;
                }
                let shown = match &wanted {
                    Some(v) => format!("{attribute}=\"{v}\""),
                    None => attribute.clone(),
                };
                findings.push(Finding {
                    start: a.start,
                    end: a.value_end,
                    severity: Severity::Warning,
                    link: info.link.clone(),
                    message: format!(
                        "{shown} on {} has no rule in the style sheets, so it does nothing visible. Style the value, or remove it.",
                        lossy(&lowercase(&utf16(&info.title)))
                    ),
                    fix: None,
                    rule: "unstyled-value",
                });
                break;
            }
        }
    }
    if contains_str(source, "lt-") {
        let nodes = crate::references::tree(source, reading);
        findings.extend(crate::texts::check_css_texts(
            source, &nodes, vocabulary, styles,
        ));
    }
    findings
}

#[cfg(test)]
mod tests {
    use super::*;

    /// `tag_end` as it was before [`Ends`]: forward from the place, and
    /// past a brace that never closes, to the end of the text.
    fn read_forward(t: &[u16], from: usize) -> Option<usize> {
        let mut quote: Option<u16> = None;
        let mut i = from;
        while i < t.len() {
            let c = t[i];
            if let Some(q) = quote {
                if c == q {
                    quote = None;
                }
                i += 1;
                continue;
            }
            if (c == DOUBLE_QUOTE || c == SINGLE_QUOTE) && opens_value(t, i) {
                quote = Some(c);
            } else if c == LT && (starts_at(t, i + 1, "?") || starts_at(t, i + 1, "%")) {
                let close = [t[i + 1], GT];
                let found = (i + 2..t.len().saturating_sub(1)).find(|&k| t[k..k + 2] == close)?;
                i = found + 1;
            } else if opens_expression(t, i) {
                if let Some(end) = braces_close(t, i) {
                    i = end;
                    continue;
                }
            } else if c == b'@' as u16 && i > 0 && is_space(t[i - 1]) {
                if let Some(end) = expression_end(t, i) {
                    i = end;
                    continue;
                }
            } else if c == GT {
                return Some(i);
            }
            i += 1;
        }
        None
    }

    /// The attributes of a tag, as name and value.
    fn pairs(body: &str) -> Vec<(String, Option<String>)> {
        read_attributes(&utf16(body), 0)
            .into_iter()
            .map(|a| (lossy(&a.name), a.value.map(|v| lossy(&v))))
            .collect()
    }

    #[test]
    fn a_quote_opens_a_value_only_after_equals() {
        // As Chromium reads them: in a name and in a value without quotes a
        // quote is a character like any other (13.2.5.33 and 13.2.5.38).
        let pair = |n: &str, v: &str| (n.to_string(), Some(v.to_string()));
        assert_eq!(
            pairs(r#" "id"=a id=b"#),
            [pair("\"id\"", "a"), pair("id", "b")]
        );
        assert_eq!(pairs(r#" for=a"b"#), [pair("for", "a\"b")]);
        assert_eq!(
            pairs(" title=it's for=x"),
            [pair("title", "it's"), pair("for", "x")]
        );
        assert_eq!(
            pairs(" for=a=b title=?q=1&p=2"),
            [pair("for", "a=b"), pair("title", "?q=1&p=2")]
        );
        assert_eq!(pairs(" for=a`b"), [pair("for", "a`b")]);
        assert_eq!(
            pairs(r#" id="a""b"=c"#),
            [pair("id", "a"), pair("\"b\"", "c")]
        );
        assert_eq!(pairs(r#" id = "a b""#), [pair("id", "a b")]);
        // A quote that opens no value does not hide the `>` after it.
        let t = utf16("<label title=it's for=x>F</label><input id=y title='z'>");
        assert_eq!(tag_end(&t, 6), Some(23));
        let t = utf16(r#"<label for=a"b>F</label><input id="c">"#);
        assert_eq!(tag_end(&t, 6), Some(14));
    }

    #[test]
    fn a_quote_in_a_value_without_quotes_opens_nothing_after_equals_there() {
        // Chromium: `aria-label=a="b` has the value `a="b`, and the tag
        // ends at the `>` after it. After a quoted value, `b="y"` is an
        // attribute of its own.
        let pair = |n: &str, v: &str| (n.to_string(), Some(v.to_string()));
        assert_eq!(pairs(r#" aria-label=a="b"#), [pair("aria-label", "a=\"b")]);
        assert_eq!(pairs(r#" a="x"b="y""#), [pair("a", "x"), pair("b", "y")]);
        let t = utf16(r#"<input aria-label=a="b><p class="x">"#);
        assert_eq!(tag_end(&t, 6), Some(22));
    }

    #[test]
    fn template_syntax_right_after_a_value_is_an_expression() {
        // `{{`, `{%` and `${` are a template's wherever they stand in a tag,
        // and a quote in them opens no value of the tag.
        for text in [
            r#"<option value="gt"{{if eq .Op ">"}} selected{{end}} class="x">"#,
            r#"<option value="gt"{% if op == ">" %} selected{% endif %} class="x">"#,
            r#"<input ${fn:contains(v, ">") ? "checked" : ""} class="x">"#,
        ] {
            let t = utf16(text);
            assert_eq!(tag_end(&t, 6), Some(t.len() - 1), "{text}");
        }
    }

    #[test]
    fn the_ends_worked_out_backwards_are_those_read_forwards() {
        // Texts of the characters that decide an end, with a fixed seed.
        const PIECES: &[&str] = &[
            "<", ">", "{", "}", "\"", "'", "`", " ", "=", "@", "(", ")", "?", "%", "a", "<?", "?>",
            "%>", "@if(", "{{", "}}", "=\"", "= '", "${", "{%", "%}", "a=b=\"",
        ];
        let mut seed: u64 = 0x2079_0112;
        let mut next = |n: usize| {
            seed ^= seed << 13;
            seed ^= seed >> 7;
            seed ^= seed << 17;
            (seed % n as u64) as usize
        };
        for _ in 0..3000 {
            let length = next(40);
            let text: String = (0..length).map(|_| PIECES[next(PIECES.len())]).collect();
            let t = utf16(&text);
            let from = next(t.len() + 1);
            let ends = Ends::new(&t, from);
            // As a loop over the tags reads them: in order, the same text.
            let mut in_order = TagEnds::default();
            for p in from.max(1)..t.len() {
                assert_eq!(in_order.at(&t, p), read_forward(&t, p), "{text:?} at {p}");
            }
            for p in from..t.len() {
                assert_eq!(ends.tag(p), read_forward(&t, p), "{text:?} at {p}");
                if p > 0 {
                    assert_eq!(tag_end(&t, p), read_forward(&t, p), "{text:?} at {p}");
                }
                if t[p] == b'{' as u16 {
                    assert_eq!(ends.braces_close(p), braces_close(&t, p), "{text:?} at {p}");
                }
            }
        }
    }
}
