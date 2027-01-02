//! A record or leaf a slot holds is a named node, whatever its slot shows
//! its kind as, as the tree it was read from names it.
#![cfg(feature = "arena")]

use semmetree_core::arena::{HydrateNode, RecordCells, RecordGrammar};
use semmetree_core::engine::{Backing as _, Engine};
use semmetree_core::nodes::Nodes as _;
use semmetree_core::options::ResolvedOptions;
use semmetree_parity_tests::{edge_and_malformed_sources, fixture_sources, parsed, tree_nodes, JAVA_CREATIONS};
use std::collections::BTreeMap;

/// On each of `sources` read by the grammar `name`: each node its records
/// list that the tree read from the same source names otherwise, named or
/// not (`tree_nodes`), how many nodes were compared, and how many of them
/// are named though their kind is no named kind, by that kind.
fn named_against_tree<G: RecordGrammar + Copy, N: HydrateNode + RecordCells, S: AsRef<str>>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[S]) -> (Vec<String>, usize, BTreeMap<&'static str, usize>) {
    let (mut found, mut compared, mut unnamed_kinds) = (Vec::new(), 0, BTreeMap::new());
    for source in sources {
        let source = source.as_ref();
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let Some((read, root)) = engine.parse_records::<N>(source).ok().as_ref().and_then(semmetree_parity_tests::rooted) else { continue };
        let built = engine.built();
        let records = semmetree_parity_tests::records_of(&engine, built, read, root).expect("a tree over the records");
        let tree = parsed(grammar, options(), source);
        let (mut of_records, mut of_tree) = (records.nodes(), tree.nodes());
        for (index, in_tree) in tree_nodes(&tree, &records) {
            let (kid, same) = (of_records.kid(index), of_tree.kid(in_tree));
            compared += 1;
            if kid.named && !G::named_kind(kid.display) {
                *unnamed_kinds.entry(G::kind_name(kid.display)).or_default() += 1;
            }
            if kid.named != same.named {
                found.push(format!("{name}: a {} the records name {} and the tree {}, in {:?}", G::kind_name(kid.display), kid.named, same.named, source.chars().take(60).collect::<String>()));
            }
        }
    }
    (found, compared, unnamed_kinds)
}

/// A record or leaf is named as the tree it was read from names it: the
/// nodes of a hidden kind a slot holds, such as Python's `_simple_statements`, whose slot
/// shows their kind unnamed, among them. On every fixture of the eight
/// grammars, malformed sources included where a grammar has them, and
/// Java's creations.
#[test]
fn a_record_or_leaf_is_named_as_the_tree_names_it() {
    let mut java = fixture_sources("java");
    java.extend(JAVA_CREATIONS.iter().map(|source| (*source).to_owned()));
    let mut found = Vec::new();
    let mut compared = Vec::new();
    for (name, (more, count, unnamed_kinds)) in [
        ("rust", named_against_tree::<_, semmetree_rust::render::AnyNode, _>("rust", semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, &edge_and_malformed_sources("rust"))),
        ("typescript", named_against_tree::<_, semmetree_typescript::render::AnyNode, _>("typescript", semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults, &edge_and_malformed_sources("typescript"))),
        ("python", named_against_tree::<_, semmetree_python::render::AnyNode, _>("python", semmetree_python::PythonGrammar, semmetree_python::render::options::defaults, &edge_and_malformed_sources("python"))),
        ("regex", named_against_tree::<_, semmetree_regex::render::AnyNode, _>("regex", semmetree_regex::RegexGrammar, semmetree_regex::render::options::defaults, &edge_and_malformed_sources("regex"))),
        ("scm", named_against_tree::<_, semmetree_scm::render::AnyNode, _>("scm", semmetree_scm::ScmGrammar, semmetree_scm::render::options::defaults, &edge_and_malformed_sources("scm"))),
        ("go", named_against_tree::<_, semmetree_go::render::AnyNode, _>("go", semmetree_go::GoGrammar, semmetree_go::render::options::defaults, &fixture_sources("go"))),
        ("csharp", named_against_tree::<_, semmetree_csharp::render::AnyNode, _>("csharp", semmetree_csharp::CsharpGrammar, semmetree_csharp::render::options::defaults, &fixture_sources("csharp"))),
        ("java", named_against_tree::<_, semmetree_java::render::AnyNode, _>("java", semmetree_java::JavaGrammar, semmetree_java::render::options::defaults, &java)),
    ] {
        found.extend(more);
        compared.push((name, count, unnamed_kinds));
    }
    println!("nodes compared, and those named though their kind is no named kind, by kind, by grammar: {compared:?}");
    assert!(compared.iter().all(|(_, count, _)| *count > 0), "nodes compared: {compared:?}");
    assert!(found.is_empty(), "{} nodes the records name otherwise than the tree, of {compared:?}:\n  {}", found.len(), found.iter().take(20).cloned().collect::<Vec<_>>().join("\n  "));
}
