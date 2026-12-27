//! Where what a record's sides hold stands in the record's own bytes, for an
//! edit that keeps those bytes. An extra and an opaque token have a text of
//! their own, and a unit's or a keyword's cell holds a kind alone, so none of
//! them says where it stood. A side's entry is found by its text instead,
//! from the value whose side it is and in the order the render body writes
//! the values: no other bytes between the two spell it.

use super::cell::ListCell;
use super::run_nodes::{from_edge, next_from};
use super::side::{leaf_bytes, record_bytes, Bytes, RowFields, SideFacts};
use super::site::CellSite;
use super::{Address, ArenaError, ArenaRead, Cell, CellWord, ReadShape};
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
/// of the record itself.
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
    let own = record_bytes(arena, at)?;
    let text = Text { arena, shape, entry: own.entry, bytes: arena.entry_text(own.entry)? };
    let written = Span { start: text.edge(at, own.span, Side::Before)?, end: text.edge(at, own.span, Side::After)? };
    let (_, _, rows) = RowFields::of_record(arena, at)?;
    let rows = rows.unwrap_or_default();
    let mut parts = if values || !rows.sites.is_empty() { text.body(at, own.span)? } else { Vec::new() };
    for (part, side, row) in [(Part::Leading, Side::Before, rows.leading), (Part::Trailing, Side::After, rows.trailing)] {
        parts.extend(text.beside(row, edge_of(written, side), side)?.map(|span| Stands { site: None, part, span }));
    }
    Ok(Standing { written, parts })
}

/// What a value of a record says of its bytes: that they are `Of` the text
/// the record's are, and where, with its record if it has one; that they are
/// a text of its `Own`; or, for a unit or a keyword, no more than its kind.
#[derive(Clone, Copy)]
enum Says {
    Of(Span, Option<Address>),
    Own(Bytes),
    Kind,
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

    fn holds(&self, part: Part, span: Span) -> Stands {
        Stands { site: Some(self.site), part, span }
    }
}

fn malformed(what: &'static str, at: Address) -> ArenaError {
    ArenaError::Malformed { what, word: at.0 }
}

/// The byte of `span` at its edge on `side`.
fn edge_of(span: Span, side: Side) -> u32 {
    if side == Side::Before { span.start } else { span.end }
}

fn over(one: Option<Span>, other: Span) -> Span {
    one.map_or(other, |one| Span { start: one.start.min(other.start), end: one.end.max(other.end) })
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
    /// bytes of this text; else the nearest place that spells them.
    fn next(&self, own: Bytes, from: u32, side: Side) -> Result<Option<Span>, ArenaError> {
        if own.entry == self.entry {
            return Ok(Some(own.span));
        }
        let text = own.text(self.arena)?;
        let from = from as usize;
        let beside = if side == Side::Before { self.bytes.get(..from) } else { self.bytes.get(from..) };
        let beside = beside.ok_or(malformed("a place past a text", self.entry))?;
        if text.is_empty() {
            return Ok(Some(Span { start: narrow(from), end: narrow(from) }));
        }
        let mut places = beside.windows(text.len());
        let start = if side == Side::Before { places.rposition(|bytes| bytes == text) } else { places.position(|bytes| bytes == text).map(|at| from + at) };
        Ok(start.map(|start| Span { start: narrow(start), end: narrow(start + text.len()) }))
    }

    /// The bytes of the entries `row` holds, from the first to the last, met
    /// from the one next to byte `from` on its side `side` on; none for a row
    /// of layout members alone, and with `found` cleared where the text does
    /// not spell one of them there.
    fn entries(&self, row: Option<CellWord>, from: u32, side: Side, found: &mut bool) -> Result<Option<Span>, ArenaError> {
        let Some(row) = row.filter(|row| row.0 != 0) else { return Ok(None) };
        let far = if side == Side::Before { Side::After } else { Side::Before };
        let mut entries = ListCell::of_word(row, self.arena)?.cells(self.arena)?;
        let mut span = None;
        while let Some(entry) = next_from(far, &mut entries) {
            let own = match Cell::decode(entry, self.arena)? {
                Cell::Child { at, .. } => record_bytes(self.arena, at)?,
                Cell::Leaf { text, .. } | Cell::Text { text } => leaf_bytes(self.arena, text)?,
                _ => continue,
            };
            let Some(there) = self.next(own, span.map_or(from, |span| edge_of(span, side)), side)? else {
                *found = false;
                return Ok(None);
            };
            span = Some(over(span, there));
        }
        Ok(span)
    }

    /// `entries`, which the text spells there.
    fn beside(&self, row: Option<CellWord>, from: u32, side: Side) -> Result<Option<Span>, ArenaError> {
        let mut found = true;
        let span = self.entries(row, from, side, &mut found)?;
        if found { Ok(span) } else { Err(malformed("a side's entry its text does not spell", self.entry)) }
    }

    /// The value the slot at `site` of a record holds, `held` its cell or
    /// none for a keyword, `rows` the record's rows and `own` the site of
    /// the cell that names the record's own node, whose sides are the
    /// record's; none for an absent slot.
    fn value(&self, rows: &RowFields, own: Option<CellSite>, site: CellSite, held: Option<Cell>) -> Result<Option<Value>, ArenaError> {
        let says = |bytes: Bytes, record: Option<Address>| if bytes.entry == self.entry { Says::Of(bytes.span, record) } else { Says::Own(bytes) };
        let on = |side| rows.at_site(site.word, site.item, side);
        let (leading, trailing) = (on(crate::trivia_table::TriviaSide::Leading), on(crate::trivia_table::TriviaSide::Trailing));
        Ok(Some(match held {
            None | Some(Cell::Unit { .. }) => Value { site, says: Says::Kind, leading, trailing },
            Some(Cell::Leaf { text, .. }) if own == Some(site) => Value { site, says: says(leaf_bytes(self.arena, text)?, None), leading: None, trailing: None },
            Some(Cell::Leaf { text, .. }) => Value { site, says: says(leaf_bytes(self.arena, text)?, None), leading, trailing },
            Some(Cell::Text { text }) => Value { site, says: says(leaf_bytes(self.arena, text)?, None), leading: None, trailing: None },
            Some(Cell::Child { at, .. }) => {
                let (_, _, rows) = RowFields::of_record(self.arena, at)?;
                let (leading, trailing) = rows.map_or((None, None), |rows| (rows.leading, rows.trailing));
                Value { site, says: says(record_bytes(self.arena, at)?, Some(at)), leading, trailing }
            }
            Some(Cell::Absent | Cell::NamedLeaf { .. }) => return Ok(None),
        }))
    }

    /// What `visit` answers first for the values of the record at `at`, met
    /// from the edge on `side` of its render body.
    fn values<T>(&self, at: Address, side: Side, mut visit: impl FnMut(Value) -> Result<Option<T>, ArenaError>) -> Result<Option<T>, ArenaError> {
        let (shape_of, _) = self.shape;
        let Some(shape) = shape_of(self.arena.header_kind(at)?) else { return Ok(None) };
        let (_, _, rows) = RowFields::of_record(self.arena, at)?;
        let rows = rows.unwrap_or_default();
        let own = SideFacts::at_site_at(self.arena, super::side_of(self.arena, at)?)?;
        from_edge(self.arena, at, shape, side, |site, held| self.value(&rows, own, site, held.map(|(_, cell)| cell))?.map_or(Ok(None), &mut visit))
    }

    /// Where the bytes that the template of the record at `at`, over `span`,
    /// writes end on `side`: past the entries the items at that edge hold.
    fn edge(&self, at: Address, span: Span, side: Side) -> Result<u32, ArenaError> {
        let edge = edge_of(span, side);
        let found = self.values(at, side, |value| {
            Ok(match value.says {
                Says::Of(of, _) if of.start == of.end => None,
                Says::Of(of, record) => Some(if edge_of(of, side) == edge { self.outer(&value, of, record, side)? } else { edge }),
                Says::Own(own) => {
                    let inward = if side == Side::Before { Side::After } else { Side::Before };
                    let there = self.next(own, edge, inward)?.is_some_and(|there| edge_of(there, side) == edge);
                    Some(if there { self.beside(value.row(side), edge, side)?.map_or(edge, |span| edge_of(span, side)) } else { edge })
                }
                Says::Kind if value.row(side).is_none_or(|row| row.0 == 0) => None,
                Says::Kind => {
                    let part = if side == Side::Before { Part::Leading } else { Part::Trailing };
                    let there = self.body(at, span)?.into_iter().find(|stands| stands.site == Some(value.site) && stands.part == part);
                    there.map(|stands| edge_of(stands.span, side)).filter(|&there| if side == Side::Before { there < edge } else { there > edge })
                }
            })
        })?;
        Ok(found.unwrap_or(edge))
    }

    /// Where all that `value` holds ends on `side`: past what its record
    /// `record`, over `of`, writes there and past the entries of its own
    /// side.
    fn outer(&self, value: &Value, of: Span, record: Option<Address>, side: Side) -> Result<u32, ArenaError> {
        let inner = record.map_or(Ok(edge_of(of, side)), |at| self.edge(at, of, side))?;
        Ok(self.beside(value.row(side), inner, side)?.map_or(inner, |span| edge_of(span, side)))
    }

    /// Where the sides of each leaf, unit and keyword of the record at `at`,
    /// over `span`, stand, and each value with a text of its own, with its
    /// sides.
    fn body(&self, at: Address, span: Span) -> Result<Vec<Stands>, ArenaError> {
        let mut values = Vec::new();
        self.values(at, Side::Before, |value| {
            values.push(value);
            Ok(None::<()>)
        })?;
        let mut parts = Vec::new();
        let mut from = 0;
        while let Some(value) = values.get(from) {
            let Says::Of(of, record) = value.says else {
                let to = values[from..].iter().position(|value| matches!(value.says, Says::Of(..))).map_or(values.len(), |many| from + many);
                self.between(&values, from..to, span, &mut parts)?;
                from = to;
                continue;
            };
            if record.is_none() {
                parts.extend(self.beside(value.leading, of.start, Side::Before)?.map(|span| value.holds(Part::Leading, span)));
                parts.extend(self.beside(value.trailing, of.end, Side::After)?.map(|span| value.holds(Part::Trailing, span)));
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
    fn between(&self, values: &[Value], run: std::ops::Range<usize>, span: Span, parts: &mut Vec<Stands>) -> Result<(), ArenaError> {
        let of = |value: Option<&Value>, side: Side| match value {
            Some(&Value { says: Says::Of(of, record), .. }) => self.outer(value.ok_or(malformed("a value", self.entry))?, of, record, side).map(Some),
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
                parts.extend(self.beside(first.leading, span.start, Side::Before)?.map(|span| first.holds(Part::Leading, span)));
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
        let mut in_order: Vec<(&Value, Part)> = values.iter().flat_map(|value| [Part::Leading, Part::Value, Part::Trailing].map(|part| (value, part))).skip(usize::from(!leading)).collect();
        if side == Side::Before {
            in_order.reverse();
        }
        for (value, part) in in_order {
            let mut found = true;
            let there = match (part, value.says) {
                (Part::Leading, _) => self.entries(value.leading, from, side, &mut found)?,
                (Part::Trailing, _) => self.entries(value.trailing, from, side, &mut found)?,
                (Part::Value, Says::Own(own)) => {
                    let there = self.next(own, from, side)?;
                    found = there.is_some();
                    there
                }
                (Part::Value, _) => None,
            };
            if !found {
                return Ok(None);
            }
            if let Some(span) = there {
                from = edge_of(span, side);
                parts.push(value.holds(part, span));
            }
        }
        Ok(Some(parts))
    }
}
