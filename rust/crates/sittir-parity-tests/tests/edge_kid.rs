//! The child at a node's edge (`Nodes::edge`), read from its record's cells
//! and its children's sides, is the first or last of its listed children
//! that are no unit, where that one stands at the edge, and the one with
//! bytes there (`Nodes::spelled_edge`) the first or last of those with bytes:
//! on every source of eight grammars, malformed ones included. Finding it for
//! a list reads the list's first or last item, not the items past it: the
//! arena is read as often for a list of 200 items as for one of 100. The unit
//! at a record's edge (`Nodes::edge_unit`) is the first or last of its listed
//! children, read as cheaply.
#![cfg(feature = "arena")]

use sittir_core::arena::{Address, ArenaError, ArenaRead, ChunkKind, HydrateNode, NodeSite, RunNodes, RunTable, TextRef};
use sittir_core::engine::{Engine, EngineGrammar};
use sittir_core::nodes::{Kid, Nodes, Step, Visit};
use sittir_core::options::{ResolvedOptions, Side};
use sittir_core::types::{KindId, NodeIndex};
use sittir_parity_tests::{edge_and_malformed_sources, fixture_sources};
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

/// Asserts each node's children at its edges are the first and last its
/// listing gives that are no unit, and those with bytes the first and last of
/// them with bytes, each where it stands at the edge, or else an extra or an
/// `ERROR` there, over every source of `name`: how many edges have one.
fn edges_are_the_listings<G: EngineGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> usize {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let mut entries = 0;
    for source in edge_and_malformed_sources(name) {
        let Some((read, root)) = engine.parse_records::<N>(&source).ok().and_then(sittir_parity_tests::rooted) else { continue };
        let built = engine.written().built();
        let table = RunTable::default();
        let mut nodes = RunNodes::holding(&*built, sittir_parity_tests::source_bytes(&*built, read), root, &table, <G as EngineGrammar>::read_shape()).expect("its root");
        for index in met(&mut nodes) {
            let (holder, kids) = (nodes.kid(index), nodes.kids(index));
            let placed: Vec<Kid> = kids.iter().filter(|kid| !nodes.is_unit(kid.index)).copied().collect();
            for side in [Side::Before, Side::After] {
                let nearest = |children: &[Kid]| if side == Side::Before { children.first() } else { children.last() }.filter(|kid| if side == Side::Before { kid.start == holder.start } else { kid.end == holder.end }).copied();
                let spelled: Vec<Kid> = placed.iter().filter(|kid| kid.width() > 0).copied().collect();
                for (edge, listed) in [(nodes.edge(&holder, side), nearest(&placed)), (nodes.spelled_edge(&holder, side), nearest(&spelled))] {
                    if let Some(entry) = edge.filter(Kid::entry) {
                        assert_eq!(listed, None, "{name} {source:?}: a child of its own at the edge of {holder:?}, {side:?}, beside {entry:?}");
                        assert!(nearest(&[entry]).is_some(), "{name} {source:?}: {entry:?} stands at the edge of {holder:?}, {side:?}");
                        entries += 1;
                    } else {
                        assert_eq!(edge, listed, "{name} {source:?}: the child at the edge of {holder:?}, {side:?}");
                    }
                }
            }
        }
        assert_eq!(nodes.refused(), None, "{name} {source:?}");
    }
    entries
}

#[test]
fn the_child_at_each_edge_is_its_listing_s_first_or_last_that_is_no_unit() {
    let entries = sittir_parity_tests::every_grammar_read!(edges_are_the_listings);
    println!("edges with an extra or an ERROR at them, by grammar: {entries:?}");
    assert!(entries.iter().filter(|(_, entries)| *entries > 0).count() > 3, "{entries:?}");
}

/// Asserts the unit each record's edge gives is the first child its listing
/// gives, or the last but the extras and `ERROR`s listed after the children
/// its cells name, its place aside, which no unit has, over every fixture of
/// `name` and `sources`, the edges asked of a navigation of their own: how
/// many edges give one.
fn edge_units_are_the_listings<G: EngineGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[&str]) -> usize {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let mut found = 0;
    for source in fixture_sources(name).into_iter().chain(sources.iter().map(|&source| source.to_owned())) {
        let Some((read, root)) = sittir_parity_tests::rooted(engine.parse_records::<N>(&source).unwrap_or_else(|refusal| panic!("{name} {source:?}: {refusal}"))) else { continue };
        let built = engine.written().built();
        let (listing, edges) = (RunTable::default(), RunTable::default());
        let mut nodes = RunNodes::holding(&*built, sittir_parity_tests::source_bytes(&*built, read), root, &listing, <G as EngineGrammar>::read_shape()).expect("its root");
        let mut alone = RunNodes::holding(&*built, sittir_parity_tests::source_bytes(&*built, read), root, &edges, <G as EngineGrammar>::read_shape()).expect("its root");
        for index in met(&mut nodes) {
            let Some(NodeSite::Record(at)) = nodes.site(index) else { continue };
            let record = alone.index_of(at).expect("the record");
            let holder = alone.kid(record);
            for side in [Side::Before, Side::After] {
                let Some(unit) = alone.edge_unit(&holder, side) else { continue };
                let kids = nodes.kids(index);
                let site = alone.site(unit.index);
                let Some(listed) = kids.iter().position(|kid| nodes.site(kid.index) == site) else {
                    assert!(kids.iter().any(|kid| kid.grammar == unit.grammar && nodes.holds_error(kid.index)), "{name} {source:?}: {site:?} is a child of {index:?}, or a MISSING one its row places");
                    continue;
                };
                assert_eq!(Kid { index: unit.index, start: unit.start, end: unit.end, ..kids[listed] }, unit, "{name} {source:?}: the unit at the edge of {index:?}, {side:?}");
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
        let (read, root) = sittir_parity_tests::rooted(engine.parse_records::<sittir_typescript::render::AnyNode>(source).expect("a parse")).expect("a root");
        let built = engine.written().built();
        let table = RunTable::default();
        let mut nodes = RunNodes::holding(&*built, sittir_parity_tests::source_bytes(&*built, read), root, &table, <sittir_typescript::TypeScriptGrammar as EngineGrammar>::read_shape()).expect("its root");
        let types = met(&mut nodes).into_iter().map(|index| nodes.kid(index)).find(|kid| kid.grammar == sittir_typescript::render::kind_ids::TYPES).expect("the type arguments");
        nodes.edge_unit(&types, Side::After).is_some()
    };
    assert_eq!((unit_at_the_end("let x: A<number>;"), unit_at_the_end("let x: A<number,>;")), (true, false));
}

/// The arena reads finding the child on `side` of the call's arguments
/// takes, in `fn f() { g(a0, a1, …); }` with `n` arguments.
fn edge_argument_reads(n: usize, side: Side) -> u64 {
    let source = format!("fn f() {{ g({}); }}\n", (0..n).map(|item| format!("a{item}")).collect::<Vec<_>>().join(", "));
    let mut engine = Engine::new(sittir_rust::RustGrammar, sittir_rust::render::options::defaults()).expect("an engine");
    let (read, root) = sittir_parity_tests::rooted(engine.parse_records::<sittir_rust::render::AnyNode>(&source).expect("a parse")).expect("a root");
    let built = engine.written().built();
    let counted = Counted { arena: &*built, reads: Cell::new(0) };
    let table = RunTable::default();
    let mut nodes = RunNodes::holding(&counted, sittir_parity_tests::source_bytes(&counted, read), root, &table, <sittir_rust::RustGrammar as EngineGrammar>::read_shape()).expect("its root");
    let arguments = met(&mut nodes).into_iter().max_by_key(|&index| nodes.kids(index).len()).expect("a node");
    assert!(nodes.kids(arguments).len() >= n, "the arguments hold every argument");
    let holder = nodes.kid(arguments);
    let before = counted.reads.get();
    let edge = nodes.edge(&holder, side).expect("an argument at the edge");
    let item = if side == Side::Before { 0 } else { n - 1 };
    assert_eq!(&source.as_bytes()[edge.start as usize..edge.end as usize], format!("a{item}").as_bytes());
    counted.reads.get() - before
}

/// The arena reads finding the unit on `side` of a list of `n` types takes.
fn edge_unit_reads(n: usize, side: Side) -> u64 {
    let source = format!("let x: A<{}>;\n", vec!["number"; n].join(", "));
    let mut engine = Engine::new(sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults()).expect("an engine");
    let (read, root) = sittir_parity_tests::rooted(engine.parse_records::<sittir_typescript::render::AnyNode>(&source).expect("a parse")).expect("a root");
    let built = engine.written().built();
    let counted = Counted { arena: &*built, reads: Cell::new(0) };
    let table = RunTable::default();
    let mut nodes = RunNodes::holding(&counted, sittir_parity_tests::source_bytes(&counted, read), root, &table, <sittir_typescript::TypeScriptGrammar as EngineGrammar>::read_shape()).expect("its root");
    let types = met(&mut nodes).into_iter().map(|index| nodes.kid(index)).find(|kid| kid.grammar == sittir_typescript::render::kind_ids::TYPES).expect("the type arguments");
    let before = counted.reads.get();
    nodes.edge_unit(&types, side).expect("a unit at the edge");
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
    let (read, root) = sittir_parity_tests::rooted(engine.parse_records::<sittir_typescript::render::AnyNode>(&source).expect("a parse")).expect("a root");
    let built = engine.written().built();
    let (listing, asked) = (RunTable::default(), RunTable::default());
    let shape = <sittir_typescript::TypeScriptGrammar as EngineGrammar>::read_shape();
    let mut nodes = RunNodes::holding(&*built, sittir_parity_tests::source_bytes(&*built, read), root, &listing, shape).expect("its root");
    let types = met(&mut nodes).into_iter().find(|&index| nodes.kid(index).grammar == sittir_typescript::render::kind_ids::TYPES).and_then(|index| nodes.site(index)).expect("the type arguments");
    let NodeSite::Record(at) = types else { panic!("{types:?} is a record") };
    let mut alone = RunNodes::holding(&*built, sittir_parity_tests::source_bytes(&*built, read), root, &asked, shape).expect("its root");
    let list = alone.index_of(at).expect("the list");
    let holder = alone.kid(list);
    alone.edge_unit(&holder, side).expect("a unit at the edge").index.0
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

/// The text of the last node with bytes at the end of the first node of
/// `kind` that a read of `source` leaves, found level by level down, and
/// whether that node is an entry of a side.
fn spelled_at_the_end<G: EngineGrammar + Copy, N: HydrateNode>(grammar: G, options: fn() -> ResolvedOptions, kind: KindId, source: &str) -> Option<(String, bool)> {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let (read, root) = sittir_parity_tests::rooted(engine.parse_records::<N>(source).expect("a parse")).expect("a root");
    let built = engine.written().built();
    let table = RunTable::default();
    let mut nodes = RunNodes::holding(&*built, sittir_parity_tests::source_bytes(&*built, read), root, &table, <G as EngineGrammar>::read_shape()).expect("its root");
    let holder = met(&mut nodes).into_iter().map(|index| nodes.kid(index)).find(|kid| kid.grammar == kind).unwrap_or_else(|| panic!("{source:?}: a {}", G::kind_name(kind)));
    let edge = std::iter::successors(nodes.spelled_edge(&holder, Side::After), |kid| if kid.entry() { None } else { nodes.spelled_edge(kid, Side::After) }).last();
    assert_eq!(nodes.refused(), None, "{source:?}");
    edge.map(|kid| (source[kid.start as usize..kid.end as usize].to_owned(), kid.entry()))
}

#[test]
fn an_entry_beside_the_last_child_is_the_edge_only_where_that_child_stops_short_of_it() {
    let python = |kind, source| spelled_at_the_end::<_, sittir_python::render::AnyNode>(sittir_python::PythonGrammar, sittir_python::render::options::defaults, kind, source);
    let typescript = |kind, source| spelled_at_the_end::<_, sittir_typescript::render::AnyNode>(sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, kind, source);
    let java = |kind, source| spelled_at_the_end::<_, sittir_java::render::AnyNode>(sittir_java::JavaGrammar, sittir_java::render::options::defaults, kind, source);
    let found = |text: &str, entry| Some((text.to_owned(), entry));
    let (block, module) = (sittir_python::render::kind_ids::BLOCK, sittir_python::render::kind_ids::MODULE);
    assert_eq!(python(block, "if a:\n    b  # c\nd\n"), found("# c", true), "a block ends in the comment beside its last statement, before the empty tokens that close it");
    assert_eq!(python(block, "if a:\n    b\nd\n"), found("b", false), "and in that statement with no comment");
    assert_eq!(python(module, "a  # c"), found("# c", true), "a file that ends in a comment");
    assert_eq!(python(module, "a  # c\n"), None, "a file that ends in a line break after it");
    let types = sittir_typescript::render::kind_ids::TYPES;
    assert_eq!(typescript(types, "type A = B<C /* d */>;\n"), found("C", false), "a comment beside a list's last item lies outside the list");
    assert_eq!(java(sittir_java::render::kind_ids::PROGRAM, "{\n  int a;\n};\n}"), found("}", true), "an ERROR past a statement kept as its kind alone, on the file's inner side");
}
