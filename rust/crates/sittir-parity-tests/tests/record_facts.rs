//! A record or leaf a slot holds is a named node, whatever its slot shows
//! its kind as, as the tree it was read from names it.
#![cfg(feature = "arena")]

use sittir_core::arena::{HydrateNode, RecordCells, RecordGrammar};
use sittir_core::engine::{Backing as _, Engine};
use sittir_core::nodes::Nodes as _;
use sittir_core::options::ResolvedOptions;
use sittir_parity_tests::{edge_and_malformed_sources, fixture_sources, parsed, tree_nodes, JAVA_CREATIONS};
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
        let Some((read, root)) = engine.parse_records::<N>(source).ok().as_ref().and_then(sittir_parity_tests::rooted) else { continue };
        let built = engine.written().built();
        let records = sittir_parity_tests::records_of(&engine, &built, read, root).expect("a tree over the records");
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
        ("rust", named_against_tree::<_, sittir_rust::render::AnyNode, _>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &edge_and_malformed_sources("rust"))),
        ("typescript", named_against_tree::<_, sittir_typescript::render::AnyNode, _>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &edge_and_malformed_sources("typescript"))),
        ("python", named_against_tree::<_, sittir_python::render::AnyNode, _>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults, &edge_and_malformed_sources("python"))),
        ("regex", named_against_tree::<_, sittir_regex::render::AnyNode, _>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults, &edge_and_malformed_sources("regex"))),
        ("scm", named_against_tree::<_, sittir_scm::render::AnyNode, _>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults, &edge_and_malformed_sources("scm"))),
        ("go", named_against_tree::<_, sittir_go::render::AnyNode, _>("go", sittir_go::GoGrammar, sittir_go::render::options::defaults, &fixture_sources("go"))),
        ("csharp", named_against_tree::<_, sittir_csharp::render::AnyNode, _>("csharp", sittir_csharp::CsharpGrammar, sittir_csharp::render::options::defaults, &fixture_sources("csharp"))),
        ("java", named_against_tree::<_, sittir_java::render::AnyNode, _>("java", sittir_java::JavaGrammar, sittir_java::render::options::defaults, &java)),
    ] {
        found.extend(more);
        compared.push((name, count, unnamed_kinds));
    }
    println!("nodes compared, and those named though their kind is no named kind, by kind, by grammar: {compared:?}");
    assert!(compared.iter().all(|(_, count, _)| *count > 0), "nodes compared: {compared:?}");
    assert!(found.is_empty(), "{} nodes the records name otherwise than the tree, of {compared:?}:\n  {}", found.len(), found.iter().take(20).cloned().collect::<Vec<_>>().join("\n  "));
}
