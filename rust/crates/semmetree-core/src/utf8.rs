//! Text as native reads it: UTF-8 bytes that no read checks. A builder
//! chunk JavaScript writes may hold any bytes, so a reader that needs
//! characters decodes them here, a bad sequence read as U+FFFD, the
//! character V8 gives it when the text crosses to JavaScript. Each decode
//! reads only the characters it is asked for.

/// The character a bad UTF-8 sequence reads as.
pub const REPLACEMENT: char = char::REPLACEMENT_CHARACTER;

/// Whether `byte` continues a UTF-8 sequence rather than starting one.
const fn continues(byte: u8) -> bool {
    byte & 0xC0 == 0x80
}

/// Whether byte `at` of `bytes` starts a character or ends `bytes`: no
/// UTF-8 continuation byte, as `str::is_char_boundary` has it.
pub(crate) fn is_boundary(bytes: &[u8], at: usize) -> bool {
    bytes.get(at).map_or(at == bytes.len(), |&byte| !continues(byte))
}

/// The bytes `range` covers in `bytes`, or `None` when it is no character
/// range of them: reversed, past their end, or starting or ending inside a
/// character's bytes, as `str::get` refuses a range.
#[must_use]
pub fn span(bytes: &[u8], range: std::ops::Range<usize>) -> Option<&[u8]> {
    (is_boundary(bytes, range.start) && is_boundary(bytes, range.end)).then(|| bytes.get(range)).flatten()
}

/// The first character of `bytes` and the bytes it takes: a bad sequence
/// reads as `REPLACEMENT` and takes the bytes `str::from_utf8` reports for
/// it, as `String::from_utf8_lossy` and V8 replace them.
#[must_use]
pub fn next_char(bytes: &[u8]) -> Option<(char, usize)> {
    let &first = bytes.first()?;
    if first.is_ascii() {
        return Some((char::from(first), 1));
    }
    let head = &bytes[..bytes.len().min(4)];
    let valid = match std::str::from_utf8(head) {
        Ok(valid) => valid,
        Err(error) if error.valid_up_to() > 0 => std::str::from_utf8(&head[..error.valid_up_to()]).ok()?,
        Err(error) => return Some((REPLACEMENT, error.error_len().map_or(head.len(), usize::from))),
    };
    valid.chars().next().map(|char| (char, char.len_utf8()))
}

/// The last character of `bytes` and the bytes it takes: a sequence that
/// does not end it as one whole character reads as `REPLACEMENT`, taking
/// its last byte.
#[must_use]
pub fn last_char(bytes: &[u8]) -> Option<(char, usize)> {
    let &last = bytes.last()?;
    if last.is_ascii() {
        return Some((char::from(last), 1));
    }
    let mut start = bytes.len() - 1;
    while start > bytes.len().saturating_sub(4) && continues(bytes[start]) {
        start -= 1;
    }
    let tail = std::str::from_utf8(&bytes[start..]).ok().and_then(|tail| tail.chars().next_back());
    Some(tail.map_or((REPLACEMENT, 1), |char| (char, char.len_utf8())))
}

/// The characters of `bytes`, in order, each bad sequence read as
/// `REPLACEMENT` (`next_char`).
pub fn chars(mut bytes: &[u8]) -> impl Iterator<Item = char> + '_ {
    std::iter::from_fn(move || {
        let (char, len) = next_char(bytes)?;
        bytes = &bytes[len..];
        Some(char)
    })
}

/// `bytes` past the whitespace it starts with, whitespace as
/// `char::is_whitespace` has it, the rule `str::trim_start` keeps.
#[must_use]
pub fn trim_start(mut bytes: &[u8]) -> &[u8] {
    while let Some((_, len)) = next_char(bytes).filter(|(char, _)| char.is_whitespace()) {
        bytes = &bytes[len..];
    }
    bytes
}

/// `bytes` short of the whitespace it ends with, as `str::trim_end` has it.
#[must_use]
pub fn trim_end(mut bytes: &[u8]) -> &[u8] {
    while let Some((_, len)) = last_char(bytes).filter(|(char, _)| char.is_whitespace()) {
        bytes = &bytes[..bytes.len() - len];
    }
    bytes
}

/// `bytes` as an owned string, each bad sequence replaced with
/// `REPLACEMENT` (`String::from_utf8_lossy`): the one way native makes a
/// `String` from a chunk's bytes.
#[must_use]
pub fn string(bytes: &[u8]) -> String {
    String::from_utf8_lossy(bytes).into_owned()
}

/// Text as the one that holds it names it: a `str` native owns, UTF-8 by
/// construction and never checked again, or a chunk's bytes, which no write
/// checked. A `String` made from it copies a `str` as it is and reads a
/// chunk's bytes through `string`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Text<'t> {
    Str(&'t str),
    Bytes(&'t [u8]),
}

impl<'t> Text<'t> {
    /// The text's bytes.
    #[must_use]
    pub const fn as_bytes(self) -> &'t [u8] {
        match self {
            Self::Str(text) => text.as_bytes(),
            Self::Bytes(bytes) => bytes,
        }
    }

    /// The `str` native owns, or `None` for a chunk's bytes.
    #[must_use]
    pub const fn as_str(self) -> Option<&'t str> {
        match self {
            Self::Str(text) => Some(text),
            Self::Bytes(_) => None,
        }
    }

    /// Whether it holds no bytes.
    #[must_use]
    pub const fn is_empty(self) -> bool {
        self.as_bytes().is_empty()
    }

    /// The text `range` covers. A `str` keeps its form where the range
    /// starts and ends on its characters (`str::get`), and reads as bytes
    /// where it splits one.
    ///
    /// # Panics
    ///
    /// For a range past the text's end or reversed, as indexing does.
    #[must_use]
    pub fn slice(self, range: std::ops::Range<usize>) -> Self {
        match self {
            Self::Str(text) => text.get(range.clone()).map_or_else(|| Self::Bytes(&text.as_bytes()[range]), Self::Str),
            Self::Bytes(bytes) => Self::Bytes(&bytes[range]),
        }
    }

    /// The text as an owned `String`: a `str`'s copy, or a chunk's bytes
    /// through `string`.
    #[must_use]
    pub fn owned(self) -> String {
        match self {
            Self::Str(text) => text.to_owned(),
            Self::Bytes(bytes) => string(bytes),
        }
    }
}

impl<'t> From<&'t str> for Text<'t> {
    fn from(text: &'t str) -> Self {
        Self::Str(text)
    }
}

impl<'t> From<&'t String> for Text<'t> {
    fn from(text: &'t String) -> Self {
        Self::Str(text)
    }
}

impl<'t> From<&'t [u8]> for Text<'t> {
    fn from(bytes: &'t [u8]) -> Self {
        Self::Bytes(bytes)
    }
}

impl AsRef<[u8]> for Text<'_> {
    fn as_ref(&self) -> &[u8] {
        self.as_bytes()
    }
}

/// `string` of owned bytes, which keeps their buffer when every sequence is
/// UTF-8.
#[must_use]
pub fn into_string(bytes: Vec<u8>) -> String {
    String::from_utf8(bytes).unwrap_or_else(|error| string(error.as_bytes()))
}

/// `bytes` with the whitespace at both its ends taken off, as `str::trim`
/// has it.
#[must_use]
pub fn trim(bytes: &[u8]) -> &[u8] {
    trim_end(trim_start(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_edge_character_decodes_ascii_wide_and_bad_sequences_as_utf8_lossy_reads_them() {
        for text in [&b"a"[..], "é".as_bytes(), "名".as_bytes(), "🦀".as_bytes(), b"\xff", b"\xe2\x82", b"\xe2\x82a", b"a\x80", "é\u{80}".as_bytes(), b"\xc3\xa9\x80"] {
            let lossy: Vec<char> = String::from_utf8_lossy(text).chars().collect();
            assert_eq!(next_char(text).map(|(char, _)| char), lossy.first().copied(), "{text:?}");
            assert_eq!(last_char(text).map(|(char, _)| char), lossy.last().copied(), "{text:?}");
            assert_eq!(chars(text).collect::<Vec<_>>(), lossy, "{text:?}");
        }
        assert_eq!(next_char(b""), None);
        assert_eq!(last_char(b""), None);
    }

    #[test]
    fn a_trim_takes_off_the_whitespace_str_trim_takes_off() {
        for text in ["", "  ", " a ", "\u{a0}a\u{3000}", "\n\t名 \u{2028}", "a"] {
            assert_eq!(trim(text.as_bytes()), text.trim().as_bytes(), "{text:?}");
            assert_eq!(trim_start(text.as_bytes()), text.trim_start().as_bytes(), "{text:?}");
            assert_eq!(trim_end(text.as_bytes()), text.trim_end().as_bytes(), "{text:?}");
        }
        assert_eq!(trim(b" \xff "), b"\xff");
    }
}
