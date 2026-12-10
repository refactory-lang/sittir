//! A kind's parsed and built record layouts agree word for word in every
//! grammar: its record is as wide parsed as built, each cell is one word at
//! one place in both, and each item of a list is one word.
#![cfg(feature = "arena")]

use sittir_core::arena::{RecordCells, RecordGrammar};
use sittir_core::types::KindId;

/// Each record and cell of the grammar `name` whose parsed and built layouts
/// differ, and how many kinds have a record.
fn disagreements<G: RecordGrammar, N: RecordCells>(name: &str) -> (Vec<String>, usize) {
    let mut found = Vec::new();
    let mut kinds = 0;
    for kind in (0..=u16::MAX).map(KindId) {
        let Some(shape) = N::shape(kind) else { continue };
        kinds += 1;
        let kind_name = G::kind_name(kind);
        if shape.words != shape.built_words {
            found.push(format!("{name} {kind_name}: {} words parsed, {} built", shape.words, shape.built_words));
        }
        for cell in shape.cells {
            if cell.word != cell.built || cell.width != 1 || cell.run.is_some_and(|item| item != 1) {
                found.push(format!("{name} {kind_name}.{}: word {}, {} wide, items {:?} parsed; word {} built", cell.key, cell.word, cell.width, cell.run, cell.built));
            }
        }
    }
    (found, kinds)
}

#[test]
fn every_kind_s_parsed_and_built_record_layouts_agree_word_for_word() {
    let grammars = [
        ("rust", disagreements::<sittir_rust::RustGrammar, sittir_rust::render::AnyNode>("rust")),
        ("typescript", disagreements::<sittir_typescript::TypeScriptGrammar, sittir_typescript::render::AnyNode>("typescript")),
        ("python", disagreements::<sittir_python::PythonGrammar, sittir_python::render::AnyNode>("python")),
        ("regex", disagreements::<sittir_regex::RegexGrammar, sittir_regex::render::AnyNode>("regex")),
        ("scm", disagreements::<sittir_scm::ScmGrammar, sittir_scm::render::AnyNode>("scm")),
        ("go", disagreements::<sittir_go::GoGrammar, sittir_go::render::AnyNode>("go")),
        ("java", disagreements::<sittir_java::JavaGrammar, sittir_java::render::AnyNode>("java")),
        ("csharp", disagreements::<sittir_csharp::CsharpGrammar, sittir_csharp::render::AnyNode>("csharp")),
    ];
    let mut found = Vec::new();
    for (name, (differ, kinds)) in grammars {
        assert!(kinds > 0, "{name}: no kind has a record");
        found.extend(differ);
    }
    assert!(found.is_empty(), "{} layouts differ:\n  {}", found.len(), found.iter().take(20).cloned().collect::<Vec<_>>().join("\n  "));
}
