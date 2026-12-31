//! The shape of the vocabulary and of the findings.
//!
//! The vocabulary is read from the manifest (`interfaces/manifest/manifest.json`)
//! when the core runs. The order is the same as in the manifest, and it
//! matters: it decides which suggestion wins at equal distance, and the order
//! of the lists in the messages.

/// What reads the text before a person sees it: a browser, or first a
/// compiler with rules of its own for the same tags.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Reading {
    /// A whole page, as the browser gets it.
    Page,
    /// A piece of HTML, with or without a template language in it. What the
    /// template writes, the browser reads.
    Template,
    /// A Blade view, `.blade.php`: a template where `<x-input />` and a name
    /// with a colon, as `<livewire:email />`, are components the server
    /// renders.
    Blade,
    /// A Razor view, `.cshtml`: a template where an attribute that begins with
    /// `data-` is always written. Not a Blazor component, `.razor`, which
    /// leaves out any attribute that is `false` or `null`.
    Razor,
    /// Astro: `/>` closes every element, a name with a capital is a
    /// component, and a spread is written beside the attributes.
    Astro,
    /// Svelte: like Astro, but a spread and an attribute become one.
    Svelte,
    /// Vue: like Svelte, with the markup in a `<template>`.
    Vue,
    /// JSX: like Svelte, with React's names for the attributes.
    Jsx,
}

impl Reading {
    /// The reading of a file, by the ending of its name, or by the id an
    /// editor gives the language. Anything else is HTML with a template
    /// language, if any, also `.js` and `.ts`, where markup is in strings.
    pub fn of(name: &str) -> Reading {
        if name.ends_with(".blade.php") {
            return Reading::Blade;
        }
        match name.rsplit('.').next().unwrap_or(name) {
            "blade" => Reading::Blade,
            "cshtml" => Reading::Razor,
            "astro" => Reading::Astro,
            "svelte" => Reading::Svelte,
            "vue" => Reading::Vue,
            "jsx" | "tsx" | "javascriptreact" | "typescriptreact" => Reading::Jsx,
            _ => Reading::Template,
        }
    }

    /// Whether the text is a whole page.
    pub fn page(self) -> bool {
        self == Reading::Page
    }

    /// Whether a compiler reads the tags, and not a browser.
    pub fn compiled(self) -> bool {
        matches!(
            self,
            Reading::Astro | Reading::Svelte | Reading::Vue | Reading::Jsx
        )
    }
}

/// An attribute an `<lt-…>` element reads.
#[derive(Clone, Debug)]
pub enum Attribute {
    Flag,
    Text,
    Number,
    Values(Vec<String>),
}

/// A part of an element or a class, like the control in `<lt-field>`, with
/// the selector the component finds it by. Without `multiple` the first one
/// counts, and with `unique` a second part of the same kind is an error. With
/// `stable_id` the part must have an id from the server: the component never
/// writes one, since an update would otherwise replace the part.
#[derive(Clone, Debug)]
pub struct Part {
    pub name: String,
    pub selector: String,
    pub description: String,
    pub multiple: bool,
    pub unique: bool,
    pub stable_id: bool,
    /// LO-TEK's own demand for a name, beyond WAI-ARIA's.
    pub named: Option<Named>,
    /// The attributes the stylesheet reads on the part itself, like
    /// `data-align` on a cell.
    pub attributes: Vec<(String, ClassAttribute)>,
}

/// An element or part LO-TEK demands a name for, where WAI-ARIA does not, or
/// where the component gives the name itself. WAI-ARIA's own demands, by
/// role, are in the core.
#[derive(Clone, Debug, PartialEq)]
pub struct Named {
    /// The part the component names it after when the markup gives it no
    /// name: it points `aria-labelledby` at that part.
    pub after: Option<String>,
    /// The part must have an id from the template, since the component does
    /// not write one.
    pub id: bool,
    /// The component names it itself, from what the other rules check, and
    /// no rule judges its name in the markup.
    pub component: bool,
}

#[derive(Clone, Debug)]
pub struct Element {
    pub tag: String,
    /// What the element does. Empty when the manifest says nothing.
    pub description: String,
    pub link: String,
    pub attributes: Vec<(String, Attribute)>,
    /// What each attribute does, for those the manifest says it of.
    pub attribute_descriptions: Vec<(String, String)>,
    pub parts: Vec<Part>,
    /// Attributes that have been removed, with what to use instead.
    pub removed: Vec<(String, String)>,
    /// LO-TEK's demand for a name on the element itself.
    pub named: Option<Named>,
    /// The texts the element writes itself.
    pub texts: Vec<DefaultText>,
    /// What the ids the element creates itself begin with, as `uniqueId` in
    /// `host-element.ts` makes them: the prefix, a hyphen and seven characters.
    pub generated_ids: Vec<String>,
}

/// A text a component writes itself when nobody has given it another, and
/// the attributes that replace it, any one of them.
#[derive(Clone, Debug, PartialEq)]
pub struct DefaultText {
    pub key: String,
    pub text: String,
    pub replaced_by: Vec<String>,
}

/// A text a stylesheet shows on an element with the class and the
/// attribute, and the CSS variable that replaces it.
#[derive(Clone, Debug, PartialEq)]
pub struct CssText {
    pub variable: String,
    pub text: String,
    pub attribute: String,
    pub value: Option<String>,
    /// Attributes that keep the text from showing.
    pub unless: Vec<String>,
    /// The attribute is on a child of the element with the class, and the
    /// text is shown on the children before it, as "Completed " is on the
    /// steps before the one with `aria-current="step"` in `lt-steps`.
    pub siblings_before: bool,
}

/// An attribute a class takes, like `data-variant` on `lt-button`, or a
/// flag, like `data-optional` on `lt-label`, which is on when present.
#[derive(Clone, Debug)]
pub struct ClassAttribute {
    pub values: Vec<String>,
    pub default_value: Option<String>,
    pub flag: bool,
}

/// A tag a class can be on, like `<button>` for `lt-button`. `tag` is `*`
/// for every tag not named beside it. `attributes` are the ones the tag must
/// have, with the values it may have there, like `type` on an input.
/// `requires` are the ones it must have with a value of the template's own,
/// like `href` on a link.
#[derive(Clone, Debug, PartialEq)]
pub struct Tag {
    pub tag: String,
    pub attributes: Vec<(String, Vec<String>)>,
    pub requires: Vec<String>,
}

#[derive(Clone, Debug)]
pub struct Class {
    pub name: String,
    pub title: String,
    /// What the component is, in a sentence. Empty when the manifest says
    /// nothing.
    pub description: String,
    pub link: String,
    pub attributes: Vec<(String, ClassAttribute)>,
    /// Attributes the class no longer takes, with what applies instead.
    pub removed: Vec<(String, String)>,
    pub parts: Vec<Part>,
    /// LO-TEK's demand for a name on the element with the class.
    pub named: Option<Named>,
    /// The texts the stylesheet shows on it.
    pub texts: Vec<CssText>,
    /// The tags the class can be on, the first being the one to write. Empty
    /// in a manifest from before the field, and then nothing is checked.
    pub tags: Vec<Tag>,
}

/// An attribute that means something on any element, like `data-surface`,
/// with the values it has a rule for.
#[derive(Clone, Debug)]
pub struct GlobalAttribute {
    pub name: String,
    pub description: String,
    pub values: Vec<String>,
    pub link: String,
}

/// Everything the spell check checks against, read from one manifest.
#[derive(Clone, Debug)]
pub struct Vocabulary {
    /// The version of `@lo-tek/interfaces` the manifest was written from.
    pub version: String,
    pub schema_version: u32,
    pub elements: Vec<Element>,
    pub classes: Vec<Class>,
    /// Empty in a manifest from before there were any.
    pub attributes: Vec<GlobalAttribute>,
    /// The language of the texts the components and stylesheets write
    /// themselves, when the manifest says.
    pub text_language: Option<String>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Severity {
    Error,
    Warning,
    /// Valid markup that is probably not what was meant. `lotek check` writes
    /// it, and does not fail on it.
    Info,
}

/// One edit in a fix: replace the text from `start` to `end` with `text`.
#[derive(Clone, Debug)]
pub struct Edit {
    pub start: usize,
    pub end: usize,
    pub text: String,
}

/// A fix the editor can offer: one or more edits that belong together, like
/// `id` on the field and `for` on the label. The edits are in text order and
/// do not overlap; whoever applies them applies them from the end, so the
/// positions hold.
#[derive(Clone, Debug)]
pub struct Fix {
    pub title: String,
    pub edits: Vec<Edit>,
    pub preferred: bool,
}

impl Fix {
    /// A fix with one edit.
    pub fn one(title: String, start: usize, end: usize, text: String, preferred: bool) -> Fix {
        Fix {
            title,
            edits: vec![Edit { start, end, text }],
            preferred,
        }
    }
}

/// One finding. The positions are UTF-16 indices into the original text.
#[derive(Clone, Debug)]
pub struct Finding {
    pub start: usize,
    pub end: usize,
    pub severity: Severity,
    pub link: String,
    pub message: String,
    pub fix: Option<Fix>,
    /// The name of the rule, like `unknown-class`. This is what a comment
    /// like `<!-- lotek-ignore-next unknown-class -->` refers to.
    pub rule: &'static str,
}

/// The names of the rules. A parity fixture in `parity/` must trigger each one,
/// which `scripts/check-core.ts` requires.
pub const RULES: &[&str] = &[
    "unknown-element",
    "unknown-attribute",
    "boolean-with-value",
    "invalid-value",
    "not-a-number",
    "unknown-class",
    "invalid-class-value",
    "unread-attribute",
    "duplicate-attribute",
    "tag-in-tag",
    "class-on-wrong-tag",
    "invalid-nesting",
    "disabled-with-href",
    "field-without-control",
    "field-without-label",
    "part-repeated",
    "timeout-without-dialog",
    "dialog-without-dialog",
    "popover-without-panel",
    "popover-without-button",
    "suggestion-without-list",
    "suggestion-without-field",
    "tabs-without-tabs",
    "warning-after-expiry",
    "duplicate-id",
    "id-not-found",
    "for-points-nowhere",
    "summary-points-nowhere",
    "text-not-wired",
    "error-without-invalid",
    "marker-without-required",
    "unstyled-class",
    "unstyled-value",
    "control-without-wiring",
    "panel-without-id",
    "tab-link-without-panel",
    "tab-without-link",
    "term-without-entry",
    "term-without-expanded",
    "text-in-label",
    "value-without-field",
    "error-text-contradicts",
    "disabled-not-on-control",
    "label-without-class",
    "removed-attribute",
    "id-from-component",
    "without-name",
    "untranslated-text",
];

/// What a suggestion is, so an editor can show the kind.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum SuggestionKind {
    Class,
    Value,
    Element,
    Attribute,
}

impl SuggestionKind {
    /// The name on the port.
    pub fn as_str(self) -> &'static str {
        match self {
            SuggestionKind::Class => "class",
            SuggestionKind::Value => "value",
            SuggestionKind::Element => "element",
            SuggestionKind::Attribute => "attribute",
        }
    }
}

/// Something to write where the cursor is. `start` and `end` are the word
/// it replaces, as UTF-16 indices; they are the same when there is none.
#[derive(Clone, Debug, PartialEq)]
pub struct Suggestion {
    pub label: String,
    pub kind: SuggestionKind,
    /// A few words beside the label.
    pub detail: Option<String>,
    /// More, as Markdown.
    pub documentation: Option<String>,
    pub start: usize,
    pub end: usize,
}

/// What an editor shows about the word under the pointer, as Markdown, and
/// the word it is about, as UTF-16 indices.
#[derive(Clone, Debug, PartialEq)]
pub struct Hover {
    pub text: String,
    pub start: usize,
    pub end: usize,
}
