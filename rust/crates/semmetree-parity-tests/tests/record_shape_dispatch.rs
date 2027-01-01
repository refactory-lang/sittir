//! A grammar's choice of every node finds a kind's record shape by the
//! kinds its variants claim. For every kind id the parser issues, a kind has
//! a shape exactly where the choice's view claims it and its read admits it
//! as no unit variant (`ReadNode::admits`, `ReadNode::scalar`); `ERROR`,
//! which error recovery reads outside the choice, has one and is claimed.
#![cfg(feature = "arena")]

use semmetree_core::arena::{HasRecord, RecordCells, RecordView};
use semmetree_core::read::ReadNode;
use semmetree_core::types::KindId;

fn disagreeing<N, T>(kinds: usize, name: fn(KindId) -> &'static str) -> Vec<String>
where
    N: RecordCells + HasRecord + ReadNode,
    for<'a> N::Record<'a>: RecordView<'a, T>,
{
    assert!(N::shape(KindId::ERROR).is_some() && <N::Record<'_> as RecordView<'_, T>>::claims(KindId::ERROR), "`ERROR` has a record shape and is claimed");
    let kinds = u16::try_from(kinds).expect("a kind id is 16 bits");
    (0..kinds)
        .map(KindId)
        .filter_map(|kind| {
            let shaped = N::shape(kind).is_some();
            let claimed = <N::Record<'_> as RecordView<'_, T>>::claims(kind);
            let admitted = N::admits(kind, kind);
            let unit = N::scalar(kind, kind);
            (shaped != (claimed && admitted && !unit)).then(|| format!("{} (kind {}): shape {shaped}, claimed {claimed}, admitted {admitted}, unit {unit}", name(kind), kind.0))
        })
        .collect()
}

#[test]
fn a_kind_has_a_record_shape_exactly_where_the_view_claims_it_and_the_read_admits_it_as_no_unit() {
    let disagreeing = [
        ("rust", disagreeing::<semmetree_rust::render::AnyNode, semmetree_rust::render::node::TriviaNode>(semmetree_rust::language().node_kind_count(), semmetree_rust::render::kind_ids::kind_name_from_id)),
        ("typescript", disagreeing::<semmetree_typescript::render::AnyNode, semmetree_typescript::render::node::TriviaNode>(semmetree_typescript::language().node_kind_count(), semmetree_typescript::render::kind_ids::kind_name_from_id)),
        ("python", disagreeing::<semmetree_python::render::AnyNode, semmetree_python::render::node::TriviaNode>(semmetree_python::language().node_kind_count(), semmetree_python::render::kind_ids::kind_name_from_id)),
        ("regex", disagreeing::<semmetree_regex::render::AnyNode, semmetree_regex::render::node::TriviaNode>(semmetree_regex::language().node_kind_count(), semmetree_regex::render::kind_ids::kind_name_from_id)),
        ("scm", disagreeing::<semmetree_scm::render::AnyNode, semmetree_scm::render::node::TriviaNode>(semmetree_scm::language().node_kind_count(), semmetree_scm::render::kind_ids::kind_name_from_id)),
        ("csharp", disagreeing::<semmetree_csharp::render::AnyNode, semmetree_csharp::render::node::TriviaNode>(semmetree_csharp::language().node_kind_count(), semmetree_csharp::render::kind_ids::kind_name_from_id)),
        ("java", disagreeing::<semmetree_java::render::AnyNode, semmetree_java::render::node::TriviaNode>(semmetree_java::language().node_kind_count(), semmetree_java::render::kind_ids::kind_name_from_id)),
        ("go", disagreeing::<semmetree_go::render::AnyNode, semmetree_go::render::node::TriviaNode>(semmetree_go::language().node_kind_count(), semmetree_go::render::kind_ids::kind_name_from_id)),
    ];
    let found: Vec<String> = disagreeing.iter().flat_map(|(grammar, kinds)| kinds.iter().map(move |kind| format!("{grammar}: {kind}"))).collect();
    assert!(found.is_empty(), "kinds whose record shape and dispatch disagree:\n{}", found.join("\n"));
}
