//! Where a read's record keeps a node that has no record of its own, as
//! its slots name it: the word its cell starts at and, in a list slot, the
//! item. A kept row of the record's run records the site of the cell it
//! describes, and the record's own row the site of a cell naming the
//! record's own node, so a site names the node past a call as the row does,
//! and each is found from the other. A leaf or unit no row describes is
//! kept at its cell's site alone.

use super::side::HolderRows;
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

/// The row of its run that describes the cell at `site` of the read's
/// record at `holder`: 1 for the record's own node.
///
/// # Errors
///
/// What reading the record's side record and header refuses, and
/// `ArenaError::Malformed` for a site no kept row describes.
pub fn site_row(arena: &dyn ArenaRead, holder: Address, site: CellSite) -> Result<u32, ArenaError> {
    HolderRows::new(arena, holder).site_index(site)?.map(|row| row.0).ok_or(malformed("cell site", site.word))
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

/// The rows of each read's record that describe a cell, with the cell's
/// site, by record, sorted by row: what `site_name` reads once a record.
pub type RowSites = std::collections::HashMap<Address, Vec<(u32, CellSite)>, crate::heap::IndexState>;

/// The name of the node kept at `site`: its record's, or its holder's and
/// the site of its cell, which for a row is the cell the row describes,
/// `known` holding each holder's rows once read, and a flag's its word and
/// its bit; none for a row that describes no cell, and for a count slot's
/// keyword.
///
/// # Errors
///
/// What reading a holder's rows refuses (`row_sites`).
pub fn site_name(arena: &dyn ArenaRead, site: super::NodeSite, known: &mut RowSites) -> Result<Option<crate::types::NodeId>, ArenaError> {
    let (holder, row) = match site {
        super::NodeSite::Record(at) => return Ok(Some(crate::types::NodeId::record(at.0))),
        super::NodeSite::Row { holder, word } => (holder, word + 2),
        super::NodeSite::Leaf(site) | super::NodeSite::Unit(site) => return Ok(Some(crate::types::NodeId::leaf(site.holder.0, site.word, site.item.0))),
        super::NodeSite::Flag { holder, word, bit } => return Ok(Some(crate::types::NodeId::leaf(holder.0, word, u32::from(bit)))),
        super::NodeSite::Count { .. } => return Ok(None),
    };
    let sites = match known.entry(holder) {
        std::collections::hash_map::Entry::Occupied(sites) => sites.into_mut(),
        std::collections::hash_map::Entry::Vacant(unread) => {
            let mut sites = row_sites(arena, holder)?;
            sites.sort_unstable_by_key(|&(row, _)| row);
            unread.insert(sites)
        }
    };
    Ok(sites.binary_search_by_key(&row, |&(row, _)| row).ok().map(|at| {
        let CellSite { word, item } = sites[at].1;
        crate::types::NodeId::leaf(holder.0, word, item)
    }))
}

/// Visits each row of the read's record at `holder` that describes a cell,
/// with the cell's site: its own row, 1, when a cell names its own node,
/// then each row of its run that records a site, until `visit` breaks.
fn visit_row_sites<B>(arena: &dyn ArenaRead, holder: Address, mut visit: impl FnMut(u32, CellSite) -> std::ops::ControlFlow<B>) -> Result<std::ops::ControlFlow<B>, ArenaError> {
    use std::ops::ControlFlow::{Break, Continue};
    let facts = super::side::SideFacts::read(arena, super::side_of(arena, holder)?)?;
    if let Some(site) = facts.at_site {
        if let Break(found) = visit(1, site) {
            return Ok(Break(found));
        }
    }
    let Some(run) = facts.run else { return Ok(Continue(())) };
    let mut entries = run.in_place(arena)?;
    loop {
        let word = entries.word();
        match entries.next().transpose()? {
            None => return Ok(Continue(())),
            Some(super::side::RunEntry::Row { site: Some(site), .. }) => {
                if let Break(found) = visit(word + 2, site) {
                    return Ok(Break(found));
                }
            }
            Some(_) => {}
        }
    }
}

/// Each row of the read's record at `holder` that describes a cell, with
/// the cell's site.
///
/// # Errors
///
/// What reading the record's side record and its run refuses.
pub fn row_sites(arena: &dyn ArenaRead, holder: Address) -> Result<Vec<(u32, CellSite)>, ArenaError> {
    let mut sites = Vec::new();
    let std::ops::ControlFlow::Continue(()) = visit_row_sites::<std::convert::Infallible>(arena, holder, |row, site| {
        sites.push((row, site));
        std::ops::ControlFlow::Continue(())
    })?;
    Ok(sites)
}

/// The name of the node kept at `site`, a row's read from its own run
/// entry in place (`SideFacts::run_entry`); none for a row that describes
/// no cell, and for a count slot's keyword. A flag is named by its word and
/// its bit, the bit where a unit's item stands.
///
/// # Errors
///
/// What reading the holder's side record and the row's entry refuses.
pub(crate) fn site_name_in_place(arena: &dyn ArenaRead, site: super::NodeSite) -> Result<Option<crate::types::NodeId>, ArenaError> {
    let (holder, word) = match site {
        super::NodeSite::Record(at) => return Ok(Some(crate::types::NodeId::record(at.0))),
        super::NodeSite::Row { holder, word } => (holder, word),
        super::NodeSite::Leaf(site) | super::NodeSite::Unit(site) => return Ok(Some(crate::types::NodeId::leaf(site.holder.0, site.word, site.item.0))),
        super::NodeSite::Flag { holder, word, bit } => return Ok(Some(crate::types::NodeId::leaf(holder.0, word, u32::from(bit)))),
        super::NodeSite::Count { .. } => return Ok(None),
    };
    Ok(match super::side::SideFacts::read(arena, super::side_of(arena, holder)?)?.run_entry(arena, word)? {
        Some(super::side::RunEntry::Row { site: Some(CellSite { word, item }), .. }) => Some(crate::types::NodeId::leaf(holder.0, word, item)),
        _ => None,
    })
}

/// How many holders `SiteRows` keeps its place in.
const SITE_HOLDERS: usize = 8;

/// What `node_site` keeps of each of the holders it was last asked about,
/// the most recent first (`HolderSites`): a name asked again reads no run
/// entry, names asked in the order their holder's run holds them read each
/// of its entries once, and names asked in any other order read them once
/// more.
#[derive(Debug, Default)]
pub struct SiteRows {
    held: Vec<HolderSites>,
}

/// Where `node_site` stands in one holder's run: the site it was last
/// asked and where that node is kept, and where its searches of the
/// holder's rows stand (`HolderRows`).
#[derive(Debug)]
struct HolderSites {
    holder: Address,
    last: Option<(CellSite, super::NodeSite)>,
    search: super::side::RowSearch,
}

impl HolderSites {
    /// The row of the run of `holder` that describes the cell at `site`
    /// (`HolderRows::site_index`), searched on from where the last search
    /// stood.
    fn row(&mut self, arena: &dyn ArenaRead, site: CellSite) -> Result<Option<u32>, ArenaError> {
        let mut rows = HolderRows::resume(arena, self.holder, std::mem::take(&mut self.search));
        let found = rows.site_index(site);
        self.search = rows.into_search();
        Ok(found?.map(|row| row.0))
    }
}

/// Where the node `name` names is kept: its own record; the row of its
/// record's run that describes the cell at its site, the record's own row
/// being its own node; or, where no row describes that site, a flag's
/// keyword at its holder's flag site, or the leaf or unit the cell holds. A row is looked for from where `rows` last stood in
/// its holder's run, and `rows` keeps where it was found.
///
/// # Errors
///
/// What reading the record's rows refuses, and `ArenaError::Malformed` for
/// a site whose cell no row describes and that holds no leaf or unit.
pub fn node_site(arena: &dyn ArenaRead, shape: fn(KindId) -> Option<RecordShape>, name: crate::types::NodeId, rows: &mut SiteRows) -> Result<super::NodeSite, ArenaError> {
    let holder = Address(name.address());
    let Some([word, item]) = name.site() else { return Ok(super::NodeSite::Record(holder)) };
    let site = CellSite { word, item };
    let at = rows.held.iter().position(|held| held.holder == holder).unwrap_or_else(|| {
        let fresh = HolderSites { holder, last: None, search: super::side::RowSearch::default() };
        if rows.held.len() < SITE_HOLDERS {
            rows.held.reserve_exact(SITE_HOLDERS - rows.held.len());
            rows.held.push(fresh);
            rows.held.len() - 1
        } else {
            rows.held[SITE_HOLDERS - 1] = fresh;
            SITE_HOLDERS - 1
        }
    });
    rows.held[..=at].rotate_right(1);
    let held = &mut rows.held[0];
    if let Some((_, found)) = held.last.filter(|&(asked, _)| asked == site) {
        return Ok(found);
    }
    let found = match held.row(arena, site)? {
        Some(1) => super::NodeSite::Record(holder),
        Some(row) => super::NodeSite::Row { holder, word: row - 2 },
        None => {
            let (record, words) = shape_of(arena, holder, shape)?;
            if let Some(bit) = flag_bit(&record, site) {
                super::NodeSite::Flag { holder, word, bit }
            } else {
                match cell_word_in(arena, record, words, site)?.map(|word| Cell::decode(word, arena)).transpose()? {
                    Some(Cell::Leaf { .. }) => super::NodeSite::Leaf(crate::trivia_store::Site { holder, word, item: crate::types::ItemIndex(item) }),
                    Some(Cell::Unit { .. }) => super::NodeSite::Unit(crate::trivia_store::Site { holder, word, item: crate::types::ItemIndex(item) }),
                    Some(_) => return Err(malformed("cell site", word)),
                    None => return Err(malformed("cell site item", item)),
                }
            }
        }
    };
    held.last = Some((site, found));
    Ok(found)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::arena::built_image::{built_cell, BuiltImage};
    use crate::arena::side::{NodeFacts, RunEntry, SideRecord};
    use crate::arena::{NodeSite, TextRef};
    use crate::slot::ChangedEdges;
    use crate::types::{NodeId, Span};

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
        let facts = NodeFacts { kind: KindId(12), field: None, alias: None, named: true, extra: false, missing: false, holds_error: false, abuts_next: false };
        let side = SideRecord {
            at: Some(TextRef::Slice { kind: KindId::BLANK, entry: source, offset: 0, len: 4 }),
            at_site: Some(own),
            run: vec![RunEntry::Row { facts, span: Span { start: 2, end: 3 }, inner: 0, site: Some(named) }],
            ..SideRecord::default()
        }
        .write(&mut |words| Ok(BuiltImage::words(&mut image, words)))
        .expect("a side record");
        let cell = |at| built_cell(at, ChangedEdges::default());
        let holder = image.record(HOLDER, 4, &[(1, side.0), (2, cell(content)), (3, cell(name))]);
        assert_eq!(node_site(&image, shape, NodeId::leaf(holder.0, own.word, own.item), &mut SiteRows::default()), Ok(NodeSite::Record(holder)));
        assert_eq!(site_row(&image, holder, own), Ok(1));
        assert_eq!(node_site(&image, shape, NodeId::leaf(holder.0, named.word, named.item), &mut SiteRows::default()), Ok(NodeSite::Row { holder, word: 0 }));
        assert_eq!(row_sites(&image, holder), Ok(vec![(1, own), (2, named)]));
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

    /// A record whose run holds six rows, each describing an item of the
    /// list cell at word 3 and starting four words after the one before.
    fn six_rows(image: &mut BuiltImage) -> (Address, Vec<CellSite>) {
        let source = image.entry("f(a,b,c,d,e)");
        let facts = NodeFacts { kind: KindId(12), field: None, alias: None, named: true, extra: false, missing: false, holds_error: false, abuts_next: false };
        let sites: Vec<CellSite> = (0..6).map(|item| CellSite { word: 3, item }).collect();
        let side = SideRecord {
            at: Some(TextRef::Slice { kind: KindId::BLANK, entry: source, offset: 0, len: 12 }),
            run: (0..).zip(&sites).map(|(n, &site)| RunEntry::Row { facts, span: Span { start: 2 * n, end: 2 * n + 1 }, inner: 0, site: Some(site) }).collect(),
            ..SideRecord::default()
        }
        .write(&mut |words| Ok(BuiltImage::words(image, words)))
        .expect("a side record");
        (image.record(HOLDER, 4, &[(1, side.0)]), sites)
    }

    #[test]
    fn names_asked_in_their_holders_run_order_read_each_entry_once_and_a_name_asked_again_reads_none() {
        let mut image = BuiltImage::new();
        let (holder, sites) = six_rows(&mut image);
        let named = |rows: &mut SiteRows, site: CellSite| node_site(&image, shape, NodeId::leaf(holder.0, site.word, site.item), rows);
        let mut rows = SiteRows::default();
        let before = super::super::side::run_entries_decoded();
        for (n, &site) in (0..).zip(&sites) {
            assert_eq!(named(&mut rows, site), Ok(NodeSite::Row { holder, word: 4 * n }));
        }
        assert_eq!(super::super::side::run_entries_decoded() - before, 6, "each run entry read once");
        let again = super::super::side::run_entries_decoded();
        assert_eq!(named(&mut rows, sites[5]), Ok(NodeSite::Row { holder, word: 20 }));
        assert_eq!(super::super::side::run_entries_decoded() - again, 0, "a name asked again reads no entry");
        assert_eq!(named(&mut rows, sites[0]), Ok(NodeSite::Row { holder, word: 0 }), "a name behind the last one asked is found among the rows listed");
        let listed = super::super::side::run_entries_decoded();
        for (n, &site) in (0..6).zip(&sites).rev() {
            assert_eq!(named(&mut rows, site), Ok(NodeSite::Row { holder, word: 4 * n }));
        }
        assert_eq!(super::super::side::run_entries_decoded() - listed, 0, "names asked in any order once the rows are listed read no entry");
    }

    #[test]
    fn a_missing_node_and_a_zero_width_node_at_one_offset_find_their_own_rows() {
        let mut image = BuiltImage::new();
        let source = image.entry("f()");
        let missing = image.text_ref(&TextRef::Slice { kind: KindId(12), entry: source, offset: 2, len: 0 });
        let empty = image.text_ref(&TextRef::Slice { kind: KindId(13), entry: source, offset: 2, len: 0 });
        let (first, second) = (CellSite { word: 2, item: 0 }, CellSite { word: 3, item: 0 });
        let facts = |kind, missing| NodeFacts { kind: KindId(kind), field: None, alias: None, named: true, extra: false, missing, holds_error: missing, abuts_next: false };
        let span = Span { start: 2, end: 2 };
        let side = SideRecord {
            at: Some(TextRef::Slice { kind: KindId::BLANK, entry: source, offset: 0, len: 3 }),
            run: vec![RunEntry::Row { facts: facts(13, false), span, inner: 0, site: Some(second) }, RunEntry::Row { facts: facts(12, true), span, inner: 0, site: Some(first) }],
            ..SideRecord::default()
        }
        .write(&mut |words| Ok(BuiltImage::words(&mut image, words)))
        .expect("a side record");
        let cell = |at| built_cell(at, ChangedEdges::default());
        let holder = image.record(HOLDER, 4, &[(1, side.0), (2, cell(missing)), (3, cell(empty))]);
        let named = |site: CellSite| node_site(&image, shape, NodeId::leaf(holder.0, site.word, site.item), &mut SiteRows::default());
        assert_eq!(named(first), Ok(NodeSite::Row { holder, word: 4 }), "the missing node's cell finds its own row, the second at the offset");
        assert_eq!(named(second), Ok(NodeSite::Row { holder, word: 0 }), "the zero-width node's cell finds its own row, the first at the offset");
        assert_eq!((site_row(&image, holder, first), site_row(&image, holder, second)), (Ok(6), Ok(2)));
    }

    #[test]
    fn a_rows_name_reads_its_own_run_entry_alone() {
        let mut image = BuiltImage::new();
        let (holder, sites) = six_rows(&mut image);
        let before = super::super::side::run_entries_decoded();
        for (n, &CellSite { word, item }) in (0..6).zip(&sites).rev() {
            assert_eq!(site_name_in_place(&image, NodeSite::Row { holder, word: 4 * n }), Ok(Some(NodeId::leaf(holder.0, word, item))));
        }
        if !crate::read::DEBUG_READ_CHECKS {
            assert_eq!(super::super::side::run_entries_decoded() - before, 6, "each name reads its own row's entry alone");
        }
    }

    #[test]
    fn a_holders_rows_asked_for_sites_in_run_order_read_each_entry_once() {
        let mut image = BuiltImage::new();
        let (holder, sites) = six_rows(&mut image);
        let mut rows = super::super::side::HolderRows::new(&image, holder);
        let before = super::super::side::run_entries_decoded();
        for (n, &site) in (0..6).zip(&sites) {
            assert_eq!(rows.site_index(site), Ok(Some(crate::types::NodeIndex(4 * n + 2))));
        }
        assert_eq!(super::super::side::run_entries_decoded() - before, 6, "each run entry read once");
    }

    #[test]
    fn a_leaf_no_row_describes_is_kept_at_its_cells_site() {
        let mut image = BuiltImage::new();
        let source = image.entry("f(x)");
        let name = image.text_ref(&TextRef::Slice { kind: KindId(12), entry: source, offset: 2, len: 1 });
        let side = SideRecord { at: Some(TextRef::Slice { kind: KindId::BLANK, entry: source, offset: 0, len: 4 }), ..SideRecord::default() }
            .write(&mut |words| Ok(BuiltImage::words(&mut image, words)))
            .expect("a side record");
        let holder = image.record(HOLDER, 4, &[(1, side.0), (3, built_cell(name, ChangedEdges::default()))]);
        let leaf = NodeSite::Leaf(crate::trivia_store::Site { holder, word: 3, item: crate::types::ItemIndex(0) });
        assert_eq!(node_site(&image, shape, NodeId::leaf(holder.0, 3, 0), &mut SiteRows::default()), Ok(leaf));
        assert_eq!(site_name(&image, leaf, &mut RowSites::default()), Ok(Some(NodeId::leaf(holder.0, 3, 0))));
        assert_eq!(site_name_in_place(&image, leaf), Ok(Some(NodeId::leaf(holder.0, 3, 0))));
    }
}
