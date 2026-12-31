//! Line endings: how many breaks a text holds, how a source spells the ones
//! outside its tokens, and the spelling layout takes in the writer (`\n`) and
//! in a render's output (its newline). Breaks are ASCII bytes, so each scan
//! reads a text's bytes and needs no decode.

use std::borrow::Cow;

/// Whether `byte` is a break: `\r` or `\n`.
pub(crate) const fn is_break(byte: u8) -> bool {
    matches!(byte, b'\r' | b'\n')
}

/// Whether `text` holds a break (`is_break`), in one pass over it.
pub(crate) fn holds_break(text: &[u8]) -> bool {
    let (chunks, rest) = text.as_chunks::<16>();
    chunks.iter().any(|chunk| chunk.iter().fold(false, |found, &byte| found | is_break(byte))) || rest.iter().any(|&byte| is_break(byte))
}

/// Each line break of `text`, by the offset it starts at and the bytes it
/// takes: two for a `\r\n`, one for a lone `\r` and for a `\n`.
pub(crate) fn breaks(text: &[u8]) -> impl Iterator<Item = (usize, usize)> + '_ {
    let mut at = 0;
    std::iter::from_fn(move || {
        let found = at + text.get(at..)?.iter().position(|&byte| is_break(byte))?;
        let len = if text[found] == b'\r' && text.get(found + 1) == Some(&b'\n') { 2 } else { 1 };
        at = found + len;
        Some((found, len))
    })
}

/// How a source spells its line breaks outside tokens
/// (`BreakSpelling::outside`): each `\n`, each `\r\n`, or anything else (a
/// lone `\r`, or more than one spelling). A break inside a token never
/// counts, save the last ones of a text that ends in layout
/// (`ends_in_layout`); a `\r` a token swallows before a `\n` outside it
/// begins a break outside it. A source with no break outside its tokens
/// spells them `\n`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BreakSpelling {
    Lf,
    Crlf,
    Other,
}

impl BreakSpelling {
    /// The spelling of the breaks of `text` whose last byte lies at no
    /// offset of `inside`, which come sorted: those of its tokens
    /// (`byte_facts::ByteFacts::breaks`).
    pub(crate) fn outside(text: &[u8], inside: impl Iterator<Item = usize>) -> Self {
        let mut inside = inside.peekable();
        let (mut lf, mut crlf) = (false, false);
        for (at, len) in breaks(text) {
            while inside.next_if(|&token| token < at + len - 1).is_some() {}
            if inside.peek() == Some(&(at + len - 1)) {
                continue;
            }
            match (len, text[at]) {
                (2, _) => crlf = true,
                (_, b'\n') => lf = true,
                _ => return Self::Other,
            }
            if lf && crlf {
                return Self::Other;
            }
        }
        if crlf {
            Self::Crlf
        } else {
            Self::Lf
        }
    }

    /// Whether every break outside tokens of a source spelled so is already
    /// spelled `newline`: a slice of it goes out as it is.
    pub(crate) fn agrees(self, newline: &str) -> bool {
        matches!((self, newline), (Self::Lf, "\n") | (Self::Crlf, "\r\n"))
    }
}

/// `text` without the run of line breaks that ends it.
pub(crate) fn before_last_breaks(text: &[u8]) -> &[u8] {
    &text[..text.iter().rposition(|&byte| !is_break(byte)).map_or(0, |at| at + 1)]
}

/// How many line breaks in a row end `text`, each spelled `\n` or `\r\n`, and
/// whether it holds nothing else.
pub(crate) fn ending_breaks(text: &[u8]) -> (u8, bool) {
    let mut rest = text;
    let mut count = 0_u8;
    while let Some(before) = rest.strip_suffix(b"\n") {
        rest = before.strip_suffix(b"\r").unwrap_or(before);
        count = count.saturating_add(1);
    }
    (count, rest.is_empty())
}

/// Where the line break of `source` that `at` lies inside of starts: a
/// `\r\n` is one break, so the offset between its two bytes lies inside it;
/// `at` anywhere else.
pub(crate) fn break_start(source: &[u8], at: usize) -> usize {
    if source.get(at) == Some(&b'\n') && at > 0 && source[at - 1] == b'\r' {
        at - 1
    } else {
        at
    }
}

/// A text as the writer takes it: its bytes, and the ranges of the line
/// breaks in them that keep their bytes and hold a `\n`, any other `\n`
/// layout; none for a text that goes out as it is.
pub(crate) type Taken<'t> = (Cow<'t, [u8]>, Option<Vec<std::ops::Range<usize>>>);

/// `text`, which ends in layout, as the writer takes it: the run of line
/// breaks that ends it is layout, spelled `\n` each, and any other break in
/// it keeps its bytes. That is the text of an entry of a side, which ends
/// its line, and of a kind whose last line breaks take the render's newline
/// (`options::KindFlags::LAYOUT_BREAKS`).
pub(crate) fn ends_in_layout(text: &[u8]) -> Taken<'_> {
    let kept = before_last_breaks(text);
    if kept.len() == text.len() {
        return (Cow::Borrowed(text), None);
    }
    if !text.contains(&b'\r') && !kept.contains(&b'\n') {
        return (Cow::Borrowed(text), Some(Vec::new()));
    }
    let inside: Vec<u32> = breaks(kept).map(|(at, len)| crate::types::narrow(at + len - 1)).collect();
    let (mut out, mut exact) = (Vec::with_capacity(text.len()), Vec::new());
    layout_spelled_lf(text, 0, &inside, &mut out, &mut exact);
    (Cow::Owned(out), Some(exact))
}

/// Appends `text`, the bytes of a source from its offset `base`, to `out`:
/// each line break outside a token (one whose last byte's offset `inside`
/// does not hold) spelled `\n`, the layout spelling of the writer, and each
/// inside a token as it is, the range in `out` of each such break that holds
/// a `\n` pushed to `exact`. A scan to respell (`SCANS`).
pub(crate) fn layout_spelled_lf(text: &[u8], base: usize, inside: &[u32], out: &mut Vec<u8>, exact: &mut Vec<std::ops::Range<usize>>) {
    #[cfg(test)]
    SCANS.with(|scans| scans.set(scans.get() + 1));
    let mut copied = 0;
    for (at, len) in breaks(text) {
        out.extend_from_slice(&text[copied..at]);
        if inside.binary_search(&crate::types::narrow(base + at + len - 1)).is_ok() {
            if text[at + len - 1] == b'\n' {
                exact.push(out.len()..out.len() + len);
            }
            out.extend_from_slice(&text[at..at + len]);
        } else {
            out.push(b'\n');
        }
        copied = at + len;
    }
    out.extend_from_slice(&text[copied..]);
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
    breaks(text).count()
}

/// `text` with every break spelled `\n`, the spelling the writer, the node map
/// and the generated tables share for layout. Borrows when the text holds no
/// `\r`. The whitespace a source spells beside a text passes through it where
/// it enters the writer; a token's bytes never do.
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
/// for a source that spells its breaks `\n`. For a text with no source, which
/// cannot tell what follows; a slice of one asks its source (`break_start`).
#[must_use]
pub fn without_swallowed_cr(text: &[u8]) -> &[u8] {
    text.strip_suffix(b"\r").unwrap_or(text)
}

/// How many bytes at the start of `bytes` spell `text`, a break of either
/// matching any break of the other; none where they differ.
#[cfg(feature = "arena")]
pub(crate) fn spelled_at_start(bytes: &[u8], text: &[u8]) -> Option<usize> {
    let break_len = |text: &[u8]| match text {
        [b'\r', b'\n', ..] => 2,
        [b'\r' | b'\n', ..] => 1,
        _ => 0,
    };
    let (mut at, mut read) = (0, 0);
    while let Some(byte) = text.get(read) {
        match (break_len(&text[read..]), break_len(bytes.get(at..)?)) {
            (0, 0) if bytes.get(at) == Some(byte) => (at, read) = (at + 1, read + 1),
            (0, _) | (_, 0) => return None,
            (len, there) => (at, read) = (at + there, read + len),
        }
    }
    Some(at)
}

/// The byte range of the line of `text` that byte `at` sits on: from after the
/// break before it to the break that ends it, whichever way breaks are spelled.
#[must_use]
pub fn line_bounds(text: &[u8], at: usize) -> (usize, usize) {
    let at = at.min(text.len());
    let start = text[..at].iter().rposition(|&byte| is_break(byte)).map_or(0, |i| i + 1);
    let end = text[start..].iter().position(|&byte| is_break(byte)).map_or(text.len(), |i| start + i);
    (start, end)
}

/// How many bytes follow the last break of `text`; none when it holds no break.
#[must_use]
pub fn bytes_after_last_break(text: &[u8]) -> usize {
    text.iter().rposition(|&byte| is_break(byte)).map_or(0, |i| text.len() - i - 1)
}

/// Appends `text`, layout whose breaks are spelled `\n`, to `out` with each
/// break spelled `newline`: what a render's output does with layout as it
/// appends it (`output::Output::text`).
pub(crate) fn spell_into(out: &mut Vec<u8>, text: &[u8], newline: &[u8]) {
    let mut copied = 0;
    while let Some(found) = text[copied..].iter().position(|&byte| byte == b'\n') {
        out.extend_from_slice(&text[copied..copied + found]);
        out.extend_from_slice(newline);
        copied += found + 1;
    }
    out.extend_from_slice(&text[copied..]);
}

#[cfg(test)]
thread_local! {
    /// The texts scanned on this thread to respell their breaks
    /// (`to_internal`, `layout_spelled_lf`).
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
    fn the_breaks_a_text_ends_with_are_counted_in_either_spelling() {
        assert_eq!(ending_breaks(b""), (0, true));
        assert_eq!(ending_breaks(b"a"), (0, false));
        assert_eq!(ending_breaks(b"a\n\n"), (2, false));
        assert_eq!(ending_breaks(b"a\r\n\r\n"), (2, false));
        assert_eq!(ending_breaks(b"\n\r\n"), (2, true));
        assert_eq!(ending_breaks(b"\r"), (0, false));
    }

    #[cfg(feature = "arena")]
    #[test]
    fn a_text_is_found_spelled_with_other_breaks() {
        assert_eq!(spelled_at_start(b"/// c\nfn", b"/// c\r\n"), Some(6));
        assert_eq!(spelled_at_start(b"/// c\r\nfn", b"/// c\n"), Some(7));
        assert_eq!(spelled_at_start(b"a\n\nb", b"a\r\n\r\nb"), Some(4));
        assert_eq!(spelled_at_start(b"ab", b"a"), Some(1));
        assert_eq!(spelled_at_start(b"a", b"ab"), None);
        assert_eq!(spelled_at_start(b"a\nb", b"a\n\nb"), None);
        assert_eq!(spelled_at_start(b"a b", b"a\nb"), None);
        assert_eq!(spelled_at_start(b"", b""), Some(0));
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
    fn layout_appended_takes_the_newline_for_each_lf() {
        let spelled = |text: &[u8], newline: &[u8]| {
            let mut out = b">".to_vec();
            spell_into(&mut out, text, newline);
            out
        };
        assert_eq!(spelled(b"a\nb", b"\n"), b">a\nb");
        assert_eq!(spelled(b"a\nb\n", b"\r\n"), b">a\r\nb\r\n");
        assert_eq!(spelled(b"a\nb", b"\r"), b">a\rb");
        assert_eq!(spelled(b"ab", b"\r\n"), b">ab");
    }

    #[test]
    fn only_a_carriage_return_that_ends_the_text_is_swallowed() {
        assert_eq!(without_swallowed_cr(b"# note\r"), b"# note");
        assert_eq!(without_swallowed_cr(b"a\rb"), b"a\rb");
        assert_eq!(without_swallowed_cr(b"a\r\n"), b"a\r\n");
        assert_eq!(without_swallowed_cr(b""), b"");
    }

    #[test]
    fn a_source_s_spelling_is_that_of_its_breaks_outside_tokens() {
        assert_eq!(BreakSpelling::outside(b"a\nb\n", std::iter::empty()), BreakSpelling::Lf);
        assert_eq!(BreakSpelling::outside(b"a\r\nb\r\n", std::iter::empty()), BreakSpelling::Crlf);
        assert_eq!(BreakSpelling::outside(b"a\r\nb\n", std::iter::empty()), BreakSpelling::Other);
        assert_eq!(BreakSpelling::outside(b"a\rb", std::iter::empty()), BreakSpelling::Other);
        assert_eq!(BreakSpelling::outside(b"ab", std::iter::empty()), BreakSpelling::Lf, "no break outside tokens");
        assert_eq!(BreakSpelling::outside(b"a\n'\r\n'\n", [4].into_iter()), BreakSpelling::Lf, "a CRLF inside a token never counts");
        assert_eq!(BreakSpelling::outside(b"a\r\n'\n\r'\r\n", [4, 5].into_iter()), BreakSpelling::Crlf);
        assert!(BreakSpelling::Lf.agrees("\n") && BreakSpelling::Crlf.agrees("\r\n"));
        assert!(!BreakSpelling::Lf.agrees("\r\n") && !BreakSpelling::Crlf.agrees("\n") && !BreakSpelling::Other.agrees("\n") && !BreakSpelling::Other.agrees("\r\n"));
    }

    #[test]
    fn a_text_holds_a_break_where_any_of_its_bytes_is_one() {
        let long = |at: usize, byte: u8| {
            let mut text = vec![b'x'; 40];
            text[at] = byte;
            text
        };
        assert!(!holds_break(b"") && !holds_break(&[b'x'; 40]));
        assert!([3, 20, 39].iter().all(|&at| holds_break(&long(at, b'\n')) && holds_break(&long(at, b'\r'))), "in a chunk of sixteen and in what is left after them");
    }

    #[test]
    fn a_crlf_is_one_break_and_a_lone_cr_another() {
        assert_eq!(breaks(b"a\r\nb\rc\n").collect::<Vec<_>>(), [(1, 2), (4, 1), (6, 1)]);
    }

    #[test]
    fn an_offset_between_the_two_bytes_of_a_break_lies_inside_it() {
        let source = b"a\r\nb\nc\r";
        let starts: Vec<usize> = (0..=source.len()).map(|at| break_start(source, at)).collect();
        assert_eq!(starts, [0, 1, 1, 3, 4, 5, 6, 7]);
        assert_eq!((break_start(b"\n", 0), break_start(b"", 0), break_start(b"\r\n", 2)), (0, 0, 2));
    }

    #[test]
    fn a_text_that_ends_in_layout_gives_up_its_last_breaks_alone() {
        fn taken(text: &str) -> (String, Option<Vec<std::ops::Range<usize>>>) {
            let (text, exact) = ends_in_layout(text.as_bytes());
            (String::from_utf8(text.into_owned()).unwrap(), exact)
        }
        let layout = |text: &str| (text.to_owned(), Some(Vec::new()));
        assert_eq!(taken("// a"), ("// a".to_owned(), None));
        assert_eq!(taken("// a\rb"), ("// a\rb".to_owned(), None), "a lone `\\r` it holds is a byte of the text");
        assert_eq!((taken("\n"), taken("\r\n\r\n"), taken("# a\r")), (layout("\n"), layout("\n\n"), layout("# a\n")));
        assert_eq!(taken("#if a \\\r\n b\r\n"), ("#if a \\\r\n b\n".to_owned(), Some(std::iter::once(7..9).collect())), "a line continuation in it stays");
        assert_eq!(taken("#if a \\\n b\n"), ("#if a \\\n b\n".to_owned(), Some(std::iter::once(7..8).collect())));
        assert!(matches!(ends_in_layout(b"\n\n"), (Cow::Borrowed(_), Some(ref exact)) if exact.is_empty()));
    }

    #[test]
    fn layout_takes_the_writer_s_spelling_and_a_token_s_breaks_keep_theirs() {
        let (mut out, mut exact) = (Vec::new(), Vec::new());
        layout_spelled_lf(b"a\r\n'1\r\n2\r3\n'\rb", 10, &[16, 18, 20], &mut out, &mut exact);
        assert_eq!(out, b"a\n'1\r\n2\r3\n'\nb");
        assert_eq!(exact, [4..6, 9..10], "the ranges of the token's breaks that hold a `\\n`");
        let mut spelled = Vec::new();
        spell_into(&mut spelled, b"a\nb\n", b"\r\n");
        assert_eq!(spelled, b"a\r\nb\r\n");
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
