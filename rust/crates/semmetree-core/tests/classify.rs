use semmetree_core::KindId;
use semmetree_core::classify::classify_whitespace;

use semmetree_core::render::WhitespaceTable;

const TIGHT: KindId = KindId(167);
const SPACE: KindId = KindId(168);
const NEWLINE: KindId = KindId(169);
const BLANKLINE: KindId = KindId(170);
const INDENT: KindId = KindId(171);
const DEDENT: KindId = KindId(172);

fn text_of(kind: KindId) -> &'static str {
    match kind {
        TIGHT => "",
        SPACE => " ",
        NEWLINE | INDENT | DEDENT => "\n",
        BLANKLINE => "\n\n",
        _ => "",
    }
}
const TABLE: WhitespaceTable = WhitespaceTable {
    text_of,
    indent: INDENT,
    dedent: DEDENT, leaf_edges: &[], gaps: &[(1, KindId(167)), (2, KindId(168)), (8, KindId(169)), (16, KindId(170))]
};
const ALL: &[KindId] = &[TIGHT, SPACE, NEWLINE, BLANKLINE, INDENT, DEDENT];



#[test]
fn whitespace_classifies_by_seam_rank_and_never_to_a_depth_arm() {
    assert_eq!(classify_whitespace(b"", ALL, &TABLE), Some(TIGHT));
    assert_eq!(classify_whitespace(b"  \t", ALL, &TABLE), Some(SPACE));
    assert_eq!(classify_whitespace(b"\n", ALL, &TABLE), Some(NEWLINE));
    assert_eq!(classify_whitespace(b"\n    ", ALL, &TABLE), Some(NEWLINE));
    assert_eq!(classify_whitespace(b"\n\n", ALL, &TABLE), Some(BLANKLINE));
    // Wider than anything admitted: the widest admitted arm below it.
    assert_eq!(
        classify_whitespace(b"\n\n\n\n", ALL, &TABLE),
        Some(BLANKLINE)
    );
    assert_eq!(
        classify_whitespace(b"\n\n", &[TIGHT, NEWLINE], &TABLE),
        Some(NEWLINE)
    );
    // The depth arms spell "\n" too, and are still never a gap's class.
    assert_eq!(classify_whitespace(b"\n", &[INDENT, DEDENT], &TABLE), None);
}

#[test]
fn a_run_spelled_as_an_arm_is_that_arm_before_any_other_of_its_rank() {
    const TAB: KindId = KindId(173);
    fn with_tab(kind: KindId) -> &'static str {
        if kind == TAB { "\t" } else { text_of(kind) }
    }
    let table = WhitespaceTable { text_of: with_tab, ..TABLE };
    assert_eq!(classify_whitespace(b"\t", &[TIGHT, SPACE, TAB], &table), Some(TAB));
    assert_eq!(classify_whitespace(b" ", &[TIGHT, SPACE, TAB], &table), Some(SPACE));
    assert_eq!(classify_whitespace(b"  \t", &[TIGHT, SPACE, TAB], &table), Some(SPACE));
}

#[test]
fn text_that_is_not_whitespace_has_no_class() {
    assert_eq!(classify_whitespace(b"b", ALL, &TABLE), None);
    assert_eq!(classify_whitespace(b" x ", ALL, &TABLE), None);
}

#[test]
fn a_carriage_return_is_a_line_break_whatever_its_spelling() {
    assert_eq!(classify_whitespace(b"\r\n", ALL, &TABLE), Some(NEWLINE));
    assert_eq!(classify_whitespace(b"\r\n\r\n", ALL, &TABLE), Some(BLANKLINE));
    assert_eq!(classify_whitespace(b"\r", ALL, &TABLE), Some(NEWLINE));
    assert_eq!(classify_whitespace(b"\r\r", ALL, &TABLE), Some(BLANKLINE));
    assert_eq!(classify_whitespace(b"\r\n    ", ALL, &TABLE), Some(NEWLINE));
}

use semmetree_core::classify::{classify_kind, GeometryGap};

#[test]
fn a_geometry_gap_classifies_as_its_text_does() {
    let gaps = [(0, 0), (0, 1), (0, 4), (1, 0), (1, 4), (2, 0), (2, 8), (3, 0), (9, 2)];
    for (breaks, spaces) in gaps {
        let gap = GeometryGap { breaks, spaces };
        let text = "\n".repeat(breaks as usize) + &" ".repeat(spaces as usize);
        assert_eq!(classify_kind(gap.kind(), ALL, &TABLE), classify_whitespace(text.as_bytes(), ALL, &TABLE), "{gap:?}");
    }
}

#[test]
fn a_gap_of_any_size_classifies_from_its_counts() {
    let widest = GeometryGap { breaks: u32::MAX, spaces: u32::MAX };
    assert_eq!(classify_kind(widest.kind(), ALL, &TABLE), classify_whitespace(b"\n\n\n\n", ALL, &TABLE), "the widest admitted arm below it");
    assert_eq!(classify_kind(GeometryGap { breaks: 0, spaces: u32::MAX }.kind(), ALL, &TABLE), classify_whitespace(b"  ", ALL, &TABLE));
}

#[test]
fn a_gap_s_kind_classifies_as_its_text_does_whatever_the_site_admits() {
    let gaps = [(0, 0), (0, 1), (0, 4), (1, 0), (1, 4), (2, 0), (2, 8), (3, 0), (9, 2)];
    let admitted: [&[KindId]; 7] = [ALL, &[TIGHT, NEWLINE], &[SPACE], &[NEWLINE, BLANKLINE], &[TIGHT], &[BLANKLINE], &[]];
    for (breaks, spaces) in gaps {
        let gap = GeometryGap { breaks, spaces };
        let text = "\n".repeat(breaks as usize) + &" ".repeat(spaces as usize);
        for allowed in admitted {
            assert_eq!(classify_kind(gap.kind(), allowed, &TABLE), classify_whitespace(text.as_bytes(), allowed, &TABLE), "{gap:?} among {allowed:?}");
        }
    }
}

#[test]
fn no_kind_or_a_set_of_kinds_has_no_class() {
    use semmetree_core::layout_kinds::LayoutKinds;
    assert_eq!(classify_kind(LayoutKinds::NONE, ALL, &TABLE), None);
    assert_eq!(classify_kind(LayoutKinds::SEPARATING, ALL, &TABLE), None);
}
