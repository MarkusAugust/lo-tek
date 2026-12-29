//! The wiring on a whole page: that every id pointed at exists, and that
//! every field and every text is wired.
//!
//! The rules were first written in TypeScript, in `references.ts`, and were
//! translated here with the same messages. The TypeScript version is gone:
//! the core is the one implementation, and TypeScript, Kotlin and the
//! editors call it.

use std::collections::{HashMap, HashSet};

use crate::accessibility::is_known_role;
use crate::diagnose::{
    attribute, class_from_elsewhere, followed_by_end, read_attributes, spread, ReadAttribute,
    TagEnds,
};
use crate::inline_style::{Display, Inline, Visibility};
use crate::text::*;
use crate::types::*;

const LINK: &str = "https://lo-tek.sobernetics.no/components/field/";
const LABEL_LINK: &str = "https://lo-tek.sobernetics.no/components/label/";
const FIELDSET_LINK: &str = "https://lo-tek.sobernetics.no/components/fieldset/";
const SUMMARY_LINK: &str = "https://lo-tek.sobernetics.no/components/error-summary/";
const IDS_LINK: &str = "https://lo-tek.sobernetics.no/markup-and-behaviour/";
const SESSION_TIMEOUT_LINK: &str = "https://lo-tek.sobernetics.no/components/session-timeout/";

/// What can point at an id, in the order a message names them. A link is
/// `href="#…"`, and the last.
const POINTERS: [&str; 5] = [
    "for",
    "aria-describedby",
    "aria-labelledby",
    "aria-controls",
    "href",
];

/// The roles of a field, a button or a group of them, which a help text or an
/// error text can describe.
const FIELD_ROLES: &[&str] = &[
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
    "menuitemcheckbox",
    "menuitemradio",
    "button",
    "group",
];

/// Whether the element is a field a help text or an error text can describe:
/// a control, a button, a fieldset, an editable element, or an element with
/// the role of a field, a button or a group of them.
fn is_field(node: &Node) -> bool {
    match node.name.as_str() {
        "input" => !value(node, "type")
            .and_then(|a| a.value.as_deref())
            .is_some_and(|t| equals(&lowercase(t), "hidden")),
        "select" | "textarea" | "button" | "fieldset" => true,
        // What a component renders, the source does not say.
        name if is_component(name) => true,
        // An editable element is a text field, with or without a role.
        _ if value(node, "contenteditable").is_some_and(|a| {
            !a.value
                .as_deref()
                .is_some_and(|v| equals(&lowercase(v), "false"))
        }) =>
        {
            true
        }
        _ => role_of(node).is_some_and(|r| FIELD_ROLES.contains(&r.as_str())),
    }
}

/// How a message names a button: `<button>`, or an `<input>` that is one by
/// its type. `None` for anything else.
fn button_name(node: &Node) -> Option<String> {
    if node.name == "button" {
        return Some("<button>".into());
    }
    let kind = lowercase(value(node, "type")?.value.as_deref()?);
    (node.name == "input"
        && ["submit", "button", "reset", "image"]
            .iter()
            .any(|t| equals(&kind, t)))
    .then(|| format!("<input type=\"{}\">", lossy(&kind)))
}

/// The element's role from `role`: its first token the core knows.
fn role_of(node: &Node) -> Option<String> {
    words(value(node, "role")?.value.as_deref()?)
        .into_iter()
        .map(|(_, r)| lossy(&lowercase(r)))
        .find(|r| is_known_role(r))
}

/// How to give a field its label, which the rules about a field's name and
/// its wiring both end with.
pub(crate) const HOW: &str = "Write for on the label and id on the field in the template, or put the label around the field. If the code that renders the markup can call a builder function, lt.field({ id }) or Lt.field(id = ...) does it.";

/// The attributes that point at ids, and what the screen reader loses when
/// they miss. `popovertarget` and `commandfor` have their own message:
/// there everybody loses.
const REFERENCES: &[(&str, &str)] = &[
    ("for", "the label"),
    ("aria-describedby", "the description"),
    ("aria-labelledby", "the name"),
    ("aria-controls", "the wiring to what the element controls"),
    ("popovertarget", ""),
    ("commandfor", ""),
];

/// The ids an attribute names, with where each starts in the value. The ARIA
/// attributes and `for` on an `<output>` are lists split on whitespace as
/// JavaScript counts it: HTML splits only on ASCII whitespace, but Chromium
/// splits on U+3000, U+000B and most of the rest too, and an id with one gave
/// no description there. Undocumented: Chromium 148, seen 2026-12-13 in its
/// accessibility tree; Firefox and WebKit resolved the whole id. `for`
/// on a label, `popovertarget` and `commandfor` name one id, the whole value, which is how
/// the browser looks them up: `for="a b"` labels the field with `id="a b"`.
/// Split, it was reported as two missing ids, "a" and "b".
fn targets<'a>(node: &Node, name: &str, v: &'a [u16]) -> Vec<(usize, &'a [u16])> {
    let one =
        matches!(name, "popovertarget" | "commandfor") || (name == "for" && node.name != "output");
    if !one {
        return words(v);
    }
    // Only an empty value names nothing: `for="   "` looks for the id "   ",
    // which no element can have, and labels nothing.
    if v.is_empty() {
        Vec::new()
    } else {
        vec![(0, v)]
    }
}

/// The ids an attribute names, as [`targets`] splits them once the value is
/// read as the browser reads it: where each starts in the value, the id as
/// written, and the id. `aria-describedby="h&#9;"` names `h`, since `&#9;`
/// is a tab and ends the id as a tab does.
fn read_targets<'a>(node: &Node, name: &str, v: &'a [u16]) -> Vec<(usize, &'a [u16], Utf16)> {
    let (read, starts) = decode_with_starts(v);
    targets(node, name, &read)
        .into_iter()
        .map(|(at, id)| {
            let (from, to) = (starts[at], starts[at + id.len()]);
            (from, &v[from..to], id.to_vec())
        })
        .collect()
}

/// Whether the browser reads the attribute on the element. HTML has
/// `popovertarget` on a button, `<button>` or an `<input>` of a button's
/// type, and `commandfor` on a `<button>`; on anything else the browser
/// ignores them, as Chromium did on a `<div>`, an `<a>` and a text field
/// (2026-12-29), and an id they name is no broken reference. Documented:
/// html.spec.whatwg.org/multipage/popover.html#attr-popovertarget and
/// html.spec.whatwg.org/multipage/form-elements.html#attr-button-commandfor,
/// read 2026-12-29.
fn reads(node: &Node, name: &str) -> bool {
    if node.foreign {
        return !matches!(name, "popovertarget" | "commandfor");
    }
    match name {
        "commandfor" => node.name == "button",
        "popovertarget" => button_name(node).is_some(),
        _ => true,
    }
}

const LABELABLE: &[&str] = &[
    "button", "input", "meter", "output", "progress", "select", "textarea",
];

/// What a label's `for` reaches when the element cannot have a label, as the
/// finding names it, and `None` when it can. A custom element can, when it is
/// form-associated, which the markup does not say, but none of LO-TEK's
/// elements, in `ours`, is. An `<input type=hidden>` cannot, nor an element
/// in SVG or MathML, though it is called `<input>`.
fn unlabelable(target: &Node, ours: &[String]) -> Option<String> {
    let name = &target.name;
    if ours.contains(name) {
        return Some(format!("a <{name}>"));
    }
    if target.foreign {
        return Some(format!("a <{name}> in SVG or MathML"));
    }
    if name == "input"
        && value(target, "type")
            .and_then(|a| a.value.as_deref())
            .is_some_and(|t| equals(&lowercase(&decode(t)), "hidden"))
    {
        return Some("an <input type=\"hidden\">".into());
    }
    (!LABELABLE.contains(&name.as_str()) && !name.contains('-') && !is_component(name))
        .then(|| format!("a <{name}>"))
}

pub(crate) const VOID: &[&str] = &[
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source",
    "track", "wbr",
];

/// The elements in HTML whose content is text, or not on the page: the
/// browser reads no tag in them. A `<title>` and an `<xmp>` too, in the
/// body as in the head, and `<plaintext>` to the end of the page. In SVG and
/// MathML a `<script>`, a `<style>` and a `<title>` hold elements.
const RAW_TEXT: &[&str] = &[
    "script",
    "style",
    "textarea",
    "template",
    "title",
    "xmp",
    "iframe",
    "noembed",
    "noframes",
    "plaintext",
];

pub(crate) struct Node {
    pub(crate) name: String,
    pub(crate) name_start: usize,
    pub(crate) name_end: usize,
    /// The index of the `>` that ends the tag.
    pub(crate) end: usize,
    /// The last node in the element, the element itself when it is empty.
    /// The nodes come in document order, so those in it are the ones after
    /// it up to this one.
    pub(crate) last: usize,
    /// Where the element's content ends: at the `<` of its closing tag, of
    /// the closing tag of an element around it that closes it too, or at
    /// the end of the text. A void element has none.
    pub(crate) close: usize,
    /// Just after the element: after its closing tag, or where `close` is
    /// when another tag closed it.
    pub(crate) after: usize,
    /// Whether an element around it is a `<template>`, whose content is not
    /// on the page.
    pub(crate) in_template: bool,
    pub(crate) attributes: Vec<ReadAttribute>,
    pub(crate) parent: Option<usize>,
    /// Whether the element is in SVG or MathML, and not in HTML.
    pub(crate) foreign: bool,
    /// How many copies of the element the browser makes, past one it builds
    /// as a node: a formatting element closed around a special element, as
    /// `<b>` in `<b><p>1</b>`, is copied into it. See `crate::tree`.
    pub(crate) copies: usize,
    /// The element this one is a copy of, when the browser opened a
    /// formatting element again: `<p><b id="x">a<p>b` has two.
    pub(crate) copy_of: Option<usize>,
}

pub(crate) fn value<'a>(node: &'a Node, name: &str) -> Option<&'a ReadAttribute> {
    node.attributes.iter().find(|a| equals(&a.name, name))
}

pub(crate) fn non_empty<'a>(node: &'a Node, name: &str) -> Option<&'a Utf16> {
    value(node, name).and_then(|a| a.non_empty_value())
}

pub(crate) fn has_class(node: &Node, test: impl Fn(&[u16]) -> bool) -> bool {
    value(node, "class")
        .and_then(|a| a.value.as_deref())
        .is_some_and(|v| class_names(v).iter().any(|(_, _, t)| test(t)))
}

/// Whitespace as HTML splits a list of classes or tokens on: space, tab,
/// line feed, form feed and carriage return. Not the vertical tab, which
/// JavaScript's `\s` has: `class="a\u{b}lt-error-text"` is one class.
pub(crate) fn is_ascii_whitespace(c: u16) -> bool {
    matches!(c, 0x09 | 0x0A | 0x0C | 0x0D | 0x20)
}

/// The classes in a `class` value as the browser reads them: the references
/// read first, then split on [`is_ascii_whitespace`], as `classList` has
/// them. Each with where it starts and ends in the value as written, for a
/// finding and a fix there. `class="lt-error&#45;text"` is `lt-error-text`,
/// and `&#32;` splits two classes, where the check read them as written and
/// reported a class that does not exist (blind tester, 2026-12-17).
pub(crate) fn class_names(v: &[u16]) -> Vec<(usize, usize, Utf16)> {
    let (read, starts) = if v
        .iter()
        .any(|&c| c == b'&' as u16 || c == b'\r' as u16 || c == 0)
    {
        decode_with_starts(v)
    } else {
        (v.to_vec(), (0..=v.len()).collect())
    };
    let mut out = Vec::new();
    let mut i = 0;
    while i < read.len() {
        if is_ascii_whitespace(read[i]) {
            i += 1;
            continue;
        }
        let from = i;
        while i < read.len() && !is_ascii_whitespace(read[i]) {
            i += 1;
        }
        out.push((starts[from], starts[i], read[from..i].to_vec()));
    }
    out
}

/// Whether the node is the dialog of an `<lt-session-timeout>`: the first
/// `<dialog>` in it, as the component finds it.
fn session_dialog(nodes: &[Node], n: usize) -> bool {
    nodes[n].name == "dialog"
        && ancestors(nodes, n)
            .skip(1)
            .find(|&a| nodes[a].name == "lt-session-timeout")
            .is_some_and(|t| {
                (t + 1..=nodes[t].last).find(|&d| nodes[d].name == "dialog") == Some(n)
            })
}

/// Whether a missing `id` in the session timeout's dialog `n` is meant for
/// its description: the id the builder functions write,
/// `<titleId>-description`, or, when no id in `aria-describedby` is that
/// one, any id while the dialog has no description.
fn session_description(nodes: &[Node], n: usize, describedby: &[u16], id: &[u16]) -> bool {
    const DESCRIPTION: &str = "lt-session-timeout__description";
    let built = |id: &[u16]| {
        non_empty(&nodes[n], "aria-labelledby").is_some_and(|by| {
            words(&decode(by))
                .iter()
                .any(|(_, title)| id == [*title, &utf16("-description")].concat())
        })
    };
    built(id)
        || (!words(&decode(describedby))
            .iter()
            .any(|(_, other)| built(other))
            && !(n + 1..=nodes[n].last).any(|d| has_class(&nodes[d], |c| equals(c, DESCRIPTION))))
}

/// The node itself and its ancestors, nearest first.
pub(crate) fn ancestors(nodes: &[Node], node: usize) -> impl Iterator<Item = usize> + '_ {
    std::iter::successors(Some(node), |&i| nodes[i].parent)
}

/// The node itself or an ancestor that meets the condition.
pub(crate) fn within(nodes: &[Node], node: usize, test: impl Fn(&Node) -> bool) -> bool {
    ancestors(nodes, node).any(|i| test(&nodes[i]))
}

/// What the node's `style` attribute says about whether it shows.
pub(crate) fn inline_style(node: &Node) -> Inline {
    value(node, "style")
        .and_then(|a| a.value.as_deref())
        .map(|v| crate::inline_style::read(&lossy(&decode(v))))
        .unwrap_or_default()
}

/// Whether the browser hides the node, itself or through an ancestor: by
/// `hidden`, as a closed `<dialog>`, a closed popover or the content of a
/// closed `<details>`, each unless the element's own `style` gives it a
/// `display` other than `none`, by `display: none` in a `style`, or by the
/// nearest `visibility` in one. All the popovers are closed when a page
/// loads. `hidden="until-found"` hides by `content-visibility`, which a
/// `display` does not change.
fn is_hidden(nodes: &[Node], node: usize) -> bool {
    // The child of each element on the way up that the way came through: a
    // closed <details> shows its first <summary>, and what is in it.
    let mut child: Option<usize> = None;
    let mut n = Some(node);
    let mut visibility_decided = false;
    while let Some(i) = n {
        let m = &nodes[i];
        let style = inline_style(m);
        let summary = child.is_some_and(|c| {
            nodes[c].name == "summary"
                && !(i + 1..c).any(|k| nodes[k].parent == Some(i) && nodes[k].name == "summary")
        });
        let until_found = value(m, "hidden")
            .and_then(|a| a.value.as_deref())
            .is_some_and(|v| equals(&lowercase(&decode(v)), "until-found"));
        // `hidden` hides with a presentational hint, which `revert` undoes,
        // and a closed dialog or popover with the browser's own style sheet.
        let by_the_hint = value(m, "hidden").is_some();
        let by_the_browser = (m.name == "dialog" && value(m, "open").is_none())
            || (value(m, "popover").is_some()
                && !m.foreign
                && !(m.name == "dialog" && value(m, "open").is_some()));
        // A `display` from `var()` may or may not show it: hidden it stays.
        let shown_anyway = style.display == Some(Display::Shown) && !until_found;
        let hint_undone =
            matches!(style.display, Some(Display::Shown | Display::Revert)) && !until_found;
        let hidden = (by_the_hint && !hint_undone)
            || (by_the_browser && !shown_anyway)
            || style.display == Some(Display::None)
            || (m.name == "details" && child.is_some() && value(m, "open").is_none() && !summary);
        if hidden {
            return true;
        }
        if !visibility_decided {
            match style.visibility {
                Some(Visibility::Hidden) => return true,
                Some(Visibility::Visible | Visibility::Unknown) => visibility_decided = true,
                Some(Visibility::Inherited) | None => {}
            }
        }
        child = Some(i);
        n = m.parent;
    }
    false
}

/// What HTML reads a number from 128 to 159 as: the character windows-1252
/// has there, where the code point itself is a control character. The five
/// numbers windows-1252 leaves out (129, 141, 143, 144 and 157) are `None`
/// and stay as they are.
const WINDOWS_1252: [Option<char>; 32] = [
    Some('\u{20ac}'),
    None,
    Some('\u{201a}'),
    Some('\u{192}'),
    Some('\u{201e}'),
    Some('\u{2026}'),
    Some('\u{2020}'),
    Some('\u{2021}'),
    Some('\u{2c6}'),
    Some('\u{2030}'),
    Some('\u{160}'),
    Some('\u{2039}'),
    Some('\u{152}'),
    None,
    Some('\u{17d}'),
    None,
    None,
    Some('\u{2018}'),
    Some('\u{2019}'),
    Some('\u{201c}'),
    Some('\u{201d}'),
    Some('\u{2022}'),
    Some('\u{2013}'),
    Some('\u{2014}'),
    Some('\u{2dc}'),
    Some('\u{2122}'),
    Some('\u{161}'),
    Some('\u{203a}'),
    Some('\u{153}'),
    None,
    Some('\u{17e}'),
    Some('\u{178}'),
];

/// The character a numeric reference gives, as UTF-16: a number from 128 to
/// 159 through [`WINDOWS_1252`], and any other as the code point. A surrogate
/// stays on its own, as `String.fromCodePoint` does.
fn push_code_point(out: &mut Utf16, kode: u32) {
    let kode = match kode {
        0x80..=0x9F => WINDOWS_1252[(kode - 0x80) as usize].map_or(kode, u32::from),
        _ => kode,
    };
    if kode >= 0x10000 {
        let k = kode - 0x10000;
        out.push(0xD800 + (k >> 10) as u16);
        out.push(0xDC00 + (k & 0x3FF) as u16);
    } else {
        out.push(kode as u16);
    }
}

/// The number in a reference. One that is no character, 0, a surrogate or
/// above U+10FFFF, is U+FFFD, as HTML reads it.
fn parse_code(digits: &[u16], radix: u32) -> Option<u32> {
    let mut v: u64 = 0;
    for &c in digits {
        v = v * radix as u64 + (c as u8 as char).to_digit(radix)? as u64;
        // Above the last code point it stays there, however many digits follow.
        v = v.min(0x11_0000);
    }
    Some(match v {
        0 | 0xD800..=0xDFFF | 0x11_0000.. => 0xFFFD,
        _ => v as u32,
    })
}

/// The characters a named reference gives, by its name as written, with the
/// `;` when it has one. Names are read case-sensitively: `&nbsp;` is a space
/// and `&NBSP;` is text.
fn entity(name: &[u16]) -> Option<&'static str> {
    use crate::entities::{STARTS, TABLE};
    // The name and the characters of entry `k`, which runs to the start of
    // the next one.
    let entry = |k: usize| {
        let end = STARTS.get(k + 1).map_or(TABLE.len(), |&s| s as usize);
        TABLE[STARTS[k] as usize..end]
            .split_once('\0')
            .unwrap_or_default()
    };
    let (mut low, mut high) = (0, STARTS.len());
    while low < high {
        let middle = (low + high) / 2;
        let (written, chars_) = entry(middle);
        match written.bytes().map(u16::from).cmp(name.iter().copied()) {
            std::cmp::Ordering::Less => low = middle + 1,
            std::cmp::Ordering::Greater => high = middle,
            std::cmp::Ordering::Equal => return Some(chars_),
        }
    }
    None
}

/// The longest named reference at `from`, just after the `&`: its length,
/// with the `;` when it has one, and the characters. HTML takes the longest
/// name in its list, so `&notin;` is `∉` and `&notit;` is `¬it;`.
fn named(t: &[u16], from: usize) -> Option<(usize, &'static str)> {
    let mut end = from;
    while end < t.len() && end - from < crate::entities::LONGEST && is_alphanumeric(t[end]) {
        end += 1;
    }
    if t.get(end) == Some(&(b';' as u16)) && end - from < crate::entities::LONGEST {
        if let Some(chars_) = entity(&t[from..=end]) {
            return Some((end + 1 - from, chars_));
        }
    }
    // Without a `;`, only the old names in the list match, which are all
    // shorter than what follows them here.
    (from + 1..=end)
        .rev()
        .find_map(|to| entity(&t[from..to]).map(|chars_| (to - from, chars_)))
}

fn is_alphanumeric(c: u16) -> bool {
    is_ascii_letter(c) || is_digit(c)
}

/// What a text or an attribute value is in the document: the character
/// references read, a line break as `\n`, and a NUL as HTML has it. The
/// rules are those of the HTML standard's tokenizer, which Chromium follows:
/// - `&#…` and `&#x…` with digits are read with or without a `;`.
/// - A name is the longest in the list. Without a `;` it is read too, except
///   in an attribute when a letter, a digit or `=` follows: `href="?a=1&not=2"`
///   keeps its `&not`.
/// - Anything else after `&` is text.
/// - `\r\n` and `\r` are `\n`, as the browser reads every page.
/// - A NUL is U+FFFD in an attribute, and nothing in a text.
///
/// `starts` gets, for every unit of the result, where in `t` what gave it
/// begins, and last the length of `t`.
fn read(t: &[u16], attribute: bool, mut starts: Option<&mut Vec<usize>>) -> Utf16 {
    let mut out = Vec::with_capacity(t.len());
    let mut i = 0;
    while i < t.len() {
        let from = i;
        let mut push = |out: &mut Utf16, units: &[u16]| {
            out.extend_from_slice(units);
            if let Some(starts) = starts.as_deref_mut() {
                starts.extend(std::iter::repeat_n(from, units.len()));
            }
        };
        let c = t[i];
        if c == b'\r' as u16 {
            i += 1;
            if t.get(i) == Some(&(b'\n' as u16)) {
                continue;
            }
            push(&mut out, &[b'\n' as u16]);
            continue;
        }
        if c == 0 {
            i += 1;
            if attribute {
                push(&mut out, &[0xFFFD]);
            }
            continue;
        }
        if c != b'&' as u16 {
            push(&mut out, &[c]);
            i += 1;
            continue;
        }
        let digits = |from: usize, radix: u32| {
            let mut j = from;
            while j < t.len() && t[j] < 0x80 && (t[j] as u8 as char).is_digit(radix) {
                j += 1;
            }
            (j > from).then_some(j)
        };
        let hex = starts_at(t, i + 1, "#")
            && t.get(i + 2)
                .is_some_and(|&c| c == b'x' as u16 || c == b'X' as u16);
        let number = if hex {
            digits(i + 3, 16).map(|j| (i + 3, j, 16))
        } else if starts_at(t, i + 1, "#") {
            digits(i + 2, 10).map(|j| (i + 2, j, 10))
        } else {
            None
        };
        if let Some((start, end, radix)) = number {
            let mut chars_ = Vec::new();
            if let Some(k) = parse_code(&t[start..end], radix) {
                push_code_point(&mut chars_, k);
            }
            push(&mut out, &chars_);
            i = end + usize::from(t.get(end) == Some(&(b';' as u16)));
            continue;
        }
        if let Some((length, chars_)) = named(t, i + 1) {
            let semicolon = t[i + length] == b';' as u16;
            let next = t.get(i + 1 + length).copied();
            let kept = attribute
                && !semicolon
                && next.is_some_and(|c| c == b'=' as u16 || is_alphanumeric(c));
            if !kept {
                push(&mut out, &utf16(chars_));
                i += 1 + length;
                continue;
            }
        }
        push(&mut out, &[c]);
        i += 1;
    }
    if let Some(starts) = starts {
        starts.push(t.len());
    }
    out
}

/// An attribute value as the browser reads it. See [`read`].
pub(crate) fn decode(t: &[u16]) -> Utf16 {
    read(t, true, None)
}

/// A text as the browser reads it. See [`read`].
pub(crate) fn decode_text(t: &[u16]) -> Utf16 {
    read(t, false, None)
}

/// An attribute value as the browser reads it, and where in `t` each unit
/// of it begins, with the length of `t` last. A list of ids is split after
/// it is read, since `&#9;` ends an id as a tab does.
pub(crate) fn decode_with_starts(t: &[u16]) -> (Utf16, Vec<usize>) {
    let mut starts = Vec::with_capacity(t.len() + 1);
    let out = read(t, true, Some(&mut starts));
    (out, starts)
}

/// `decodeURIComponent`, or `None` where it throws `URIError`.
fn decode_uri_component(t: &[u16]) -> Option<Utf16> {
    let hex = |i: usize| -> Option<u8> {
        if t.get(i)? != &(b'%' as u16) {
            return None;
        }
        let h = |c: u16| (c < 0x80).then(|| (c as u8 as char).to_digit(16)).flatten();
        Some((h(*t.get(i + 1)?)? * 16 + h(*t.get(i + 2)?)?) as u8)
    };
    let mut out = Vec::with_capacity(t.len());
    let mut i = 0;
    while i < t.len() {
        if t[i] != b'%' as u16 {
            out.push(t[i]);
            i += 1;
            continue;
        }
        let first = hex(i)?;
        i += 3;
        let count = match first {
            0x00..=0x7F => {
                out.push(first as u16);
                continue;
            }
            0xC0..=0xDF => 2,
            0xE0..=0xEF => 3,
            0xF0..=0xF7 => 4,
            _ => return None,
        };
        let mut bytes = vec![first];
        for _ in 1..count {
            let b = hex(i)?;
            if b & 0xC0 != 0x80 {
                return None;
            }
            bytes.push(b);
            i += 3;
        }
        // Rust rejects the same sequences as JavaScript: overlong
        // encodings, surrogates and code points above U+10FFFF.
        let chars_ = std::str::from_utf8(&bytes).ok()?;
        out.extend(chars_.encode_utf16());
    }
    Some(out)
}

/// The id a link like `href="#f%C3%B8dselsdato"` goes to.
pub(crate) fn fragment(href: &[u16]) -> Utf16 {
    match decode_uri_component(href) {
        Some(d) => decode(&d),
        None => decode(href),
    }
}

/// `<(\/?)([a-z][a-z0-9-]*)(?=[\s/>])` at `i`: whether it is a closing tag,
/// and where the name starts and ends.
pub(crate) fn tag_at(t: &[u16], i: usize) -> Option<(bool, usize, usize)> {
    if t.get(i) != Some(&LT) {
        return None;
    }
    let closer = t.get(i + 1) == Some(&SLASH);
    let name_start = i + 1 + usize::from(closer);
    if !t.get(name_start).is_some_and(|&c| is_ascii_letter(c)) {
        return None;
    }
    let mut j = name_start + 1;
    while j < t.len() && is_name_char(t[j]) {
        j += 1;
    }
    followed_by_end(t, j).then_some((closer, name_start, j))
}

/// The page as it is read as a whole page, with the same length.
pub fn page_source(text: &[u16]) -> Utf16 {
    hidden(text, true, false)
}

/// [`page_source`] for a text read as `reading`: a compiler closes
/// `<iframe />` and `<textarea />` with the slash, and the rest of the text
/// is not in them.
pub(crate) fn page_source_for(text: &[u16], reading: Reading) -> Utf16 {
    hidden(text, true, reading.compiled())
}

/// Like [`page_source`], but with the comments untouched. This is what
/// `<!-- lotek-ignore-next -->` is read from on a whole page: a comment in a
/// `<textarea>`, a `<template>` or an attribute value is text, and
/// suppresses nothing.
pub fn page_source_with_comments(text: &[u16]) -> Utf16 {
    hidden(text, false, false)
}

/// The text with what is not part of the page blanked out, and the comments
/// too when `comments` is true.
fn hidden(text: &[u16], comments: bool, compiled: bool) -> Utf16 {
    let mut ends = TagEnds::default();
    let mut ranges: Vec<(usize, usize)> = Vec::new();
    // The elements open in SVG and MathML, and those in HTML in them: the
    // name, whether a CDATA section in it is text (see `cdata_is_text`),
    // whether it is in HTML, and whether HTML can be written in it. Empty
    // in HTML.
    let mut foreign: Vec<(String, bool, bool, bool)> = Vec::new();
    let mut i = 0;
    while i < text.len() {
        let Some(lt) = find_unit(text, i, LT) else {
            break;
        };
        // In SVG and MathML `<![CDATA[x]]>` is the text "x", and the rest of
        // the page knows no CDATA: the brackets are blanked, and a `<` in it
        // too, so nothing reads a tag there.
        if foreign.last().is_some_and(|&(_, text, _, _)| text) && starts_at(text, lt, "<![CDATA[") {
            let end = find_at(text, lt + 9, "]]>").unwrap_or(text.len());
            ranges.push((lt, lt + 9));
            ranges.push((end, (end + 3).min(text.len())));
            ranges.extend((lt + 9..end).filter(|&k| text[k] == LT).map(|k| (k, k + 1)));
            i = (end + 3).min(text.len());
            continue;
        }
        if let Some(end) = comment_at(text, lt) {
            if comments {
                ranges.push((lt, end));
            }
            i = end;
            continue;
        }
        let Some((closer, name_start, name_end)) = tag_at(text, lt) else {
            i = lt + 1;
            continue;
        };
        let Some(end) = ends.at(text, name_end) else {
            break;
        };
        i = end + 1;
        let name = lossy(&lowercase(&text[name_start..name_end]));
        if closer {
            match foreign.iter().rposition(|(open, _, _, _)| *open == name) {
                Some(at) => foreign.truncate(at),
                // The end tag of an element outside SVG and MathML, as
                // `</button>` round an `<svg>` never closed, closes them.
                None => foreign.clear(),
            }
            continue;
        }
        let attributes = read_attributes(&text[name_end..end], name_end);
        for a in &attributes {
            if let Some(v) = &a.value {
                if v.contains(&LT) {
                    ranges.push((a.value_start, a.value_start + v.len()));
                }
            }
        }
        // In SVG or MathML, unless the element there lets HTML in. A tag
        // like `<p>` or `<div>` ends SVG and MathML, and is HTML.
        let mut in_foreign = foreign.last().is_some_and(|(open, _, html, lets_html)| {
            !html && !lets_html && !(open == "annotation-xml" && name == "svg")
        });
        if in_foreign && crate::tree::breaks_out(&name, &attributes) {
            while foreign
                .last()
                .is_some_and(|&(_, _, html, lets_html)| !html && !lets_html)
            {
                foreign.pop();
            }
            in_foreign = false;
        }
        let html = !in_foreign && name != "svg" && name != "math";
        if (!html || !foreign.is_empty()) && !self_closing(&text[name_end..end]) {
            let inside = foreign.last().is_none_or(|&(_, text, _, _)| text);
            let encoding = attributes
                .iter()
                .find(|a| equals(&a.name, "encoding"))
                .and_then(|a| a.value.as_deref())
                .map(|v| lossy(&lowercase(v)))
                .unwrap_or_default();
            let lets_html = !html && integration_point(&name, &encoding);
            let cdata_text = !html && ((name == "svg" || name == "math") || (inside && !lets_html));
            foreign.push((name.clone(), cdata_text, html, lets_html));
        }
        if html
            && RAW_TEXT.contains(&name.as_str())
            && !(compiled && text[name_end..end].last() == Some(&SLASH))
        {
            let close = match name.as_str() {
                "template" => template_close(text, end + 1),
                "script" => script_close(text, end + 1),
                "plaintext" => None,
                _ => raw_close(text, end + 1, &name),
            }
            .unwrap_or(text.len());
            ranges.push((end + 1, close));
            i = close;
        }
    }

    let mut out = text.to_vec();
    for (from, to) in ranges {
        blank(&mut out[from..to.max(from)]);
    }
    out
}

/// Whether an element in SVG or MathML lets HTML in, which the HTML standard
/// calls an integration point: in it a CDATA section is a comment again, as
/// in HTML. Chromium reads `<svg><text><![CDATA[Save]]></text></svg>` as
/// "Save", and the same in `<title>` as nothing.
pub(crate) fn integration_point(name: &str, encoding: &str) -> bool {
    matches!(
        name,
        "title" | "desc" | "foreignobject" | "mi" | "mo" | "mn" | "ms" | "mtext"
    ) || (name == "annotation-xml"
        && (encoding == "text/html" || encoding == "application/xhtml+xml"))
}

/// Where the content of a `<template>` that begins at `from` ends: at the
/// `</template>` that closes it, past those of the templates in it. With the
/// first one, the rest of a template in a template was read as part of the
/// page, and its ids as ids there.
fn template_close(t: &[u16], from: usize) -> Option<usize> {
    let mut depth = 0usize;
    let mut i = from;
    while let Some(lt) = find_unit(t, i, LT) {
        if let Some(end) = comment_at(t, lt) {
            i = end;
            continue;
        }
        i = lt + 1;
        let Some((closer, name_start, name_end)) = tag_at(t, lt) else {
            continue;
        };
        if !equals(&lowercase(&t[name_start..name_end]), "template") {
            continue;
        }
        if !closer {
            depth += 1;
        } else if depth == 0 {
            return Some(lt);
        } else {
            depth -= 1;
        }
    }
    None
}

/// Where a script that begins at `from` ends: at the first `</script`
/// followed by whitespace, `/` or `>`, as the HTML tokenizer reads it, with
/// one exception. After `<!--`, a `<script>` up to the next `-->` is escaped
/// twice, and the `</script>` that closes it does not end the script:
/// `<script><!-- <script> </script> --></script>` is one script (13.2.5.15
/// to 13.2.5.31). The check ended it at the first, and read the rest as
/// markup.
fn script_close(t: &[u16], from: usize) -> Option<usize> {
    const DASH: u16 = b'-' as u16;
    let script_at = |at: usize| {
        starts_at_ci(t, at, "script")
            && t.get(at + 6)
                .is_some_and(|&c| is_ascii_whitespace(c) || c == SLASH || c == GT)
    };
    let mut escaped = false;
    let mut twice = false;
    let mut dashes = 0;
    let mut i = from;
    while i < t.len() {
        let c = t[i];
        if !escaped {
            if c == LT && t.get(i + 1) == Some(&SLASH) && script_at(i + 2) {
                return Some(i);
            }
            if starts_at(t, i, "<!--") {
                escaped = true;
                dashes = 2;
                i += 4;
                continue;
            }
            i += 1;
            continue;
        }
        if c == DASH {
            dashes += 1;
        } else if c == GT && dashes >= 2 {
            escaped = false;
            twice = false;
            dashes = 0;
        } else if c == LT {
            dashes = 0;
            if t.get(i + 1) == Some(&SLASH) && script_at(i + 2) {
                if !twice {
                    return Some(i);
                }
                twice = false;
                i += 8;
                continue;
            }
            if !twice && script_at(i + 1) {
                twice = true;
                i += 7;
                continue;
            }
        } else {
            dashes = 0;
        }
        i += 1;
    }
    None
}

/// Where the end tag of a raw text or RCDATA element begins, from `from`:
/// `</name` in any case, followed by a blank, `/` or `>`, as the tokenizer
/// reads an end tag there (13.2.5.11). It can have attributes: the check
/// read only `</name\s*>`, and `</title x>` left the rest of the page in
/// the title.
fn raw_close(t: &[u16], from: usize, name: &str) -> Option<usize> {
    (from..t.len()).find(|&i| {
        t[i] == LT
            && starts_at(t, i + 1, "/")
            && starts_at_ci(t, i + 2, name)
            && t.get(i + 2 + name.len())
                .is_some_and(|&c| is_ascii_whitespace(c) || c == SLASH || c == GT)
    })
}

/// Whether the tag ends with `/>`: `/(^|[\s"'])\/$/`.
pub(crate) fn self_closing(b: &[u16]) -> bool {
    b.last() == Some(&SLASH)
        && (b.len() == 1 || {
            let c = b[b.len() - 2];
            is_space(c) || c == DOUBLE_QUOTE || c == SINGLE_QUOTE
        })
}

/// The name of a tag as the tree has it. HTML does not see the case of it,
/// and gets lower case. A component keeps its own, so `<Form>`, in JSX or as
/// a type in `useState<Form>()`, is not a `<form>`.
pub(crate) fn name_of(written: &[u16], reading: Reading) -> String {
    let component = if reading.compiled() {
        // There, every name with a capital is one, also `<A>`.
        written.first().is_some_and(|c| (65..=90).contains(c))
    } else {
        is_component_name(written)
    };
    lossy(&if component {
        written.to_vec()
    } else {
        lowercase(written)
    })
}

/// The elements on the page as a tree, in the order they appear.
pub(crate) fn tree(source: &[u16], reading: Reading) -> Vec<Node> {
    walk(source, reading).0
}

/// The elements as the tags are written, see [`crate::tree::walk_as_written`].
pub(crate) fn tree_as_written(source: &[u16], reading: Reading) -> Vec<Node> {
    crate::tree::walk_as_written(source, reading).0
}

/// What the page holds, in document order: an element by its index in the
/// list of nodes, or the text between two tags.
pub(crate) enum Item {
    Element(usize),
    Text {
        parent: Option<usize>,
        start: usize,
        end: usize,
    },
}

pub(crate) use crate::tree::walk;

fn findings(
    rule: &'static str,
    start: usize,
    end: usize,
    severity: Severity,
    link: &str,
    message: String,
) -> Finding {
    Finding {
        rule,
        start,
        end,
        severity,
        link: link.into(),
        message,
        fix: None,
    }
}

/// The roles that can be invalid, by `aria-invalid` in WAI-ARIA 1.2. Not
/// `radio`, `group` or `button`.
const INVALID_ROLES: &[&str] = &[
    "checkbox",
    "combobox",
    "listbox",
    "radiogroup",
    "searchbox",
    "slider",
    "spinbutton",
    "switch",
    "textbox",
];

/// Whether the field is one `aria-invalid` is for: what an error text beside
/// it says is wrong, the field itself can say too.
fn can_be_invalid(node: &Node) -> bool {
    match node.name.as_str() {
        "input" => {
            let kind = value(node, "type")
                .and_then(|a| a.value.as_deref())
                .map(|t| lossy(&lowercase(t)))
                .unwrap_or_default();
            !["radio", "hidden", "submit", "button", "reset", "image"].contains(&kind.as_str())
        }
        "select" | "textarea" => true,
        _ => role_of(node).is_some_and(|r| INVALID_ROLES.contains(&r.as_str())),
    }
}

/// Whether the field says it is invalid, or may: bound to a script, or from a
/// spread.
fn may_be_invalid(node: &Node) -> bool {
    spread(&node.attributes)
        || attribute(&node.attributes, "aria-invalid").is_some_and(|a| {
            !equals(&a.name, "aria-invalid")
                || a.value.as_deref().is_some_and(|v| {
                    let v = lowercase(trimmed(v));
                    !v.is_empty() && !equals(&v, "false")
                })
        })
}

/// Classes that hide an element in the frameworks most pages have them from.
const HIDING: &[&str] = &["hidden", "invisible", "d-none", "is-hidden", "hide"];

/// Whether something else than `hidden` may keep the node from showing,
/// itself or through an ancestor: a script, as `data-show`, `x-show`, `v-if`
/// or a bound `hidden`, `class` or `style`, a style written on it, a class
/// that hides, or a `<noscript>`. What a script has hidden in the page it was
/// read from has the style.
fn may_be_hidden(nodes: &[Node], node: usize) -> bool {
    const DECIDES: &[&str] = &[
        "data-show",
        "x-show",
        "x-if",
        "x-cloak",
        "v-show",
        "v-if",
        "v-else-if",
        "v-else",
        "v-cloak",
    ];
    ancestors(nodes, node).any(|i| {
        let n = &nodes[i];
        n.name == "noscript"
            || class_from_elsewhere(&n.attributes)
            || attribute(&n.attributes, "hidden").is_some()
            || n.attributes.iter().any(|a| {
                let name = lossy(&lowercase(&a.name));
                DECIDES.contains(&name.as_str())
                    // `:style`, `data-style:display`, `[style.display]`.
                    || (name != "style" && name.contains("style"))
            })
            || has_class(n, |c| HIDING.iter().any(|h| equals(c, h)))
            || {
                let style = inline_style(n);
                matches!(style.display, Some(Display::None | Display::Unknown))
                    || matches!(
                        style.visibility,
                        Some(Visibility::Hidden | Visibility::Unknown)
                    )
            }
    })
}

/// Whether the node is in a live region, which the screen reader announces
/// as it changes: WAI-ARIA 1.2, `aria-live`, "the politeness level is the
/// value of the nearest ancestor that sets the aria-live attribute", with
/// the implicit value of a role (alert assertive; log and status polite;
/// marquee and timer off). Documented: www.w3.org/TR/wai-aria-1.2/#aria-live,
/// read 2026-12-29. On the element itself as Chromium's accessibility tree
/// has it (148, seen 2026-12-18): `aria-live` when it has a value, which is
/// live unless it is "off", in any case, and overrides the role; otherwise
/// the first role it knows, in any case, as `role="Alert"` and
/// `role="status note"`, or an `<output>`, which is a status.
fn in_live_region(nodes: &[Node], n: usize) -> bool {
    for i in ancestors(nodes, n) {
        let node = &nodes[i];
        let aria_live = value(node, "aria-live")
            .and_then(|a| a.value.as_deref())
            .map(|v| lossy(&lowercase(&decode(v))).trim().to_string())
            .filter(|v| !v.is_empty());
        if let Some(v) = aria_live {
            return v != "off";
        }
        match role_of(node).as_deref() {
            Some("status" | "alert" | "log") => return true,
            Some("marquee" | "timer") => return false,
            None if node.name == "output" && !node.foreign => return true,
            _ => {}
        }
    }
    false
}

/// Whether the field says it is required, or cannot be filled in, or may:
/// bound to a script, or from a spread.
fn says_required(node: &Node) -> bool {
    spread(&node.attributes)
        || ["required", "aria-required", "disabled", "readonly"]
            .iter()
            .any(|name| attribute(&node.attributes, name).is_some())
}

/// Whether ASP.NET's validation requires the field: `asp-for` writes
/// `data-val="true"` and `data-val-required` for a property with
/// `[Required]`, and not `required`, and the script that reads them stops
/// the form. Only beside `data-val="true"`, as the script reads them, and
/// not on a checkbox, which its adapter for "required" leaves out: ASP.NET
/// writes `data-val-required` for every `bool`. A screen reader is still
/// not told that the field is required, so the marker is reported, with
/// what to write beside `asp-for` (the owner, 2026-12-29).
fn validation_requires(node: &Node) -> bool {
    let checkbox = value(node, "type")
        .and_then(|a| a.value.as_deref())
        .is_some_and(|t| equals(&lowercase(trimmed(&decode(t))), "checkbox"));
    !checkbox
        && value(node, "data-val")
            .and_then(|a| a.value.as_deref())
            .is_some_and(|v| equals(&decode(v), "true"))
        && value(node, "data-val-required").is_some()
}

/// `marker-without-required`: the label marks the field as required, and the
/// field is not. The marker is a star or a word beside the name, and no more. A field that
/// cannot be filled in cannot be required, and neither can a range or a
/// colour, which always has a value. `required` on one radio button is
/// required on all with its name, which are in `radios`.
fn marker_without_required(
    nodes: &[Node],
    n: usize,
    ids: &HashMap<Utf16, usize>,
    radios: &HashSet<Utf16>,
) -> Option<Finding> {
    let label = &nodes[n];
    // <lt-field> gives its label the class.
    let ours = label.name == "label"
        && (has_class(label, |c| equals(c, "lt-label"))
            || within(nodes, n, |m| m.name == "lt-field"));
    if !ours {
        return None;
    }
    let marker = value(label, "data-required")?;
    let target = match value(label, "for") {
        Some(a) => *ids.get(&decode(a.value.as_deref()?))?,
        None => (n + 1..nodes.len())
            .take_while(|&m| ancestors(nodes, m).any(|a| a == n))
            .find(|&m| LABELABLE.contains(&nodes[m].name.as_str()))?,
    };
    let field = &nodes[target];
    let kind = value(field, "type")
        .and_then(|a| a.value.as_deref())
        .map(|t| lossy(&lowercase(t)))
        .unwrap_or_default();
    let fillable = match field.name.as_str() {
        "select" | "textarea" => true,
        "input" => ![
            "hidden", "range", "color", "submit", "button", "reset", "image",
        ]
        .contains(&kind.as_str()),
        _ => false,
    };
    let disabled = || {
        ancestors(nodes, target).any(|i| {
            nodes[i].name == "fieldset" && attribute(&nodes[i].attributes, "disabled").is_some()
        })
    };
    let in_group = kind == "radio" && non_empty(field, "name").is_some_and(|n| radios.contains(n));
    if !fillable || says_required(field) || in_group || disabled() {
        return None;
    }
    let empty = if marker.non_empty_value().is_none() {
        " data-required marks it without a value too, as a template that writes data-required=\"\" for nothing does."
    } else {
        ""
    };
    if validation_requires(field) {
        return Some(findings(
            "marker-without-required",
            marker.start,
            marker.value_end,
            Severity::Info,
            LABEL_LINK,
            format!(
                "The label marks the field as required, and only ASP.NET's validation script requires <{}>, through data-val-required: neither the browser nor a screen reader knows that the field must be filled in. Write required on the field beside asp-for, or aria-required=\"true\" when the browser is not to stop the form before the script does; asp-for keeps an attribute written on the tag. If the field is optional, take data-required off the label.{empty}",
                field.name
            ),
        ));
    }
    Some(findings(
        "marker-without-required",
        marker.start,
        marker.value_end,
        Severity::Info,
        LABEL_LINK,
        format!(
            "The label marks the field as required, and <{}> is not: the marker is text beside the name, and neither the browser nor a screen reader knows that the field must be filled in. Write required on the field, or aria-required=\"true\" when the browser is not to stop the form. If the field is optional, take data-required off the label.{empty}",
            field.name
        ),
    ))
}

/// `marker-without-required` on a group: the legend marks it as required, and
/// the form is sent without a choice.
///
/// Only where nothing else can be meant. There is no `required` for a group of
/// checkboxes, and the marker over a mixed group may be about the other field,
/// so the group has radio buttons and no other field. One that is chosen from
/// the start always gives an answer, and `required` on one is required on all.
fn legend_without_required(nodes: &[Node], n: usize, radios: &HashSet<Utf16>) -> Option<Finding> {
    let legend = &nodes[n];
    if legend.name != "legend" || !has_class(legend, |c| equals(c, "lt-legend")) {
        return None;
    }
    let marker = value(legend, "data-required")?;
    let group = ancestors(nodes, n).find(|&i| nodes[i].name == "fieldset")?;
    let disabled = |from: usize| {
        ancestors(nodes, from).any(|i| {
            nodes[i].name == "fieldset" && attribute(&nodes[i].attributes, "disabled").is_some()
        })
    };
    if disabled(group) {
        return None;
    }
    let given = |node: &Node, names: &[&str]| {
        spread(&node.attributes)
            || names
                .iter()
                .any(|name| attribute(&node.attributes, name).is_some())
    };
    let mut choices = 0;
    for m in (group..nodes.len()).take_while(|&m| ancestors(nodes, m).any(|a| a == group)) {
        let node = &nodes[m];
        if given(node, &["aria-required"]) {
            return None;
        }
        let kind = value(node, "type")
            .and_then(|a| a.value.as_deref())
            .map(|t| lossy(&lowercase(t)))
            .unwrap_or_default();
        match node.name.as_str() {
            "input" if kind == "radio" => {
                let elsewhere = non_empty(node, "name").is_some_and(|n| radios.contains(n));
                if elsewhere || given(node, &["required", "checked"]) {
                    return None;
                }
                if attribute(&node.attributes, "disabled").is_none() && !disabled(m) {
                    choices += 1;
                }
            }
            "input"
                if ["hidden", "submit", "button", "reset", "image"].contains(&kind.as_str()) => {}
            "input" | "select" | "textarea" => return None,
            // A web component may be the field.
            name if name.contains('-') => return None,
            _ => {}
        }
    }
    if choices == 0 {
        return None;
    }
    Some(findings(
        "marker-without-required",
        marker.start,
        marker.value_end,
        Severity::Info,
        FIELDSET_LINK,
        "The legend marks the group as required, and no radio button in it is: the marker is text beside the name, so the form is sent without a choice. Write required on the radio buttons, and the browser stops a form without novalidate. If the choice is optional, take data-required off the legend.".to_string(),
    ))
}

/// The attribute values of `nodes`, read from a page as [`page_source`]
/// gives it, as `original`, the text it was made from, has them.
/// `page_source` blanks a value with a `<`, so the vocabulary check sees no
/// tag in it, and `id="a<b"` and `id="c<d"` were then the same id, and
/// `for="a<b"` found no field.
pub(crate) fn values_from(nodes: &mut [Node], original: &[u16]) {
    for node in nodes {
        for a in &mut node.attributes {
            if let Some(v) = &mut a.value {
                *v = original[a.value_start..a.value_start + v.len()].to_vec();
            }
        }
    }
}

/// All findings about the wiring on the page, in the order they appear.
///
/// `page` is the page as [`page_source`] reads it, and `original` the text it
/// was made from. `diagnose_page` already has both, and does not make them
/// again for every call. The elements are read from `page`, and their
/// attribute values from `original`, see [`values_from`].
pub fn check_references(page: &[u16], original: &[u16], vocabulary: &Vocabulary) -> Vec<Finding> {
    let ours: Vec<String> = vocabulary.elements.iter().map(|e| e.tag.clone()).collect();
    let (mut nodes, items) = crate::tree::walk_page(page, original);
    values_from(&mut nodes, original);
    let mut out = Vec::new();
    let mut ids: HashMap<Utf16, usize> = HashMap::new();
    // The ids a field names in aria-describedby. Only a field: a help text a
    // table points at is read with the table, not with any field.
    let mut described_by: HashSet<Utf16> = HashSet::new();
    // The fields that can be invalid, by each id in their aria-describedby.
    let mut invalid_by: HashMap<Utf16, Vec<usize>> = HashMap::new();
    // The ids an invalid field names in aria-errormessage, which wires an
    // error text as aria-describedby does: Chromium relates the two while
    // aria-invalid is true, and not otherwise.
    let mut error_message: HashSet<Utf16> = HashSet::new();
    // The names of the radio buttons where one is required.
    let radios: HashSet<Utf16> = nodes
        .iter()
        .filter(|n| {
            n.name == "input"
                && (spread(&n.attributes)
                    || ["required", "aria-required"]
                        .iter()
                        .any(|name| attribute(&n.attributes, name).is_some()))
        })
        .filter_map(|n| non_empty(n, "name").cloned())
        .collect();
    // What on the page points at each id, in the order of POINTERS.
    let mut pointed: HashMap<Utf16, [bool; 5]> = HashMap::new();
    // The ids that stand on more than one element: where the value starts,
    // the id as written, and the element when the second is a copy the
    // browser makes of it.
    let mut doubles: Vec<(usize, Utf16, Option<&str>)> = Vec::new();
    // Whether an element has text of its own or in its children.
    let mut has_text = vec![false; nodes.len()];
    for item in &items {
        if let Item::Text { parent, start, end } = *item {
            // Read as the browser reads it: `&nbsp;` is a space, and blank
            // is what `textContent.trim()` in <lt-field> takes away. The
            // text of the elements in `RAW_TEXT` is part of `textContent`,
            // and `page_source` blanks it: it is read from the original,
            // where only the references in a text area and a title are read.
            // A template's content is not, and stays blank.
            // Only in HTML: in SVG a <title> or a <script> holds markup,
            // and the page has its text.
            let raw = parent
                .filter(|&p| !nodes[p].foreign)
                .map(|p| nodes[p].name.as_str());
            let text = match raw {
                Some(
                    "script" | "style" | "xmp" | "iframe" | "noembed" | "noframes" | "plaintext",
                ) => original[start..end].to_vec(),
                // A NUL is U+FFFD there, where a text drops it.
                Some("textarea" | "title") => decode_text(
                    &original[start..end]
                        .iter()
                        .map(|&c| if c == 0 { 0xFFFD } else { c })
                        .collect::<Utf16>(),
                ),
                _ => decode_text(&page[start..end]),
            };
            let blank = text.iter().all(|&c| is_space(c));
            if !blank {
                let mut at = parent;
                while let Some(p) = at {
                    if has_text[p] {
                        break;
                    }
                    has_text[p] = true;
                    at = nodes[p].parent;
                }
            }
        }
    }

    for (n, node) in nodes.iter().enumerate() {
        if let Some((id, v)) = value(node, "id").and_then(|a| a.non_empty_value().map(|v| (a, v))) {
            let decoded = decode(v);
            let copy = (node.copy_of.is_some() || node.copies > 0).then_some(node.name.as_str());
            if let std::collections::hash_map::Entry::Vacant(ledig) = ids.entry(decoded) {
                ledig.insert(n);
            } else {
                doubles.push((id.value_start, v.clone(), copy));
            }
            for _ in 0..node.copies {
                doubles.push((id.value_start, v.clone(), copy));
            }
        }
        for (kind, name) in POINTERS.iter().enumerate().take(4) {
            if let Some(v) = value(node, name).and_then(|a| a.value.as_deref()) {
                let decoded = decode(v);
                for (_, part) in targets(node, name, &decoded) {
                    pointed.entry(part.to_vec()).or_default()[kind] = true;
                    if *name == "aria-describedby" && is_field(node) {
                        described_by.insert(part.to_vec());
                        if can_be_invalid(node) {
                            invalid_by.entry(part.to_vec()).or_default().push(n);
                        }
                    }
                }
            }
        }
        if is_field(node) && may_be_invalid(node) {
            if let Some(v) = value(node, "aria-errormessage").and_then(|a| a.value.as_deref()) {
                error_message.extend(words(&decode(v)).into_iter().map(|(_, id)| id.to_vec()));
            }
        }
        // What <lt-field> adds to aria-describedby on its control.
        if node.name == "lt-field" {
            if let Some(v) = value(node, "described-by").and_then(|a| a.value.as_deref()) {
                described_by.extend(words(&decode(v)).into_iter().map(|(_, id)| id.to_vec()));
            }
        }
        // A link is an <a> or an <area>. <use href> in SVG is not one.
        let link = node.name == "a" || node.name == "area";
        if let Some(v) = value(node, "href")
            .and_then(|a| a.value.as_deref())
            .filter(|_| link)
        {
            if starts_at(v, 0, "#") && v.len() > 1 {
                pointed.entry(fragment(&v[1..])).or_default()[4] = true;
            }
        }
    }

    for (start, v, copy) in doubles {
        let id = lossy(&v);
        let by = pointed.get(&decode(&v)).copied().unwrap_or_default();
        let names: Vec<String> = POINTERS
            .iter()
            .zip(by)
            .filter(|(_, on)| *on)
            .map(|(name, _)| {
                if *name == "href" {
                    format!("a link to \"#{id}\"")
                } else {
                    (*name).to_string()
                }
            })
            .collect();
        let middle = match names.len() {
            0 => "Anything that points at it reaches the first one.".to_string(),
            1 => format!("On this page, {} points at the first of them.", names[0]),
            n => format!(
                "On this page, {} and {} point at the first of them.",
                names[..n - 1].join(", "),
                names[n - 1]
            ),
        };
        // The field page only when it is a field's wiring that is broken.
        let link = if by[0] || by[1] { LINK } else { IDS_LINK };
        out.push(findings(
            "duplicate-id",
            start,
            start + v.len(),
            Severity::Error,
            link,
            match copy {
                // Closed in the wrong place, a formatting element is copied
                // where the elements around it open again, with its id.
                Some(name) => format!(
                    "id=\"{id}\" appears more than once on the page: <{name}> is not closed in the element it was opened in, and the browser makes a copy of it, with the id, in the next one. {middle} Close <{name}> before the element it is in closes, or take the id off it."
                ),
                None => format!(
                    "id=\"{id}\" appears more than once on the page. {middle} Every id must be unique."
                ),
            },
        ));
    }

    // HTML, "find a potential indicated element": a fragment goes to the
    // element with that id, or else to an `<a>` with that `name`.
    let anchors: HashSet<Utf16> = nodes
        .iter()
        .filter(|m| m.name == "a" && !m.foreign)
        .filter_map(|m| non_empty(m, "name").map(|v| decode(v)))
        .collect();
    // An id as the page has it, when the node is the first element with it:
    // the one `getElementById` and every reference reach. A text that is the
    // second with its id is wired to nothing, though its id is in
    // aria-describedby.
    let first_id = |node: &Node| {
        non_empty(node, "id")
            .map(|id| decode(id))
            .filter(|id| ids.get(id).is_some_and(|&f| std::ptr::eq(&nodes[f], node)))
    };
    for (n, node) in nodes.iter().enumerate() {
        // HTML: a label with `for` labels the element with that id, and with
        // `for=""` none, not even a field inside it. Chromium gave such a
        // field no labels (2026-12-29).
        if let Some(a) = value(node, "for")
            .filter(|a| node.name == "label" && !node.foreign && a.non_empty_value().is_none())
        {
            out.push(findings(
                "for-points-nowhere",
                a.start,
                a.end,
                Severity::Error,
                LINK,
                "for on the <label> is empty, so it labels nothing, not even a field inside it. Write the field's id in for, or take for off a label that is around its field.".into(),
            ));
        }
        for (name, loses) in REFERENCES {
            let Some((a, v)) = value(node, name).and_then(|a| a.non_empty_value().map(|v| (a, v)))
            else {
                continue;
            };
            if !reads(node, name) {
                continue;
            }
            // The dialog of a session timeout is described by a part the
            // builder functions give, `description`, since 0.52.0, and
            // markup from before has the attribute without the part.
            let session = *name == "aria-describedby" && session_dialog(&nodes, n);
            for (offset, target, id) in read_targets(node, name, v) {
                let at = a.value_start + offset;
                match ids.get(&id) {
                    None if session && session_description(&nodes, n, v, &id) => out.push(findings(
                        "id-not-found",
                        at,
                        at + target.len(),
                        Severity::Error,
                        SESSION_TIMEOUT_LINK,
                        format!(
                            "aria-describedby=\"{}\" points at the id \"{id}\", which does not exist on the page. The screen reader loses the description, which says the time left as the warning of <lt-session-timeout> opens. Write the hidden description in the dialog, <span class=\"lt-session-timeout__description\" id=\"{id}\" hidden></span>, as session.description gives it, or take the id out of aria-describedby.",
                            lossy(v),
                            id = lossy(target),
                        ),
                    )),
                    None => out.push(findings(
                    "id-not-found",
                        at,
                        at + target.len(),
                        Severity::Error,
                        LINK,
                        format!(
                            "{name}=\"{}\" points at the id \"{}\", which does not exist on the page. {}.{}",
                            lossy(v),
                            lossy(target),
                            // for on an <output> names what its result is
                            // worked out from; there is no label to lose.
                            if *name == "for" && node.name == "output" {
                                "The <output> is then not tied to the field it shows the result of".to_string()
                            } else if *name == "popovertarget" {
                                "The browser then opens nothing when the button is pressed".to_string()
                            } else if *name == "commandfor" {
                                "The browser then does nothing when the button is pressed".to_string()
                            } else {
                                format!("The screen reader loses {loses}")
                            },
                            // The advice follows the attribute: only for
                            // is about a label, and what aria-controls
                            // controls is not a field. The space only
                            // comes with the advice.
                            match *name {
                                "for" if node.name == "output" => " Write that id on the field, or take it out of for.".into(),
                                "for" => format!(" {HOW}"),
                                "aria-describedby" => " Write that id on the text that describes this element, or take it out of aria-describedby.".into(),
                                "aria-labelledby" => " Write that id on the element that names this one, or take it out of aria-labelledby.".into(),
                                "popovertarget" => " Write that id on the panel.".into(),
                                "commandfor" => " Write that id on the element the command is for, such as the <dialog>.".into(),
                                _ => String::new(),
                            }
                        ),
                    )),
                    Some(&found) => {
                        if let Some(f) = (*name == "for" && node.name == "label")
                            .then(|| unlabelable(&nodes[found], &ours))
                            .flatten()
                        {
                            out.push(findings(
                    "for-points-nowhere",
                                at,
                                at + target.len(),
                                Severity::Error,
                                LINK,
                                format!(
                                    "for=\"{}\" points at {f}, which cannot have a label. for must point at the field itself: <input>, <select>, <textarea> or a button. {HOW}",
                                    lossy(v)
                                ),
                            ));
                        }
                    }
                }
            }
        }

        if node.name == "a"
            && within(&nodes, n, |m| {
                m.name == "lt-error-summary" || has_class(m, |c| equals(c, "lt-error-summary"))
            })
        {
            if let Some(href) = value(node, "href") {
                let v = href.value.as_deref().unwrap_or(&[]);
                let target = if starts_at(v, 0, "#") {
                    &v[1..]
                } else {
                    &[][..]
                };
                if !target.is_empty()
                    && !ids.contains_key(&fragment(target))
                    && !anchors.contains(&fragment(target))
                {
                    out.push(findings(
                    "summary-points-nowhere",
                        href.value_start + 1,
                        href.value_start + target.len() + 1,
                        Severity::Error,
                        SUMMARY_LINK,
                        format!(
                            "The link in the error summary goes to \"#{}\", which does not exist on the page. It must go to the field that failed, so the user lands where the error can be fixed.",
                            lossy(target)
                        ),
                    ));
                }
            }
        }

        out.extend(marker_without_required(&nodes, n, &ids, &radios));
        out.extend(legend_without_required(&nodes, n, &radios));

        if within(&nodes, n, |m| m.name == "lt-field") {
            continue;
        }

        // The name of the text, and what the builder takes to wire it. An
        // error text is only wired when the field is invalid. A warning is an
        // error text of its own variant, wired while it shows.
        let variant = value(node, "data-variant")
            .and_then(|a| a.value.as_deref())
            .unwrap_or(&[]);
        let kind = if has_class(node, |c| equals(c, "lt-error-text")) {
            if equals(variant, "warning") {
                Some(("The error text", "warning: true", "warning = true"))
            } else {
                Some((
                    "The error text",
                    "error: true, invalid: true",
                    "error = true, invalid = true",
                ))
            }
        } else if has_class(node, |c| equals(c, "lt-help-text")) {
            Some(("The help text", "help: true", "help = true"))
        } else {
            None
        };
        let live = in_live_region(&nodes, n);
        // An error text or a help text without text says nothing yet, and
        // <lt-field> does not wire it either, as a container that data-text
        // fills later.
        // An image with a text alternative in it is not empty.
        let image = (n + 1..=node.last.min(nodes.len() - 1)).any(|m| {
            nodes[m].name == "img"
                && non_empty(&nodes[m], "alt").is_some_and(|alt| !trimmed(alt).is_empty())
        });
        let silent = has_class(node, |c| {
            equals(c, "lt-error-text") || equals(c, "lt-help-text")
        }) && !has_text[n]
            && !image;
        // A text in the first <legend> of a <fieldset> is already read as
        // the group's name. A text in a <label> is part of the field's name,
        // which text-in-label reports.
        let in_name = || {
            ancestors(&nodes, n).any(|i| {
                nodes[i].name == "label"
                    || (nodes[i].name == "legend"
                        && nodes[i].parent.is_some_and(|p| {
                            nodes[p].name == "fieldset"
                                && !nodes[p + 1..i]
                                    .iter()
                                    .any(|m| m.parent == Some(p) && m.name == "legend")
                        }))
            })
        };
        // The error text shows, and no field it describes says it is wrong.
        if has_class(node, |c| equals(c, "lt-error-text"))
            && !equals(variant, "warning")
            && !silent
            && !is_hidden(&nodes, n)
            && !may_be_hidden(&nodes, n)
        {
            let fields: Vec<&Node> = first_id(node)
                .and_then(|id| invalid_by.get(&id))
                .map(|fields| fields.iter().map(|&f| &nodes[f]).collect())
                .unwrap_or_default();
            if let Some(first) = fields
                .first()
                .filter(|_| !fields.iter().any(|f| may_be_invalid(f)))
            {
                out.push(findings(
                    "error-without-invalid",
                    node.name_start,
                    node.name_end,
                    Severity::Info,
                    LINK,
                    format!(
                        "The error text shows, and <{}>, which it describes, does not have aria-invalid=\"true\". A screen reader reads the text with the field, and does not say that the field is wrong. Write aria-invalid=\"true\" on it while the text shows, and data-state=\"invalid\" for the look, or put the field and the text in <lt-field>, which writes both in the browser. lt.field({{ id, error: true, invalid: true }}) and Lt.field(id = ..., error = true, invalid = true) write them too.",
                        first.name
                    ),
                ));
            }
        }
        if let Some((kind, typescript, kotlin)) = kind {
            if !live && !silent && !is_hidden(&nodes, n) && !in_name() {
                let id = non_empty(node, "id");
                let error_text = has_class(node, |c| equals(c, "lt-error-text"));
                if first_id(node).is_none_or(|id| {
                    !described_by.contains(&id) && !(error_text && error_message.contains(&id))
                }) {
                    // Beside a button alone in its parent the advice is for
                    // the button: <lt-field> and lt.field() wire fields.
                    let button = node.parent.and_then(|p| {
                        let mut controls = (p + 1..nodes.len())
                            .take_while(|&m| ancestors(&nodes, m).any(|a| a == p))
                            .filter(|&m| is_field(&nodes[m]));
                        let only = controls.next()?;
                        controls
                            .next()
                            .is_none()
                            .then(|| button_name(&nodes[only]))?
                    });
                    let the_button = button.as_deref().map(|b| format!("the {b}"));
                    let on = the_button.clone().unwrap_or_else(|| "the field".into());
                    let middle = match id {
                        Some(id) => format!(
                            "its id \"{}\" is not in aria-describedby on {}. ",
                            lossy(id),
                            the_button.unwrap_or_else(|| "any field".into())
                        ),
                        None => "it has no id, so no aria-describedby can point at it. ".into(),
                    };
                    let write = match id {
                        Some(_) => format!("Write that id in aria-describedby on {on}"),
                        None => format!(
                            "Write an id on the text and the same id in aria-describedby on {on}"
                        ),
                    };
                    // Whether a text in a group is about one of its fields or
                    // about the whole group, the markup does not say, and
                    // only aria-describedby on the group wires the group: the
                    // nearest <fieldset> or element with a group's role.
                    let group = ancestors(&nodes, n)
                        .find_map(|i| {
                            if nodes[i].name == "fieldset" {
                                return Some("the <fieldset>".to_string());
                            }
                            let role = role_of(&nodes[i])?;
                            matches!(role.as_str(), "group" | "radiogroup")
                                .then(|| format!("the element with role=\"{role}\""))
                        })
                        .map(|on| format!(" If it is about the whole group, aria-describedby on {on} is where the id goes."))
                        .unwrap_or_default();
                    // The look of a help text is what a date or a source
                    // elsewhere on the page wants, and it has its own. In a
                    // group the text is about something in the form. The
                    // help text is `xs` and the muted paragraph `m`, or `s`
                    // with data-size="small", in the same colour. A help text
                    // with a variant has another colour, so it gets no advice.
                    let elsewhere = if kind == "The help text"
                        && group.is_empty()
                        && variant.is_empty()
                    {
                        " If it belongs to no field, it is ordinary text: class=\"lt-paragraph\" with data-variant=\"muted\" and data-size=\"small\", which has the same colour and is one size larger."
                    } else {
                        ""
                    };
                    let message = if let Some(button) = &button {
                        format!("{kind} is not wired to the {button}: {middle}A screen reader does not announce it together with the button. {write}.{group}")
                    } else {
                        format!("{kind} is not wired to any field: {middle}A screen reader does not announce it together with the field. {write}, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({{ id, {typescript} }}) or Lt.field(id = ..., {kotlin}) writes both the id and aria-describedby.{group}{elsewhere}")
                    };
                    out.push(findings(
                        "text-not-wired",
                        node.name_start,
                        node.name_end,
                        Severity::Warning,
                        LINK,
                        message,
                    ));
                }
            }
        }
    }

    out.sort_by_key(|f| f.start);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn attribute(t: &str) -> String {
        lossy(&decode(&utf16(t)))
    }

    fn text(t: &str) -> String {
        lossy(&decode_text(&utf16(t)))
    }

    #[test]
    fn the_table_is_the_whole_list_in_html() {
        assert_eq!(crate::entities::STARTS.len(), 2231);
        assert_eq!(entity(&utf16("copy;")), Some("\u{a9}"));
        assert_eq!(entity(&utf16("copy")), Some("\u{a9}"));
        // Only the old names are written without a `;`.
        assert_eq!(entity(&utf16("hellip")), None);
        assert_eq!(entity(&utf16("hellip;")), Some("\u{2026}"));
        assert_eq!(entity(&utf16("NBSP;")), None);
        assert_eq!(entity(&utf16("AElig")), Some("\u{c6}"));
        assert_eq!(entity(&utf16("zwnj;")), Some("\u{200c}"));
        assert_eq!(entity(&utf16("")), None);
    }

    #[test]
    fn a_name_without_a_semicolon_is_kept_in_an_attribute_before_a_letter_a_digit_or_equals() {
        assert_eq!(attribute("?a=1&not=2"), "?a=1&not=2");
        assert_eq!(attribute("&notit;"), "&notit;");
        assert_eq!(attribute("&not1"), "&not1");
        assert_eq!(attribute("&not;it"), "\u{ac}it");
        assert_eq!(attribute("&not it"), "\u{ac} it");
        assert_eq!(attribute("&not"), "\u{ac}");
        // In a text it is read.
        assert_eq!(text("&notit;"), "\u{ac}it;");
        assert_eq!(text("&not=2"), "\u{ac}=2");
    }

    #[test]
    fn a_number_is_read_with_or_without_a_semicolon() {
        assert_eq!(attribute("&#65"), "A");
        assert_eq!(attribute("&#65;"), "A");
        assert_eq!(attribute("&#x41z"), "Az");
        assert_eq!(attribute("&#65x"), "Ax");
        // Without digits it is text.
        assert_eq!(attribute("&#;"), "&#;");
        assert_eq!(attribute("&#x;"), "&#x;");
        assert_eq!(attribute("&#xg"), "&#xg");
    }

    #[test]
    fn an_ampersand_before_anything_else_is_text() {
        assert_eq!(attribute("a & b"), "a & b");
        assert_eq!(attribute("&&amp;"), "&&");
        assert_eq!(attribute("&nosuchname;"), "&nosuchname;");
        assert_eq!(attribute("&"), "&");
    }

    #[test]
    fn line_breaks_and_nul_are_read_as_the_browser_reads_them() {
        assert_eq!(attribute("a\r\nb\rc"), "a\nb\nc");
        assert_eq!(attribute("a\u{0}"), "a\u{fffd}");
        assert_eq!(text("a\u{0}b"), "ab");
    }

    /// The rules among `of` that a whole page with `body` gives, sorted.
    fn page_rules(body: &str, of: &[&str]) -> Vec<&'static str> {
        let mut out: Vec<&'static str> =
            crate::diagnose_page(&utf16(body), &crate::manifest::for_tests())
                .into_iter()
                .map(|f| f.rule)
                .filter(|r| of.contains(r))
                .collect();
        out.sort_unstable();
        out
    }

    fn expect(of: &[&str], cases: &[(&str, &[&str])]) {
        let wrong: Vec<String> = cases
            .iter()
            .filter_map(|(body, expected)| {
                let got = page_rules(body, of);
                (got != *expected).then(|| format!("{body}: expected {expected:?}, got {got:?}"))
            })
            .collect();
        assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
    }

    /// Whether a text shows, as Chromium's `checkVisibility()` answered for
    /// each `style` here (2026-12-29): the declarations are read as CSS
    /// reads them, the last valid one wins unless an earlier one is
    /// `!important`, and a `display` that is not `none` shows an element
    /// `hidden` or a closed popover would hide.
    #[test]
    fn a_text_hidden_by_its_style_or_in_a_closed_popover_needs_no_wiring() {
        let help = |attributes: &str| format!(r#"<p class="lt-help-text" {attributes}>Help</p>"#);
        let shown: &[&str] = &["text-not-wired"];
        expect(
            &["text-not-wired"],
            &[
                (&help(r#"style="display:none""#), &[]),
                (&help(r#"style="DISPLAY : NONE !important""#), &[]),
                (&help(r#"style="display:/* x */none""#), &[]),
                (&help(r#"style="display:\6e one""#), &[]),
                (&help(r#"style="visibility:hidden""#), &[]),
                (&help(r#"style="visibility: collapse""#), &[]),
                (&help(r#"style="display:block;display:none""#), &[]),
                (
                    &help(r#"style="display:none !important;display:block""#),
                    &[],
                ),
                (&help(r#"style="display:none;display:nonsense""#), &[]),
                (&help("popover"), &[]),
                (&help(r#"popover="manual""#), &[]),
                (&help(r#"hidden style="display:nonsense""#), &[]),
                // Not in display's grammar, or a value Chromium 153 does
                // not take: the declaration is dropped, and hidden hides
                // (`vis.mjs` in the third disproof, 2026-12-29).
                (&help(r#"hidden style="display:block block""#), &[]),
                (&help(r#"hidden style="display:inline inline""#), &[]),
                (&help(r#"hidden style="display:contents block""#), &[]),
                (&help(r#"hidden style="display:table flex""#), &[]),
                (&help(r#"hidden style="display:run-in""#), &[]),
                (&help(r#"hidden style="display:ruby-base-container""#), &[]),
                (&help(r#"hidden style="display:block math list-item""#), &[]),
                // `revert-layer` goes back to what the page gives without
                // the style, and `revert` to the browser's own style sheet,
                // which hides a popover and a closed <dialog>. Chromium and
                // WebKit hide for `hidden` with a presentational hint, which
                // `revert` undoes and `revert-layer` keeps (`revert.mjs` in
                // cf-fix/probe, Chromium 153 and WebKit 26.6, 2026-12-29).
                (&help(r#"hidden style="display:revert-layer""#), &[]),
                (&help(r#"popover style="display:revert""#), &[]),
                (&help(r#"popover style="display:revert-layer""#), &[]),
                (&help(r#"hidden popover style="display:revert""#), &[]),
                (
                    r#"<dialog style="display:revert"><p class="lt-help-text">Help</p></dialog>"#,
                    &[],
                ),
                (
                    r#"<div style="display:none"><p class="lt-help-text">Help</p></div>"#,
                    &[],
                ),
                (
                    r#"<div style="visibility:hidden"><p class="lt-help-text">Help</p></div>"#,
                    &[],
                ),
                (
                    r#"<div popover><p class="lt-help-text">Help</p></div>"#,
                    &[],
                ),
                (&help(r#"hidden style="display:block""#), shown),
                (&help(r#"hidden style="display:revert""#), shown),
                (&help(r#"popover style="display:block""#), shown),
                (
                    r#"<dialog popover open><p class="lt-help-text">Help</p></dialog>"#,
                    shown,
                ),
                (&help(r#"style="display:none;display:block""#), shown),
                (&help(r#"style="display:none;display:revert-layer""#), shown),
                (&help(r#"style="display:none;display:revert""#), shown),
                (&help(r#"hidden style="display:block flow""#), shown),
                (
                    &help(r#"hidden style="display:list-item inline flow-root""#),
                    shown,
                ),
                (&help(r#"hidden style="display:math""#), shown),
                (&help(r#"hidden style="display:inherit""#), shown),
                // A `}` makes the declaration invalid, and it is dropped.
                (&help(r#"style="display:none}""#), shown),
                (&help(r#"style="content:'display:none'""#), shown),
                (&help(r#"style="--display:none""#), shown),
                (
                    r#"<div style="visibility:hidden"><p class="lt-help-text" style="visibility:visible">Help</p></div>"#,
                    shown,
                ),
            ],
        );
    }

    /// A style is read for the declarations it has, not searched for words:
    /// `display:none` in a string hides nothing, and the error text shows.
    #[test]
    fn an_error_text_shows_though_its_style_has_the_words_display_none_in_a_string() {
        expect(
            &["error-without-invalid"],
            &[
                (
                    r#"<input class="lt-input" aria-label="Email" aria-describedby="e"><p class="lt-error-text" id="e" style="content:'display:none'">Wrong</p>"#,
                    &["error-without-invalid"],
                ),
                (
                    r#"<input class="lt-input" aria-label="Email" aria-describedby="e"><p class="lt-error-text" id="e" style="display: var(--shown)">Wrong</p>"#,
                    &[],
                ),
            ],
        );
    }

    /// WAI-ARIA 1.2, `aria-live`: an element in a live region is announced
    /// with it, at the politeness of the nearest element that sets
    /// `aria-live`, or has a role that does (alert, log and status are
    /// live, marquee and timer are off). Documented:
    /// www.w3.org/TR/wai-aria-1.2/#aria-live, read 2026-12-29.
    #[test]
    fn a_text_in_a_live_region_needs_no_wiring() {
        let wired: &[&str] = &["text-not-wired"];
        expect(
            &["text-not-wired"],
            &[
                (
                    r#"<div role="status"><p class="lt-help-text">Help</p></div>"#,
                    &[],
                ),
                (
                    r#"<div aria-live="polite"><p class="lt-error-text">Wrong</p></div>"#,
                    &[],
                ),
                (
                    r#"<div role="alert"><div><p class="lt-error-text">Wrong</p></div></div>"#,
                    &[],
                ),
                (
                    r#"<output><span class="lt-help-text">Help</span></output>"#,
                    &[],
                ),
                (
                    r#"<div aria-live="off"><p class="lt-help-text" role="status">Help</p></div>"#,
                    &[],
                ),
                (
                    r#"<div aria-live="assertive"><div aria-live="off"><p class="lt-error-text">Wrong</p></div></div>"#,
                    wired,
                ),
                (
                    r#"<div role="status"><div role="timer"><p class="lt-help-text">Help</p></div></div>"#,
                    wired,
                ),
                (
                    r#"<div role="status" aria-live="off"><p class="lt-help-text">Help</p></div>"#,
                    wired,
                ),
            ],
        );
    }

    /// `popovertarget` is read on a button, as `<button>` or an `<input>` of
    /// a button's type, and `commandfor` on a `<button>` only: Chromium has
    /// `commandForElement` on no `<input>`, and opened nothing from a text
    /// field with `popovertarget` (2026-12-29). Anywhere else the browser
    /// ignores them, and an id they name is not a broken reference.
    #[test]
    fn popovertarget_and_commandfor_are_read_only_where_the_browser_reads_them() {
        let missing: &[&str] = &["id-not-found"];
        expect(
            &["id-not-found"],
            &[
                (
                    r#"<button commandfor="d" command="show-modal">Open</button>"#,
                    missing,
                ),
                (r#"<button popovertarget="p">Open</button>"#, missing),
                (r#"<BUTTON POPOVERTARGET="p">Open</BUTTON>"#, missing),
                (
                    r#"<input type="button" popovertarget="p" value="Open">"#,
                    missing,
                ),
                (
                    r#"<input type="IMAGE" popovertarget="p" alt="Open">"#,
                    missing,
                ),
                (r#"<div commandfor="d">Open</div>"#, &[]),
                (r#"<input type="button" commandfor="d" value="Open">"#, &[]),
                (r#"<a href="/x" popovertarget="p">Open</a>"#, &[]),
                (
                    r#"<input type="text" aria-label="Name" popovertarget="p">"#,
                    &[],
                ),
                (r#"<input aria-label="Name" popovertarget="p">"#, &[]),
            ],
        );
    }

    /// HTML: a label with `for` labels the element with that id, and with
    /// `for=""` nothing, not even the field inside it (Chromium: no
    /// `labels`, and `control` is null). No element of LO-TEK's is
    /// form-associated, so `for` at one labels nothing either.
    #[test]
    fn a_label_for_nothing_or_for_a_component_of_lo_tek_is_reported() {
        expect(
            &["for-points-nowhere", "id-not-found", "without-name"],
            &[
                (
                    r#"<label for="">Name</label><input class="lt-input" aria-label="Name">"#,
                    &["for-points-nowhere"],
                ),
                (
                    r#"<label for="">Name <input class="lt-input"></label>"#,
                    &["for-points-nowhere", "without-name"],
                ),
                (
                    r#"<label for="f">Email</label><lt-field id="f"><label for="e">Email</label><input class="lt-input" id="e"></lt-field>"#,
                    &["for-points-nowhere"],
                ),
                (
                    r#"<label for="a">Name</label><my-field id="a"></my-field>"#,
                    &[],
                ),
            ],
        );
    }

    /// HTML, "find a potential indicated element": a fragment goes to the
    /// element with that id, or else to an `<a>` with that `name`. Chromium
    /// matched `:target` on `<a name="e">`, and not on `<p name="e">` or an
    /// `<a name>` in SVG (2026-12-29).
    #[test]
    fn a_summary_link_can_go_to_an_anchor_with_a_name() {
        let summary = |after: &str| {
            format!(
                r##"<lt-error-summary><h2>There is a problem</h2><ul><li><a href="#e">Enter an email</a></li></ul></lt-error-summary>{after}"##
            )
        };
        let nowhere: &[&str] = &["summary-points-nowhere"];
        expect(
            &["summary-points-nowhere"],
            &[
                (&summary(r#"<a name="e"></a>"#), &[]),
                (&summary(r#"<A NAME="e"></A>"#), &[]),
                (&summary(r#"<p name="e"></p>"#), nowhere),
                (&summary(r#"<a name="E"></a>"#), nowhere),
                (&summary(r#"<svg><a name="e"></a></svg>"#), nowhere),
            ],
        );
    }

    #[test]
    fn each_unit_knows_where_it_was_written() {
        let (read, starts) = decode_with_starts(&utf16("h&#9;e&NotEqualTilde;x"));
        assert_eq!(lossy(&read), "h\te\u{2242}\u{338}x");
        assert_eq!(starts, vec![0, 1, 5, 6, 6, 21, 22]);
    }
}
