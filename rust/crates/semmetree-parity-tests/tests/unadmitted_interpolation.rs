//! A string read from source whose content holds an interpolation its opener's
//! prefix does not admit (tree-sitter's error recovery makes one, `'b {c}")`
//! after `f"a"`) is opaque, as a string under an unknown prefix is: its
//! delimiters are its source's. A read with every node edited renders in
//! object storage with its gaps taken from the options, the in-line gaps
//! beside the `ERROR` recovery leaves inside the string included, and the
//! whole tree renders from its templates, neither refusing the string.

use semmetree_core::engine::Backing as _;
use semmetree_parity_tests::{edited_rendered, parsed};

/// The root of `source` rendered from its templates (`ThroughTemplates`).
fn through_templates(source: &str) -> Result<String, semmetree_core::render::RenderError> {
    let tree = parsed(semmetree_python::PythonGrammar, semmetree_python::render::options::defaults(), source);
    let seating = tree.seating();
    let sources = semmetree_core::render::ThroughTemplates(&seating);
    let root = tree.row_coordinate(semmetree_core::types::NodeIndex::ROOT).expect("a root coordinate");
    let options = semmetree_python::render::options::defaults();
    semmetree_python::render::render_node_parts(semmetree_core::SlotValue::Coord(root), &semmetree_core::prepare::RenderContext::new(&options, &sources)).map(|(_, text)| String::from_utf8(text).expect("a render writes UTF-8"))
}

const SOURCES: [&str; 2] = ["g(f\"a\"'b {c}\")\n", "g(f\"Sorry, I couldn\"'t understand {command!r}\")\n"];

#[test]
fn an_object_storage_read_renders_with_its_gaps_from_the_options() {
    let rendered = ["g(f\"a\" ' b{c} \")\n", "g(f\"Sorry, I couldn\" ' t understand{command!r} \")\n"];
    for (source, rendered) in SOURCES.into_iter().zip(rendered) {
        assert_eq!(edited_rendered!(semmetree_python, semmetree_python::PythonGrammar, source), rendered);
    }
}

#[test]
fn the_whole_tree_renders_from_its_templates() {
    for source in SOURCES {
        let rendered = through_templates(source);
        assert!(rendered.is_ok(), "{source:?}: {rendered:?}");
    }
}

#[test]
fn a_string_whose_prefix_admits_its_interpolation_renders_as_before() {
    assert!(through_templates("g(f\"a {c}\")\n").is_ok());
}
