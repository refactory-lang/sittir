//! Where what a record's sides hold stands in the record's own bytes, for an
//! edit that keeps those bytes. An extra and an opaque token have a text of
//! their own, and a unit's or a keyword's cell holds a kind alone, so none of
//! them says where it stood. A side's entry is found by its text instead,
//! from the value whose side it is and in the order the render body writes
//! the values: no other bytes between the two spell it.

use super::cell::ListCell;
use super::run_nodes::{from_edge, next_from};
use super::side::{leaf_bytes, record_bytes, stored_bytes, Bytes, Holder, RowFields, SideFacts, StoredBytes};
use super::site::CellSite;
use super::{Address, ArenaError, ArenaRead, Cell, CellWord, ReadShape};
use crate::layout::stretches;
use crate::options::Side;
use crate::types::{narrow, Span};

/// What of a value stands somewhere: the entries of one of its outer sides,
/// from the first to the last, or the value itself.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Part {
    Leading = 0,
    Value = 1,
    Trailing = 2,
}

/// Where `part` of the value at `site` of a record stands, or, with no site,
/// of the record itself. A side in several stretches (`layout::stretches`) has
/// one of these for each, in the order they stand in.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Stands {
    pub site: Option<CellSite>,
    pub part: Part,
    pub span: Span,
}

/// What stands where in the bytes of a record: the bytes its template
/// writes, which are its own and those of the entries that the items at its
/// edges hold past them; and each of `parts` (`standing`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Standing {
    pub written: Span,
    pub parts: Vec<Stands>,
}

/// Where what the sides of the record at `at` hold stands in the text its
/// own bytes are of: its own outer sides, and those of each leaf, unit and
/// keyword its slots hold. With `values`, also each value that has a text of
/// its own, with that one's sides.
///
/// # Errors
///
/// What reading the record refuses, and `ArenaError::Malformed` for one a
/// side of which holds an entry its text does not spell beside its value.
pub fn standing(arena: &dyn ArenaRead, shape: ReadShape, at: Address, values: bool) -> Result<Standing, ArenaError> {
    standing_through(arena, shape, (at, Holder::NONE), values, &mut Vec::new())
}

/// `standing`, for a record `holder` holds, which adds to `entered` each record whose values tell where
/// that one ends by an entry they hold: it takes them to lie in the text the
/// record does.
pub(super) fn standing_through(arena: &dyn ArenaRead, shape: ReadShape, (at, holder): (Address, Holder), values: bool, entered: &mut Vec<Address>) -> Result<Standing, ArenaError> {
    let (text, held, own) = text_of(arena, shape, holder, at)?;
    let written = Span { start: text.edge(held, own.span, Side::Before, entered)?, end: text.edge(held, own.span, Side::After, entered)? };
    let (_, _, rows) = RowFields::of_record(arena, at)?;
    let rows = rows.unwrap_or_default();
    let mut parts = if values || !rows.sites.is_empty() { text.body(at, own.span, entered)? } else { Vec::new() };
    for (part, side, row) in [(Part::Leading, Side::Before, rows.leading), (Part::Trailing, Side::After, rows.trailing)] {
        parts.extend(text.beside(row, edge_of(written, side), side)?.into_iter().map(|span| Stands { site: None, part, span }));
    }
    Ok(Standing { written, parts })
}

/// The bytes of the record at `at`, which `holder` holds, from where its first value starts to where
/// its last one ends, on a side where no more stands between that value and
/// the record's edge than the entries the value holds there; on any other
/// side, as where a token of the record's own ends it, the record's own edge.
/// Adds to `entered` as `standing_through` does.
///
/// # Errors
///
/// What reading the record refuses.
pub(super) fn value_reach(arena: &dyn ArenaRead, shape: ReadShape, (at, holder): (Address, Holder), entered: &mut Vec<Address>) -> Result<Span, ArenaError> {
    let (text, held, own) = text_of(arena, shape, holder, at)?;
    text.reach(held, own.span, entered)
}

/// The text the bytes of the record at `at`, which `holder` holds, are of,
/// the record, and those bytes.
fn text_of(arena: &dyn ArenaRead, shape: ReadShape, holder: Holder, at: Address) -> Result<(Text<'_>, Held, Bytes), ArenaError> {
    let StoredBytes { own, kept: keeps_text, .. } = stored_bytes(arena, holder, at)?;
    Ok((Text { arena, shape, entry: own.entry, bytes: arena.entry_text(own.entry)? }, Held { at, keeps_text }, own))
}

/// What a value of a record says of its bytes: that they are `Of` the text
/// the record's are, and where, with its record if it has one; that they are
/// a text of its `Own`; or, for a unit or a keyword, no more than its kind.
#[derive(Clone, Copy)]
enum Says {
    Of(Span, Option<Held>),
    Own(Bytes),
    Kind,
}

/// A record, and whether it keeps a text (`side::kept_text`).
#[derive(Clone, Copy)]
struct Held {
    at: Address,
    keeps_text: bool,
}

/// A value of a record in the order its render body writes them, with the
/// rows of its two outer sides.
#[derive(Clone, Copy)]
struct Value {
    site: CellSite,
    says: Says,
    leading: Option<CellWord>,
    trailing: Option<CellWord>,
}

impl Value {
    fn row(&self, side: Side) -> Option<CellWord> {
        if side == Side::Before { self.leading } else { self.trailing }
    }

    fn holds(&self, part: Part, spans: Vec<Span>) -> impl Iterator<Item = Stands> {
        let site = Some(self.site);
        spans.into_iter().map(move |span| Stands { site, part, span })
    }
}

fn malformed(what: &'static str, at: Address) -> ArenaError {
    ArenaError::Malformed { what, word: at.0 }
}

/// The byte of `span` at its edge on `side`.
fn edge_of(span: Span, side: Side) -> u32 {
    if side == Side::Before { span.start } else { span.end }
}

/// The outermost byte on `side` of `spans`, which stand in order; `edge` with
/// none.
fn far_of(spans: &[Span], edge: u32, side: Side) -> u32 {
    if side == Side::Before { spans.first() } else { spans.last() }.map_or(edge, |&span| edge_of(span, side))
}

/// The text a record's bytes are of, by its entry.
#[derive(Clone, Copy)]
struct Text<'a> {
    arena: &'a dyn ArenaRead,
    shape: ReadShape,
    entry: Address,
    bytes: &'a [u8],
}

impl Text<'_> {
    /// The bytes `own` as they lie next to byte `from`, before it for
    /// `Side::Before` and after it for `Side::After`: where they are, for
    /// bytes of this text; else the nearest place that spells them, with
    /// whichever line breaks it does (`line_endings::spelled_at_start`), since
    /// a print writes those outside its tokens as its own. A text that ends in
    /// the `\r` of such a break is found without it too
    /// (`line_endings::without_swallowed_cr`).
    fn next(&self, own: Bytes, from: u32, side: Side) -> Result<Option<Span>, ArenaError> {
        if own.entry == self.entry {
            return Ok(Some(own.span));
        }
        let spelled = own.text(self.arena)?;
        let text = crate::line_endings::without_swallowed_cr(spelled);
        let from = from as usize;
        let beside = if side == Side::Before { self.bytes.get(..from) } else { self.bytes.get(from..) };
        let beside = beside.ok_or(malformed("a place past a text", self.entry))?;
        if text.is_empty() {
            return Ok(Some(Span { start: narrow(from), end: narrow(from) }));
        }
        let swallowed = &spelled[text.len()..];
        let there = |start: usize| {
            let end = start + crate::line_endings::spelled_at_start(&beside[start..], text)?;
            Some((start, if beside[end..].starts_with(swallowed) { end + swallowed.len() } else { end }))
        };
        let mut starts = 0..beside.len();
        let (found, first) = if side == Side::Before { (starts.rev().find_map(there), 0) } else { (starts.find_map(there), from) };
        Ok(found.map(|(start, end)| Span { start: narrow(first + start), end: narrow(first + end) }))
    }

    /// The bytes of the entries `row` holds, met from the one next to byte
    /// `from` on its side `side` on; empty for a row of layout members alone,
    /// and none where the text does not spell one of them there.
    fn entries(&self, row: Option<CellWord>, from: u32, side: Side) -> Result<Option<Vec<Span>>, ArenaError> {
        let mut spans = Vec::new();
        let Some(row) = row.filter(|row| row.0 != 0) else { return Ok(Some(spans)) };
        let far = if side == Side::Before { Side::After } else { Side::Before };
        let mut entries = ListCell::of_word(row, self.arena)?.cells(self.arena)?;
        while let Some(entry) = next_from(far, &mut entries) {
            let own = match Cell::decode(entry, self.arena)? {
                Cell::Child { at, .. } => record_bytes(self.arena, Holder::NONE, at)?,
                Cell::Leaf { text, .. } | Cell::Text { text } => leaf_bytes(self.arena, Holder::NONE, text)?,
                _ => continue,
            };
            let Some(there) = self.next(own, spans.last().map_or(from, |&span| edge_of(span, side)), side)? else { return Ok(None) };
            spans.push(there);
        }
        Ok(Some(spans))
    }

    /// Where the side `row` of the value that ends at byte `from` on `side`
    /// stands, whose entries the text spells there.
    fn beside(&self, row: Option<CellWord>, from: u32, side: Side) -> Result<Vec<Span>, ArenaError> {
        let entries = self.entries(row, from, side)?.ok_or(malformed("a side's entry its text does not spell", self.entry))?;
        Ok(self.in_order(&entries, Some(from), side))
    }

    /// The stretches of `entries`, a side met from its value on, which ends at
    /// byte `edge` on `side`, in the order they stand in.
    fn in_order(&self, entries: &[Span], edge: Option<u32>, side: Side) -> Vec<Span> {
        let mut found = stretches(self.bytes, entries, edge);
        if side == Side::Before {
            found.reverse();
        }
        found
    }

    /// The record at `at`, over `span` of this text, as the holder of its
    /// values.
    fn holder(&self, at: Address, span: Span) -> Holder {
        Holder { at, bytes: Some(Bytes { entry: self.entry, span }) }
    }

    /// The value the slot at `site` of the record `holder` holds, `held` its cell or
    /// none for a keyword, `rows` the record's rows and `own` the site of
    /// the cell that names the record's own node, whose sides are the
    /// record's; none for an absent slot.
    fn value(&self, holder: Holder, rows: &RowFields, own: Option<CellSite>, site: CellSite, held: Option<Cell>) -> Result<Option<Value>, ArenaError> {
        let says = |bytes: Bytes, record: Option<Held>| if bytes.entry == self.entry { Says::Of(bytes.span, record) } else { Says::Own(bytes) };
        let on = |side| rows.at_site(site.word, site.item, side);
        let (leading, trailing) = (on(crate::trivia_table::TriviaSide::Leading), on(crate::trivia_table::TriviaSide::Trailing));
        Ok(Some(match held {
            None | Some(Cell::Unit { .. }) => Value { site, says: Says::Kind, leading, trailing },
            Some(Cell::Leaf { text, .. }) if own == Some(site) => Value { site, says: says(leaf_bytes(self.arena, holder, text)?, None), leading: None, trailing: None },
            Some(Cell::Leaf { text, .. }) => Value { site, says: says(leaf_bytes(self.arena, holder, text)?, None), leading, trailing },
            Some(Cell::Text { text }) => Value { site, says: says(leaf_bytes(self.arena, holder, text)?, None), leading: None, trailing: None },
            Some(Cell::Child { at, .. }) => {
                let (_, _, rows) = RowFields::of_record(self.arena, at)?;
                let (leading, trailing) = rows.map_or((None, None), |rows| (rows.leading, rows.trailing));
                let StoredBytes { own: bytes, kept: keeps_text, .. } = stored_bytes(self.arena, holder, at)?;
                Value { site, says: says(bytes, Some(Held { at, keeps_text })), leading, trailing }
            }
            Some(Cell::Absent | Cell::NamedLeaf { .. }) => return Ok(None),
        }))
    }

    /// What `visit` answers first for the values of the record `holder`, met
    /// from the edge on `side` of its render body.
    fn values<T>(&self, holder: Holder, side: Side, mut visit: impl FnMut(Value) -> Result<Option<T>, ArenaError>) -> Result<Option<T>, ArenaError> {
        let (shape_of, _) = self.shape;
        let at = holder.at;
        let Some(shape) = shape_of(self.arena.header_kind(at)?) else { return Ok(None) };
        let (_, _, rows) = RowFields::of_record(self.arena, at)?;
        let rows = rows.unwrap_or_default();
        let own = SideFacts::at_site_at(self.arena, super::side_of(self.arena, at)?)?;
        from_edge(self.arena, at, shape, side, |site, held| self.value(holder, &rows, own, site, held.map(|(_, cell)| cell))?.map_or(Ok(None), &mut visit))
    }

    /// Whether the value at the edge on `side` of the record `holder` holds an
    /// entry on that side, or the one at that value's own edge does, however
    /// deep. With none, nothing stands past the record's own bytes there. The
    /// records alone tell, whatever text the bytes of each lie in.
    fn holds_past(&self, holder: Holder, side: Side) -> Result<bool, ArenaError> {
        let of = if side == Side::Before { crate::trivia_table::TriviaSide::Leading } else { crate::trivia_table::TriviaSide::Trailing };
        let (shape_of, _) = self.shape;
        let mut next = Some(holder);
        while let Some(holder) = next.take() {
            let at = holder.at;
            let Some(shape) = shape_of(self.arena.header_kind(at)?) else { break };
            let rows = RowFields::of_record(self.arena, at)?.2.unwrap_or_default();
            let entries = |rows: &RowFields, site: CellSite| rows.at_site(site.word, site.item, of).is_some_and(|row| row.0 != 0);
            let edge = from_edge(self.arena, at, shape, side, |site, held| {
                if entries(&rows, site) {
                    return Ok(Some(None));
                }
                Ok(match held {
                    Some((_, Cell::Child { at, .. })) => {
                        let rows = RowFields::of_record(self.arena, at)?.2;
                        let row = rows.and_then(|rows| if side == Side::Before { rows.leading } else { rows.trailing });
                        if row.is_some_and(|row| row.0 != 0) {
                            Some(None)
                        } else {
                            (!record_bytes(self.arena, holder, at).is_ok_and(|bytes| bytes.span.start == bytes.span.end)).then_some(Some(at))
                        }
                    }
                    Some((_, Cell::Leaf { text, .. } | Cell::Text { text })) => {
                        let bytes = leaf_bytes(self.arena, holder, text)?.span;
                        (bytes.start < bytes.end).then_some(Some(Address::NONE))
                    }
                    _ => None,
                })
            })?;
            match edge {
                Some(None) => return Ok(true),
                Some(Some(Address::NONE)) | None => {}
                Some(Some(at)) => next = Some(Holder::of(self.arena, holder, at)?),
            }
        }
        Ok(false)
    }

    /// Where the bytes that the template of the record `held`, over `span`,
    /// writes end on `side`: past the entries the items at that edge hold. A
    /// record that keeps a text is written as that text alone, which its
    /// items need not lie in.
    fn edge(&self, held: Held, span: Span, side: Side, entered: &mut Vec<Address>) -> Result<u32, ArenaError> {
        let edge = edge_of(span, side);
        let Held { at, keeps_text: false } = held else { return Ok(edge) };
        let holder = self.holder(at, span);
        let (known, mut tells) = (entered.len(), false);
        let found = self.values(holder, side, |value| {
            let holds = value.row(side).is_some_and(|row| row.0 != 0);
            tells |= holds;
            Ok(match value.says {
                Says::Of(of, _) if of.start == of.end => None,
                Says::Of(of, record) => Some(if edge_of(of, side) == edge { self.outer(&value, of, record, side, entered)? } else { edge }),
                Says::Own(_) if !self.holds_past(holder, side)? => Some(edge),
                Says::Own(own) => {
                    tells = true;
                    let inward = if side == Side::Before { Side::After } else { Side::Before };
                    let there = self.next(own, edge, inward)?.is_some_and(|there| edge_of(there, side) == edge);
                    Some(if there { far_of(&self.beside(value.row(side), edge, side)?, edge, side) } else { edge })
                }
                Says::Kind if !holds => None,
                Says::Kind => {
                    let part = if side == Side::Before { Part::Leading } else { Part::Trailing };
                    let there: Vec<Span> = self.body(at, span, entered)?.into_iter().filter(|stands| stands.site == Some(value.site) && stands.part == part).map(|stands| stands.span).collect();
                    Some(far_of(&there, edge, side)).filter(|&there| if side == Side::Before { there < edge } else { there > edge })
                }
            })
        })?;
        if tells || entered.len() > known {
            entered.push(at);
        }
        Ok(found.unwrap_or(edge))
    }

    /// `value_reach` for the record `held`, over `span`.
    fn reach(&self, held: Held, span: Span, entered: &mut Vec<Address>) -> Result<Span, ArenaError> {
        let mut end = |side: Side| {
            let edge = edge_of(span, side);
            let Held { at, keeps_text: false } = held else { return Ok(edge) };
            let found = self.values(self.holder(at, span), side, |value| {
                Ok(match value.says {
                    Says::Of(of, _) if of.start == of.end => None,
                    Says::Of(of, record) => {
                        let own = edge_of(of, side);
                        Some(if own == edge || self.outer(&value, of, record, side, entered).is_ok_and(|outer| outer == edge) { own } else { edge })
                    }
                    Says::Kind if value.row(side).is_none_or(|row| row.0 == 0) => None,
                    Says::Kind | Says::Own(_) => Some(edge),
                })
            })?;
            Ok(found.unwrap_or(edge))
        };
        Ok(Span { start: end(Side::Before)?, end: end(Side::After)? })
    }

    /// Where all that `value` holds ends on `side`: past what its record
    /// `record`, over `of`, writes there and past the entries of its own
    /// side.
    fn outer(&self, value: &Value, of: Span, record: Option<Held>, side: Side, entered: &mut Vec<Address>) -> Result<u32, ArenaError> {
        let inner = record.map_or(Ok(edge_of(of, side)), |held| self.edge(held, of, side, entered))?;
        Ok(far_of(&self.beside(value.row(side), inner, side)?, inner, side))
    }

    /// Where the sides of each leaf, unit and keyword of the record at `at`,
    /// over `span`, stand, and each value with a text of its own, with its
    /// sides.
    fn body(&self, at: Address, span: Span, entered: &mut Vec<Address>) -> Result<Vec<Stands>, ArenaError> {
        let mut values = Vec::new();
        self.values(self.holder(at, span), Side::Before, |value| {
            values.push(value);
            Ok(None::<()>)
        })?;
        let mut parts = Vec::new();
        let mut from = 0;
        while let Some(value) = values.get(from) {
            let Says::Of(of, record) = value.says else {
                let to = values[from..].iter().position(|value| matches!(value.says, Says::Of(..))).map_or(values.len(), |many| from + many);
                self.between(&values, from..to, span, &mut parts, entered)?;
                from = to;
                continue;
            };
            if record.is_none() {
                parts.extend(value.holds(Part::Leading, self.beside(value.leading, of.start, Side::Before)?));
                parts.extend(value.holds(Part::Trailing, self.beside(value.trailing, of.end, Side::After)?));
            }
            from += 1;
        }
        Ok(parts)
    }

    /// Finds the parts of `values[run]`, none of which says where it stands,
    /// from the values beside them that do: on from the one before, back from
    /// the one after, or, with neither, on from where the record's own bytes
    /// `span` start. What the first or the last value of a record holds on
    /// its far side can stand past those.
    fn between(&self, values: &[Value], run: std::ops::Range<usize>, span: Span, parts: &mut Vec<Stands>, entered: &mut Vec<Address>) -> Result<(), ArenaError> {
        let mut of = |value: Option<&Value>, side: Side| match value {
            Some(&Value { says: Says::Of(of, record), .. }) => self.outer(value.ok_or(malformed("a value", self.entry))?, of, record, side, entered).map(Some),
            _ => Ok(None),
        };
        let here = &values[run.clone()];
        let holds = |row: Option<CellWord>| row.is_some_and(|row| row.0 != 0);
        if !here.iter().any(|value| matches!(value.says, Says::Own(_)) || holds(value.leading) || holds(value.trailing)) {
            return Ok(());
        }
        let not_there = || malformed("a value's side its text does not spell", self.entry);
        let before = run.start.checked_sub(1).and_then(|at| values.get(at));
        if let Some(after) = of(before, Side::After)? {
            parts.extend(self.along(here, true, after, Side::After)?.ok_or_else(not_there)?);
        } else if let Some(start) = of(values.get(run.end), Side::Before)? {
            parts.extend(self.along(here, true, start, Side::Before)?.ok_or_else(not_there)?);
        } else {
            let within = self.along(here, true, span.start, Side::After)?.filter(|found| {
                let last = here.last().map(|value| value.site);
                found.iter().all(|stands| stands.span.end <= span.end || (stands.site == last && stands.part == Part::Trailing))
            });
            if let Some(within) = within {
                parts.extend(within);
            } else {
                let first = here.first().ok_or_else(not_there)?;
                parts.extend(first.holds(Part::Leading, self.beside(first.leading, span.start, Side::Before)?));
                parts.extend(self.along(here, false, span.start, Side::After)?.ok_or_else(not_there)?);
            }
        }
        Ok(())
    }

    /// The parts of `values`, each next to the one before it from byte
    /// `from` on for `Side::After`, back from it for `Side::Before`; without
    /// `leading` none of the first one's leading side. None where the text
    /// does not spell one of them there.
    fn along(&self, values: &[Value], leading: bool, mut from: u32, side: Side) -> Result<Option<Vec<Stands>>, ArenaError> {
        let mut parts = Vec::new();
        for at in 0..values.len() {
            let at = if side == Side::Before { values.len() - 1 - at } else { at };
            let value = values[at];
            let row = |on: Side| value.row(on).filter(|_| leading || at > 0 || on == Side::After);
            let first = if side == Side::Before { Side::After } else { Side::Before };
            let Some(mut near) = self.entries(row(first), from, side)? else { return Ok(None) };
            from = near.last().map_or(from, |&span| edge_of(span, side));
            let own = if let Says::Own(own) = value.says { Some(self.next(own, from, side)?) } else { None };
            if own == Some(None) {
                return Ok(None);
            }
            let own = own.flatten();
            from = own.map_or(from, |own| edge_of(own, side));
            let Some(far) = self.entries(row(side), from, side)? else { return Ok(None) };
            from = far.last().map_or(from, |&span| edge_of(span, side));
            near.reverse();
            let (before, after) = if side == Side::Before { (&far, &near) } else { (&near, &far) };
            parts.extend(value.holds(Part::Leading, self.in_order(before, own.map(|own| own.start), Side::Before)));
            parts.extend(value.holds(Part::Value, own.into_iter().collect()));
            parts.extend(value.holds(Part::Trailing, self.in_order(after, own.map(|own| own.end), Side::After)));
        }
        Ok(Some(parts))
    }
}
