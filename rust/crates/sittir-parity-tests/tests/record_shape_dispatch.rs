//! A grammar's choice of every node finds a kind's record shape by the
//! kinds its variants claim. For every kind id the parser issues, a kind has
//! a shape exactly where the choice's view claims it and its read admits it
//! as no unit variant (`ReadNode::admits`, `ReadNode::scalar`); `ERROR`,
//! which error recovery reads outside the choice, has one and is claimed.
#![cfg(feature = "arena")]

use sittir_core::arena::{HasRecord, RecordCells, RecordView};
use sittir_core::read::ReadNode;
use sittir_core::types::KindId;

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
        ("rust", disagreeing::<sittir_rust::render::AnyNode, sittir_rust::render::node::TriviaNode>(sittir_rust::language().node_kind_count(), sittir_rust::render::kind_ids::kind_name_from_id)),
        ("typescript", disagreeing::<sittir_typescript::render::AnyNode, sittir_typescript::render::node::TriviaNode>(sittir_typescript::language().node_kind_count(), sittir_typescript::render::kind_ids::kind_name_from_id)),
        ("python", disagreeing::<sittir_python::render::AnyNode, sittir_python::render::node::TriviaNode>(sittir_python::language().node_kind_count(), sittir_python::render::kind_ids::kind_name_from_id)),
        ("regex", disagreeing::<sittir_regex::render::AnyNode, sittir_regex::render::node::TriviaNode>(sittir_regex::language().node_kind_count(), sittir_regex::render::kind_ids::kind_name_from_id)),
        ("scm", disagreeing::<sittir_scm::render::AnyNode, sittir_scm::render::node::TriviaNode>(sittir_scm::language().node_kind_count(), sittir_scm::render::kind_ids::kind_name_from_id)),
        ("csharp", disagreeing::<sittir_csharp::render::AnyNode, sittir_csharp::render::node::TriviaNode>(sittir_csharp::language().node_kind_count(), sittir_csharp::render::kind_ids::kind_name_from_id)),
        ("java", disagreeing::<sittir_java::render::AnyNode, sittir_java::render::node::TriviaNode>(sittir_java::language().node_kind_count(), sittir_java::render::kind_ids::kind_name_from_id)),
        ("go", disagreeing::<sittir_go::render::AnyNode, sittir_go::render::node::TriviaNode>(sittir_go::language().node_kind_count(), sittir_go::render::kind_ids::kind_name_from_id)),
    ];
    let found: Vec<String> = disagreeing.iter().flat_map(|(grammar, kinds)| kinds.iter().map(move |kind| format!("{grammar}: {kind}"))).collect();
    assert!(found.is_empty(), "kinds whose record shape and dispatch disagree:\n{}", found.join("\n"));
}
