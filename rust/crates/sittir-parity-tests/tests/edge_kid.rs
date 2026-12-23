//! A record's first and last child (`Nodes::edge`) are the first and last
//! of its listed children that are no unit, on every fixture of five
//! grammars, and finding the first or last child of a record that keeps no
//! run reads its list's first or last item, not the items past it: the arena
//! is read as often for a list of 200 items as for one of 100. The unit at a
//! record's edge (`Nodes::edge_unit`) is the first or last of its listed
//! children, read as cheaply.
#![cfg(feature = "arena")]

use sittir_core::arena::{Address, ArenaError, ArenaRead, ChunkKind, HydrateNode, NodeSite, RunNodes, RunTable, TextRef};
use sittir_core::engine::{Engine, EngineGrammar};
use sittir_core::nodes::{Kid, Nodes, Step, Visit};
use sittir_core::options::{ResolvedOptions, Side};
use sittir_core::types::{KindId, NodeIndex};
use sittir_parity_tests::fixture_sources;
use std::cell::Cell;

/// An arena that counts the reads asked of it.
struct Counted<'a> {
    arena: &'a dyn ArenaRead,
    reads: Cell<u64>,
}

impl Counted<'_> {
    fn read(&self) {
        self.reads.set(self.reads.get() + 1);
    }
}

impl ArenaRead for Counted<'_> {
    fn chunk(&self, n: u32) -> Option<&[u32]> {
        self.read();
        self.arena.chunk(n)
    }
    fn string_chunk(&self, n: u32) -> Option<&[u8]> {
        self.read();
        self.arena.string_chunk(n)
    }
    fn text_ref_chunk(&self, n: u32) -> Option<&[u32]> {
        self.read();
        self.arena.text_ref_chunk(n)
    }
    fn text_ref_start(&self, at: Address) -> Result<(&[u32], usize), ArenaError> {
        self.read();
        self.arena.text_ref_start(at)
    }
    fn text_ref_at(&self, at: Address) -> Result<TextRef, ArenaError> {
        self.read();
        self.arena.text_ref_at(at)
    }
    fn text_ref_kind(&self, at: Address) -> Result<KindId, ArenaError> {
        self.read();
        self.arena.text_ref_kind(at)
    }
    fn entry_text(&self, entry: Address) -> Result<&[u8], ArenaError> {
        self.read();
        self.arena.entry_text(entry)
    }
    fn resolve_text(&self, at: Address) -> Result<&[u8], ArenaError> {
        self.read();
        self.arena.resolve_text(at)
    }
    fn text_of(&self, text: TextRef) -> Result<&[u8], ArenaError> {
        self.read();
        self.arena.text_of(text)
    }
    fn chunk_kind(&self, n: u32) -> Option<ChunkKind> {
        self.read();
        self.arena.chunk_kind(n)
    }
    fn released(&self, at: Address) -> bool {
        self.read();
        self.arena.released(at)
    }
    fn parsed_chunk(&self, n: u32) -> bool {
        self.read();
        self.arena.parsed_chunk(n)
    }
    fn read_record(&self, at: Address) -> bool {
        self.read();
        self.arena.read_record(at)
    }
    fn read_entry(&self, at: Address) -> bool {
        self.read();
        self.arena.read_entry(at)
    }
    fn freed(&self, n: u32) -> bool {
        self.read();
        self.arena.freed(n)
    }
    fn words(&self, at: Address, len: u32) -> Result<&[u32], ArenaError> {
        self.read();
        self.arena.words(at, len)
    }
    fn word(&self, at: Address) -> Result<u32, ArenaError> {
        self.read();
        self.arena.word(at)
    }
    fn header_kind(&self, at: Address) -> Result<KindId, ArenaError> {
        self.read();
        self.arena.header_kind(at)
    }
}

/// Every node the records of `source` hold, walked from the root.
fn met(nodes: &mut dyn Nodes<'_>) -> Vec<NodeIndex> {
    let mut met = Vec::new();
    nodes.walk(NodeIndex::ROOT, &mut |step, kid| {
        if step == Step::Meet {
            met.push(kid.index);
        }
        Visit::Enter
    });
    met
}

/// Asserts each node's first and last child are the first and last child
/// its listing gives that is no unit, over every fixture of `name`.
fn edges_are_the_listings<G: EngineGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> usize {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let mut asked = 0;
    for source in fixture_sources(name) {
        let Some(root) = engine.parse_records::<N>(&source).unwrap_or_else(|refusal| panic!("{name} {source:?}: {refusal}")).root else { continue };
        let built = engine.written().built();
        let table = RunTable::default();
        let mut nodes = RunNodes::holding(&*built, source.as_bytes(), root, &table, <G as EngineGrammar>::read_shape()).expect("its root");
        for index in met(&mut nodes) {
            let (before, after) = (nodes.edge(index, Side::Before), nodes.edge(index, Side::After));
            let kids = nodes.kids(index);
            let mut placed = kids.iter().filter(|kid| !nodes.is_unit(kid.index)).copied().collect::<Vec<_>>();
            assert_eq!(before, placed.first().copied(), "{name} {source:?}: the first child of {index:?}");
            assert_eq!(after, placed.pop(), "{name} {source:?}: the last child of {index:?}");
            asked += 1;
        }
        assert_eq!(nodes.refused(), None, "{name} {source:?}");
    }
    asked
}

#[test]
fn every_nodes_first_and_last_child_are_its_listings_first_and_last_that_are_no_unit() {
    let asked = [
        edges_are_the_listings::<_, sittir_python::render::AnyNode>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults),
        edges_are_the_listings::<_, sittir_regex::render::AnyNode>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults),
        edges_are_the_listings::<_, sittir_rust::render::AnyNode>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults),
        edges_are_the_listings::<_, sittir_scm::render::AnyNode>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults),
        edges_are_the_listings::<_, sittir_typescript::render::AnyNode>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults),
    ];
    assert!(asked.iter().all(|&asked| asked > 0), "{asked:?}");
}

/// Asserts the unit each record's edge gives is the first child its listing
/// gives, or the last but the extras and `ERROR`s listed after the children
/// its cells name, over every fixture of `name` and `sources`, the edges
/// asked of a navigation of their own: how many edges give one.
fn edge_units_are_the_listings<G: EngineGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[&str]) -> usize {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let mut found = 0;
    for source in fixture_sources(name).into_iter().chain(sources.iter().map(|&source| source.to_owned())) {
        let Some(root) = engine.parse_records::<N>(&source).unwrap_or_else(|refusal| panic!("{name} {source:?}: {refusal}")).root else { continue };
        let built = engine.written().built();
        let (listing, edges) = (RunTable::default(), RunTable::default());
        let mut nodes = RunNodes::holding(&*built, source.as_bytes(), root, &listing, <G as EngineGrammar>::read_shape()).expect("its root");
        let mut alone = RunNodes::holding(&*built, source.as_bytes(), root, &edges, <G as EngineGrammar>::read_shape()).expect("its root");
        for index in met(&mut nodes) {
            let Some(NodeSite::Record(at)) = nodes.site(index) else { continue };
            let record = alone.index_of(at).expect("the record");
            let holder = alone.kid(record);
            for side in [Side::Before, Side::After] {
                let placed = alone.edge(record, side);
                let Some(unit) = alone.edge_unit(&holder, side, placed) else { continue };
                let kids = nodes.kids(index);
                let site = alone.site(unit.index);
                let listed = kids.iter().position(|kid| nodes.site(kid.index) == site).unwrap_or_else(|| panic!("{name} {source:?}: {site:?} is a child of {index:?}"));
                assert_eq!(Kid { index: kids[listed].index, ..unit }, kids[listed], "{name} {source:?}: the unit at the edge of {index:?}, {side:?}");
                assert!(nodes.is_unit(kids[listed].index), "{name} {source:?}: {site:?} is a unit");
                assert!(if side == Side::Before { listed == 0 } else { kids[listed + 1..].iter().all(Kid::entry) }, "{name} {source:?}: {site:?} is at the edge of {index:?}, {side:?}");
                found += 1;
            }
        }
        assert_eq!((nodes.refused(), alone.refused()), (None, None), "{name} {source:?}");
    }
    found
}

#[test]
fn a_unit_at_an_edge_is_its_listings_first_or_last_child() {
    let found = [
        edge_units_are_the_listings::<_, sittir_rust::render::AnyNode>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &["type A = Vec<u8>;", "type A = (i8, u8);", "fn f() { g(true, x); }"]),
        edge_units_are_the_listings::<_, sittir_typescript::render::AnyNode>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &["let x: A<number>;", "type A = [string, number];"]),
        edge_units_are_the_listings::<_, sittir_python::render::AnyNode>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults, &["f(None, True)\n"]),
    ];
    assert!(found.iter().all(|&found| found > 0), "{found:?}");
}

#[test]
fn a_separator_after_a_list_s_last_unit_stands_at_the_edge_in_its_place() {
    let unit_at_the_end = |source: &str| {
        let mut engine = Engine::new(sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults()).expect("an engine");
        let root = engine.parse_records::<sittir_typescript::render::AnyNode>(source).expect("a parse").root.expect("a root");
        let built = engine.written().built();
        let table = RunTable::default();
        let mut nodes = RunNodes::holding(&*built, source.as_bytes(), root, &table, <sittir_typescript::TypeScriptGrammar as EngineGrammar>::read_shape()).expect("its root");
        let types = met(&mut nodes).into_iter().map(|index| nodes.kid(index)).find(|kid| kid.grammar == sittir_typescript::render::kind_ids::TYPES).expect("the type arguments");
        let placed = nodes.edge(types.index, Side::After);
        nodes.edge_unit(&types, Side::After, placed).is_some()
    };
    assert_eq!((unit_at_the_end("let x: A<number>;"), unit_at_the_end("let x: A<number,>;")), (true, false));
}

/// The arena reads finding the child on `side` of the call's arguments
/// takes, in `fn f() { g(a0, a1, …); }` with `n` arguments.
fn edge_argument_reads(n: usize, side: Side) -> u64 {
    let source = format!("fn f() {{ g({}); }}\n", (0..n).map(|item| format!("a{item}")).collect::<Vec<_>>().join(", "));
    let mut engine = Engine::new(sittir_rust::RustGrammar, sittir_rust::render::options::defaults()).expect("an engine");
    let root = engine.parse_records::<sittir_rust::render::AnyNode>(&source).expect("a parse").root.expect("a root");
    let built = engine.written().built();
    let counted = Counted { arena: &*built, reads: Cell::new(0) };
    let table = RunTable::default();
    let mut nodes = RunNodes::holding(&counted, source.as_bytes(), root, &table, <sittir_rust::RustGrammar as EngineGrammar>::read_shape()).expect("its root");
    let arguments = met(&mut nodes).into_iter().max_by_key(|&index| nodes.kids(index).len()).expect("a node");
    assert!(nodes.kids(arguments).len() >= n, "the arguments hold every argument");
    let before = counted.reads.get();
    let edge = nodes.edge(arguments, side).expect("an argument at the edge");
    let item = if side == Side::Before { 0 } else { n - 1 };
    assert_eq!(&source.as_bytes()[edge.start as usize..edge.end as usize], format!("a{item}").as_bytes());
    counted.reads.get() - before
}

/// The arena reads finding the unit on `side` of a list of `n` types takes.
fn edge_unit_reads(n: usize, side: Side) -> u64 {
    let source = format!("let x: A<{}>;\n", vec!["number"; n].join(", "));
    let mut engine = Engine::new(sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults()).expect("an engine");
    let root = engine.parse_records::<sittir_typescript::render::AnyNode>(&source).expect("a parse").root.expect("a root");
    let built = engine.written().built();
    let counted = Counted { arena: &*built, reads: Cell::new(0) };
    let table = RunTable::default();
    let mut nodes = RunNodes::holding(&counted, source.as_bytes(), root, &table, <sittir_typescript::TypeScriptGrammar as EngineGrammar>::read_shape()).expect("its root");
    let types = met(&mut nodes).into_iter().map(|index| nodes.kid(index)).find(|kid| kid.grammar == sittir_typescript::render::kind_ids::TYPES).expect("the type arguments");
    let placed = nodes.edge(types.index, side);
    let before = counted.reads.get();
    nodes.edge_unit(&types, side, placed).expect("a unit at the edge");
    counted.reads.get() - before
}

#[test]
fn the_unit_at_a_list_s_edge_reads_the_arena_alike_at_any_list_length() {
    for side in [Side::Before, Side::After] {
        let (hundred, two_hundred) = (edge_unit_reads(100, side), edge_unit_reads(200, side));
        assert_eq!(two_hundred, hundred, "{side:?}: {hundred} reads at 100 types, {two_hundred} at 200");
    }
}

/// How many nodes a navigation that asks only for the unit on `side` of a
/// list of `n` types with a comment among them has met: the list's record
/// keeps its run.
fn nodes_met_for_an_edge_unit(n: usize, side: Side) -> u32 {
    let source = format!("let x: A<{}, /* c */ T, {}>;\n", vec!["number"; n].join(", "), vec!["number"; n].join(", "));
    let mut engine = Engine::new(sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults()).expect("an engine");
    let root = engine.parse_records::<sittir_typescript::render::AnyNode>(&source).expect("a parse").root.expect("a root");
    let built = engine.written().built();
    let (listing, asked) = (RunTable::default(), RunTable::default());
    let shape = <sittir_typescript::TypeScriptGrammar as EngineGrammar>::read_shape();
    let mut nodes = RunNodes::holding(&*built, source.as_bytes(), root, &listing, shape).expect("its root");
    let types = met(&mut nodes).into_iter().find(|&index| nodes.kid(index).grammar == sittir_typescript::render::kind_ids::TYPES).and_then(|index| nodes.site(index)).expect("the type arguments");
    let NodeSite::Record(at) = types else { panic!("{types:?} is a record") };
    let mut alone = RunNodes::holding(&*built, source.as_bytes(), root, &asked, shape).expect("its root");
    let list = alone.index_of(at).expect("the list");
    let holder = alone.kid(list);
    let placed = alone.edge(list, side);
    alone.edge_unit(&holder, side, placed).expect("a unit at the edge").index.0
}

#[test]
fn the_unit_at_the_edge_of_a_list_with_a_comment_inside_is_met_alone() {
    for side in [Side::Before, Side::After] {
        assert_eq!(nodes_met_for_an_edge_unit(200, side), nodes_met_for_an_edge_unit(100, side), "{side:?}");
    }
}

#[test]
fn the_first_and_last_child_of_a_record_with_no_run_read_the_arena_alike_at_any_list_length() {
    for side in [Side::Before, Side::After] {
        let (hundred, two_hundred) = (edge_argument_reads(100, side), edge_argument_reads(200, side));
        assert_eq!(two_hundred, hundred, "{side:?}: {hundred} reads at 100 arguments, {two_hundred} at 200");
    }
}
