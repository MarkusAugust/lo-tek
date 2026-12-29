//! What an element's `style` attribute says about whether it shows: its
//! `display` and its `visibility`.
//!
//! Only the attribute is read, never a style sheet, so a class that hides
//! is not known here. The attribute is a list of declarations, and it is
//! read as CSS reads one (CSS Syntax 3, "parse a list of declarations"),
//! with cssparser: the names in any case, comments and escapes, a string
//! or a block that holds a `;`, `!important`, and a declaration that is not
//! valid, which is dropped. Of the valid ones the last wins, unless an
//! earlier one is `!important`. A search for `display:none` in the text
//! found it in a string and missed `DISPLAY : NONE` (blind tester,
//! 2026-12-18). What Chromium does was asked with `checkVisibility()` on
//! the cases in the tests (2026-12-29).

use cssparser::{
    AtRuleParser, CowRcStr, DeclarationParser, ParseError, ParseErrorKind, Parser, ParserState,
    QualifiedRuleParser, RuleBodyItemParser, RuleBodyParser, Token,
};

/// What `display` says.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Display {
    /// `none`: the element and all in it are not rendered.
    None,
    /// Any other valid value. It shows an element that `hidden`, a closed
    /// popover or a closed `<dialog>` would hide, since those hide it with
    /// `display: none` from the browser's own style sheet.
    Shown,
    /// A value from `var()`, which the core cannot compute.
    Unknown,
}

/// What `visibility` says. The property is inherited, so one in the element
/// decides for what is in it, unless that says otherwise.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Visibility {
    Hidden,
    Visible,
    /// `inherit`, `unset` or `revert`: what the parent has.
    Inherited,
    Unknown,
}

/// The declarations that decide, `None` where the attribute has none.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Inline {
    pub display: Option<Display>,
    pub visibility: Option<Visibility>,
}

/// The values `display` takes, alone or as two or three of them, as
/// `block flow`. Documented: CSS Display 3, www.w3.org/TR/css-display-3/,
/// read 2026-12-29, with the prefixed boxes Chromium still reads.
const DISPLAY: &[&str] = &[
    "block",
    "inline",
    "run-in",
    "flow",
    "flow-root",
    "table",
    "flex",
    "grid",
    "ruby",
    "math",
    "list-item",
    "contents",
    "inline-block",
    "inline-table",
    "inline-flex",
    "inline-grid",
    "table-row-group",
    "table-header-group",
    "table-footer-group",
    "table-row",
    "table-cell",
    "table-column-group",
    "table-column",
    "table-caption",
    "ruby-base",
    "ruby-text",
    "ruby-base-container",
    "ruby-text-container",
    "-webkit-box",
    "-webkit-inline-box",
];

/// The keywords every property takes.
const GLOBAL: &[&str] = &["inherit", "initial", "unset", "revert", "revert-layer"];

enum Declaration {
    Display(Display, bool),
    Visibility(Visibility, bool),
}

/// The keywords of a value, lower-cased, and whether it ends in
/// `!important`. `None` when it is not a list of keywords, and `Some` with
/// no keywords when it uses `var()`.
fn keywords(input: &mut Parser) -> Option<(Vec<String>, bool, bool)> {
    let mut words = Vec::new();
    let mut important = false;
    let mut var = false;
    while let Ok(token) = input.next() {
        match token {
            _ if important => return None,
            Token::Ident(word) => words.push(word.to_ascii_lowercase()),
            Token::Function(name) if name.eq_ignore_ascii_case("var") => {
                var = true;
                // The block of the function is skipped with the next token.
            }
            Token::Delim('!') => {
                input.expect_ident_matching("important").ok()?;
                important = true;
            }
            _ => return None,
        }
    }
    Some((words, important, var))
}

struct Reader;

impl<'i> DeclarationParser<'i> for Reader {
    type Declaration = Option<Declaration>;
    type Error = ();

    fn parse_value(
        &mut self,
        name: CowRcStr<'i>,
        input: &mut Parser<'i>,
        _start: &ParserState,
    ) -> Result<Self::Declaration, ParseError<()>> {
        let invalid = || ParseError {
            kind: ParseErrorKind::Custom(()),
        };
        let display = name.eq_ignore_ascii_case("display");
        if !display && !name.eq_ignore_ascii_case("visibility") {
            return Ok(None);
        }
        let Some((words, important, var)) = keywords(input) else {
            return Err(invalid());
        };
        let word = |w: &str| words.len() == 1 && words[0] == w;
        if var {
            return Ok(Some(if display {
                Declaration::Display(Display::Unknown, important)
            } else {
                Declaration::Visibility(Visibility::Unknown, important)
            }));
        }
        if display {
            let value = if word("none") {
                Display::None
            } else if (words.len() == 1 && GLOBAL.contains(&words[0].as_str()))
                || (!words.is_empty()
                    && words.len() <= 3
                    && words.iter().all(|w| DISPLAY.contains(&w.as_str())))
            {
                Display::Shown
            } else {
                return Err(invalid());
            };
            return Ok(Some(Declaration::Display(value, important)));
        }
        let value = if word("hidden") || word("collapse") {
            Visibility::Hidden
        } else if word("visible") || word("initial") {
            Visibility::Visible
        } else if word("inherit") || word("unset") || word("revert") || word("revert-layer") {
            Visibility::Inherited
        } else {
            return Err(invalid());
        };
        Ok(Some(Declaration::Visibility(value, important)))
    }
}

impl<'i> AtRuleParser<'i> for Reader {
    type Prelude = ();
    type AtRule = Option<Declaration>;
    type Error = ();
}

impl<'i> QualifiedRuleParser<'i> for Reader {
    type Prelude = ();
    type QualifiedRule = Option<Declaration>;
    type Error = ();
}

impl<'i> RuleBodyItemParser<'i, Option<Declaration>, ()> for Reader {
    fn parse_declarations(&self) -> bool {
        true
    }

    fn parse_qualified(&self) -> bool {
        false
    }
}

/// The `display` and `visibility` a `style` attribute gives, read from its
/// value with the references already read.
pub(crate) fn read(style: &str) -> Inline {
    let mut parser = Parser::new(style);
    let mut reader = Reader;
    let mut out = Inline::default();
    let (mut display_important, mut visibility_important) = (false, false);
    for item in RuleBodyParser::new(&mut parser, &mut reader).flatten() {
        match item {
            Some(Declaration::Display(value, important)) if important || !display_important => {
                out.display = Some(value);
                display_important = important;
            }
            Some(Declaration::Visibility(value, important))
                if important || !visibility_important =>
            {
                out.visibility = Some(value);
                visibility_important = important;
            }
            _ => {}
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn display(style: &str) -> Option<Display> {
        read(style).display
    }

    #[test]
    fn reads_display_as_css_reads_a_declaration() {
        assert_eq!(display("display:none"), Some(Display::None));
        assert_eq!(display("DISPLAY : NONE !important"), Some(Display::None));
        assert_eq!(display("display:none!IMPORTANT"), Some(Display::None));
        assert_eq!(display("display:/* x */none"), Some(Display::None));
        assert_eq!(display(r"display:\6e one"), Some(Display::None));
        assert_eq!(display("color:red;display:none"), Some(Display::None));
        assert_eq!(display("content:'a;b';display:none"), Some(Display::None));
        assert_eq!(display("x:{;};display:none"), Some(Display::None));
        assert_eq!(display("display:none;display:block"), Some(Display::Shown));
        assert_eq!(display("display:block;display:none"), Some(Display::None));
        assert_eq!(
            display("display:none !important;display:block"),
            Some(Display::None)
        );
        assert_eq!(
            display("display:none;display:nonsense"),
            Some(Display::None)
        );
        assert_eq!(display("display:block flow"), Some(Display::Shown));
        assert_eq!(display("display:revert"), Some(Display::Shown));
        assert_eq!(display("display:var(--a)"), Some(Display::Unknown));
        assert_eq!(display("display:none}"), None);
        assert_eq!(display("display:none important"), None);
        assert_eq!(display("content:'display:none'"), None);
        assert_eq!(display("--display:none"), None);
        assert_eq!(display(""), None);
    }

    #[test]
    fn reads_visibility() {
        let v = |style: &str| read(style).visibility;
        assert_eq!(v("visibility:hidden"), Some(Visibility::Hidden));
        assert_eq!(v("visibility: Collapse"), Some(Visibility::Hidden));
        assert_eq!(v("visibility:visible"), Some(Visibility::Visible));
        assert_eq!(v("visibility:inherit"), Some(Visibility::Inherited));
        assert_eq!(
            v("visibility:hidden;visibility:bogus"),
            Some(Visibility::Hidden)
        );
        assert_eq!(v("display:none"), None);
    }
}
