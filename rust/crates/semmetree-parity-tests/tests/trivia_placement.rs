//! A side read alone, in either order, holds on its first read what placing
//! every owner gives it, and so do the edge items; one table holds each
//! side, over each grammar's fixtures.

use semmetree_core::engine::Backing as _;
use semmetree_core::engine::EngineGrammar;
use semmetree_core::trivia_table::{Assigned, Placement, Source, Table, TriviaSide};
use semmetree_core::types::NodeIndex;
use semmetree_parity_tests::{each_grammar, fixture_sources, parsed, probe_input};

const SIDES: [TriviaSide; 3] = [TriviaSide::Leading, TriviaSide::Trailing, TriviaSide::Inner];

/// The entries `table` gives `side` of the node at `index`.
fn entries(table: Option<&Table>, index: NodeIndex, side: TriviaSide) -> Vec<Assigned> {
    table.map_or_else(Vec::new, |table| table.side(index, side).to_vec())
}

/// A side, by its node and which side it is.
type Side = (NodeIndex, TriviaSide);

/// Every side the tables of `placement` hold, and each side more than one
/// of them holds.
fn published(placement: &Placement) -> (Vec<Side>, Vec<Side>) {
    let mut sides: Vec<Side> = placement.tables().flat_map(|table| table.sides().map(|(key, _)| key).collect::<Vec<_>>()).collect();
    sides.sort_unstable();
    let twice = sides.windows(2).filter(|pair| pair[0] == pair[1]).map(|pair| pair[0]).collect();
    sides.dedup();
    (sides, twice)
}

/// The differences among the placements of `source`, each named.
fn differences<G: EngineGrammar>(grammar: G, options: semmetree_core::options::ResolvedOptions, source: &str) -> Vec<String> {
    let parsed = parsed(grammar, options, source);
    let tree = parsed.tree();
    let kinds = grammar.surface_kinds();
    let mut nodes = parsed.nodes();
    let separates = |list: &semmetree_core::nodes::Kid, child: &semmetree_core::nodes::Kid| grammar.separates(list, child);
    let routes = |nodes: &mut dyn semmetree_core::nodes::Nodes<'_>, at: &semmetree_core::nodes::Kid| grammar.slot_routes(nodes, at);
    let count = semmetree_core::read::descendant_count(&tree.root_node());
    let whole = Placement::new(kinds);
    whole.place_all(Source { nodes: &mut nodes, routes: &routes, separates: &separates });
    let (placed, twice) = published(&whole);
    let mut found = Vec::new();
    if !twice.is_empty() {
        found.push(format!("sides two tables hold placing every owner: {twice:?}"));
    }
    for (order, indices) in [("in reverse preorder", (0..count).rev().map(NodeIndex::new).collect::<Vec<_>>()), ("in preorder", (0..count).map(NodeIndex::new).collect())] {
        let alone = Placement::new(kinds);
        for &index in &indices {
            for side in SIDES {
                let got = entries(alone.cover(Source { nodes: &mut nodes, routes: &routes, separates: &separates }, index, side), index, side);
                let want = entries(whole.cover(Source { nodes: &mut nodes, routes: &routes, separates: &separates }, index, side), index, side);
                if got != want {
                    found.push(format!("side {index} {side:?} read alone {order}: {got:?}, placed with every owner: {want:?}"));
                }
                if side != TriviaSide::Inner {
                    let (got, want) = (alone.edge_item(Source { nodes: &mut nodes, routes: &routes, separates: &separates }, index, side), whole.edge_item(Source { nodes: &mut nodes, routes: &routes, separates: &separates }, index, side));
                    if got != want {
                        found.push(format!("edge item {index} {side:?} read alone {order}: {got:?}, placed with every owner: {want:?}"));
                    }
                }
            }
        }
        let (read, twice) = published(&alone);
        if read != placed {
            found.push(format!("the sides read alone {order} are not those placed with every owner"));
        }
        if !twice.is_empty() {
            found.push(format!("sides two tables hold reading alone {order}: {twice:?}"));
        }
    }
    found
}

fn check<G: EngineGrammar>(name: &str, grammar: G, options: fn() -> semmetree_core::options::ResolvedOptions) -> (usize, Vec<String>) {
    let mut sources = fixture_sources(name);
    if name == "rust" {
        sources.extend(["spacing.rs", "engine.rs"].map(probe_input));
    }
    let mut found = Vec::new();
    for source in &sources {
        found.extend(differences(grammar, options(), source).into_iter().take(3).map(|difference| format!("{difference} in {:?}", &source[..source.len().min(80)])));
    }
    (sources.len(), found)
}

#[test]
fn a_side_read_alone_in_either_order_holds_what_placing_every_layout_owner_gives_it() {
    let mut found = Vec::new();
    for (name, (sources, differences)) in each_grammar!(check) {
        eprintln!("{name}: {sources} sources, {} differences", differences.len());
        found.extend(differences.into_iter().map(|difference| format!("{name}: {difference}")));
    }
    assert!(found.is_empty(), "{} differences:\n{}", found.len(), found.iter().take(40).cloned().collect::<Vec<_>>().join("\n"));
}


/// The corpus at `SMTREE_PLACEMENT_FILES`, a file of typescript paths one a
/// line, placed every way.
#[test]
#[ignore = "reads a corpus outside the repository"]
fn a_side_read_alone_holds_what_placing_every_layout_owner_gives_it_over_a_corpus() {
    let list = std::env::var("SMTREE_PLACEMENT_FILES").expect("SMTREE_PLACEMENT_FILES names a file list");
    let paths: Vec<String> = std::fs::read_to_string(list).expect("the list").lines().filter(|line| !line.is_empty()).map(str::to_owned).collect();
    let mut found = Vec::new();
    for path in &paths {
        let source = std::fs::read_to_string(path).expect("a source");
        found.extend(differences(semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults(), &source).into_iter().take(3).map(|difference| format!("{path}: {difference}")));
    }
    eprintln!("{} files, {} differences", paths.len(), found.len());
    assert!(found.is_empty(), "{} differences:\n{}", found.len(), found.iter().take(40).cloned().collect::<Vec<_>>().join("\n"));
}

/// How many times placing every layout owner of `source` routes a node's
/// children.
fn routings<G: EngineGrammar>(grammar: G, options: semmetree_core::options::ResolvedOptions, source: &str) -> usize {
    let parsed = parsed(grammar, options, source);
    let mut nodes = parsed.nodes();
    let calls = std::cell::Cell::new(0);
    let separates = |list: &semmetree_core::nodes::Kid, child: &semmetree_core::nodes::Kid| grammar.separates(list, child);
    let routes = |nodes: &mut dyn semmetree_core::nodes::Nodes<'_>, at: &semmetree_core::nodes::Kid| {
        calls.set(calls.get() + 1);
        grammar.slot_routes(nodes, at)
    };
    Placement::new(grammar.surface_kinds()).place_all(Source { nodes: &mut nodes, routes: &routes, separates: &separates });
    calls.get()
}

#[test]
fn placing_a_list_routes_it_once_however_many_comments_it_holds() {
    let count = |items: usize| {
        let list = (0..items).map(|item| format!("  /* c{item} */ a{item},")).collect::<Vec<_>>().join("\n");
        routings(semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults(), &format!("x = [\n{list}\n];\n"))
    };
    assert_eq!(count(1_000), count(10));
}

/// The edge items of `source` the rule over a list's children gives
/// (`trivia_table::edge_item`), against the ones the placement publishes, for
/// every list a layout owner's walk reaches: none inside an extra or an
/// `ERROR`, which the walk never enters. Answers how many edge items the
/// placement publishes, by grammar, and each disagreement, named.
fn edge_rule<G: EngineGrammar>(grammar: G, options: semmetree_core::options::ResolvedOptions, source: &str) -> (usize, Vec<String>) {
    use semmetree_core::nodes::Nodes;
    let parsed = parsed(grammar, options, source);
    let kinds = grammar.surface_kinds();
    let mut nodes = parsed.nodes();
    let separates = |list: &semmetree_core::nodes::Kid, child: &semmetree_core::nodes::Kid| grammar.separates(list, child);
    let routes = |nodes: &mut dyn semmetree_core::nodes::Nodes<'_>, at: &semmetree_core::nodes::Kid| grammar.slot_routes(nodes, at);
    let count = semmetree_core::read::descendant_count(&parsed.tree().root_node());
    let whole = Placement::new(kinds);
    whole.place_all(Source { nodes: &mut nodes, routes: &routes, separates: &separates });
    let (mut edges, mut found) = (0, Vec::new());
    for index in (0..count).map(NodeIndex::new) {
        let mut reached = true;
        let mut at = nodes.parent(index);
        while let Some(up) = at {
            reached &= !nodes.kid(up).entry();
            at = nodes.parent(up);
        }
        if !reached {
            continue;
        }
        for side in [TriviaSide::Leading, TriviaSide::Trailing] {
            let published = whole.edge_item(Source { nodes: &mut nodes, routes: &routes, separates: &separates }, index, side);
            let list = nodes.kid(index);
            let rule = semmetree_core::trivia_table::edge_item(&mut nodes, &list, kinds, side, &separates).map(|item| item.index);
            edges += usize::from(published.is_some());
            if rule != published {
                found.push(format!("edge item {index} {side:?}: the rule gives {rule:?}, the placement publishes {published:?}"));
            }
        }
    }
    (edges, found)
}

fn check_edges<G: EngineGrammar>(name: &str, grammar: G, options: fn() -> semmetree_core::options::ResolvedOptions) -> (usize, Vec<String>) {
    let mut sources = fixture_sources(name);
    if name == "rust" {
        sources.extend(["spacing.rs", "engine.rs"].map(probe_input));
    }
    let (mut edges, mut found) = (0, Vec::new());
    for source in &sources {
        let (count, differences) = edge_rule(grammar, options(), source);
        edges += count;
        found.extend(differences.into_iter().take(3).map(|difference| format!("{difference} in {:?}", &source[..source.len().min(80)])));
    }
    (edges, found)
}

#[test]
fn the_edge_item_rule_gives_what_the_placement_publishes_for_every_list_a_layout_owner_s_walk_reaches() {
    let mut found = Vec::new();
    let mut edges = Vec::new();
    for (name, (count, differences)) in each_grammar!(check_edges) {
        edges.push((name, count));
        found.extend(differences.into_iter().map(|difference| format!("{name}: {difference}")));
    }
    assert!(found.is_empty(), "{} differences:\n{}", found.len(), found.iter().take(40).cloned().collect::<Vec<_>>().join("\n"));
    assert_eq!(edges, [("python", 6076), ("regex", 0), ("rust", 5633), ("scm", 0), ("typescript", 1821)], "the edge items the placement publishes");
}
