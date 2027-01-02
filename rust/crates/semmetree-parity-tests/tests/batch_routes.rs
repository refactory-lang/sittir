//! The routes a batch of a descendant walk gives its nodes
//! (`query::BatchRoutes`), on every fixture of the grammars and on
//! malformed sources: each entry's cell, in the record its prefix names,
//! holds the entry's record, each record has one entry, and each item's
//! entry is its own record's or the one of the record that holds it,
//! whichever batch found it and whichever node the walk starts at.
#![cfg(feature = "arena")]

use semmetree_core::arena::{header_of, stands_as_read, Address, ArenaRead, Cell, Holder, HydrateNode, ReadIdentity, RecordCells, RecordGrammar};
use semmetree_core::engine::{Engine, EngineGrammar};
use semmetree_core::options::ResolvedOptions;
use semmetree_core::query::{BatchRoutes, NamedAddress, NamedBatch, NamedItem, StartHits, StartsResume};
use semmetree_core::types::{KindId, NodeId};
use semmetree_parity_tests::{edge_and_malformed_sources, fixture_sources, slot_cells};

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
    let BatchRoutes { prefixes, routes, offsets } = &batch.routes;
    let entries: Vec<&[i64]> = prefixes.chunks(4).collect();
    assert!(offsets.len() == entries.len() || offsets.is_empty(), "the offset of each record on the way in {source:?}, or of none");
    let bytes_of = |at| Holder::of(arena, Holder::NONE, at).expect("its side record").bytes.expect("a parsed record's bytes");
    let text = bytes_of(start).entry;
    let record_of = |entry: i64| match entry {
        BatchRoutes::START => start,
        entry => Address(u32::try_from(entries[usize::try_from(entry).expect("an entry")][1]).expect("an address")),
    };
    for (at, entry) in entries.iter().enumerate() {
        let &[prefix, record, word, item] = *entry else { panic!("an entry of four numbers") };
        assert!(prefix == BatchRoutes::START || (0..i64::try_from(at).expect("few entries")).contains(&prefix), "entry {at}'s prefix {prefix} comes before it in {source:?}");
        let own = bytes_of(record_of(i64::try_from(at).expect("few entries")));
        if let Some(&offset) = offsets.get(at) {
            assert_eq!(offset, if own.entry == text { i64::from(own.span.start) } else { BatchRoutes::OWN_TEXT }, "where the record at {record} of {source:?} starts");
        }
        assert_eq!(named_record::<N>(arena, record_of(prefix), word, item).map(|at| i64::from(at.0)), Some(record), "the cell at {word}.{item} of {:?} in {source:?}", record_of(prefix));
    }
    let records: std::collections::HashSet<i64> = entries.iter().map(|entry| entry[1]).collect();
    assert_eq!(records.len(), entries.len(), "one entry for each record on the way in {source:?}");
    assert_eq!(routes.len(), batch.items.len(), "a route for each item of {source:?}");
    for (item, &route) in batch.items.iter().zip(routes) {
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
        let batch = engine.descendants_of(read, (NamedAddress::Own(from), None), &[], None, resume.as_deref(), limit, None).unwrap_or_else(|refusal| panic!("a walk of {source:?}: {refusal}"));
        let built = engine.built();
        let counted = check::<N>(built, &batch, Address(start.address()), source);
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

/// The names of `items`, and the kinds of the units among them.
fn names_in(items: &[NamedItem]) -> Vec<Result<NodeId, KindId>> {
    items
        .iter()
        .map(|item| match item {
            NamedItem::Record(record) => Ok(record.name),
            NamedItem::Node(node) => Ok(node.name),
            NamedItem::Leaf(leaf) => Ok(leaf.name),
            NamedItem::Unit(kind) => Err(*kind),
        })
        .collect()
}

/// What a walk over `starts` finds in batches of `limit`: each start, and
/// what is under it, every batch's routes checked.
fn walked_each<G: RecordGrammar + EngineGrammar, N: RecordCells>(engine: &Engine<G>, starts: &[Address], limit: u32, source: &str) -> Vec<Result<NodeId, KindId>> {
    let named: Vec<_> = starts.iter().map(|&start| (start, None)).collect();
    let mut found = Vec::new();
    let mut resume: Option<StartsResume> = None;
    loop {
        let at = resume.as_ref().map(|resume| (resume.start, resume.path.as_slice()));
        let batch = engine.descendants_of_each(&named, &[], None, at, limit).unwrap_or_else(|refusal| panic!("a walk over {} starts of {source:?}: {refusal}", starts.len()));
        assert!(batch.parts.iter().map(|part| part.items.len() + usize::from(part.own)).sum::<usize>() <= limit as usize, "a batch of {source:?} holds at most {limit} items");
        for StartHits { start, own, items, routes } in batch.parts {
            assert!(routes.offsets.is_empty(), "no offset where an edit can move a record, in {source:?}");
            let start = starts[start as usize];
            if own {
                found.push(Ok(NodeId::record(start.0)));
            }
            found.extend(names_in(&items));
            check::<N>(engine.built(), &NamedBatch { items, resume: None, origin: NodeId::record(start.0), routes }, start, source);
        }
        resume = batch.resume;
        if resume.is_none() {
            return found;
        }
    }
}

fn several_starts_find_what_each_finds<G: RecordGrammar + EngineGrammar + Copy, N: HydrateNode + RecordCells>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> usize {
    let mut found = 0;
    for source in fixture_sources(name) {
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let parsed = engine.parse_records::<N>(&source).unwrap_or_else(|refusal| panic!("{name} {source:?}: a read: {refusal}"));
        let Some(root) = parsed.root else { continue };
        let under = |from: NodeId, depth| engine.descendants_of(parsed.identity(), (NamedAddress::Own(from), None), &[], None, None, u32::MAX, depth).unwrap_or_else(|refusal| panic!("a walk of {source:?}: {refusal}")).items;
        let starts: Vec<Address> = names_in(&under(NodeId::record(root.0), Some(1)))
            .into_iter()
            .filter_map(|name| name.ok().filter(|name| name.site().is_none()).map(|name| Address(name.address())))
            .filter(|&at| stands_as_read(engine.built(), at).expect("a record"))
            .collect();
        let expected: Vec<_> = starts.iter().flat_map(|start| std::iter::once(Ok(NodeId::record(start.0))).chain(names_in(&under(NodeId::record(start.0), None)))).collect();
        for limit in [1, 4, u32::MAX] {
            assert_eq!(walked_each::<G, N>(&engine, &starts, limit, &source), expected, "{name}: {} starts in batches of {limit} of {source:?}", starts.len());
        }
        found += expected.len();
    }
    found
}

#[test]
fn a_walk_over_several_starts_finds_what_a_walk_from_each_finds() {
    for (name, found) in semmetree_parity_tests::each_grammar_read!(several_starts_find_what_each_finds) {
        assert!(found > 20, "{name}'s fixtures give starts: {found} nodes");
    }
}

#[test]
fn every_route_leads_through_the_cells_that_name_its_records() {
    for (name, (entries, items)) in semmetree_parity_tests::each_grammar_read!(routes_lead_to_their_nodes) {
        println!("{name}: {entries} entries for {items} items");
        assert!(entries > 20 && items > 40, "{name}'s fixtures give routes: {entries} entries for {items} items");
    }
}
