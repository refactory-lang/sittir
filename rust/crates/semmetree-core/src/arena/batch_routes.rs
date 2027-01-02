//! The routes from a walk's start to the nodes one batch of it found among
//! records, each the cells its records are named by on the way down
//! (`crate::query::BatchRoutes`).

use super::run_nodes::{MetNode, NodeSite, RunTable};
use super::site::CellSite;
use super::{Address, ArenaError};
use crate::query::BatchRoutes;
use crate::types::{NodeId, NodeIndex};

/// Builds the routes of one batch over the nodes its walk met: `table`, the
/// walk's, holds each node's parent and the step to each record it listed.
pub(crate) struct RouteWriter<'t> {
    table: &'t RunTable,
    start: Address,
    written: BatchRoutes,
    /// The records a route climbs through before it reaches one with an
    /// entry, each with its node, the cell of its holder that names it and
    /// the byte of the walk's text it starts at.
    climbed: Vec<(NodeIndex, Address, CellSite, Option<u32>)>,
}

fn malformed(what: &'static str, word: u32) -> ArenaError {
    ArenaError::Malformed { what, word }
}

impl<'t> RouteWriter<'t> {
    /// Routes from the node `start` names to `items` items, over the nodes
    /// `table` met below it, a table no other batch's routes were written
    /// over.
    pub(crate) fn new(table: &'t RunTable, start: NodeId, items: usize) -> Self {
        Self { table, start: Address(start.address()), written: BatchRoutes::with_capacity(items), climbed: Vec::new() }
    }

    /// The routes written.
    pub(crate) fn finish(self) -> BatchRoutes {
        self.written
    }

    /// Writes the route of an item that is no node.
    pub(crate) fn unit(&mut self) {
        self.written.routes.push(BatchRoutes::NO_ROUTE);
    }

    /// Writes the route of the node at `index`, which `name` names.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a node the walk met under no parent, and
    /// for a record it met by no cell of its holder.
    pub(crate) fn node(&mut self, index: NodeIndex, name: NodeId) -> Result<(), ArenaError> {
        let record = Address(name.address());
        let entry = if record == self.start {
            BatchRoutes::START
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
            let step = met.step.ok_or(malformed("a found record no cell of its holder names", record.0))?;
            self.climbed.push((index, record, step, met.offset));
            index = met.parent.ok_or(malformed("a found node's parent", index.0))?;
            let NodeSite::Record(holder) = self.met(index)?.site else { return Err(malformed("a found record's holder", record.0)) };
            if holder == self.start {
                break BatchRoutes::START;
            }
            record = holder;
        };
        while let Some((index, record, CellSite { word, item }, offset)) = self.climbed.pop() {
            let entry = self.written.step([prefix, i64::from(record.0), i64::from(word), i64::from(item)]);
            self.written.offsets.push(offset.map_or(BatchRoutes::OWN_TEXT, i64::from));
            self.table.keep_entry(index, entry);
            prefix = i64::from(entry);
        }
        Ok(prefix)
    }
}
