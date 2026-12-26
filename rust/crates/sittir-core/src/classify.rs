//! Whitespace classes derived from the bytes between two still-parsed
//! siblings. A class is one of the arms a site admits, chosen by seam rank,
//! so the value is exactly what an options address could have named.

use crate::render::WhitespaceTable;
use crate::layout_kinds::LayoutKinds;
use crate::types::KindId;
use crate::spacing::{seam_rank, SeamRank};

/// The admitted arm spelled as `ws`, else the one whose text has its seam
/// rank (a space and a tab share one); a wider run takes the widest admitted
/// arm below it. Text that is not whitespace is not a gap
/// spelling and has no class. Depth arms never classify: indentation is the
/// writer's depth tracking, not a gap's spelling, and both depth arms spell
/// a plain break, so they are excluded by kind id and never by text.
pub fn classify_whitespace(ws: &[u8], allowed: &[KindId], table: &WhitespaceTable) -> Option<KindId> {
    if !crate::utf8::chars(ws).all(char::is_whitespace) {
        return None;
    }
    classify(seam_rank(ws), |arm| (table.text_of)(arm).as_bytes() == ws, allowed, table)
}

/// The admitted arm that is the gap kind `kind` (`WhitespaceTable::gap_of`),
/// else the one of its seam rank, else the widest admitted arm below it, as
/// `classify_whitespace` classifies the kind's text: a stamped kind needs no
/// text to resolve. `NONE` and sets of kinds classify to nothing.
#[must_use]
pub fn classify_kind(kind: LayoutKinds, allowed: &[KindId], table: &WhitespaceTable) -> Option<KindId> {
    if !kind.is_single() {
        return None;
    }
    classify(kind.rank(), |arm| table.gap_of(arm) == Some(kind), allowed, table)
}

/// The gap kind of the whitespace `ws`, for a stamp to hold in its place: one
/// tab is its own kind, any other run is one by how many lines it breaks
/// (`GeometryGap::kind`). It resolves to the arm `ws` itself does
/// (`classify_kind`). Text that is not whitespace has none.
#[must_use]
pub(crate) fn whitespace_kind(ws: &[u8]) -> Option<LayoutKinds> {
    if ws == b"\t" {
        return Some(LayoutKinds::TAB);
    }
    let breaks = crate::line_endings::logical_breaks(ws);
    crate::utf8::chars(ws).all(char::is_whitespace).then(|| GeometryGap { breaks: crate::types::narrow(breaks), spaces: crate::types::narrow(ws.len()) }.kind())
}

/// The admitted arm `spells` holds, else the one of seam rank `want`, else
/// the widest admitted arm below it; depth arms never classify.
fn classify(want: SeamRank, spells: impl Fn(KindId) -> bool, allowed: &[KindId], table: &WhitespaceTable) -> Option<KindId> {
    let ranked: Vec<(KindId, usize)> = allowed
        .iter()
        .copied()
        .filter(|&arm| arm != table.indent && arm != table.dedent)
        .map(|arm| (arm, seam_rank((table.text_of)(arm).as_bytes())))
        .collect();
    if let Some(&(arm, _)) = ranked.iter().find(|&&(arm, _)| spells(arm)) {
        return Some(arm);
    }
    if let Some(&(arm, _)) = ranked.iter().find(|(_, rank)| *rank == want) {
        return Some(arm);
    }
    ranked
        .iter()
        .filter(|(_, rank)| *rank < want)
        .max_by_key(|(_, rank)| *rank)
        .map(|&(arm, _)| arm)
}

/// A run of whitespace by its counts: `breaks` line breaks and `spaces` other bytes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct GeometryGap {
    pub breaks: u32,
    pub spaces: u32,
}

impl GeometryGap {
    /// The one gap kind the gap is: no whitespace, a run of spaces, or a run
    /// by how many lines it breaks, its indentation the writer's. A kind
    /// classifies to the arm the gap itself does (`classify_kind`).
    #[must_use]
    pub fn kind(self) -> LayoutKinds {
        match (self.breaks, self.spaces) {
            (0, 0) => LayoutKinds::TIGHT,
            (0, _) => LayoutKinds::SPACE,
            (1, _) => LayoutKinds::NEWLINE,
            (2, _) => LayoutKinds::BLANKLINE,
            _ => LayoutKinds::DOUBLE_BLANKLINE,
        }
    }

}
