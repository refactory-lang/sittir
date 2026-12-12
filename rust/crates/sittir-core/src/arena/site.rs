//! Where a read's record keeps a node that has no record of its own, as
//! its slots name it: the word its cell starts at and, in a list slot, the
//! item. The cell there holds the node's row in the record's run, so a
//! site names the node past a call as the row does, and each is found
//! from the other through the record's shape.

use super::cell::ParsedForm;
use super::{Address, ArenaError, ArenaRead, Cell, CellShape, CellWord, ListCell, RecordShape};
use crate::types::KindId;

/// A cell's place in its record: the word its slot's cell starts at, and
/// the item of a list slot, 0 in a slot of one cell.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct CellSite {
    pub word: u32,
    pub item: u32,
}

fn malformed(what: &'static str, word: u32) -> ArenaError {
    ArenaError::Malformed { what, word }
}

fn shape_of(arena: &dyn ArenaRead, holder: Address, shape: fn(KindId) -> Option<RecordShape>, bits: u32) -> Result<(RecordShape, &[u32]), ArenaError> {
    let kind = arena.header_kind(holder, bits)?;
    let shape = shape(kind).ok_or(malformed("record kind", u32::from(kind.0)))?;
    Ok((shape, arena.words(holder, shape.words)?))
}

fn slot_words(words: &[u32], cell: CellShape) -> Result<&[u32], ArenaError> {
    words.get(cell.word as usize..(cell.word + cell.width) as usize).ok_or(malformed("cell word", cell.word))
}

/// The bit of the flag a record of shape `record` keeps at `site`: a
/// flag's site is its word, its bit standing as the item. None for any
/// other site.
fn flag_bit(record: &RecordShape, site: CellSite) -> Option<u8> {
    record.order.iter().find_map(|slot| match *slot {
        super::BodySlot::Flag { word, bit, .. } if word == site.word && u32::from(bit) == site.item => Some(bit),
        _ => None,
    })
}

/// The words of the cell at `site` of the read's record at `holder`, and
/// its slot's shape, the record's shape found by `shape`; none for an item
/// past the end of the list there.
fn cell_words(arena: &dyn ArenaRead, holder: Address, shape: fn(KindId) -> Option<RecordShape>, bits: u32, site: CellSite) -> Result<Option<(&[u32], CellShape)>, ArenaError> {
    let (shape, words) = shape_of(arena, holder, shape, bits)?;
    cell_words_in(arena, shape, words, site)
}

/// `cell_words`, the record's shape `shape` and its words `words` read.
fn cell_words_in<'a>(arena: &'a dyn ArenaRead, shape: RecordShape, words: &'a [u32], site: CellSite) -> Result<Option<(&'a [u32], CellShape)>, ArenaError> {
    let cell = *shape.cells.iter().find(|cell| cell.word == site.word).ok_or(malformed("cell site word", site.word))?;
    match cell.run {
        None if site.item == 0 => Ok(Some((slot_words(words, cell)?, cell))),
        None => Err(malformed("cell site item", site.item)),
        Some(width) => {
            let list = ListCell::of_word(CellWord(slot_words(words, CellShape { width: 1, ..cell })?[0]), arena)?;
            Ok(list.items(arena, width)?.nth(site.item as usize).map(|item| (item, cell)))
        }
    }
}

/// The cell at `site` of the read's record at `holder`, the record's shape
/// found by `shape`; none for an item past the end of the list there.
pub(crate) fn parsed_cell(arena: &dyn ArenaRead, holder: Address, shape: fn(KindId) -> Option<RecordShape>, bits: u32, site: CellSite) -> Result<Option<Cell>, ArenaError> {
    cell_words(arena, holder, shape, bits, site)?.map(|(words, cell)| Cell::decode_parsed(words, cell, holder, arena, bits)).transpose()
}

/// The form of the cell at `site` of the read's record at `holder`, the row
/// a leaf or a `MISSING` unit names left unread (`Cell::parsed_form`); none
/// for an item past the end of the list there.
fn parsed_form(arena: &dyn ArenaRead, holder: Address, shape: fn(KindId) -> Option<RecordShape>, bits: u32, site: CellSite) -> Result<Option<ParsedForm>, ArenaError> {
    cell_words(arena, holder, shape, bits, site)?.map(|(words, cell)| Cell::parsed_form(words, cell, arena, bits)).transpose()
}

/// The row in its run that the cell at `site` of the read's record at
/// `holder` names, the record's shape found by `shape`.
///
/// # Errors
///
/// What reading the record refuses, and `ArenaError::Malformed` for a site
/// no cell of the record is at or whose cell holds no such node.
pub fn site_row(arena: &dyn ArenaRead, holder: Address, shape: fn(KindId) -> Option<RecordShape>, bits: u32, site: CellSite) -> Result<u32, ArenaError> {
    let form = parsed_form(arena, holder, shape, bits, site)?.ok_or(malformed("cell site item", site.item))?;
    form.row().map(|row| row.0).ok_or(malformed("cell site", site.word))
}

/// Whether the child the record at `holder` holds at `site` is a unit: the
/// cell there, a read's record's parsed cell or a built record's cell,
/// the record's shape found by `shape`; false for an item past the end of
/// the list there, which holds no child. At a flag's site, whether its bit
/// is set: its keyword is then the child there.
///
/// # Errors
///
/// What reading the record refuses, and `ArenaError::Malformed` for a site
/// no cell or flag of the record is at.
pub fn holds_unit(arena: &dyn ArenaRead, holder: Address, shape: fn(KindId) -> Option<RecordShape>, bits: u32, site: CellSite) -> Result<bool, ArenaError> {
    let (record, words) = shape_of(arena, holder, shape, bits)?;
    if let Some(bit) = flag_bit(&record, site) {
        return Ok(words.get(site.word as usize).ok_or(malformed("flag word", site.word))? >> bit & 1 == 1);
    }
    if arena.parsed_chunk(holder.chunk()) {
        let form = cell_words_in(arena, record, words, site)?.map(|(words, cell)| Cell::parsed_form(words, cell, arena, bits)).transpose()?;
        return Ok(matches!(form, Some(ParsedForm::Held(Cell::Unit { .. }) | ParsedForm::Missing(_))));
    }
    if !record.cells.iter().any(|cell| cell.word == site.word) {
        return Err(malformed("cell site word", site.word));
    }
    let mut unit = false;
    super::cell::built_cells(arena, holder, record, super::cell::Lists::Items, |cell, item, word| {
        if cell.word == site.word && item == site.item {
            unit = matches!(Cell::decode_built(word, arena, bits)?, Cell::Unit { .. });
        }
        Ok(())
    })?;
    Ok(unit)
}

/// The rows a cell of each read's record names, with the cell's site, by
/// record, sorted by row: what `site_name` reads once a record.
pub type RowSites = std::collections::HashMap<Address, Vec<(u32, CellSite)>, crate::heap::IndexState>;

/// The name of the node kept at `site`: its record's, or its holder's and
/// the site of the cell naming its row, `known` holding each holder's
/// cells once read; none for a row no cell of its holder names.
///
/// # Errors
///
/// What reading a holder's cells refuses (`row_sites`).
pub fn site_name(arena: &dyn ArenaRead, shape: fn(KindId) -> Option<RecordShape>, bits: u32, site: super::NodeSite, known: &mut RowSites) -> Result<Option<crate::types::NodeId>, ArenaError> {
    let (holder, row) = match site {
        super::NodeSite::Record(at) => return Ok(Some(crate::types::NodeId::record(at.0))),
        super::NodeSite::Row { holder, word } => (holder, word + 2),
        super::NodeSite::Unit(site) => return Ok(Some(crate::types::NodeId::leaf(site.holder.0, site.word, site.item.0))),
        super::NodeSite::Flag { holder, word, bit } => return Ok(Some(crate::types::NodeId::leaf(holder.0, word, u32::from(bit)))),
        super::NodeSite::Count { .. } => return Ok(None),
    };
    let sites = match known.entry(holder) {
        std::collections::hash_map::Entry::Occupied(sites) => sites.into_mut(),
        std::collections::hash_map::Entry::Vacant(unread) => {
            let mut sites = row_sites(arena, holder, shape, bits)?;
            sites.sort_unstable_by_key(|&(row, _)| row);
            unread.insert(sites)
        }
    };
    Ok(sites.binary_search_by_key(&row, |&(row, _)| row).ok().map(|at| {
        let CellSite { word, item } = sites[at].1;
        crate::types::NodeId::leaf(holder.0, word, item)
    }))
}

/// Visits each row of its run that a cell of the read's record at `holder`
/// names for a node with no record of its own, with the cell's site, the
/// record's shape found by `shape`, until `visit` breaks.
fn visit_row_sites<B>(arena: &dyn ArenaRead, holder: Address, shape: fn(KindId) -> Option<RecordShape>, bits: u32, mut visit: impl FnMut(u32, CellSite) -> std::ops::ControlFlow<B>) -> Result<std::ops::ControlFlow<B>, ArenaError> {
    use std::ops::ControlFlow::{Break, Continue};
    let (shape, words) = shape_of(arena, holder, shape, bits)?;
    for &cell in shape.cells {
        match cell.run {
            None => {
                if let Some(row) = Cell::parsed_form(slot_words(words, cell)?, cell, arena, bits)?.row().map(|row| row.0) {
                    if let Break(found) = visit(row, CellSite { word: cell.word, item: 0 }) {
                        return Ok(Break(found));
                    }
                }
            }
            Some(width) => {
                let word = slot_words(words, CellShape { width: 1, ..cell })?[0];
                if word == 0 {
                    continue;
                }
                for (item, held) in ListCell::of_word(CellWord(word), arena)?.items(arena, width)?.enumerate() {
                    if let Some(row) = Cell::parsed_form(held, cell, arena, bits)?.row().map(|row| row.0) {
                        if let Break(found) = visit(row, CellSite { word: cell.word, item: crate::types::narrow(item) }) {
                            return Ok(Break(found));
                        }
                    }
                }
            }
        }
    }
    Ok(Continue(()))
}

/// Each row of its run that a cell of the read's record at `holder` names
/// for a node with no record of its own, with the cell's site, the
/// record's shape found by `shape`.
///
/// # Errors
///
/// What reading the record or decoding a cell of it refuses.
pub fn row_sites(arena: &dyn ArenaRead, holder: Address, shape: fn(KindId) -> Option<RecordShape>, bits: u32) -> Result<Vec<(u32, CellSite)>, ArenaError> {
    let mut sites = Vec::new();
    let std::ops::ControlFlow::Continue(()) = visit_row_sites::<std::convert::Infallible>(arena, holder, shape, bits, |row, site| {
        sites.push((row, site));
        std::ops::ControlFlow::Continue(())
    })?;
    Ok(sites)
}

/// The name of the node kept at `site`, read from its holder's cells in
/// place, with no list of them kept; none for a row no cell of its holder
/// names, and for a count slot's keyword. A flag is named by its word and
/// its bit, the bit where a unit's item stands.
///
/// # Errors
///
/// What reading the holder's cells refuses.
pub(crate) fn site_name_in_place(arena: &dyn ArenaRead, shape: fn(KindId) -> Option<RecordShape>, bits: u32, site: super::NodeSite) -> Result<Option<crate::types::NodeId>, ArenaError> {
    let (holder, named) = match site {
        super::NodeSite::Record(at) => return Ok(Some(crate::types::NodeId::record(at.0))),
        super::NodeSite::Row { holder, word } => (holder, word + 2),
        super::NodeSite::Unit(site) => return Ok(Some(crate::types::NodeId::leaf(site.holder.0, site.word, site.item.0))),
        super::NodeSite::Flag { holder, word, bit } => return Ok(Some(crate::types::NodeId::leaf(holder.0, word, u32::from(bit)))),
        super::NodeSite::Count { .. } => return Ok(None),
    };
    let found = visit_row_sites(arena, holder, shape, bits, |row, site| if row == named { std::ops::ControlFlow::Break(site) } else { std::ops::ControlFlow::Continue(()) })?;
    Ok(match found {
        std::ops::ControlFlow::Break(CellSite { word, item }) => Some(crate::types::NodeId::leaf(holder.0, word, item)),
        std::ops::ControlFlow::Continue(()) => None,
    })
}

/// Where the node `name` names is kept: its own record, a flag's keyword
/// at its holder's flag site, or the row of its record's run that the cell
/// at its site names, a cell row of 1 being the record's own node.
///
/// # Errors
///
/// As `site_row`.
pub fn node_site(arena: &dyn ArenaRead, shape: fn(KindId) -> Option<RecordShape>, bits: u32, name: crate::types::NodeId) -> Result<super::NodeSite, ArenaError> {
    let holder = Address(name.address());
    let Some([word, item]) = name.site() else { return Ok(super::NodeSite::Record(holder)) };
    let (record, words) = shape_of(arena, holder, shape, bits)?;
    if let Some(bit) = flag_bit(&record, CellSite { word, item }) {
        return Ok(super::NodeSite::Flag { holder, word, bit });
    }
    let form = cell_words_in(arena, record, words, CellSite { word, item })?.map(|(words, cell)| Cell::parsed_form(words, cell, arena, bits)).transpose()?.ok_or(malformed("cell site item", item))?;
    if matches!(form, ParsedForm::Held(Cell::Unit { row: None, .. })) {
        return Ok(super::NodeSite::Unit(crate::trivia_store::Site { holder, word, item: crate::types::ItemIndex(item) }));
    }
    Ok(match form.row().map(|row| row.0).ok_or(malformed("cell site", word))? {
        1 => super::NodeSite::Record(holder),
        row => super::NodeSite::Row { holder, word: row.checked_sub(2).ok_or(malformed("cell row", row))? },
    })
}
