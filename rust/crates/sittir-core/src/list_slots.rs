//! A node's list slots and the gaps between their items.
//!
//! A list slot of a node is a slot its read routes two or more children to
//! (`read::Routed`). The gap between two of its items is a separator gap the
//! slot's layout spells when nothing but one of the slot's own separators
//! lies between them: its run before the separator and its run after it. A
//! gap with no separator (a sequence's, whose breaks are each gap's own), or
//! holding an extra, an `ERROR`, another slot's child or more than one
//! separator, is no gap the slot spells.

use crate::read::{Route, Routed};
use std::collections::BTreeMap;

/// A gap's separator: its grammar id and bytes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Separator {
    pub kind: crate::types::KindId,
    pub start: u32,
    pub end: u32,
}

/// One separator gap between two items of a list slot: the items'
/// descendant indexes and its separator.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SlotGap {
    pub items: (crate::types::NodeIndex, crate::types::NodeIndex),
    pub separator: Separator,
}

/// A list slot of a node: its wire key and the gaps it spells.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SlotGaps {
    pub key: &'static str,
    pub gaps: Vec<SlotGap>,
}

/// The list slots of a routed node, each with the separator gaps it spells.
#[must_use]
pub fn slot_gaps(routed: &Routed) -> Vec<SlotGaps> {
    let mut items: BTreeMap<crate::types::SlotId, Vec<usize>> = BTreeMap::new();
    for (at, route) in routed.routes.iter().enumerate() {
        if let Route::Slot { slot, .. } = *route {
            items.entry(slot).or_default().push(at);
        }
    }
    items
        .into_iter()
        .filter(|(_, at)| at.len() >= 2)
        .filter_map(|(slot, at)| {
            let key = *routed.slots.keys.get(slot.index())?;
            Some(SlotGaps { key, gaps: gaps_between(&routed.children, &routed.routes, slot, &at) })
        })
        .collect()
}

/// The gaps of the slot `slot` whose items are the children at `at`.
fn gaps_between(children: &[crate::read::Kid], routes: &[Route], slot: crate::types::SlotId, at: &[usize]) -> Vec<SlotGap> {
    at.windows(2)
        .filter_map(|pair| {
            let (first, last) = (&children[pair[0]], &children[pair[1]]);
            let mut separators = Vec::new();
            for between in pair[0] + 1..pair[1] {
                match routes[between] {
                    Route::Separator { slot: own, .. } if own == slot => separators.push(&children[between]),
                    Route::Trivia => {}
                    _ => return None,
                }
            }
            let [separator] = separators.as_slice() else { return None };
            Some(SlotGap {
                items: (first.index, last.index),
                separator: Separator { kind: separator.grammar, start: separator.start, end: separator.end },
            })
        })
        .collect()
}

/// The separator a list slot stores, of the kinds its gaps hold: the one
/// most take, a tie going to `preferred`, the arm the options the tree was
/// read with write there, and only where it differs from that arm. A kind
/// with no separator preference stores none: it has the one separator its
/// template writes.
#[must_use]
pub fn stored_separator(kinds: &[crate::types::KindId], preferred: Option<crate::types::KindId>) -> Option<crate::types::KindId> {
    majority(kinds, preferred).filter(|&kind| preferred.is_some_and(|written| written != kind))
}

/// What `stored_separator` answers for the slot `slot` of a node with
/// these routed children.
#[must_use]
pub fn parsed_separator(children: &[crate::read::Kid], routes: &[Route], slot: crate::types::SlotId, preferred: Option<crate::types::KindId>) -> Option<crate::types::KindId> {
    preferred?;
    let at: Vec<usize> = routes.iter().enumerate().filter_map(|(at, route)| matches!(*route, Route::Slot { slot: own, .. } if own == slot).then_some(at)).collect();
    let kinds: Vec<crate::types::KindId> = gaps_between(children, routes, slot, &at).iter().map(|gap| gap.separator.kind).collect();
    stored_separator(&kinds, preferred)
}

/// Each item of a routed node's list slots, in document order, with the
/// blank-line kind the source sets the item after it apart from it with
/// (`sets_apart`); a slot's last item never sets one apart.
#[must_use]
pub fn list_items(routed: &Routed, source: &[u8]) -> Vec<(crate::types::NodeIndex, Option<crate::layout_kinds::LayoutKinds>)> {
    let mut slots: BTreeMap<crate::types::SlotId, Vec<usize>> = BTreeMap::new();
    for (at, route) in routed.routes.iter().enumerate() {
        if let Route::Slot { slot, .. } = *route {
            slots.entry(slot).or_default().push(at);
        }
    }
    let mut items: Vec<(crate::types::NodeIndex, Option<crate::layout_kinds::LayoutKinds>)> = Vec::new();
    for at in slots.values().filter(|at| at.len() >= 2) {
        items.extend(at.windows(2).map(|pair| {
            let (item, after) = (&routed.children[pair[0]], &routed.children[pair[1]]);
            let between = routed.children[pair[0] + 1..pair[1]].iter().map(|child| (child.span(), child.entry()));
            (item.index, sets_apart(source, item.end, after.start, between))
        }));
        items.extend(at.last().map(|&last| (routed.children[last].index, None)));
    }
    items.sort_unstable_by_key(|&(item, _)| item);
    items
}

/// The blank-line kind the source between `from` (an item's end) and `to`
/// (the next item's start) sets the next item apart with: the kind
/// (`GeometryGap::kind`) of the widest run of line breaks between the item's
/// last trailing extra and the next item's first leading one; none where no
/// run there breaks two. `between` is each child between the two, in
/// document order, and whether it is an extra or an `ERROR` (`Kid::entry`).
/// The extras divide as `trivia_table::owner` gives them: one before a token
/// trails the item, one past it leads the next, and with no token between,
/// one trails the item only on the row it ends on. A blank line past either
/// lies on that extra's side. An extra whose bytes end in a line break ends
/// its row. A token with no text is passed over, and one that is only line
/// breaks counts as the gap does (go's `\n` ends a statement). A row that
/// holds anything but `points::blank` bytes is no blank line.
#[must_use]
pub fn sets_apart(source: &[u8], from: u32, to: u32, between: impl IntoIterator<Item = (crate::types::Span, bool)>) -> Option<crate::layout_kinds::LayoutKinds> {
    let kind = |breaks: u32| (breaks >= 2).then(|| crate::classify::GeometryGap { breaks, spaces: 0 }.kind());
    let text = |start: u32, end: u32| source.get(start as usize..end as usize).unwrap_or_default();
    let across = |runs: (u32, u32), bytes: &[u8]| {
        bytes.iter().fold(runs, |(widest, open), &byte| match byte {
            b'\n' => (widest.max(open + 1), open + 1),
            byte if crate::points::blank(byte) => (widest, open),
            _ => (widest, 0),
        })
    };
    let (mut at, mut widest, mut open) = (from, 0, 0);
    let (mut row, mut on_row) = (from, true);
    let (mut separated, mut unless_separated) = (false, None);
    for (child, extra) in between {
        if child.start < at || child.end > to || (!extra && child.start == child.end) {
            continue;
        }
        (widest, open) = across((widest, open), text(at, child.start));
        let bytes = text(child.start, child.end);
        at = child.end;
        if !extra {
            (separated, unless_separated) = (true, None);
            let line_ends = bytes.iter().all(|&byte| byte == b'\n' || crate::points::blank(byte));
            (widest, open) = if line_ends { across((widest, open), bytes) } else { (widest, 0) };
            continue;
        }
        if separated {
            return kind(widest);
        }
        on_row = on_row && crate::trivia_table::on_row_ending_at(source, row, child.start);
        row = child.start;
        if !on_row && unless_separated.is_none() {
            unless_separated = Some(widest);
        }
        open = u32::from(bytes.last() == Some(&b'\n'));
        widest = open;
    }
    kind(unless_separated.unwrap_or_else(|| across((widest, open), text(at, to)).0))
}

/// The value most of `values` take. On a tie, `preferred` when it is among
/// the tied values, else the first of them in order. `None` for no values.
pub fn majority<T: Copy + PartialEq>(values: &[T], preferred: Option<T>) -> Option<T> {
    let mut counts: Vec<(T, usize)> = Vec::new();
    for &value in values {
        match counts.iter_mut().find(|(other, _)| *other == value) {
            Some((_, count)) => *count += 1,
            None => counts.push((value, 1)),
        }
    }
    let most = counts.iter().map(|&(_, count)| count).max()?;
    let mut tied = counts.iter().filter(|&&(_, count)| count == most).map(|&(value, _)| value);
    let first = tied.clone().next();
    preferred.filter(|preferred| tied.any(|value| value == *preferred)).or(first)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::read::{Kid, KindSlots};
    use crate::types::{KindId, NodeIndex};

    fn child(index: u32, start: u32, end: u32) -> Kid {
        let kind = KindId(u16::try_from(index).unwrap());
        Kid { index: crate::types::NodeIndex(index), start, end, count: 1, grammar: kind, display: kind, field: None, named: true, extra: false }
    }

    #[test]
    fn a_slot_spells_the_gaps_its_own_separators_part() {
        let routed = Routed {
            children: vec![child(1, 0, 1), child(2, 2, 3), child(3, 4, 5), child(4, 5, 6), child(5, 6, 7)],
            routes: vec![
                Route::Slot { slot: crate::types::SlotId(0), scalar: false },
                Route::Separator { slot: crate::types::SlotId(0), tagged: false },
                Route::Slot { slot: crate::types::SlotId(0), scalar: false },
                Route::Separator { slot: crate::types::SlotId(0), tagged: false },
                Route::Slot { slot: crate::types::SlotId(0), scalar: false },
            ],
            slots: &KindSlots { keys: &["_item"], lists: &[true], elided: &[false], presences: &[None] },
        };
        let [slot] = slot_gaps(&routed).try_into().unwrap();
        assert_eq!(slot.key, "_item");
        assert_eq!(slot.gaps.iter().map(|gap| gap.items).collect::<Vec<_>>(), vec![(NodeIndex(1), NodeIndex(3)), (NodeIndex(3), NodeIndex(5))]);
        assert_eq!(slot.gaps[0].separator, Separator { kind: KindId(2), start: 2, end: 3 });
    }

    #[test]
    fn a_gap_with_no_separator_is_not_spelled() {
        let routed = Routed {
            children: vec![child(1, 0, 1), child(2, 2, 3)],
            routes: vec![Route::Slot { slot: crate::types::SlotId(0), scalar: false }, Route::Slot { slot: crate::types::SlotId(0), scalar: false }],
            slots: &KindSlots { keys: &["_statements"], lists: &[true], elided: &[false], presences: &[None] },
        };
        let [slot] = slot_gaps(&routed).try_into().unwrap();
        assert!(slot.gaps.is_empty(), "{:?}", slot.gaps);
    }

    #[test]
    fn a_gap_holding_a_comment_beside_its_separator_is_spelled_by_that_separator() {
        let routed = Routed {
            children: vec![child(1, 0, 1), child(2, 1, 2), child(3, 3, 8), child(4, 9, 10), child(5, 11, 12), child(6, 12, 12), child(7, 13, 14)],
            routes: vec![
                Route::Slot { slot: crate::types::SlotId(0), scalar: false },
                Route::Separator { slot: crate::types::SlotId(0), tagged: false },
                Route::Trivia,
                Route::Slot { slot: crate::types::SlotId(0), scalar: false },
                Route::Trivia,
                Route::Separator { slot: crate::types::SlotId(0), tagged: false },
                Route::Slot { slot: crate::types::SlotId(0), scalar: false },
            ],
            slots: &KindSlots { keys: &["_item"], lists: &[true], elided: &[false], presences: &[None] },
        };
        let [slot] = slot_gaps(&routed).try_into().unwrap();
        assert_eq!(slot.gaps.len(), 2, "{:?}", slot.gaps);
        assert_eq!(slot.gaps[0].separator, Separator { kind: KindId(2), start: 1, end: 2 });
        assert_eq!(slot.gaps[1].separator, Separator { kind: KindId(6), start: 12, end: 12 });
    }

    #[test]
    fn a_gap_with_no_separator_of_its_own_is_not_spelled_whatever_else_it_holds() {
        let routed = Routed {
            children: vec![child(1, 0, 1), child(2, 2, 3), child(3, 4, 5), child(4, 6, 7), child(5, 8, 9)],
            routes: vec![
                Route::Slot { slot: crate::types::SlotId(0), scalar: false },
                Route::Trivia,
                Route::Slot { slot: crate::types::SlotId(0), scalar: false },
                Route::Slot { slot: crate::types::SlotId(1), scalar: false },
                Route::Slot { slot: crate::types::SlotId(0), scalar: false },
            ],
            slots: &KindSlots { keys: &["_item", "_other"], lists: &[true, true], elided: &[false, false], presences: &[None, None] },
        };
        let [slot] = slot_gaps(&routed).try_into().unwrap();
        assert!(slot.gaps.is_empty(), "{:?}", slot.gaps);
    }

    /// The blank line `sets_apart` finds between `before` and `item` of
    /// `source`, `extras` being the extras there and each comma outside them
    /// a token.
    fn gap(source: &str, before: &str, item: &str, extras: &[&str]) -> Option<crate::layout_kinds::LayoutKinds> {
        let at = |found: usize| u32::try_from(found).unwrap();
        let from = at(source.find(before).unwrap() + before.len());
        let to = at(source.rfind(item).unwrap());
        let mut between: Vec<(crate::types::Span, bool)> = extras.iter().map(|extra| source.find(extra).unwrap()).zip(extras).map(|(start, extra)| (crate::types::Span { start: at(start), end: at(start + extra.len()) }, true)).collect();
        for (comma, _) in source.match_indices(',') {
            let comma = crate::types::Span { start: at(comma), end: at(comma + 1) };
            if comma.start >= from && comma.end <= to && between.iter().all(|&(extra, _)| comma.end <= extra.start || comma.start >= extra.end) {
                between.push((comma, false));
            }
        }
        between.sort_unstable_by_key(|&(child, _)| child.start);
        sets_apart(source.as_bytes(), from, to, between)
    }

    fn apart(source: &str, before: &str, item: &str, extras: &[&str]) -> bool {
        gap(source, before, item, extras).is_some()
    }

    #[test]
    fn a_blank_line_between_items_sets_the_second_apart_as_the_kind_its_run_is() {
        assert!(apart("a();\n\nb();", "a();", "b();", &[]));
        assert!(apart("a();\n\n\n\nb();", "a();", "b();", &[]));
        assert_eq!(sets_apart(b"a();\n\nb();", 4, 6, []), Some(crate::layout_kinds::LayoutKinds::BLANKLINE));
        assert_eq!(sets_apart(b"a();\n\n\nb();", 4, 7, []), Some(crate::layout_kinds::LayoutKinds::DOUBLE_BLANKLINE));
        assert_eq!(sets_apart(b"a();\n\n\n\n\nb();", 4, 9, []), Some(crate::layout_kinds::LayoutKinds::DOUBLE_BLANKLINE));
        assert!(apart("a();\n  \t\r\n  b();", "a();", "b();", &[]));
        assert!(!apart("a();\nb();", "a();", "b();", &[]));
        assert!(!apart("a(); b();", "a();", "b();", &[]));
    }

    #[test]
    fn the_blank_line_is_measured_to_the_item_s_first_leading_extra() {
        assert!(apart("a();\n\n// c\nb();", "a();", "b();", &["// c"]));
        assert!(!apart("a();\n// d\n\nb();", "a();", "b();", &["// d"]));
        assert!(apart("a();  // t\n\nb();", "a();", "b();", &["// t"]));
        assert!(apart("a(); // t\n\n// c\nb();", "a();", "b();", &["// t", "// c"]));
        assert!(!apart("a(); /* m\n\nn */\nb();", "a();", "b();", &["/* m\n\nn */"]));
    }

    #[test]
    fn an_extra_before_the_separator_is_the_items_so_the_blank_line_is_measured_after_it() {
        assert!(!apart("a\n\n// c\n, b", "a", "b", &["// c"]));
        assert!(!apart("a\n\n/* c */ , b", "a", "b", &["/* c */"]));
        assert!(apart("a // c\n\n, b", "a", "b", &["// c"]));
        assert!(apart("a\n// c\n\n, b", "a", "b", &["// c"]));
        assert!(apart("a\n\n// c\n\n, b", "a", "b", &["// c"]));
        assert!(!apart("a\n// c\n, // d\n\nb", "a", "b", &["// c", "// d"]));
        assert!(apart("a,\n\n// c\n// d\nb", "a", "b", &["// c", "// d"]));
        assert!(apart("a // c\n\n, // d\n\nb", "a", "b", &["// c", "// d"]));
    }

    #[test]
    fn an_extra_on_the_last_row_of_a_longer_one_leads_the_next_item_unless_a_separator_follows() {
        for (row, comment) in [("\n", "/* t\n m */"), ("\r\n", "/* t\r\n m */")] {
            assert!(!apart(&format!("a(); {comment} /* c */{row}{row}b();"), "a();", "b();", &[comment, "/* c */"]));
            assert!(apart(&format!("a(); {comment}{row}{row}/* c */ b();"), "a();", "b();", &[comment, "/* c */"]));
            assert!(apart(&format!("a {comment} /* c */{row}{row}, b"), "a", "b", &[comment, "/* c */"]));
        }
    }

    #[test]
    fn a_blank_line_on_either_side_of_the_separator_sets_the_item_apart() {
        assert!(apart("a\n,\n\nb", "a", "b", &[]));
        assert!(apart("a\n\n,\nb", "a", "b", &[]));
        assert!(apart("a /* t */\r\n,\r\n\r\nb", "a", "b", &["/* t */"]));
        assert!(!apart("a\n,\nb", "a", "b", &[]));
        assert!(!apart("a\n, // c\n\nb", "a", "b", &["// c"]));
    }

    #[test]
    fn the_wider_of_the_blank_lines_before_and_after_the_separator_is_kept() {
        use crate::layout_kinds::LayoutKinds;
        assert_eq!(gap("a\n\n,\n\n\nb", "a", "b", &[]), Some(LayoutKinds::DOUBLE_BLANKLINE));
        assert_eq!(gap("a\n\n\n,\n\nb", "a", "b", &[]), Some(LayoutKinds::DOUBLE_BLANKLINE));
        assert_eq!(gap("a\r\n\r\n,\r\n\r\n\r\nb", "a", "b", &[]), Some(LayoutKinds::DOUBLE_BLANKLINE));
        assert_eq!(gap("a\n\n,\n\nb", "a", "b", &[]), Some(LayoutKinds::BLANKLINE));
        assert_eq!(gap("a /* t */\n\n,\n\n\n/* l */ b", "a", "b", &["/* t */", "/* l */"]), Some(LayoutKinds::DOUBLE_BLANKLINE));
    }

    #[test]
    fn only_a_token_of_the_parse_separates() {
        for space in ["\u{b}", "\u{a0}", "\u{feff}"] {
            assert!(apart(&format!("a();{space}/* c */\n\nb();"), "a();", "b();", &["/* c */"]), "{space:?}");
            assert!(apart(&format!("a();\n\n{space}b();"), "a();", "b();", &[]), "{space:?}");
            assert!(!apart(&format!("a();\n{space}\nb();"), "a();", "b();", &[]), "a row that holds {space:?} is no blank line (`points::blank`)");
        }
        let empty = |at: u32| (crate::types::Span { start: at, end: at }, false);
        let comment = (crate::types::Span { start: 4, end: 8 }, true);
        assert!(sets_apart(b"a() // c\n\nb()", 3, 10, [empty(3), comment]).is_some(), "a token with no text is passed over");
    }

    /// The widest run of line breaks between the last extra
    /// `trivia_table::owner` gives the first of `siblings` and the first it
    /// gives the last, measured on its own: each token there as the text it
    /// is, and a line break the last trailing extra ends with ahead of them.
    fn widest_run_between_owned_extras(source: &str, siblings: &[crate::trivia_table::Sibling]) -> usize {
        let owned = |at: usize| crate::trivia_table::owner(&siblings[..at], siblings[at].span, crate::types::KindId(9), &siblings[at + 1..], source.as_bytes(), false);
        let extras: Vec<usize> = (1..siblings.len() - 1).filter(|&at| siblings[at].entry).collect();
        let trailing = extras.iter().take_while(|&&at| owned(at) == crate::trivia_table::Owner::Trailing { at: 0 }).count();
        assert!(extras[trailing..].iter().all(|&at| matches!(owned(at), crate::trivia_table::Owner::Leading { .. })), "{source:?}: the item's extras come first");
        let last = siblings[trailing.checked_sub(1).map_or(0, |last| extras[last])].span;
        let next = siblings[extras.get(trailing).copied().unwrap_or(siblings.len() - 1)].span;
        let ended = if trailing > 0 && source[..last.end as usize].ends_with('\n') { "\n" } else { "" };
        format!("{ended}{}", &source[last.end as usize..next.start as usize]).split(|part: char| part != '\n' && !crate::points::blank(part as u8)).map(|run| run.matches('\n').count()).max().unwrap_or(0)
    }

    #[test]
    fn the_extras_divide_as_their_owner_does_in_every_short_gap() {
        // (text, whether the parse has a child there, whether that is an extra)
        let parts = [(" ", false, false), ("\n", false, false), ("\u{b}", false, false), ("/*c*/", true, true), ("/*c\n*/", true, true), ("#c\n", true, true), (",", true, false), ("", true, false), ("\n", true, false)];
        let sibling = |start: usize, end: usize, holder: bool, entry: bool| crate::trivia_table::Sibling { span: crate::types::Span { start: u32::try_from(start).unwrap(), end: u32::try_from(end).unwrap() }, holder, entry, count: false, fixed: false };
        let mut apart = 0;
        for length in 0..=5u32 {
            for mut gap in 0..parts.len().pow(length) {
                let (mut source, mut siblings) = (String::from("a"), vec![sibling(0, 1, true, false)]);
                for _ in 0..length {
                    let (text, child, extra) = parts[gap % parts.len()];
                    gap /= parts.len();
                    if child {
                        siblings.push(sibling(source.len(), source.len() + text.len(), false, extra));
                    }
                    source.push_str(text);
                }
                siblings.push(sibling(source.len(), source.len() + 1, true, false));
                source.push('b');
                let widest = u32::try_from(widest_run_between_owned_extras(&source, &siblings)).unwrap();
                let expected = (widest >= 2).then(|| crate::classify::GeometryGap { breaks: widest, spaces: 0 }.kind());
                let (from, to) = (siblings[0].span.end, siblings[siblings.len() - 1].span.start);
                let between = siblings[1..siblings.len() - 1].iter().map(|sibling| (sibling.span, sibling.entry));
                assert_eq!(sets_apart(source.as_bytes(), from, to, between), expected, "{source:?} with {siblings:?}");
                apart += u32::from(expected.is_some());
            }
        }
        assert!(apart > 1000, "{apart} gaps hold a blank line");
    }

    #[test]
    fn a_token_that_is_a_line_break_counts_as_one() {
        let end = |start: u32, end: u32| (crate::types::Span { start, end }, false);
        assert!(sets_apart(b"a()\n\nb()", 3, 5, [end(3, 4)]).is_some(), "go's statement end");
        assert!(sets_apart(b"a()\n\nb()", 3, 5, [end(3, 5)]).is_some(), "one that takes the whole run");
        assert!(sets_apart(b"a()\nb()", 3, 4, [end(3, 4)]).is_none());
        let comment = |start: u32, end: u32| (crate::types::Span { start, end }, true);
        assert!(sets_apart(b"a() // c\n\nb()", 3, 10, [comment(4, 8), end(8, 9)]).is_some(), "past a trailing comment");
        assert!(sets_apart(b"a()\n// c\n\nb()", 3, 10, [end(3, 4), comment(4, 8)]).is_none(), "a comment past it leads the next item");
    }

    #[test]
    fn a_child_between_two_items_is_skipped_whole_and_one_inside_an_extra_is_the_extras() {
        let child = |start: u32, end: u32| (crate::types::Span { start, end }, false);
        assert!(sets_apart(b"a x\n\ny b", 1, 7, [child(2, 6)]).is_none(), "a blank line inside another slot's node");
        let comment = (crate::types::Span { start: 2, end: 7 }, true);
        assert!(sets_apart(b"a /// c /* d */\n\nb", 1, 17, [comment, child(5, 7), (crate::types::Span { start: 8, end: 15 }, true)]).is_some(), "a part of the first comment is no token between");
    }

    #[test]
    fn a_separator_or_an_extra_ending_its_row_counts_as_the_gap_does() {
        assert!(apart("f(a,\n\n  b)", "a", "b)", &[]));
        assert!(apart("a\n\nb", "a", "b", &[]));
        assert!(!apart("a\n, b", "a", "b", &[]));
        assert!(apart("a # t\n\nb", "a", "b", &["# t\n"]));
        assert!(!apart("a # t\nb", "a", "b", &["# t\n"]));
    }

    #[test]
    fn a_blank_line_after_an_extra_past_the_separator_is_that_extra_s() {
        assert!(!apart("a, // c\n\nb", "a", "b", &["// c"]));
        assert!(!apart("a, /* c */ // d\n\nb", "a", "b", &["/* c */", "// d"]));
        assert!(!apart("a /* t */, // c\n\nb", "a", "b", &["/* t */", "// c"]));
        assert!(apart("a /* t */,\n\nb", "a", "b", &["/* t */"]));
        assert!(apart("a,\n\n// c\n\nb", "a", "b", &["// c"]));
    }

    #[test]
    fn a_tie_takes_the_preferred_value_when_tied_else_the_first() {
        assert_eq!(majority(&[1, 2, 2], Some(1)), Some(2));
        assert_eq!(majority(&[1, 2], Some(2)), Some(2));
        assert_eq!(majority(&[1, 2], Some(3)), Some(1));
        assert_eq!(majority(&[3, 1, 2, 2, 1], None), Some(1));
        assert_eq!(majority::<u16>(&[], Some(1)), None);
    }
}
