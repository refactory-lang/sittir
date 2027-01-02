//! Thin N-API binding for the TypeScript grammar.

// Every node slot position wraps its value in `SlotValue`, which adds a
// layer to an already deeply nested generated type graph. Auto-trait
// resolution (`Unpin` on the innermost `Vec`) exceeds the default limit on
// the larger grammars.
#![recursion_limit= "256"]

pub mod render;

use semmetree_core::tree_sitter;
use tree_sitter_language::LanguageFn;

unsafe extern "C" {
    fn tree_sitter_typescript() -> *const ();
}

/// The generated `.smtree` TypeScript parser.
// SAFETY: `tree_sitter_typescript` is the generated parser's entry point, compiled
// and linked by build.rs; it returns the parser's static `TSLanguage`, which is
// the pointer `LanguageFn::from_raw` expects.
pub const LANGUAGE: LanguageFn = unsafe {
    LanguageFn::from_raw(tree_sitter_typescript)
};

#[must_use]
pub fn language() -> tree_sitter::Language {
    LANGUAGE.into()
}

use semmetree_core::engine::EngineGrammar;

use render::{AnyNode, RENDER_MODULE_HASH};

#[cfg(feature = "napi-bindings")]
use render::RenderRoot;

#[cfg(feature = "napi-bindings")]
const NATIVE_RENDER_NODE_ABI: u32 = 29;

#[derive(Clone, Copy, Default)]
pub struct TypeScriptGrammar;

impl EngineGrammar for TypeScriptGrammar {
    fn configure_parser(self, parser: &mut tree_sitter::Parser) -> std::result::Result<(), String> {
        let language = crate::language();
        parser.set_language(&language).map_err(|e| format!("failed to set parser language: {e}"))
    }

    fn render_module_hash(self) -> &'static str {
        RENDER_MODULE_HASH
    }

    fn kind_name(kind: semmetree_core::types::KindId) -> &'static str {
        render::kind_ids::kind_name_from_id(kind)
    }

    fn decided_kind(self) -> fn(semmetree_core::types::KindId, semmetree_core::types::KindId) -> semmetree_core::types::KindId {
        render::kind_ids::decided_kind
    }

    type Trivia = render::node::TriviaNode;

    const WHITESPACE: &'static semmetree_core::render::WhitespaceTable = &render::options::WHITESPACE;
    const LAYOUT_KINDS: &'static [semmetree_core::types::KindId] = render::options::LAYOUT_KINDS;

    fn surface_kinds(self) -> semmetree_core::trivia_table::SurfaceKinds {
        render::kind_ids::SURFACE_KINDS
    }

    fn option_tables(self) -> &'static semmetree_core::options::OptionTables {
        &<render::options::Sites as semmetree_core::options::OptionSites>::TABLES
    }

    fn slot_routes(self, nodes: &mut dyn semmetree_core::nodes::Nodes<'_>, at: &semmetree_core::nodes::Kid) -> Option<semmetree_core::read::Routed> {
        <AnyNode as semmetree_core::read::ReadNode>::routes(nodes, at)
    }

    fn router(self, grammar: semmetree_core::types::KindId, display: semmetree_core::types::KindId) -> Option<semmetree_core::read::Router> {
        <AnyNode as semmetree_core::read::ReadNode>::router(grammar, display)
    }

    fn admits(self, grammar: semmetree_core::types::KindId, display: semmetree_core::types::KindId) -> bool {
        <AnyNode as semmetree_core::read::ReadNode>::admits(grammar, display)
    }

    fn render_read_node(self, at: semmetree_core::slot::NodeIdOrCoordinate<'_>, ctx: &semmetree_core::prepare::RenderContext<'_>, w: &mut dyn semmetree_core::render::RenderSink) -> semmetree_core::render::RenderResult {
        semmetree_core::prepare::render_read_node::<AnyNode>(at, ctx, w)
    }

    fn unit_id(self, nodes: &mut dyn semmetree_core::nodes::Nodes<'_>, at: &semmetree_core::nodes::Kid) -> Option<semmetree_core::types::KindId> {
        <AnyNode as semmetree_core::read::ReadNode>::unit_id(nodes, at)
    }

    fn delimiter(self, nodes: &mut dyn semmetree_core::nodes::Nodes<'_>, at: &semmetree_core::nodes::Kid) -> Option<semmetree_core::types::Delimiter> {
        nodes.stored_delimiter(at).unwrap_or_else(| | <AnyNode as semmetree_core::read::ReadNode>::delimiter(nodes, at))
    }

    semmetree_core::records_codec!{fn shape(kind: semmetree_core::types::KindId) -> Option<semmetree_core::arena::RecordShape> {<AnyNode as semmetree_core::arena::RecordCells>::shape(kind)} fn named_kind(kind: semmetree_core::types::KindId) -> bool {semmetree_core::read::kind_is_named(&crate::language(), kind)} fn render_unit(self, kind: semmetree_core::types::KindId, built: &dyn semmetree_core::arena::ArenaRead, store: &semmetree_core::trivia_store::TriviaStore<Self::Trivia>, ctx: &semmetree_core::prepare::RenderContext<'_>) -> Option<Vec<u8> > {render::node::render_record(semmetree_core::arena::CellAt {cell: semmetree_core::arena::Cell::Unit {kind}, node: None, site: None}, None, built, store, ctx).ok()}}
}

semmetree_core::records_codec!{impl semmetree_core::arena::RecordGrammar for TypeScriptGrammar {fn render_record(self, root: semmetree_core::arena::CellAt, reads: Option<&dyn semmetree_core::arena::ArenaRead>, built: &dyn semmetree_core::arena::ArenaRead, store: &semmetree_core::trivia_store::TriviaStore<Self::Trivia>, ctx: &semmetree_core::prepare::RenderContext<'_>,) -> std::result::Result<Vec<u8>, semmetree_core::render::RenderError> {render::node::render_record(root, reads, built, store, ctx)} fn render_entry(self, root: semmetree_core::arena::CellAt, reads: Option<&dyn semmetree_core::arena::ArenaRead>, built: &dyn semmetree_core::arena::ArenaRead, store: &semmetree_core::trivia_store::TriviaStore<Self::Trivia>, ctx: &semmetree_core::prepare::RenderContext<'_>, w: &mut dyn semmetree_core::render::RenderSink,) -> semmetree_core::render::RenderResult {render::node::render_entry_record(root, reads, built, store, ctx, w)} fn render_source(self, at: semmetree_core::slot::NodeIdOrCoordinate<'_>, ctx: &semmetree_core::prepare::RenderContext<'_>,) -> std::result::Result<Vec<u8>, semmetree_core::render::RenderError> {render::node::render_source_root(at, ctx)} fn slot_key(kind: semmetree_core::types::KindId, word: u32, item: u32) -> Option<(&'static str, u32)> {<AnyNode as semmetree_core::arena::PrepareRecord<Self::Trivia >>::slot_key(kind, word, item)}}}

// The engine class itself (parse, read, render, edits, and the live-tree
// table) is defined once in `semmetree_core::napi_engine`.
#[cfg(feature = "napi-bindings")]
semmetree_core::napi_engine!(TypeScriptGrammar, RenderRoot, AnyNode, render::options::Options, render::render_node_parts, NATIVE_RENDER_NODE_ABI, render::options::defaults);
