//! An arena parse leaves no tree: `Engine::parse_records` reads the whole
//! tree into the engine's built arena in one walk and drops it, and what is
//! left answers for the source. The source reads back from its entry, and
//! navigation over the records alone (`RunNodes`) finds every node the
//! parser made, in built storage many parses share.
#![cfg(feature = "arena")]

use semmetree_core::engine::Backing as _;
use semmetree_core::arena::{source, ArenaRead as _, HydrateNode, RunNodes, RunTable};
use semmetree_core::engine::{Engine, EngineGrammar};
use semmetree_core::nodes::{Nodes, Step, Visit};
use semmetree_core::options::ResolvedOptions;
use semmetree_core::read::descendant_count;
use semmetree_core::types::NodeIndex;
use semmetree_parity_tests::{fixture_sources, parsed};

/// How many nodes the records of `source` hold, parsed by `engine` as `N`,
/// each of the nodes of the tree `beside`, when given, held or written by its
/// holder's template; 0 for a source that parses to an `ERROR` alone.
fn nodes_left<G: EngineGrammar + Copy, N: HydrateNode>(name: &str, engine: &mut Engine<G>, source: &str, beside: Option<&semmetree_core::engine::ParsedTree<G>>) -> u32 {
    let parse = engine.parse_records::<N>(source).unwrap_or_else(|refusal| panic!("{name} {source:?}: {refusal}"));
    let built = engine.built();
    let text = source::text(built, parse.source).unwrap_or_else(|refusal| panic!("{name} {source:?}: its source entry: {refusal}"));
    assert_eq!(text, source.as_bytes(), "{name}: the source reads back from its entry");
    let breaks = built.byte_facts(parse.source).spelling();
    if !source.contains('\r') {
        assert_eq!(breaks, semmetree_core::line_endings::BreakSpelling::Lf, "{name} {source:?}");
    }
    if let Some(tree) = beside {
        assert_eq!(breaks, tree.breaks(), "{name} {source:?}: both storages find the source's breaks alike");
    }
    let Some(root) = parse.root else { return 0 };
    let table = RunTable::default();
    let mut nodes = RunNodes::holding(built, semmetree_parity_tests::source_bytes(built, parse.identity()), (root, None), &table, <G as EngineGrammar>::read_shape()).unwrap_or_else(|refusal| panic!("{name} {source:?}: its root: {refusal}"));
    let mut met = 0;
    nodes.walk(NodeIndex::ROOT, &mut |step, _| {
        met += u32::from(step == Step::Meet);
        Visit::Enter
    });
    assert_eq!(nodes.refused(), None, "{name} {source:?}");
    if let Some(tree) = beside.filter(|tree| !tree.tree().root_node().is_error()) {
        let grammar = engine.grammar();
        let mut theirs = tree.nodes();
        let (mut held, mut accounted) = (0, 0);
        let mut pending = vec![(NodeIndex::ROOT, NodeIndex::ROOT)];
        while let Some((run, row)) = pending.pop() {
            held += 1;
            if nodes.is_unit(run) {
                accounted += theirs.kid(row).count;
                continue;
            }
            accounted += 1;
            let aligned = semmetree_core::arena::aligned_kids(grammar, &mut nodes, run, &mut theirs, row);
            assert_eq!(aligned.apart, None, "{name} {source:?}: the records and the tree hold the same children");
            accounted += aligned.unlisted.iter().map(|kid| kid.count).sum::<u32>();
            pending.extend(aligned.held.iter().map(|(met, kept)| (met.index, kept.index)));
        }
        assert_eq!(held, met, "{name} {source:?}: every node of the records stands for a node of the tree");
        assert_eq!(accounted, descendant_count(&tree.tree().root_node()), "{name} {source:?}: every node the parser made is held, written by its holder, or an entry of a side");
    }
    met
}

fn every_fixture_is_left_whole<G: EngineGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> u32 {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let sources = fixture_sources(name);
    assert!(!sources.is_empty(), "{name} has fixtures");
    let mut nodes = 0;
    for source in &sources {
        let tree = parsed(grammar, options(), source);
        nodes += nodes_left::<G, N>(name, &mut engine, source, Some(&tree));
    }
    nodes
}

#[test]
fn a_parse_leaves_its_source_and_every_node_in_built_storage() {
    let left = [
        ("python", every_fixture_is_left_whole::<_, semmetree_python::render::AnyNode>("python", semmetree_python::PythonGrammar, semmetree_python::render::options::defaults)),
        ("regex", every_fixture_is_left_whole::<_, semmetree_regex::render::AnyNode>("regex", semmetree_regex::RegexGrammar, semmetree_regex::render::options::defaults)),
        ("rust", every_fixture_is_left_whole::<_, semmetree_rust::render::AnyNode>("rust", semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults)),
        ("scm", every_fixture_is_left_whole::<_, semmetree_scm::render::AnyNode>("scm", semmetree_scm::ScmGrammar, semmetree_scm::render::options::defaults)),
        ("typescript", every_fixture_is_left_whole::<_, semmetree_typescript::render::AnyNode>("typescript", semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults)),
    ];
    for (name, nodes) in left {
        assert!(nodes > 0, "{name} left nodes");
    }
}

const NESTED: usize = 10_000;

fn nested(before: &str, after: &str) -> String {
    format!("{before}{}1{}{after}", "(".repeat(NESTED), ")".repeat(NESTED))
}

#[test]
fn a_deeply_nested_source_is_read_whole_at_parse() {
    let rust = nodes_left::<_, semmetree_rust::render::AnyNode>("rust", &mut Engine::new(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults()).expect("an engine"), &nested("fn f() {\n    let x = ", ";\n}\n"), None);
    let typescript = nodes_left::<_, semmetree_typescript::render::AnyNode>(
        "typescript",
        &mut Engine::new(semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults()).expect("an engine"),
        &nested("let x = ", ";\n"),
        None,
    );
    let python = nodes_left::<_, semmetree_python::render::AnyNode>("python", &mut Engine::new(semmetree_python::PythonGrammar, semmetree_python::render::options::defaults()).expect("an engine"), &nested("x = ", "\n"), None);
    for (name, nodes) in [("rust", rust), ("typescript", typescript), ("python", python)] {
        assert!(nodes as usize > NESTED, "{name}: {nodes} nodes for {NESTED} levels");
    }
}

/// A side's entries as a reader tells them apart: an entry of the source by
/// its kind and bytes, which a tree holds as a coordinate and records as the
/// record that names them; any other as it is.
fn side_shapes<T: std::fmt::Debug>(entries: Vec<semmetree_core::read::SideEntry<T>>) -> Vec<String> {
    entries
        .into_iter()
        .map(|entry| match entry {
            semmetree_core::read::SideEntry::Source { kind, span, .. } => format!("source {} {span:?}", kind.0),
            semmetree_core::read::SideEntry::Layout(entry) => format!("layout {entry:?}"),
        })
        .collect()
}

/// Each node of `source` whose sides its records answer apart from its
/// tree, by its bytes and kind.
fn sides_apart<G: semmetree_core::arena::RecordGrammar, N: HydrateNode>(grammar: G, options: fn() -> ResolvedOptions, source: &str) -> Vec<String>
where
    G::Trivia: std::fmt::Debug,
{
    use semmetree_core::trivia_table::TriviaSide;
    let tree = parsed(grammar, options(), source);
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let Some((read, root)) = semmetree_parity_tests::rooted(&engine.parse_records::<N>(source).expect("a parse")) else { return Vec::new() };
    let built = engine.built();
    let records = semmetree_parity_tests::records_of(&engine, built, read, root).expect("a tree over the records");
    let (mut ours, mut theirs) = (records.nodes(), tree.nodes());
    let mut apart = Vec::new();
    let mut pending = vec![(NodeIndex::ROOT, NodeIndex::ROOT)];
    while let Some((run, row)) = pending.pop() {
        for side in [TriviaSide::Leading, TriviaSide::Trailing, TriviaSide::Inner] {
            let (left, kept) = (side_shapes(records.side_entries(run, side, false)), side_shapes(tree.side_entries(row, side, false)));
            if left != kept {
                let kid = theirs.kid(row);
                apart.push(format!("{}..{} {} {side:?}:\n  records {left:?}\n  tree    {kept:?}", kid.start, kid.end, G::kind_name(kid.grammar)));
            }
        }
        if !ours.is_unit(run) {
            let aligned = semmetree_core::arena::aligned_kids(grammar, &mut ours, run, &mut theirs, row);
            pending.extend(aligned.held.iter().map(|(met, kept)| (met.index, kept.index)));
        }
    }
    apart
}

/// The fixtures of `name` with a node whose sides its records answer apart
/// from its tree, each with the first such node.
fn fixtures_apart<G: semmetree_core::arena::RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> Vec<String>
where
    G::Trivia: std::fmt::Debug,
{
    fixture_sources(name).iter().filter_map(|source| sides_apart::<G, N>(grammar, options, source).into_iter().next().map(|apart| format!("{name} {source:?}: {apart}"))).collect()
}

#[test]
fn a_node_s_sides_read_from_its_records_as_from_its_tree() {
    let apart = [
        fixtures_apart::<_, semmetree_python::render::AnyNode>("python", semmetree_python::PythonGrammar, semmetree_python::render::options::defaults),
        fixtures_apart::<_, semmetree_regex::render::AnyNode>("regex", semmetree_regex::RegexGrammar, semmetree_regex::render::options::defaults),
        fixtures_apart::<_, semmetree_rust::render::AnyNode>("rust", semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults),
        fixtures_apart::<_, semmetree_scm::render::AnyNode>("scm", semmetree_scm::ScmGrammar, semmetree_scm::render::options::defaults),
        fixtures_apart::<_, semmetree_typescript::render::AnyNode>("typescript", semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults),
    ]
    .concat();
    assert!(apart.is_empty(), "{} sources:\n{}", apart.len(), apart.iter().take(8).cloned().collect::<Vec<_>>().join("\n"));
}

/// The sources of `name`'s fixtures whose records store another layout
/// than their tree does, and how many of the sources store any.
fn layouts_apart<G: semmetree_core::arena::RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> (Vec<String>, usize) {
    let mut storing = 0;
    let apart = fixture_sources(name)
        .iter()
        .filter_map(|source| {
            let tree = parsed(grammar, options(), source);
            let kept = tree.stored_layout();
            let mut engine = Engine::new(grammar, options()).expect("an engine");
            let (read, root) = semmetree_parity_tests::rooted(&engine.parse_records::<N>(source).expect("a parse"))?;
            let built = engine.built();
            let stored = semmetree_parity_tests::records_of(&engine, built, read, root).expect("a tree over the records").stored_layout();
            storing += usize::from(kept != semmetree_core::layout::StoredLayout::default());
            (stored != kept).then(|| format!("{name} {source:?}: records {stored:?}, tree {kept:?}"))
        })
        .collect();
    (apart, storing)
}

#[test]
fn a_read_s_records_store_the_layout_its_tree_does() {
    let (apart, storing): (Vec<_>, Vec<_>) = [
        layouts_apart::<_, semmetree_python::render::AnyNode>("python", semmetree_python::PythonGrammar, semmetree_python::render::options::defaults),
        layouts_apart::<_, semmetree_regex::render::AnyNode>("regex", semmetree_regex::RegexGrammar, semmetree_regex::render::options::defaults),
        layouts_apart::<_, semmetree_rust::render::AnyNode>("rust", semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults),
        layouts_apart::<_, semmetree_scm::render::AnyNode>("scm", semmetree_scm::ScmGrammar, semmetree_scm::render::options::defaults),
        layouts_apart::<_, semmetree_typescript::render::AnyNode>("typescript", semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults),
    ]
    .into_iter()
    .unzip();
    let apart = apart.concat();
    assert!(storing.iter().sum::<usize>() > 0, "some fixture stores a layout apart from its options");
    assert!(apart.is_empty(), "{} sources:\n{}", apart.len(), apart.iter().take(8).cloned().collect::<Vec<_>>().join("\n"));
}

/// Each `ERROR` the records of `source` hold, the root or an entry of a
/// side, in document order: how many children it lists, its text, and the
/// levels it opens.
fn errors_kept<G: semmetree_core::arena::RecordGrammar + Copy, N: HydrateNode>(grammar: G, options: fn() -> ResolvedOptions, source: &str) -> Vec<(usize, &str, i32)> {
    use semmetree_core::types::KindId;
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let (read, root) = semmetree_parity_tests::rooted(&engine.parse_records::<N>(source).expect("a parse")).expect("a root");
    let built = engine.built();
    let table = RunTable::default();
    let mut nodes = RunNodes::holding(built, semmetree_parity_tests::source_bytes(built, read), (root, None), &table, <G as EngineGrammar>::read_shape()).expect("its root");
    let entries = semmetree_parity_tests::side_records(built, read, root, G::shape).into_values();
    std::iter::once(root)
        .chain(entries)
        .filter(|&at| semmetree_core::arena::ArenaRead::header_kind(built, at) == Ok(KindId::ERROR))
        .map(|at| {
            let index = nodes.index_of(at).expect("its node");
            (nodes.kids(index).len(), &source[nodes.kid(index).span().range()], nodes.depth_move(index, grammar.surface_kinds()).expect("its levels"))
        })
        .collect()
}

#[test]
fn an_error_has_a_record_of_its_own_that_holds_its_text_and_no_node_under_it() {
    let kept = errors_kept::<_, semmetree_rust::render::AnyNode>(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, "// lead\nfn f() {\n    a ) b;\n}\n@@ /* c */ @@@\n");
    assert_eq!(kept, [(0, "a )", 0), (0, "@@ /* c */ @@@", 0)], "one in the block, one after the function");
    let nested = errors_kept::<_, semmetree_python::render::AnyNode>(semmetree_python::PythonGrammar, semmetree_python::render::options::defaults, "\n    case *x,:\n        y = 0");
    assert_eq!(nested.iter().map(|&(kids, ..)| kids).collect::<Vec<_>>(), [0], "an ERROR that holds another: {nested:?}");
}

/// What follows an `ERROR` is indented by the levels its text opens, so its
/// record holds them though it holds none of the tokens that open them.
#[test]
fn an_error_s_record_holds_the_levels_its_text_opens() {
    let levels = |source| errors_kept::<_, semmetree_python::render::AnyNode>(semmetree_python::PythonGrammar, semmetree_python::render::options::defaults, source).iter().map(|&(.., levels)| levels).collect::<Vec<_>>();
    assert_eq!(levels("def f():\n    return (1,\n"), [1], "a source that is one ERROR");
    assert_eq!(levels("a = 1\ndef f():\n    return (1,\n"), [1], "an ERROR after a statement");
    assert_eq!(levels("def f():\n    return 1 $\n"), [0], "an ERROR inside a body");
}

#[test]
fn a_source_that_parses_to_an_error_alone_has_its_error_s_record_for_a_root() {
    use semmetree_core::types::KindId;
    for source in ["{\n  (a, ..) => a,\n  B(..) => c,\n  D::E{f: g, ..} => g\n}", "{\n  (a, ..) => a,\n  B(..) => c,\n  D{f: |x| x, ..} => g\n}"] {
        let tree = parsed(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults(), source);
        assert_ne!(tree.nodes().kids(NodeIndex::ROOT).len(), 0, "the parser's ERROR holds what it could not read");
        assert_eq!(errors_kept::<_, semmetree_rust::render::AnyNode>(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, source), [(0, source, 0)]);
        let mut engine = Engine::new(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults()).expect("an engine");
        let root = engine.parse_records::<semmetree_rust::render::AnyNode>(source).expect("a parse").root.expect("a root");
        let built = engine.built();
        assert_eq!(semmetree_core::arena::ArenaRead::header_kind(built, root).expect("its header"), KindId::ERROR);
    }
}

/// The blank space at the two ends of a source that is one `ERROR` lies
/// beside its text, as both storages keep it.
#[test]
fn a_source_that_parses_to_an_error_alone_has_its_flanks_beside_its_text() {
    use semmetree_core::layout_kinds::LayoutKinds;
    let arms = "{\n  (a, ..) => a,\n  B(..) => c,\n  D::E{f: g, ..} => g\n}";
    let kept = |source: &str| {
        let tree = parsed(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults(), source);
        assert!(tree.nodes().kid(NodeIndex::ROOT).error(), "{source:?}: the root is an ERROR");
        let mut engine = Engine::new(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults()).expect("an engine");
        let (read, root) = semmetree_parity_tests::rooted(&engine.parse_records::<semmetree_rust::render::AnyNode>(source).expect("a parse")).expect("a root");
        let built = engine.built();
        let records = semmetree_parity_tests::records_of(&engine, built, read, root).expect("a tree over the records");
        let flanks = records.flanks(&mut records.nodes());
        assert_eq!(flanks, tree.flanks(&mut tree.nodes()), "{source:?}: both storages");
        (flanks.before, flanks.after)
    };
    assert_eq!(kept(arms), (LayoutKinds::TIGHT, LayoutKinds::TIGHT));
    assert_eq!(kept(&format!("\n\n{arms}\n")), (LayoutKinds::BLANKLINE, LayoutKinds::NEWLINE));
    assert_eq!(kept(&format!("{arms} ")), (LayoutKinds::TIGHT, LayoutKinds::SPACE));
}

/// The first coordinate a side of a node of `tree` holds, with the id of
/// the node it names.
fn held_coordinate<G: EngineGrammar>(tree: &semmetree_core::engine::ParsedTree<G>) -> semmetree_core::slot::NodeCoordinate {
    use semmetree_core::trivia::TriviaEntry;
    use semmetree_core::trivia_table::TriviaSide;
    use semmetree_core::SlotValue;
    let mut nodes = tree.nodes();
    let mut met = Vec::new();
    nodes.walk(NodeIndex::ROOT, &mut |step, kid| {
        if step == Step::Meet {
            met.push(*kid);
        }
        Visit::Enter
    });
    met.iter()
        .find_map(|kid| {
            [TriviaSide::Leading, TriviaSide::Trailing, TriviaSide::Inner].into_iter().flat_map(|side| tree.side_entries(kid.index, side, false)).find_map(|entry| match entry.into_entry() {
                TriviaEntry::Value(SlotValue::Coord(coord)) => Some(coord),
                _ => None,
            })
        })
        .expect("a side that holds a coordinate")
}

/// What a side of `records` holds of a read's comment: its record, the bytes
/// it renders as its source, and its kind.
fn held_record<G: semmetree_core::arena::RecordGrammar>(records: &semmetree_core::engine::Records<'_, G>) -> (semmetree_core::arena::Address, Option<semmetree_core::types::Span>, semmetree_core::types::KindId) {
    use semmetree_core::read::SideEntry;
    use semmetree_core::trivia::TriviaEntry;
    use semmetree_core::trivia_table::TriviaSide;
    let mut nodes = records.nodes();
    let mut met = Vec::new();
    nodes.walk(NodeIndex::ROOT, &mut |step, kid| {
        if step == Step::Meet {
            met.push(kid.index);
        }
        Visit::Enter
    });
    met.into_iter()
        .find_map(|index| {
            [TriviaSide::Leading, TriviaSide::Trailing, TriviaSide::Inner].into_iter().flat_map(|side| records.side_entries(index, side, false)).find_map(|entry| match entry {
                SideEntry::Source { span, entry: TriviaEntry::Record(record), .. } => Some((record.at, span, record.kind)),
                _ => None,
            })
        })
        .expect("a side that holds a read's record")
}

#[test]
fn a_side_holds_a_read_s_comment_by_its_record_over_the_bytes_a_tree_s_coordinate_spans() {
    let source = "// lead\nfn f() {}\n";
    let (grammar, options) = (semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults);
    let kept = held_coordinate(&parsed(grammar, options(), source));
    assert_eq!(kept.name(), None, "a tree's coordinate names its node by its tree and index");
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let (read, root) = semmetree_parity_tests::rooted(&engine.parse_records::<semmetree_rust::render::AnyNode>(source).expect("a parse")).expect("a root");
    let built = engine.built();
    let records = semmetree_parity_tests::records_of(&engine, built, read, root).expect("the records");
    let (at, span, kind) = held_record(&records);
    assert_eq!(records.index_named(semmetree_core::types::NodeId::record(at.0), semmetree_core::arena::Known::Nothing).map(|index| records.nodes().kid(index).span()), span);
    assert_eq!((span, Some(kind)), (Some(kept.span), kept.kind));
}

/// Each entry's record; none for an entry that is no record.
fn entry_records<T>(entries: &[semmetree_core::trivia::TriviaEntry<T>]) -> Vec<Option<semmetree_core::arena::Address>> {
    use semmetree_core::trivia::TriviaEntry;
    entries
        .iter()
        .map(|entry| match entry {
            TriviaEntry::Record(record) => Some(record.at),
            TriviaEntry::Value(_) => None,
        })
        .collect()
}

#[test]
fn a_read_s_record_answers_its_sides_by_its_address_as_a_built_record_does() {
    use semmetree_core::arena::Address;
    use semmetree_core::trivia_table::TriviaSide;
    use semmetree_core::types::NodeId;
    let source = "fn f() {\n    // why\n    a;\n}\n";
    let mut engine = Engine::new(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults()).expect("an engine");
    let parsed = engine.parse_records::<semmetree_rust::render::AnyNode>(source).expect("a parse");
    let (read, root) = (parsed.identity(), parsed.root.expect("a root"));
    let side_of = |at: Address, side: TriviaSide| engine.read_node(read, at, |tree, index| tree.trivia_side(index, side)).expect("a read").expect("the record's node");
    let (at, side, assigned) = {
        let built = engine.built();
        let records = semmetree_parity_tests::records_of(&engine, built, read, root).expect("a tree over the records");
        let mut nodes = records.nodes();
        let mut met = Vec::new();
        nodes.walk(NodeIndex::ROOT, &mut |step, kid| {
            if step == Step::Meet {
                met.push(kid.index);
            }
            Visit::Enter
        });
        met.into_iter()
            .find_map(|index| {
                let at = records.name_at(index).and_then(NodeId::as_record).map(Address)?;
                [TriviaSide::Leading, TriviaSide::Trailing, TriviaSide::Inner].into_iter().find_map(|side| {
                    let entries = records.trivia_side(index, side);
                    (!entries.is_empty()).then(|| (at, side, entry_records(&entries)))
                })
            })
            .expect("a record whose side holds the comment")
    };
    assert!(assigned.iter().all(Option::is_some), "the side holds the comment by its record: {assigned:?}");
    assert_eq!(entry_records(&side_of(at, side)), assigned);
}

#[test]
fn two_reads_of_one_source_share_its_entry() {
    let source = "fn f() {\n    g(1 + 2);\n}\n";
    let mut engine = Engine::new(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults()).expect("an engine");
    let first = engine.parse_records::<semmetree_rust::render::AnyNode>(source).expect("a parse");
    let second = engine.parse_records::<semmetree_rust::render::AnyNode>(source).expect("a second parse of the text");
    let other = engine.parse_records::<semmetree_rust::render::AnyNode>("fn g() {}\n").expect("a parse of another text");
    assert_ne!(first.read, second.read, "two reads");
    assert_eq!(first.source, second.source, "one pool entry for one text");
    assert_ne!(first.source, other.source, "another text, another entry");
}

#[test]
fn a_call_reads_a_node_and_its_children_and_makes_one_backer_per_source() {
    use semmetree_core::arena::NodeSite;
    use semmetree_core::engine::{SourceRecords, Trees};
    use semmetree_core::slot::NodeIdOrCoordinate;
    use semmetree_core::types::NodeId;
    let source = "fn f() {\n    g(1 + 2);\n}\n";
    let mut engine = Engine::new(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults()).expect("an engine");
    let parse = engine.parse_records::<semmetree_rust::render::AnyNode>(source).expect("a parse");
    let root = parse.root.expect("a root");
    let built = engine.built();
    let whole = semmetree_parity_tests::records_of(&engine, built, parse.identity(), root).expect("the records from the root's");
    let mut records = Vec::new();
    whole.nodes().walk(NodeIndex::ROOT, &mut |step, kid| {
        if step == Step::Meet {
            if let Some(at) = whole.name_at(kid.index).and_then(NodeId::as_record) {
                records.push((semmetree_core::arena::Address(at), kid.span(), kid.grammar));
            }
        }
        Visit::Enter
    });
    let &(deepest, span, kind) = records.last().expect("a record below the root");
    assert_ne!(deepest, root);
    let below = semmetree_parity_tests::records_of(&engine, built, parse.identity(), deepest).expect("the records from one below the root");
    assert_eq!(below.index_at(NodeSite::Record(deepest), semmetree_core::arena::Known::Nothing), Some(NodeIndex::ROOT), "the first node the call names");
    assert_eq!(below.nodes().parent(NodeIndex::ROOT), None, "named on its own, it answers no parent, as a built node does");
    let kid = below.nodes().kid(NodeIndex::ROOT);
    assert_eq!((kid.span(), kid.grammar), (span, kind));
    let top = below.index_at(NodeSite::Record(root), semmetree_core::arena::Known::Nothing).expect("the source's root, named on its own");
    below.nodes().walk(top, &mut |_, _| Visit::Enter);
    assert!(below.nodes().parent(NodeIndex::ROOT).is_some(), "met again as a child, it answers as that child");

    let sources = SourceRecords::new(&engine, built, |_| Ok(()));
    let first = sources.holding(NodeIdOrCoordinate::of(NodeId::record(deepest.0))).expect("the source of the record");
    let second = sources.holding(NodeIdOrCoordinate::of(NodeId::record(root.0))).expect("the same source");
    assert!(std::ptr::eq(first, second), "one source, one backer");
}

/// How many leaves the records of `name`'s fixtures hold, each found from
/// its cell's site and its site from where it is kept (`NodeSite::Leaf`).
fn sites_and_nodes_agree<G: semmetree_core::arena::RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> usize {
    use semmetree_core::arena::site::{node_site, site_name, CellSite};
    use semmetree_core::arena::{ArenaRead, Cell, NodeSite};
    let mut kept = 0;
    for source in fixture_sources(name) {
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let Some((read, root)) = semmetree_parity_tests::rooted(&engine.parse_records::<N>(&source).expect("a parse")) else { continue };
        let built = engine.built();
        let arena: &dyn ArenaRead = built;
        let tree = semmetree_parity_tests::records_of(&engine, built, read, root).expect("a tree over the records");
        let mut records = Vec::new();
        tree.nodes().walk(NodeIndex::ROOT, &mut |step, kid| {
            if step == Step::Meet && !kid.error() {
                if let Some(at) = tree.name_at(kid.index).and_then(semmetree_core::types::NodeId::as_record) {
                    records.push(semmetree_core::arena::Address(at));
                }
            }
            Visit::Enter
        });
        for holder in records {
            let own = semmetree_core::arena::side::SideRecord::read(arena, semmetree_core::arena::Address(arena.words(holder, 2).expect("a header")[1])).expect("a side record").at_site;
            let shape = G::shape(arena.header_kind(holder).expect("a header")).expect("a record shape");
            let words = arena.words(holder, shape.words).expect("a record");
            for &cell in shape.cells {
                for (item, value) in (0..).zip(semmetree_parity_tests::slot_cells(arena, words, cell)) {
                    let site = CellSite { word: cell.word, item };
                    if own == Some(site) || !matches!(Cell::decode(value, arena), Ok(Cell::Leaf { .. })) {
                        continue;
                    }
                    let id = semmetree_core::types::NodeId::leaf(holder.0, cell.word, item);
                    let at = node_site(arena, G::shape, id).unwrap_or_else(|refusal| panic!("{name} {source:?}: {site:?} of the record at {}: {refusal}", holder.0));
                    assert_eq!(at, NodeSite::Leaf(semmetree_core::trivia_store::Site { holder, word: cell.word, item: semmetree_core::types::ItemIndex(item) }), "{name} {source:?}: {site:?} of the record at {}", holder.0);
                    assert!(tree.index_at(at, semmetree_core::arena::Known::Nothing).is_some(), "{name} {source:?}: the leaf at {site:?} of the record at {} is a node of its record", holder.0);
                    assert_eq!(site_name(at), Some(id), "{name} {source:?}: the leaf at {site:?} of the record at {} is named by its site", holder.0);
                    kept += 1;
                }
            }
        }
    }
    kept
}

#[test]
fn a_slot_s_site_and_its_node_are_found_from_each_other() {
    let kept = [
        sites_and_nodes_agree::<_, semmetree_python::render::AnyNode>("python", semmetree_python::PythonGrammar, semmetree_python::render::options::defaults),
        sites_and_nodes_agree::<_, semmetree_regex::render::AnyNode>("regex", semmetree_regex::RegexGrammar, semmetree_regex::render::options::defaults),
        sites_and_nodes_agree::<_, semmetree_rust::render::AnyNode>("rust", semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults),
        sites_and_nodes_agree::<_, semmetree_scm::render::AnyNode>("scm", semmetree_scm::ScmGrammar, semmetree_scm::render::options::defaults),
        sites_and_nodes_agree::<_, semmetree_typescript::render::AnyNode>("typescript", semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults),
    ];
    assert!(kept.iter().all(|&kept| kept > 0), "every grammar keeps some node in a slot with no record of its own: {kept:?}");
}

fn widest_record<G: semmetree_core::arena::RecordGrammar>() -> u32 {
    (0..=u16::MAX).filter_map(|kind| G::shape(semmetree_core::types::KindId(kind))).map(|shape| shape.words).max().unwrap_or(0)
}

#[test]
fn a_site_s_word_names_any_cell_of_every_record() {
    let widest = [
        widest_record::<semmetree_rust::RustGrammar>(),
        widest_record::<semmetree_python::PythonGrammar>(),
        widest_record::<semmetree_typescript::TypeScriptGrammar>(),
        widest_record::<semmetree_regex::RegexGrammar>(),
        widest_record::<semmetree_scm::ScmGrammar>(),
    ];
    assert!(widest.iter().all(|&words| words > 0 && words <= semmetree_core::types::NodeId::SITE_WORDS), "{widest:?}");
}

#[test]
fn a_record_kept_past_its_root_s_release_keeps_its_bytes_and_nothing_of_where_its_read_met_it() {
    use semmetree_core::arena::count::Held;
    let source = "fn f() {\n    // c\n    g(1);\n}\n";
    let mut engine = Engine::new(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults()).expect("an engine");
    let opened = engine.parse_records::<semmetree_rust::render::AnyNode>(source).expect("a parsed tree that opens the TextRef chunk native writers append to");
    semmetree_parity_tests::release_parsed(&mut engine, &opened);
    let before = engine.built().allocated_bytes();
    let parse = engine.parse_records::<semmetree_rust::render::AnyNode>(source).expect("a parse");
    let root = parse.root.expect("a root");
    let text_of = |built: &semmetree_core::arena::ArenaChunks, at| {
        String::from_utf8(semmetree_core::arena::record_bytes(built, semmetree_core::arena::Holder::NONE, at).expect("its bytes").text(built).expect("its text").to_vec()).expect("UTF-8")
    };
    let call = {
        let built = engine.built();
        let positions = semmetree_core::arena::read_positions(built, parse.read).expect("the read's positions");
        assert!(positions.iter().any(|(_, span)| &source[span.range()] == "// c"), "the read keeps the position of its comment");
        semmetree_parity_tests::records_under(built, root, <semmetree_rust::render::AnyNode as semmetree_core::arena::RecordCells>::shape)
    }
    .into_iter()
    .find(|&at| text_of(engine.built(), at) == "g(1)")
    .expect("the call's record");
    engine.built_mut().hold(call).expect("a count of the call's record");
    semmetree_parity_tests::release_parsed(&mut engine, &parse);
    assert_eq!(text_of(engine.built(), call), "g(1)", "the kept record keeps its bytes");
    let refusal = engine.built().read_wrote(parse.identity(), call);
    assert_eq!(refusal, Err(semmetree_core::arena::ArenaError::Released(parse.read)), "the read goes with the root's holder");
    engine.built_mut().release(Held::Record(call), false).expect("the kept record's release");
    assert_eq!(engine.built().allocated_bytes(), before, "nothing of the read is left");
}

/// The texts `engine` still holds of what the read of `source` left in its
/// part `kept`, a comment or an opaque token, and inside it, the leaves' by
/// their place and then the records' own bytes, once that part alone is held.
fn kept_of_a_part<G: EngineGrammar + Copy, N: HydrateNode>(engine: &mut Engine<G>, source: &str, kept: &str) -> Vec<String> {
    use semmetree_core::arena::{read_positions, Address, ArenaRead, ChunkKind, SideRecord};
    let parse = engine.parse_records::<N>(source).expect("a parse");
    let (record, texts, sides) = {
        let built = engine.built();
        let at = read_positions(built, parse.read).expect("the read's positions").into_iter().map(|(at, _)| at);
        let (texts, records): (Vec<_>, Vec<_>) = at.partition(|at| built.chunk_kind(at.chunk()) == Some(ChunkKind::TextRefs));
        let record = records.iter().copied().find(|&at| &source[semmetree_parity_tests::stood(built, parse.identity(), at).range()] == kept);
        let sides: Vec<_> = records.iter().map(|&at| Address(built.words(at, 2).expect("its header")[1])).collect();
        (record.expect("the part's record"), texts, sides)
    };
    engine.built_mut().hold(record).expect("a count of the part's record");
    semmetree_parity_tests::release_parsed(engine, &parse);
    let built = engine.built();
    assert!(source::text(built, parse.source).is_err(), "nothing holds the input");
    let beside = sides.iter().filter_map(|&side| SideRecord::read(built, side).expect("a side record").at).map(|text| built.text_of(text).expect("a kept text"));
    let own = texts.iter().map(|&at| built.resolve_text(at).expect("a text"));
    own.chain(beside).map(|text| String::from_utf8(text.to_vec()).expect("UTF-8")).collect()
}

/// A comment has a text of its own from its read on, which the records and
/// leaves below it name their bytes in, so one kept past the rest of its tree
/// holds nothing of the input.
#[test]
fn a_comment_kept_past_its_tree_holds_nothing_of_its_input() {
    let source = format!("fn f() {{\n    /// docs\n    g(1);\n}}\nconst A: &str = \"{}\";\n", "x".repeat(4 << 20));
    let mut engine = Engine::new(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults()).expect("an engine");
    assert_eq!(kept_of_a_part::<_, semmetree_rust::render::AnyNode>(&mut engine, &source, "/// docs\n"), [" docs\n", "/// docs\n", "/ docs\n"]);
}

/// A directive, whose slots hold neither the blanks between its tokens nor
/// the comment behind them, has its whole text as an entry of its own. That
/// comment has one too.
#[test]
fn a_directive_kept_past_its_tree_keeps_its_whole_text_and_nothing_else_of_its_input() {
    let source = format!("#line  1   // c\nclass C {{ string a = \"{}\"; }}\n", "x".repeat(4 << 20));
    let mut engine = Engine::new(semmetree_csharp::CsharpGrammar, semmetree_csharp::render::options::defaults()).expect("an engine");
    let kept = kept_of_a_part::<_, semmetree_csharp::render::AnyNode>(&mut engine, &source, "#line  1   // c\n");
    assert_eq!(kept, ["\n", "#line  1   // c\n", "1", "1", "// c"], "its line's end, then its own text, that of the part that holds the number, the number's, and the comment's");
}

/// A token no slot of its kind spells, Python's `bf"`, keeps its text as an
/// entry of its own.
#[test]
fn an_opaque_token_kept_past_its_tree_keeps_its_text_and_nothing_else_of_its_input() {
    let source = format!("x = bf\"a\"\ny = \"{}\"\n", "x".repeat(4 << 20));
    let mut engine = Engine::new(semmetree_python::PythonGrammar, semmetree_python::render::options::defaults()).expect("an engine");
    assert_eq!(kept_of_a_part::<_, semmetree_python::render::AnyNode>(&mut engine, &source, "bf\""), ["bf\""]);
}

/// Each opaque token holds the entry of its text once, which two of one
/// spelling share, so the entry goes with the last of them.
#[test]
fn an_opaque_token_gives_its_text_back_with_the_last_token_of_its_spelling() {
    use semmetree_core::arena::count::Held;
    use semmetree_core::arena::{Address, ArenaRead, SideRecord};
    let mut engine = Engine::new(semmetree_python::PythonGrammar, semmetree_python::render::options::defaults()).expect("an engine");
    let opened = engine.parse_records::<semmetree_python::render::AnyNode>("x = \"a\"\n").expect("a parsed tree that opens the TextRef chunk native writers append to");
    semmetree_parity_tests::release_parsed(&mut engine, &opened);
    let before = engine.built().allocated_bytes();
    let parse = engine.parse_records::<semmetree_python::render::AnyNode>("x = bf\"a\"\ny = bf\"b\"\n").expect("a parse");
    let (tokens, texts): (Vec<_>, Vec<_>) = {
        let built = engine.built();
        let positions = semmetree_core::arena::read_positions(built, parse.read).expect("the read's positions");
        let side = |at: Address| SideRecord::read(built, Address(built.words(at, 2).expect("its header")[1])).expect("its side record");
        positions.into_iter().map(|(at, _)| (at, side(at).at.expect("its text"))).unzip()
    };
    assert_eq!(texts.len(), 2, "the read keeps the position of each `bf\"`");
    assert_eq!(texts[0], texts[1], "one entry for one spelling");
    for &token in &tokens {
        engine.built_mut().hold(token).expect("a count of the token's record");
    }
    semmetree_parity_tests::release_parsed(&mut engine, &parse);
    for &token in &tokens {
        assert_eq!(engine.built().text_of(texts[0]).expect("its text"), b"bf\"");
        engine.built_mut().release(Held::Record(token), false).expect("the token's release");
    }
    assert_eq!(engine.built().allocated_bytes(), before, "nothing of the read is left");
}

/// A plan call reads the nodes of one read: a name of another read is
/// refused, whichever comes first, and never read against the first's text.
#[test]
fn a_query_call_refuses_a_name_of_another_read() {
    use semmetree_core::query::{NamedAddress, Plan, PlanSpec};
    use semmetree_core::types::{ChildPosition, NodeId};
    let mut engine = Engine::new(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults()).expect("an engine");
    let mut read = |source: &str| {
        let parsed = engine.parse_records::<semmetree_rust::render::AnyNode>(source).expect("a parse");
        (parsed.identity(), parsed.root.expect("a root record"))
    };
    let ((of_first, first), (of_second, second)) = (read("fn a() {}\n"), read("\n\n// a source of other bytes\nfn second() {}\n"));
    let plan = Plan::compile(PlanSpec::And { of: Vec::new() }).expect("a plan");
    let own = |at: semmetree_core::arena::Address| (NamedAddress::Own(NodeId::record(at.0)), None);
    assert_eq!(engine.plan_holds_of(of_first, &[own(first), own(first)], &plan), Ok(vec![true, true]), "names of one read answer");
    let child = (NamedAddress::Child { parent: NodeId::record(second.0), index: ChildPosition::new(0) }, None);
    for (read, names) in [(of_first, [own(first), own(second)]), (of_second, [own(second), own(first)]), (of_first, [own(first), child])] {
        let refused = engine.plan_holds_of(read, &names, &plan).expect_err("a name of another read");
        assert!(refused.contains("another read"), "{refused}");
    }
    let walk = |read, from| engine.descendants_of(read, own(from), &[], None, None, 256, None).map(|batch| batch.items.len());
    assert!(walk(of_first, first).is_ok_and(|items| items > 0), "a walk from a node of its read");
    let refusals = [engine.plan_holds_of(of_second, &[own(first)], &plan).map(|_| ()), walk(of_second, first).map(|_| ())];
    for refused in refusals.map(|refused| refused.expect_err("the first name is another read's")) {
        assert!(refused.contains("names no record the read"), "{refused}");
    }
}
