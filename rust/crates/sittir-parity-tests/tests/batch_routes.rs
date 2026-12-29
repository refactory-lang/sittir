//! The routes a batch of a descendant walk gives its nodes
//! (`query::BatchRoutes`), on every fixture of the grammars and on
//! malformed sources: each entry's cell, in the record its prefix names,
//! holds the entry's record, each record has one entry, and each item's
//! entry is its own record's or the one of the record that holds it,
//! whichever batch found it and whichever node the walk starts at.
#![cfg(feature = "arena")]

use sittir_core::arena::{header_of, Address, ArenaRead, Cell, HydrateNode, ReadIdentity, RecordCells, RecordGrammar};
use sittir_core::engine::{Engine, EngineGrammar};
use sittir_core::options::ResolvedOptions;
use sittir_core::query::{BatchRoutes, NamedAddress, NamedBatch, NamedItem};
use sittir_core::types::NodeId;
use sittir_parity_tests::{edge_and_malformed_sources, fixture_sources, slot_cells};

/// The record the cell at word `word` and item `item` of the record at
/// `holder` names.
fn named_record<N: RecordCells>(arena: &dyn ArenaRead, holder: Address, word: i64, item: i64) -> Option<Address> {
    let shape = N::shape(header_of(arena.words(holder, 1).expect("a header")[0]).0)?;
    let words = arena.words(holder, shape.words).expect("a record");
    let cell = shape.cells.iter().find(|cell| i64::from(cell.word) == word)?;
    let value = *slot_cells(arena, words, *cell).get(usize::try_from(item).ok()?)?;
    match Cell::decode(value, arena).expect("a cell") {
        Cell::Child { at, .. } => Some(at),
        _ => None,
    }
}

/// Checks every route of `batch`, a walk's from `start`, and answers its
/// record entries and items.
fn check<N: RecordCells>(arena: &dyn ArenaRead, batch: &NamedBatch, start: Address, source: &str) -> (usize, usize) {
    let entries: Vec<&[i64]> = batch.prefixes.chunks(4).collect();
    let record_of = |entry: i64| match entry {
        BatchRoutes::START => start,
        entry => Address(u32::try_from(entries[usize::try_from(entry).expect("an entry")][1]).expect("an address")),
    };
    for (at, entry) in entries.iter().enumerate() {
        let &[prefix, record, word, item] = *entry else { panic!("an entry of four numbers") };
        assert!(prefix == BatchRoutes::START || (0..i64::try_from(at).expect("few entries")).contains(&prefix), "entry {at}'s prefix {prefix} comes before it in {source:?}");
        assert_eq!(named_record::<N>(arena, record_of(prefix), word, item).map(|at| i64::from(at.0)), Some(record), "the cell at {word}.{item} of {:?} in {source:?}", record_of(prefix));
    }
    let records: std::collections::HashSet<i64> = entries.iter().map(|entry| entry[1]).collect();
    assert_eq!(records.len(), entries.len(), "one entry for each record on the way in {source:?}");
    assert_eq!(batch.routes.len(), batch.items.len(), "a route for each item of {source:?}");
    for (item, &route) in batch.items.iter().zip(&batch.routes) {
        let name = match item {
            NamedItem::Record(record) => record.name,
            NamedItem::Node(node) => node.name,
            NamedItem::Leaf(leaf) => leaf.name,
            NamedItem::Unit(_) => {
                assert_eq!(route, BatchRoutes::NO_ROUTE, "a unit of {source:?} has no route");
                continue;
            }
        };
        assert_eq!(record_of(route).0, name.address(), "the route of {name:?} in {source:?}");
        assert!(name.site().is_some() || route != BatchRoutes::START, "the walk of {source:?} returns its start");
    }
    (entries.len(), batch.items.len())
}

/// Walks below `start` in batches of `limit`, each checked: the entries and
/// items of them all, and the records found.
fn walked<G: RecordGrammar + EngineGrammar, N: RecordCells>(engine: &Engine<G>, read: ReadIdentity, start: NodeId, limit: u32, source: &str) -> (usize, usize, Vec<NodeId>) {
    let (mut entries, mut items, mut records) = (0, 0, Vec::new());
    let (mut from, mut resume) = (start, None);
    loop {
        let batch = engine.descendants_of(read, NamedAddress::Own(from), &[], None, resume.as_deref(), limit, None).unwrap_or_else(|refusal| panic!("a walk of {source:?}: {refusal}"));
        let built = engine.written().built();
        let counted = check::<N>(&*built, &batch, Address(start.address()), source);
        entries += counted.0;
        items += counted.1;
        records.extend(batch.items.iter().filter_map(|item| match item {
            NamedItem::Record(record) => Some(record.name),
            _ => None,
        }));
        from = batch.origin;
        resume = batch.resume;
        if resume.is_none() {
            return (entries, items, records);
        }
    }
}

fn routes_lead_to_their_nodes<G: RecordGrammar + EngineGrammar + Copy, N: HydrateNode + RecordCells>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> (usize, usize) {
    let mut found = (0, 0);
    for source in fixture_sources(name).into_iter().chain(edge_and_malformed_sources(name)) {
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let parsed = engine.parse_records::<N>(&source).unwrap_or_else(|refusal| panic!("{name} {source:?}: a read: {refusal}"));
        let Some(root) = parsed.root else { continue };
        let (_, whole, records) = walked::<G, N>(&engine, parsed.identity(), NodeId::record(root.0), u32::MAX, &source);
        let (entries, paged, _) = walked::<G, N>(&engine, parsed.identity(), NodeId::record(root.0), 3, &source);
        assert_eq!(paged, whole, "{name}: a walk in batches finds what one batch finds in {source:?}");
        found = (found.0 + entries, found.1 + paged);
        for start in records.into_iter().step_by(7) {
            walked::<G, N>(&engine, parsed.identity(), start, 5, &source);
        }
    }
    found
}

#[test]
fn every_route_leads_through_the_cells_that_name_its_records() {
    for (name, (entries, items)) in sittir_parity_tests::each_grammar_read!(routes_lead_to_their_nodes) {
        println!("{name}: {entries} entries for {items} items");
        assert!(entries > 20 && items > 40, "{name}'s fixtures give routes: {entries} entries for {items} items");
    }
}
