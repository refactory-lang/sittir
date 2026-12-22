//! The routes from a walk's start to the nodes one batch of it found, each
//! the cells its records are named by on the way down
//! (`crate::query::NamedBatch`).

use super::run_nodes::{cell_naming, holder_of, MetNode, NodeSite, RunTable};
use super::site::CellSite;
use super::{Address, ArenaError, ArenaRead, ReadShape};
use crate::types::{NodeId, NodeIndex};

/// The entry of the walk's start: no step from it.
const START: i64 = -1;

/// The route of an item that is no node: a unit.
const NO_NODE: i64 = -2;

/// The routes of a batch's items, their common prefixes once.
///
/// `prefixes` holds four numbers for each record below the walk's start that
/// a returned node lies in or is: the entry of the record that holds it, its
/// own address, and the word and the item of the cell naming it there.
/// `routes` holds one entry for each item, in order: a record's node its own
/// record's, a leaf the entry of the record that holds it, whose cell its
/// name spells, and a unit `NO_NODE`. `START` stands for the record of the
/// walk's start.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct BatchRoutes {
    pub prefixes: Vec<i64>,
    pub routes: Vec<i64>,
}

/// Builds the routes of one batch over the nodes its walk met: `table`, the
/// walk's, holds each node's parent and the step to each record it listed.
pub(crate) struct RouteWriter<'t> {
    arena: &'t dyn ArenaRead,
    table: &'t RunTable,
    shape: ReadShape,
    start: Address,
    written: BatchRoutes,
    /// The records a route climbs through before it reaches one with an
    /// entry, each with its node and its holder.
    climbed: Vec<(NodeIndex, Address, Address)>,
}

fn malformed(what: &'static str, word: u32) -> ArenaError {
    ArenaError::Malformed { what, word }
}

impl<'t> RouteWriter<'t> {
    /// Routes from the node `start` names to `items` items, over the nodes
    /// `table` met below it, a table no other batch's routes were written
    /// over.
    pub(crate) fn new(arena: &'t dyn ArenaRead, table: &'t RunTable, shape: ReadShape, start: NodeId, items: usize) -> Self {
        let written = BatchRoutes { prefixes: Vec::with_capacity(items * 4), routes: Vec::with_capacity(items) };
        Self { arena, table, shape, start: Address(start.address()), written, climbed: Vec::new() }
    }

    /// The routes written.
    pub(crate) fn finish(self) -> BatchRoutes {
        self.written
    }

    /// Writes the route of an item that is no node.
    pub(crate) fn unit(&mut self) {
        self.written.routes.push(NO_NODE);
    }

    /// Writes the route of the node at `index`, which `name` names.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a node the walk met under no parent, and
    /// for a record no cell of its holder names; what reading a holder's
    /// cells refuses.
    pub(crate) fn node(&mut self, index: NodeIndex, name: NodeId) -> Result<(), ArenaError> {
        let record = Address(name.address());
        let entry = if record == self.start {
            START
        } else {
            let node = self.record_node(index, record)?;
            self.entry(node, record)?
        };
        self.written.routes.push(entry);
        Ok(())
    }

    fn met(&self, index: NodeIndex) -> Result<MetNode, ArenaError> {
        self.table.met(index).ok_or(malformed("node id", index.0))
    }

    fn parent(&self, index: NodeIndex) -> Result<NodeIndex, ArenaError> {
        self.met(index)?.parent.ok_or(malformed("a found node's parent", index.0))
    }

    /// The node of the record at `record`, at or above the node at `index`.
    fn record_node(&self, mut index: NodeIndex, record: Address) -> Result<NodeIndex, ArenaError> {
        while self.met(index)?.site != NodeSite::Record(record) {
            index = self.parent(index)?;
        }
        Ok(index)
    }

    /// The entry of the record at `record`, the node at `index`: written with
    /// each record above it that has none yet, up to the walk's start.
    fn entry(&mut self, mut index: NodeIndex, mut record: Address) -> Result<i64, ArenaError> {
        self.climbed.clear();
        let mut prefix = loop {
            let met = self.met(index)?;
            if let Some(known) = met.entry {
                break i64::from(known);
            }
            let mut above = met.parent.ok_or(malformed("a found node's parent", index.0))?;
            let holder = loop {
                let holder = holder_of(self.met(above)?.site);
                if holder != record {
                    break holder;
                }
                above = self.parent(above)?;
            };
            self.climbed.push((index, record, holder));
            if holder == self.start {
                break START;
            }
            index = self.record_node(above, holder)?;
            record = holder;
        };
        while let Some((index, record, holder)) = self.climbed.pop() {
            let CellSite { word, item } = self.step(index, record, holder)?;
            let entry = crate::types::narrow(self.written.prefixes.len() / 4);
            self.written.prefixes.extend([prefix, i64::from(record.0), i64::from(word), i64::from(item)]);
            self.table.keep_entry(index, entry);
            prefix = i64::from(entry);
        }
        Ok(prefix)
    }

    /// The cell of the record at `holder` that names the record at `record`,
    /// the node at `index`: the one its listing met it by, or, for a record
    /// that keeps its node's facts and was listed inside a row or ahead of
    /// its cell, the one a search of the holder's cells finds.
    fn step(&self, index: NodeIndex, record: Address, holder: Address) -> Result<CellSite, ArenaError> {
        if let Some(step) = self.met(index)?.step {
            return Ok(step);
        }
        let (cell, item) = cell_naming(self.arena, self.shape, holder, record)?.ok_or(malformed("a found record no cell of its holder names", record.0))?;
        Ok(CellSite { word: cell.word, item })
    }
}
