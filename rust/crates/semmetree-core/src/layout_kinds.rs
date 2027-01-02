//! The gap kinds a seam or a leaf's edge speaks of, as an 8-bit set. Indent
//! and dedent are depth moves, outside the set.

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub struct LayoutKinds(pub u8);

impl LayoutKinds {
    pub const NONE: Self = Self(0);
    pub const TIGHT: Self = Self(1);
    pub const SPACE: Self = Self(1 << 1);
    pub const TAB: Self = Self(1 << 2);
    pub const NEWLINE: Self = Self(1 << 3);
    pub const BLANKLINE: Self = Self(1 << 4);
    pub const DOUBLE_BLANKLINE: Self = Self(1 << 5);
    pub const ALL: Self = Self(0x3f);
    /// Every kind that writes text, which a word boundary may be spelled with.
    pub const SEPARATING: Self = Self(0x3e);
    /// The kinds that break the line.
    pub const BREAKING: Self = Self(0x38);

    #[must_use]
    pub const fn from_bits(bits: u8) -> Self {
        Self(bits)
    }

    #[must_use]
    pub const fn has(self, other: Self) -> bool {
        self.0 & other.0 != 0
    }

    #[must_use]
    pub const fn and(self, other: Self) -> Self {
        Self(self.0 & other.0)
    }

    #[must_use]
    pub const fn is_empty(self) -> bool {
        self.0 == 0
    }

    /// Whether the set names kinds that break the line and none that keeps it,
    /// so that a gap it speaks for can't stay on one line.
    #[must_use]
    pub const fn only_breaks(self) -> bool {
        self.0 != 0 && self.0 & (Self::TIGHT.0 | Self::SPACE.0 | Self::TAB.0) == 0
    }

    #[must_use]
    pub const fn is_single(self) -> bool {
        self.0 != 0 && self.0.is_power_of_two()
    }

    /// The narrowest kind of the set: the lowest bit, since the bits run from
    /// the empty gap up through wider whitespace.
    #[must_use]
    pub const fn narrowest(self) -> Self {
        Self(self.0 & self.0.wrapping_neg())
    }

    /// The widest kind of the set: the highest bit.
    #[must_use]
    pub const fn widest(self) -> Self {
        match self.0.checked_ilog2() {
            Some(bit) => Self(1 << bit),
            None => Self::NONE,
        }
    }

    /// The bits a layout code takes (`code`).
    pub const CODE_BITS: u32 = 3;

    /// One kind as a code of `CODE_BITS` bits: 0 for none, else its bit's
    /// place from the narrowest kind up, from 1, so a wider kind has the
    /// larger code. A set of more than one kind has none.
    #[must_use]
    pub const fn code(self) -> Option<u32> {
        match self.0 {
            0 => Some(0),
            bits if bits.is_power_of_two() && bits <= Self::DOUBLE_BLANKLINE.0 => Some(bits.trailing_zeros() + 1),
            _ => None,
        }
    }

    /// The kind a code of `CODE_BITS` bits names (`code`); none past the
    /// widest kind.
    #[must_use]
    pub const fn of_code(code: u32) -> Option<Self> {
        match code {
            0 => Some(Self::NONE),
            #[allow(clippy::cast_possible_truncation, reason = "a code past the widest kind is refused above")]
            1..=6 => Some(Self(1 << (code - 1) as u8)),
            _ => None,
        }
    }

    /// The seam rank of one kind: a run of spaces, then no whitespace at all,
    /// then a run by how many lines it breaks. See [`crate::spacing::SeamRank`].
    #[must_use]
    pub fn rank(self) -> usize {
        match self {
            Self::TIGHT => 2,
            Self::NEWLINE => 3,
            Self::BLANKLINE => 4,
            Self::DOUBLE_BLANKLINE => 5,
            _ => 1,
        }
    }

    /// Whether the one kind breaks the line.
    #[must_use]
    pub const fn breaks(self) -> bool {
        self.0 & Self::BREAKING.0 != 0
    }

    /// The kind with one line break fewer, or none for a kind with one.
    #[must_use]
    pub fn without_first_break(self) -> Self {
        match self {
            Self::BLANKLINE => Self::NEWLINE,
            Self::DOUBLE_BLANKLINE => Self::BLANKLINE,
            _ => Self::NONE,
        }
    }

    /// The kinds of the set that do not break the line.
    #[must_use]
    pub const fn without_breaks(self) -> Self {
        Self(self.0 & !Self::BREAKING.0)
    }

    /// The text of one kind when a writer holds no whitespace table.
    #[must_use]
    pub fn default_text(self) -> &'static str {
        match self {
            Self::SPACE => " ",
            Self::TAB => "\t",
            Self::NEWLINE => "\n",
            Self::BLANKLINE => "\n\n",
            Self::DOUBLE_BLANKLINE => "\n\n\n",
            _ => "",
        }
    }
}

/// The blank space at the two ends of a file, which its root holds: the gap
/// kind before what stands first in it, an item, an extra or an `ERROR`, and
/// after what stands last, each one kind, or `NONE` where something other
/// than whitespace lies there. A read stamps those of its source's root
/// (`Hydration::finish`, `Backing::flanks`), and an edit of the root keeps
/// each while what stood at that end still stands there. The render resolves
/// each to the arm its edge site admits (`prepare::root_flanks`).
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub struct Flanks {
    pub before: LayoutKinds,
    pub after: LayoutKinds,
}

impl Flanks {
    /// Whether neither flank is stamped.
    #[must_use]
    pub const fn is_none(self) -> bool {
        self.before.is_empty() && self.after.is_empty()
    }

    /// The bits each kind takes in the word that holds both (`word`).
    const BITS: u32 = u8::BITS;

    /// The flanks beside the bytes from `start` to `end` of `text`: the gap
    /// kind before them and after them, on each side where nothing but
    /// whitespace lies between them and the end of `text`.
    #[must_use]
    pub(crate) fn beside(text: &[u8], start: u32, end: u32) -> Self {
        let kind = |gap: Option<&[u8]>| gap.and_then(crate::classify::whitespace_kind).unwrap_or(LayoutKinds::NONE);
        Self { before: kind(text.get(..start as usize)), after: kind(text.get(end as usize..)) }
    }

    /// The flanks beside all of `text` but the whitespace at its two ends:
    /// those of a source that is one `ERROR`, whose text is all it holds.
    #[must_use]
    pub(crate) fn around(text: &[u8]) -> Self {
        let end = crate::types::narrow(crate::utf8::trim_end(text).len());
        Self::beside(text, crate::types::narrow(text.len() - crate::utf8::trim_start(text).len()).min(end), end)
    }

    /// `span`, the bytes of a root in `text`, less the gaps it starts and ends
    /// with. A gap is all of the whitespace there that is of the flank's kind.
    /// Where that isn't, a token beside the gap has some of it as its text,
    /// such as the line break a statement ends with: the gap starts at a line's
    /// start after it, and before the first token it counts as none.
    #[must_use]
    pub(crate) fn within(self, text: &[u8], span: crate::types::Span) -> crate::types::Span {
        use crate::classify::whitespace_kind;
        let Some(bytes) = text.get(span.range()) else { return span };
        let leading = &bytes[..bytes.len() - crate::utf8::trim_start(bytes).len()];
        let start = if whitespace_kind(leading) == Some(self.before) { leading.len() } else { 0 };
        let rest = &bytes[start..];
        let trailing = &rest[crate::utf8::trim_end(rest).len()..];
        let lines = trailing.iter().enumerate().rev().filter(|&(_, &byte)| byte == b'\n').map(|(at, _)| at + 1);
        let gap = std::iter::once(0).chain(lines).map(|at| &trailing[at..]).find(|gap| whitespace_kind(gap) == Some(self.after)).unwrap_or(&[]);
        crate::types::Span { start: span.start + crate::types::narrow(start), end: span.end - crate::types::narrow(gap.len()) }
    }

    /// What is written of `gap`, a file's end (`within`), after a token that
    /// ends its line: without its first line break where its kind can't tell
    /// that from the token's, since a kind counts no more than three.
    #[must_use]
    pub(crate) fn after_break(gap: &str) -> &str {
        use crate::classify::whitespace_kind;
        gap.strip_prefix('\n').filter(|rest| whitespace_kind(rest.as_bytes()) == whitespace_kind(gap.as_bytes())).unwrap_or(gap)
    }

    /// The flanks as one word, as a side record and the wire hold them: the
    /// before kind in the low `BITS` bits, the after kind in the next.
    #[must_use]
    pub fn word(self) -> u32 {
        u32::from(self.before.0) | u32::from(self.after.0) << Self::BITS
    }

    /// The flanks a word holds (`word`); `None` for a word past two kinds or
    /// a kind that is neither one kind nor `NONE`.
    #[must_use]
    pub fn of_word(word: u32) -> Option<Self> {
        let kind = |byte: u32| u8::try_from(byte).ok().map(LayoutKinds).filter(|kind| kind.is_empty() || (kind.is_single() && LayoutKinds::ALL.has(*kind)));
        if word >> (2 * Self::BITS) != 0 {
            return None;
        }
        Some(Self { before: kind(word & ((1 << Self::BITS) - 1))?, after: kind(word >> Self::BITS)? })
    }
}
