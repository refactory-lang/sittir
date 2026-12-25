//! The patterns of a condition. A pattern is written in JavaScript's dialect
//! under its `u` flag, and is matched here by the `regex` crate, whose dialect
//! gives several of the same spellings another meaning: `\w`, `\d` and `\b`
//! follow Unicode there, `$` and `.` treat line ends differently, and a class
//! takes set operations. `compile` writes each construct as the one `regex`
//! has for it, and refuses the ones it has none for.
//!
//! A condition only asks whether a pattern matches, so what a group captures
//! and how much a lazy repeat takes are never seen, and groups are written
//! without their captures.

use regex::bytes::Regex;
use std::fmt::Write;

const DIGIT: &str = "0-9";
const WORD: &str = "0-9A-Za-z_";
const SPACE: &str = r"\t-\r \x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}";
const NOT_LINE_END: &str = r"[^\n\r\x{2028}\x{2029}]";
const ANY: &str = r"[\x{0}-\x{10FFFF}]";
const NONE: &str = r"[^\x{0}-\x{10FFFF}]";
const WORD_EDGE: &str = r"(?-u:\b)";
/// `\B` under ASCII also holds between the bytes of one character, where the
/// Unicode `\b` and `\B` both fail.
const NO_WORD_EDGE: &str = r"(?:(?-u:\B)(?:\b|\B))";
/// The characters a pattern spells literally by a backslash before them.
const SYNTAX: &str = r"^$\.*+?()[]{}|/";

/// The matcher for a pattern JavaScript accepts under `u`, which answers as
/// JavaScript does on any text. Refuses, by name, a look-around, a
/// back-reference, an inline flag, a property `regex` doesn't know and a
/// pattern that grows larger than `regex` compiles.
pub fn compile(source: &str) -> Result<Regex, String> {
    let mut reader = Reader { rest: source, properties: Vec::new() };
    reader
        .translate()
        .and_then(|translated| Regex::new(&translated).map_err(|error| reader.reason(error)))
        .map_err(|reason| format!("query: the pattern /{source}/u: {reason}"))
}

/// One escape or character of a pattern: a code point, which may be half a
/// surrogate pair and then matches nothing, or the inside of a class.
enum Item {
    Point(u32),
    Set(String),
}

struct Reader<'p> {
    rest: &'p str,
    properties: Vec<String>,
}

fn refused<T>(construct: &str) -> Result<T, String> {
    Err(format!("{construct} has no native equivalent"))
}

fn malformed<T>() -> Result<T, String> {
    Err("it is not a pattern JavaScript accepts".to_string())
}

fn point(of: u32) -> String {
    char::from_u32(of).map_or_else(|| NONE.to_string(), |_| format!(r"\x{{{of:X}}}"))
}

/// The characters from `from` to `to`, without the surrogates between them,
/// which no text holds.
fn range(from: u32, to: u32) -> String {
    [(from, to.min(0xD7FF)), (from.max(0xE000), to)]
        .into_iter()
        .filter(|(from, to)| from <= to)
        .fold(String::new(), |mut out, (from, to)| {
            let _ = write!(out, r"\x{{{from:X}}}-\x{{{to:X}}}");
            out
        })
}

impl<'p> Reader<'p> {
    fn next(&mut self) -> Option<char> {
        let c = self.rest.chars().next()?;
        self.rest = &self.rest[c.len_utf8()..];
        Some(c)
    }

    fn take(&mut self, prefix: &str) -> bool {
        let rest = self.rest.strip_prefix(prefix);
        self.rest = rest.unwrap_or(self.rest);
        rest.is_some()
    }

    /// What stands before `end`, which is consumed with it.
    fn until(&mut self, end: char) -> Result<&'p str, String> {
        let Some((inside, rest)) = self.rest.split_once(end) else { return malformed() };
        self.rest = rest;
        Ok(inside)
    }

    fn hex(&mut self, digits: usize) -> Result<u32, String> {
        let Some((inside, rest)) = self.rest.split_at_checked(digits) else { return malformed() };
        self.rest = rest;
        u32::from_str_radix(inside, 16).or_else(|_| malformed())
    }

    fn translate(&mut self) -> Result<String, String> {
        let mut out = String::new();
        while let Some(c) = self.next() {
            match c {
                '^' => out += r"\A",
                '$' => out += r"\z",
                '.' => out += NOT_LINE_END,
                '[' => out += &self.class()?,
                '(' => out += self.group()?,
                '\\' => out += &self.escape()?,
                '{' => out += &self.count()?,
                ')' | '|' | '*' | '+' | '?' => out.push(c),
                ']' | '}' => return malformed(),
                _ => out += &point(c as u32),
            }
        }
        Ok(out)
    }

    fn count(&mut self) -> Result<String, String> {
        let inside = self.until('}')?;
        let (min, max) = inside.split_once(',').unwrap_or((inside, ""));
        if min.is_empty() || !min.bytes().chain(max.bytes()).all(|b| b.is_ascii_digit()) {
            return malformed();
        }
        Ok(format!("{{{inside}}}"))
    }

    fn group(&mut self) -> Result<&'static str, String> {
        if !self.take("?") || self.take(":") {
            return Ok("(?:");
        }
        for (look, construct) in [("=", "look-ahead (?="), ("!", "look-ahead (?!"), ("<=", "look-behind (?<="), ("<!", "look-behind (?<!")] {
            if self.take(look) {
                return refused(&format!("the {construct}"));
            }
        }
        if self.take("<") {
            return self.until('>').map(|_| "(?:");
        }
        match self.until(':')? {
            flags if flags.bytes().all(|b| b.is_ascii_lowercase() || b == b'-') => refused(&format!("the inline flag (?{flags}:")),
            _ => malformed(),
        }
    }

    fn escape(&mut self) -> Result<String, String> {
        if self.take("b") {
            return Ok(WORD_EDGE.to_string());
        }
        if self.take("B") {
            return Ok(NO_WORD_EDGE.to_string());
        }
        if self.take("k<") {
            return refused(&format!(r"the back-reference \k<{}>", self.until('>')?));
        }
        if self.rest.starts_with(|c: char| matches!(c, '1'..='9')) {
            let end = self.rest.find(|c: char| !c.is_ascii_digit()).unwrap_or(self.rest.len());
            return refused(&format!(r"the back-reference \{}", &self.rest[..end]));
        }
        Ok(match self.item_after_backslash()? {
            Item::Point(of) => point(of),
            Item::Set(set) => format!("[{set}]"),
        })
    }

    fn class(&mut self) -> Result<String, String> {
        let not = self.take("^");
        let mut set = String::new();
        while !self.take("]") {
            let from = self.class_item()?;
            let ranged = self.rest.starts_with('-') && !self.rest.starts_with("-]");
            let to = if ranged {
                self.take("-");
                Some(self.class_item()?)
            } else {
                None
            };
            match (from, to) {
                (Item::Point(from), Some(Item::Point(to))) if from <= to => set += &range(from, to),
                (Item::Point(of), None) => set += &range(of, of),
                (Item::Set(of), None) => set += &of,
                _ => return malformed(),
            }
        }
        Ok(match (set.is_empty(), not) {
            (true, false) => NONE.to_string(),
            (true, true) => ANY.to_string(),
            (false, _) => format!("[{}{set}]", if not { "^" } else { "" }),
        })
    }

    fn class_item(&mut self) -> Result<Item, String> {
        match self.next() {
            Some('\\') if self.take("b") => Ok(Item::Point(0x08)),
            Some('\\') if self.take("-") => Ok(Item::Point('-' as u32)),
            Some('\\') => self.item_after_backslash(),
            Some(c) => Ok(Item::Point(c as u32)),
            None => malformed(),
        }
    }

    /// The escapes that read alike inside a class and outside one.
    fn item_after_backslash(&mut self) -> Result<Item, String> {
        let Some(c) = self.next() else { return malformed() };
        Ok(match c {
            'd' => Item::Set(DIGIT.to_string()),
            'D' => Item::Set(format!("[^{DIGIT}]")),
            'w' => Item::Set(WORD.to_string()),
            'W' => Item::Set(format!("[^{WORD}]")),
            's' => Item::Set(SPACE.to_string()),
            'S' => Item::Set(format!("[^{SPACE}]")),
            'p' | 'P' if self.take("{") => {
                let property = format!(r"\{c}{{{}}}", self.until('}')?);
                self.properties.push(property.clone());
                Item::Set(property)
            }
            't' => Item::Point(0x09),
            'n' => Item::Point(0x0A),
            'v' => Item::Point(0x0B),
            'f' => Item::Point(0x0C),
            'r' => Item::Point(0x0D),
            '0' => Item::Point(0),
            'c' => match self.next() {
                Some(letter) if letter.is_ascii_alphabetic() => Item::Point(letter as u32 % 32),
                _ => return malformed(),
            },
            'x' => Item::Point(self.hex(2)?),
            'u' if self.take("{") => match u32::from_str_radix(self.until('}')?, 16) {
                Ok(of) if of <= 0x10_FFFF => Item::Point(of),
                _ => return malformed(),
            },
            'u' => Item::Point(self.code_unit()?),
            _ if SYNTAX.contains(c) => Item::Point(c as u32),
            _ => return malformed(),
        })
    }

    /// The four digits after `\u`, with the four of a second `\u` when the two
    /// are the halves of one surrogate pair.
    fn code_unit(&mut self) -> Result<u32, String> {
        let high = self.hex(4)?;
        let after = self.rest;
        if (0xD800..0xDC00).contains(&high) && self.take(r"\u") && !self.rest.starts_with('{') {
            let low = self.hex(4)?;
            if (0xDC00..0xE000).contains(&low) {
                return Ok(0x10000 + ((high - 0xD800) << 10) + (low - 0xDC00));
            }
        }
        self.rest = after;
        Ok(high)
    }

    /// Why `regex` didn't compile the translated pattern.
    fn reason(&self, error: regex::Error) -> String {
        if let Some(unknown) = self.properties.iter().find(|property| Regex::new(property).is_err()) {
            return format!("the native matcher doesn't know the property {unknown}");
        }
        match error {
            regex::Error::CompiledTooBig(limit) => format!("it grows too large to match natively, over {limit} bytes"),
            error => error.to_string().lines().last().unwrap_or_default().to_string(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::compile;

    fn matched<'t>(pattern: &str, texts: &[&'t str]) -> Vec<&'t str> {
        let matcher = compile(pattern).unwrap();
        texts.iter().copied().filter(|text| matcher.is_match(text.as_bytes())).collect()
    }

    fn refusal(pattern: &str) -> String {
        compile(pattern).unwrap_err()
    }

    #[test]
    fn word_digit_and_space_are_the_sets_javascript_names() {
        let names = ["café", "x٣", "plain"];
        assert_eq!(matched(r"^\w+$", &names), ["plain"]);
        assert_eq!(matched(r"\d", &names), [""; 0]);
        assert_eq!(matched(r"^[\p{L}\p{N}_]+$", &names), names);
        assert_eq!(matched(r"^\s$", &["\u{FEFF}", "\u{85}", "\u{2028}"]), ["\u{FEFF}", "\u{2028}"]);
    }

    #[test]
    fn a_boundary_stands_between_characters_never_inside_one() {
        let texts = ["é", "aé", "a", "🎉"];
        assert_eq!(matched(r"\b", &texts), ["aé", "a"]);
        assert_eq!(matched(r"^\B.\B$", &texts), ["é", "🎉"]);
        assert_eq!(matched(r"\B", &["a🎉b"]), [""; 0], "the bytes of the emoji hold no position");
    }

    #[test]
    fn an_end_is_the_end_of_the_text_and_a_dot_no_line_end() {
        assert_eq!(matched("a$", &["a", "a\n"]), ["a"]);
        assert_eq!(matched("^.$", &["\r", "\n", "\u{2028}", "\u{85}"]), ["\u{85}"]);
    }

    #[test]
    fn a_class_is_a_list_of_characters_without_set_operations() {
        assert_eq!(matched("^[a&&b]$", &["a", "&", "b", "c"]), ["a", "&", "b"]);
        assert_eq!(matched("[]", &["", "a"]), [""; 0]);
        assert_eq!(matched("^[^]$", &["\n", "🎉"]), ["\n", "🎉"]);
    }

    #[test]
    fn half_a_surrogate_pair_matches_nothing_and_a_whole_one_its_character() {
        assert_eq!(matched(r"\uD83C", &["🎉"]), [""; 0]);
        assert_eq!(matched(r"^\uD83C\uDF89$", &["🎉"]), ["🎉"]);
        assert_eq!(matched(r"^[\uD000-\uE000]$", &["\u{D000}", "\u{E000}", "a"]), ["\u{D000}", "\u{E000}"]);
    }

    #[test]
    fn a_construct_without_an_equal_is_refused_by_name() {
        assert_eq!(refusal("a(?=b)"), "query: the pattern /a(?=b)/u: the look-ahead (?= has no native equivalent");
        assert!(refusal("(?<!a)b").contains("the look-behind (?<!"));
        assert!(refusal(r"(a)\1").contains(r"the back-reference \1"));
        assert!(refusal(r"(?<n>a)\k<n>").contains(r"the back-reference \k<n>"));
        assert!(refusal("(?i:a)").contains("the inline flag (?i:"));
    }

    #[test]
    fn a_pattern_the_library_cannot_take_says_why() {
        assert!(refusal(r"\p{L}{1,1000}").contains("grows too large"));
        assert!(refusal(r"a\p{Nope}").contains(r"doesn't know the property \p{Nope}"));
        assert!(refusal("(a").contains("unclosed group"));
        for unfinished in [r"\", "[a", r"\u{", r"\u12", r"\x6", r"\p{", "a{2", "(?", "(?<n", "é{", r"\xé", "]", r"\-", "[b-a]"] {
            assert!(refusal(unfinished).contains("not a pattern JavaScript accepts"), "{unfinished}");
        }
    }
}
