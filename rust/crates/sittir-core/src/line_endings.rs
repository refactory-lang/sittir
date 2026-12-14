//! Line endings: how many breaks a text holds, and the one spelling breaks take
//! once they have entered the writer. Breaks are ASCII bytes, so each scan
//! reads a text's bytes and needs no decode.

use std::borrow::Cow;

/// Whether `byte` is a break: `\r` or `\n`.
const fn breaks(byte: u8) -> bool {
    matches!(byte, b'\r' | b'\n')
}

/// The number of `\n` bytes in `text`.
#[expect(clippy::naive_bytecount, reason = "the texts counted are the whitespace between two tokens")]
pub(crate) fn newlines(text: &[u8]) -> usize {
    text.iter().filter(|&&byte| byte == b'\n').count()
}

/// The number of line breaks in `text`: `\r\n` is one, a lone `\r` is one and
/// `\n` is one. Every count of breaks (a seam's rank, a source gap's class) goes
/// through this function.
#[must_use]
pub fn logical_breaks(text: &[u8]) -> usize {
    (0..text.len()).filter(|&i| text[i] == b'\n' || (text[i] == b'\r' && text.get(i + 1) != Some(&b'\n'))).count()
}

/// `text` with every break spelled `\n`, the spelling the writer, the node map
/// and the generated tables share. Borrows when the text holds no `\r`. Source
/// text passes through it where it enters the writer, so line-start and
/// indentation decisions only ever see `\n`.
#[must_use]
pub fn to_internal(text: &[u8]) -> Cow<'_, [u8]> {
    #[cfg(test)]
    SCANS.with(|scans| scans.set(scans.get() + 1));
    if !text.contains(&b'\r') {
        return Cow::Borrowed(text);
    }
    let mut spelled = Vec::with_capacity(text.len());
    let mut bytes = text.iter().copied().peekable();
    while let Some(byte) = bytes.next() {
        if byte == b'\r' {
            bytes.next_if_eq(&b'\n');
            spelled.push(b'\n');
        } else {
            spelled.push(byte);
        }
    }
    Cow::Owned(spelled)
}

/// `text` without a `\r` that ends it. Such a `\r` is the first half of a
/// `\r\n` whose `\n` lies outside the token (a line comment's pattern takes
/// the `\r`), and the break is written by whatever follows the token, as it is
/// for a source that spells its breaks `\n`. Where the text is a slice of a
/// source, the caller applies it only when a `\n` follows in that source;
/// a text with no source (a trivia entry's content) cannot tell, and applies it.
#[must_use]
pub fn without_swallowed_cr(text: &[u8]) -> &[u8] {
    text.strip_suffix(b"\r").unwrap_or(text)
}

/// The byte range of the line of `text` that byte `at` sits on: from after the
/// break before it to the break that ends it, whichever way breaks are spelled.
#[must_use]
pub fn line_bounds(text: &[u8], at: usize) -> (usize, usize) {
    let at = at.min(text.len());
    let start = text[..at].iter().rposition(|&byte| breaks(byte)).map_or(0, |i| i + 1);
    let end = text[start..].iter().position(|&byte| breaks(byte)).map_or(text.len(), |i| start + i);
    (start, end)
}

/// How many bytes follow the last break of `text`; none when it holds no break.
#[must_use]
pub fn bytes_after_last_break(text: &[u8]) -> usize {
    text.iter().rposition(|&byte| breaks(byte)).map_or(0, |i| text.len() - i - 1)
}

/// `text`, as the writer wrote it, with every break spelled `newline`.
/// Every text enters the writer through `to_internal` or as a slice of a
/// source that holds no `\r`, so the writer's text spells each break `\n`
/// and is returned as it is, uncopied and unscanned, when `newline` is `\n`.
#[must_use]
pub fn spell(text: Vec<u8>, newline: &str) -> Vec<u8> {
    debug_assert!(!text.contains(&b'\r'), "the writer spells every break `\\n`");
    if newline == "\n" {
        return text;
    }
    let mut spelled = Vec::with_capacity(text.len());
    for byte in text {
        if byte == b'\n' {
            spelled.extend_from_slice(newline.as_bytes());
        } else {
            spelled.push(byte);
        }
    }
    spelled
}

#[cfg(test)]
thread_local! {
    /// The texts `to_internal` has scanned on this thread.
    pub(crate) static SCANS: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn breaks_are_counted_logically() {
        assert_eq!(logical_breaks(b""), 0);
        assert_eq!(logical_breaks(b"a\nb"), 1);
        assert_eq!(logical_breaks(b"a\r\nb"), 1);
        assert_eq!(logical_breaks(b"a\rb"), 1);
        assert_eq!(logical_breaks(b"\r\n\r\n"), 2);
        assert_eq!(logical_breaks(b"\r\r\n\n"), 3);
    }

    #[test]
    fn every_break_enters_as_one_spelling_and_lf_text_is_borrowed() {
        assert_eq!(&*to_internal(b"a\r\nb\rc\nd"), b"a\nb\nc\nd");
        assert_eq!(&*to_internal(b"# note\r"), b"# note\n");
        assert_eq!(&*to_internal(b"a\r\n"), b"a\n");
        assert!(matches!(to_internal(b"a\nb"), Cow::Borrowed(_)));
        assert!(matches!(to_internal(b""), Cow::Borrowed(_)));
    }

    #[test]
    fn spell_keeps_the_allocation_of_an_lf_text_under_lf() {
        let text = b"a\nb".to_vec();
        let before = text.as_ptr();
        let spelled = spell(text, "\n");
        assert_eq!(spelled, b"a\nb");
        assert_eq!(spelled.as_ptr(), before);
        assert_eq!(spell(b"a\nb\n".to_vec(), "\r\n"), b"a\r\nb\r\n");
        assert_eq!(spell(b"a\nb".to_vec(), "\r"), b"a\rb");
        assert_eq!(spell(b"ab".to_vec(), "\r\n"), b"ab");
    }

    #[test]
    fn only_a_carriage_return_that_ends_the_text_is_swallowed() {
        assert_eq!(without_swallowed_cr(b"# note\r"), b"# note");
        assert_eq!(without_swallowed_cr(b"a\rb"), b"a\rb");
        assert_eq!(without_swallowed_cr(b"a\r\n"), b"a\r\n");
        assert_eq!(without_swallowed_cr(b""), b"");
    }

    #[test]
    fn a_line_is_bounded_by_whichever_break_spells_it() {
        for ending in ["\n", "\r\n", "\r"] {
            let text = format!("ab{ending}cd{ending}ef");
            let at = text.find("cd").unwrap() + 1;
            let (start, end) = line_bounds(text.as_bytes(), at);
            assert_eq!(&text[start..end], "cd", "{ending:?}");
            assert_eq!(bytes_after_last_break(format!("{ending}    ").as_bytes()), 4, "{ending:?}");
        }
        assert_eq!(bytes_after_last_break(b"  "), 0);
        assert_eq!(line_bounds(b"", 5), (0, 0));
    }
}
