//! A grammar's render of a record, and the parity of a read's records with
//! the tree they were read from.

use super::{Address, ArenaRead, Cell, CellAt, RecordCells};
use crate::engine::{Backing, EngineGrammar, Records};
use crate::nodes::{Navigation, Nodes, TreeNodes};
use crate::prepare::RenderContext;
use crate::render::RenderError;

use crate::trivia_store::TriviaStore;
use crate::types::{KindId, NodeIndex};

/// Whether the records a read leaves of a source answer its nodes as the
/// tree they were read from does (`runs_agree`): the nodes compared, how
/// many differ, and the first that does, by its index in the tree.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct BackerParity {
    pub nodes: u32,
    pub differing: u32,
    pub first: Option<u32>,
}

/// Each node of the tree `nodes` navigates compared with the node the
/// records `parsed` is over answer in its place, from the record's node
/// `root` down: its facts but its index and count, its span below the root,
/// whether it is `MISSING` and whether it holds an error, its depth move,
/// its children, their parents and its edges, and, for a node with a
/// record, whether each leaf and unit cell of it names one of its rows
/// (`cells_name_rows`). A node of the tree the records answer no node for
/// differs, but for one its holder writes itself (`AlignedKids::fixed`).
///
/// # Errors
///
/// What reading the records refuses.
pub fn runs_agree<G: RecordGrammar, N: RecordCells>(parsed: &Records<'_, G>, root: NodeIndex, nodes: &mut TreeNodes<'_>, kinds: crate::trivia_table::SurfaceKinds) -> Result<BackerParity, String> {
    let Navigation::Runs(mut runs) = parsed.nodes() else { return Err("a tree over a read's records navigates its runs".to_owned()) };
    let built = parsed.records_arena();
    let count = nodes.kid(NodeIndex::ROOT).count;
    let members = crate::trivia_table::DepthMembers::scanned((0..count).map(|index| nodes.kid(NodeIndex(index))), kinds);
    let mut agree = vec![false; count as usize];
    let mut pending = vec![(root, NodeIndex::ROOT)];
    let decided = parsed.grammar().decided_kind();
    while let Some((run, row)) = pending.pop() {
        let kept = nodes.kid(row);
        let (met, kept) = (runs.kid(run), crate::nodes::Kid { display: decided(kept.grammar, kept.display), ..kept });
        if crate::nodes::Nodes::is_unit(&mut runs, run) {
            let same = (met.named, met.field, met.extra) == (kept.named, kept.field, kept.extra);
            agree[row.0 as usize..(row.0 + kept.count) as usize].fill(same);
            continue;
        }
        let top = row == NodeIndex::ROOT;
        let aligned = aligned_kids(parsed.grammar(), &mut runs, run, nodes, row);
        let spelled: Vec<crate::nodes::Kid> = aligned.held.iter().map(|&(met, _)| met).filter(|kid| kid.width() > 0 && !crate::nodes::Nodes::is_unit(&mut runs, kid.index)).collect();
        let edge = |child: Option<&crate::nodes::Kid>, side| child.filter(|child| child.span().at_edge(met.span(), side)).map(|child| child.index);
        let same = crate::nodes::Kid { index: kept.index, count: kept.count, start: if top { kept.start } else { met.start }, end: if top { kept.end } else { met.end }, ..met } == kept
            && runs.missing(run) == nodes.missing(row)
            && runs.holds_error(run) == nodes.holds_error(row)
            && runs.depth_move(run, kinds) == Ok(members.between(row, row + kept.count))
            && aligned.apart.is_none()
            && aligned.held.iter().all(|(kid, _)| runs.parent(kid.index) == Some(run))
            && runs.spelled_edge(&met, crate::options::Side::Before).map(|kid| kid.index) == edge(spelled.first(), crate::options::Side::Before)
            && runs.spelled_edge(&met, crate::options::Side::After).map(|kid| kid.index) == edge(spelled.last(), crate::options::Side::After)
            && match runs.site(run) {
                Some(super::NodeSite::Record(at)) => cells_name_rows::<N>(&mut runs, built, at).map_err(|refusal| refusal.to_string())?,
                _ => true,
            };
        agree[row.0 as usize] = same;
        for token in &aligned.fixed {
            agree[token.index.0 as usize..(token.index.0 + token.count) as usize].fill(true);
        }
        pending.extend(aligned.held.iter().map(|(met, kept)| (met.index, kept.index)));
    }
    if let Some(refusal) = runs.refused() {
        return Err(refusal.to_string());
    }
    let mut parity = BackerParity { nodes: count, ..BackerParity::default() };
    for (index, same) in (0..).zip(agree) {
        if !same {
            parity.differing += 1;
            parity.first.get_or_insert(index);
        }
    }
    Ok(parity)
}

/// The children of a tree's node as a read of it holds them.
#[derive(Debug, Default)]
pub struct AlignedKids {
    /// Each child the read holds, as the records list it and as the tree does.
    pub held: Vec<(crate::nodes::Kid, crate::nodes::Kid)>,
    /// Each child of the tree its holder's template writes, and each of an
    /// `ERROR`, which is its text: the records don't list them.
    pub fixed: Vec<crate::nodes::Kid>,
    /// The first child of either that the other has no place for.
    pub apart: Option<crate::nodes::Kid>,
}

/// The children of the node at `run` in `records` beside those of the node
/// at `row` in `tree`: a node with a place by its kinds and span, in order; a
/// unit by its kind and its slot route, as one of its holder's units in any
/// order, since the records list a holder's units and flags as its render
/// body writes its slots and the source may write them in another; and a
/// child the holder routes as a fixed token or a separator, or that an
/// `ERROR` holds, as one the records don't list. A holder read without routing its children, an
/// envelope, holds its content in its slot. A unit either side has and the
/// other lacks is apart.
pub fn aligned_kids<G: crate::engine::EngineGrammar>(grammar: G, records: &mut dyn crate::nodes::Nodes<'_>, run: NodeIndex, tree: &mut dyn crate::nodes::Nodes<'_>, row: NodeIndex) -> AlignedKids {
    use crate::read::Route;
    let (met, kept) = (records.kids(run), tree.kids(row));
    let at = tree.kid(row);
    let routed = grammar.slot_routes(tree, &at);
    let route = |kid: &crate::nodes::Kid| routed.as_ref().and_then(|routed| routed.children.iter().position(|child| child.index == kid.index).map(|found| routed.routes[found]));
    let (units, placed): (Vec<_>, Vec<_>) = met.iter().copied().partition(|one| records.is_unit(one.index));
    let mut next_placed = 0;
    let mut taken = vec![false; units.len()];
    let mut aligned = AlignedKids::default();
    let decided = grammar.decided_kind();
    for kid in kept.iter() {
        let unit = (routed.is_none() || matches!(route(kid), Some(Route::Slot { .. }))).then(|| units.iter().zip(&taken).position(|(one, &taken)| !taken && (one.grammar == kid.grammar || one.grammar == kid.display || grammar.unit_id(tree, kid) == Some(one.grammar)))).flatten();
        if let Some(one) = placed.get(next_placed).filter(|one| (one.grammar, one.display, one.start, one.end) == (kid.grammar, decided(kid.grammar, kid.display), kid.start, kid.end)) {
            aligned.held.push((*one, *kid));
            next_placed += 1;
        } else if let Some(at) = unit {
            aligned.held.push((units[at], *kid));
            taken[at] = true;
        } else if at.error() || matches!(route(kid), Some(Route::Layout | Route::Separator { .. })) {
            aligned.fixed.push(*kid);
        } else {
            aligned.apart = aligned.apart.or(Some(*kid));
        }
    }
    let untaken = units.iter().zip(&taken).find(|&(_, &taken)| !taken).map(|(one, _)| one);
    aligned.apart = aligned.apart.or_else(|| placed.get(next_placed).or(untaken).copied());
    aligned
}

/// Whether each leaf and unit cell of the record at `at` in `arena` names a
/// node of `runs`: by the row of its holder's run that records its site
/// (`RunNodes::row_index`), or a leaf no row describes by its site
/// (`NodeSite::Leaf`); a leaf one of its `TextRef`'s kind and span, a unit
/// one only where a row records its site.
fn cells_name_rows<N: RecordCells>(runs: &mut super::RunNodes<'_>, arena: &dyn ArenaRead, at: Address) -> Result<bool, super::ArenaError> {
    let cells = super::view::parsed_cells(arena, at, N::shape)?;
    let own = runs.index_of(at)?;
    let mut rows = super::side::HolderRows::new(arena, at);
    for (shape, item, cell) in cells {
        let site = super::site::CellSite { word: shape.word, item };
        let named = match cell {
            Cell::Leaf { kind, text, .. } => {
                let index = match rows.site_index(site)? {
                    Some(row) => Some(runs.row_index(at, row.0)?),
                    None => runs.index_at(super::NodeSite::Leaf(crate::trivia_store::Site { holder: at, word: shape.word, item: crate::types::ItemIndex(item) })),
                };
                match (index, super::text_span(arena.text_ref_at(text)?)) {
                    (Some(index), Some(span)) => {
                        let kid = runs.kid(index);
                        kid.span() == span && kid.display == kind && (index == own || runs.parent(index).is_some())
                    }
                    _ => false,
                }
            }
            Cell::Unit { kind } if kind != KindId::BLANK => match rows.site_index(site)? {
                Some(row) => {
                    let index = runs.row_index(at, row.0)?;
                    (!runs.missing(index) || runs.kid(index).display == kind) && (index == own || runs.parent(index).is_some())
                }
                None => true,
            },
            _ => true,
        };
        if !named {
            return Ok(false);
        }
    }
    Ok(true)
}

/// A grammar's render of a record: its generated `render_record`. Its
/// trivia type is written into the built arena as a side keeps it
/// (`RecordSink::kept`).
pub trait RecordGrammar: EngineGrammar<Trivia: super::WriteCell<<Self as EngineGrammar>::Trivia>> {
    /// Renders the record `root` names, prepared into a fresh overlay over
    /// the parsed trees' arenas `trees`, the built arena `built` and the
    /// store of written sides `store`, and answers its text, its layout
    /// spelled with the newline of `ctx`'s options.
    ///
    /// # Errors
    ///
    /// What the record's prepare or render refuses.
    fn render_record(self, root: CellAt, reads: Option<&dyn ArenaRead>, built: &dyn ArenaRead, store: &TriviaStore<Self::Trivia>, ctx: &RenderContext<'_>) -> Result<Vec<u8>, RenderError>;

    /// Writes the built record `root` names into `w` as a trivia entry in
    /// the side that holds it: prepared into a fresh overlay of its own over
    /// the same arenas and store, under `ctx`, without its own leading and
    /// trailing sides, which are its neighbours in that side, and written
    /// where `w` stands, at its depth.
    ///
    /// # Errors
    ///
    /// As `render_record`.
    fn render_entry(self, root: CellAt, reads: Option<&dyn ArenaRead>, built: &dyn ArenaRead, store: &TriviaStore<Self::Trivia>, ctx: &RenderContext<'_>, w: &mut dyn crate::render::RenderSink) -> crate::render::RenderResult;

    /// Renders the node a read left that `at` names as a render root, its
    /// source bytes between its kind's edges, and answers its text, as
    /// `render_record` does.
    ///
    /// # Errors
    ///
    /// What resolving the node's bytes or writing them refuses.
    fn render_source(self, at: crate::slot::NodeIdOrCoordinate<'_>, ctx: &RenderContext<'_>) -> Result<Vec<u8>, RenderError>;

    /// The storage key and item of the slot a record of `kind` holds the
    /// site `word`, `item` of (`PrepareRecord::slot_key` of the grammar's
    /// node).
    fn slot_key(kind: KindId, word: u32, item: u32) -> Option<(&'static str, u32)>;
}

