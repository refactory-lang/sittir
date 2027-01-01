//! Where a read's record keeps a node that has no record of its own, as
//! its slots name it: the word its cell starts at and, in a list slot, the
//! item. A record keeps the site of a cell that names its own node
//! (`SideRecord::at_site`), whose name is the record's.

use super::side::SideFacts;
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

fn shape_of(arena: &dyn ArenaRead, holder: Address, shape: fn(KindId) -> Option<RecordShape>) -> Result<(RecordShape, &[u32]), ArenaError> {
    let kind = arena.header_kind(holder)?;
    let shape = shape(kind).ok_or(malformed("record kind", u32::from(kind.0)))?;
    Ok((shape, arena.words(holder, shape.words)?))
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

/// The cell at `site` of the record at `holder`, a read's or a built one,
/// the record's shape found by `shape`, undecoded; none for an item past
/// the end of the list there.
fn cell_word(arena: &dyn ArenaRead, holder: Address, shape: fn(KindId) -> Option<RecordShape>, site: CellSite) -> Result<Option<CellWord>, ArenaError> {
    let (shape, words) = shape_of(arena, holder, shape)?;
    cell_word_in(arena, shape, words, site)
}

/// `cell_word`, the record's shape `shape` and its words `words` read.
fn cell_word_in(arena: &dyn ArenaRead, shape: RecordShape, words: &[u32], site: CellSite) -> Result<Option<CellWord>, ArenaError> {
    let cell: CellShape = *shape.cells.iter().find(|cell| cell.word == site.word).ok_or(malformed("cell site word", site.word))?;
    let held = CellWord(*words.get(cell.word as usize).ok_or(malformed("cell word", cell.word))?);
    if cell.run {
        return ListCell::of_word(held, arena)?.cell(arena, site.item);
    }
    if site.item != 0 {
        return Err(malformed("cell site item", site.item));
    }
    Ok(Some(held))
}

/// The cell at `site` of the record at `holder`, a read's or a built one,
/// the record's shape found by `shape`; none for an item past the end of
/// the list there.
pub(crate) fn cell_at(arena: &dyn ArenaRead, holder: Address, shape: fn(KindId) -> Option<RecordShape>, site: CellSite) -> Result<Option<Cell>, ArenaError> {
    cell_word(arena, holder, shape, site)?.map(|word| Cell::decode(word, arena)).transpose()
}

/// Whether the child the record at `holder` holds at `site` is a unit: the
/// cell there, a read's record's or a built record's, the record's shape
/// found by `shape`; false for an item past the end of the list there,
/// which holds no child. At a flag's site, whether its bit is set: its
/// keyword is then the child there.
///
/// # Errors
///
/// What reading the record refuses, and `ArenaError::Malformed` for a site
/// no cell or flag of the record is at, or an item past 0 in a slot of one
/// cell.
pub fn holds_unit(arena: &dyn ArenaRead, holder: Address, shape: fn(KindId) -> Option<RecordShape>, site: CellSite) -> Result<bool, ArenaError> {
    let (record, words) = shape_of(arena, holder, shape)?;
    if let Some(bit) = flag_bit(&record, site) {
        return Ok(words.get(site.word as usize).ok_or(malformed("flag word", site.word))? >> bit & 1 == 1);
    }
    Ok(matches!(cell_word_in(arena, record, words, site)?.map(|word| Cell::decode(word, arena)).transpose()?, Some(Cell::Unit { .. })))
}

/// The name of the node kept at `site`: its record's, or its holder's and
/// the site of its cell, a flag's its word and its bit, the bit where a
/// unit's item stands; none for a count slot's keyword.
#[must_use]
pub fn site_name(site: super::NodeSite) -> Option<crate::types::NodeId> {
    match site {
        super::NodeSite::Record(at) => Some(crate::types::NodeId::record(at.0)),
        super::NodeSite::Leaf(site) | super::NodeSite::Unit(site) => Some(crate::types::NodeId::leaf(site.holder.0, site.word, site.item.0)),
        super::NodeSite::Flag { holder, word, bit } => Some(crate::types::NodeId::leaf(holder.0, word, u32::from(bit))),
        super::NodeSite::Count { .. } => None,
    }
}

/// Where the node `name` names is kept: its own record, which a site the
/// record keeps for its own node (`SideRecord::at_site`) names too; a flag's
/// keyword at its holder's flag site; or the leaf or unit the cell at its
/// site holds.
///
/// # Errors
///
/// What reading the holder's record refuses, and `ArenaError::Malformed` for
/// a site whose cell holds no leaf or unit.
pub fn node_site(arena: &dyn ArenaRead, shape: fn(KindId) -> Option<RecordShape>, name: crate::types::NodeId) -> Result<super::NodeSite, ArenaError> {
    let holder = Address(name.address());
    let Some([word, item]) = name.site() else { return Ok(super::NodeSite::Record(holder)) };
    let site = CellSite { word, item };
    if SideFacts::at_site_at(arena, super::side_of(arena, holder)?)? == Some(site) {
        return Ok(super::NodeSite::Record(holder));
    }
    let (record, words) = shape_of(arena, holder, shape)?;
    if let Some(bit) = flag_bit(&record, site) {
        return Ok(super::NodeSite::Flag { holder, word, bit });
    }
    let at = crate::trivia_store::Site { holder, word, item: crate::types::ItemIndex(item) };
    match cell_word_in(arena, record, words, site)?.map(|word| Cell::decode(word, arena)).transpose()? {
        Some(Cell::Leaf { .. }) => Ok(super::NodeSite::Leaf(at)),
        Some(Cell::Unit { .. }) => Ok(super::NodeSite::Unit(at)),
        Some(_) => Err(malformed("cell site", word)),
        None => Err(malformed("cell site item", item)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::arena::built_image::{built_cell, BuiltImage};
    use crate::arena::side::SideRecord;
    use crate::arena::{NodeSite, TextRef};
    use crate::slot::ChangedEdges;
    use crate::trivia_store::Site;
    use crate::types::{ItemIndex, NodeId};

    const HOLDER: KindId = KindId(20);
    const CELLS: &[CellShape] = &[
        CellShape { word: 2, run: false, key: "_content", ..CellShape::BARE },
        CellShape { word: 3, run: false, key: "_name", ..CellShape::BARE },
    ];

    fn shape(kind: KindId) -> Option<RecordShape> {
        (kind == HOLDER).then_some(RecordShape { words: 4, cells: CELLS, ..RecordShape::BARE })
    }

    #[test]
    fn a_cell_naming_its_holders_own_node_names_its_record() {
        let mut image = BuiltImage::new();
        let source = image.entry("f(x)");
        let content = image.text_ref(&TextRef::Slice { kind: HOLDER, entry: source, offset: 0, len: 4 });
        let name = image.text_ref(&TextRef::Slice { kind: KindId(12), entry: source, offset: 2, len: 1 });
        let (own, named) = (CellSite { word: 2, item: 0 }, CellSite { word: 3, item: 0 });
        let side = SideRecord { at: Some(TextRef::Slice { kind: KindId::BLANK, entry: source, offset: 0, len: 4 }), at_site: Some(own), ..SideRecord::default() }
            .write(&mut |words| Ok(BuiltImage::words(&mut image, words)))
            .expect("a side record");
        let cell = |at| built_cell(at, ChangedEdges::default());
        let holder = image.record(HOLDER, 4, &[(1, side.0), (2, cell(content)), (3, cell(name))]);
        assert_eq!(node_site(&image, shape, NodeId::leaf(holder.0, own.word, own.item)), Ok(NodeSite::Record(holder)));
        let leaf = NodeSite::Leaf(Site { holder, word: named.word, item: ItemIndex(named.item) });
        assert_eq!(node_site(&image, shape, NodeId::leaf(holder.0, named.word, named.item)), Ok(leaf));
        assert_eq!([NodeSite::Record(holder), leaf].map(site_name), [NodeId::record(holder.0), NodeId::leaf(holder.0, named.word, named.item)].map(Some));
    }

    const LISTED: KindId = KindId(21);
    const LISTED_CELLS: &[CellShape] = &[
        CellShape { word: 2, run: false, key: "_head", ..CellShape::BARE },
        CellShape { word: 3, run: true, key: "_items", ..CellShape::BARE },
    ];

    fn listed(kind: KindId) -> Option<RecordShape> {
        (kind == LISTED).then_some(RecordShape { words: 4, cells: LISTED_CELLS, ..RecordShape::BARE })
    }

    #[test]
    fn a_built_record_s_unit_is_the_cell_at_its_site_a_list_item_past_the_list_none() {
        let mut image = BuiltImage::new();
        let source = image.entry("a");
        let leaf = built_cell(image.text_ref(&TextRef::Slice { kind: KindId(12), entry: source, offset: 0, len: 1 }), ChangedEdges::default());
        let unit = crate::arena::built_image::unit_cell(KindId(7));
        let items = image.run(&[leaf, unit, leaf]);
        let holder = image.record(LISTED, 4, &[(2, unit), (3, items)]);
        let unit_at = |word, item| holds_unit(&image, holder, listed, CellSite { word, item });
        assert_eq!(unit_at(2, 0), Ok(true));
        assert!(unit_at(2, 1).is_err(), "a slot of one cell holds no second item");
        assert_eq!(unit_at(3, 0), Ok(false));
        assert_eq!(unit_at(3, 1), Ok(true));
        assert_eq!(unit_at(3, 2), Ok(false));
        assert_eq!(unit_at(3, 3), Ok(false), "an item past the list's end holds no child");
        assert!(unit_at(5, 0).is_err(), "no cell of the record is at word 5");
    }

    #[test]
    fn every_item_of_a_list_is_asked_for_its_unit_in_time_linear_in_its_length() {
        crate::arena::growth::assert_linear("asking every item of a list for its unit", [4_000, 16_000], |len| {
            let mut image = BuiltImage::new();
            let unit = crate::arena::built_image::unit_cell(KindId(7));
            let items = image.run(&vec![unit; len as usize]);
            let holder = image.record(LISTED, 4, &[(2, unit), (3, items)]);
            let start = std::time::Instant::now();
            let units = (0..len).filter(|&item| holds_unit(&image, holder, listed, CellSite { word: 3, item }) == Ok(true)).count();
            let took = start.elapsed();
            assert_eq!(units, len as usize);
            took
        });
    }

    #[test]
    fn two_leaves_without_a_width_at_one_offset_are_kept_each_at_its_own_cell_s_site() {
        let mut image = BuiltImage::new();
        let source = image.entry("f()");
        let texts = [12, 13].map(|kind| image.text_ref(&TextRef::Slice { kind: KindId(kind), entry: source, offset: 2, len: 0 }));
        let side = SideRecord { at: Some(TextRef::Slice { kind: KindId::BLANK, entry: source, offset: 0, len: 3 }), ..SideRecord::default() }
            .write(&mut |words| Ok(BuiltImage::words(&mut image, words)))
            .expect("a side record");
        let [first, second] = texts.map(|at| built_cell(at, ChangedEdges::default()));
        let holder = image.record(HOLDER, 4, &[(1, side.0), (2, first), (3, second)]);
        for word in [2, 3] {
            assert_eq!(node_site(&image, shape, NodeId::leaf(holder.0, word, 0)), Ok(NodeSite::Leaf(Site { holder, word, item: ItemIndex(0) })));
        }
    }
}
