//! semmetree-core — Rust port of the `@semmetree/core` hot-path engine.
//!
//! Contract surface:
//!
//! - [`types`]    — the kind id, spans and provenance.
//! - [`read`]     — `tree_sitter::Tree` → the grammar's typed nodes.
//! - [`boundary`] — cross-FFI shape helpers: a wire object's properties,
//!   read by static keys; serde attrs live alongside the structs in `types`.
//! - [`view`]     — the render-time views (`View`, `ListView`) the generated
//!   kind templates interpolate.

pub mod boundary;
pub mod break_output;
pub mod byte_facts;
pub mod classify;
pub mod codec;
pub mod delimiters;
pub mod engine;
pub mod engine_hold;
pub mod error_read;
pub mod file_io;
pub mod heap;
pub mod layout;
pub mod layout_kinds;
pub mod line_endings;
pub mod list_slots;
#[cfg(feature = "napi-bindings")]
pub mod napi_engine;
pub mod options;
pub mod output;
#[cfg(feature = "napi-bindings")]
mod output_string;
pub mod points;
pub mod trivia_table;
pub mod pattern;
pub mod prepare;
pub mod query;
pub mod nodes;
pub mod non_empty;
pub use non_empty::NonEmptyVec;
pub mod read;
#[cfg(feature = "arena")]
pub mod arena;
pub mod record;
pub mod render;
pub mod slot;
mod slot_routes;
pub mod spacing;
pub mod stack;
pub mod trivia;
pub mod trivia_store;
pub mod types;
pub mod utf8;
pub mod verbatim;
pub mod view;

// Flat re-export for the runtime kind discriminant — per the KindID
// runtime migration design, callers reach this as `semmetree_core::KindId`
// rather than the longer `semmetree_core::types::KindId`.
pub use types::KindId;
// The derive that expands a node declaration into its typed reader.
pub use semmetree_node_macros::Node;
// The one tree-sitter crate, held by the shared engine library. Every crate
// above the engine, and the code the derive and the generators write, reaches
// tree-sitter here, so no addon links a second copy of the runtime.
pub use semmetree_engine::tree_sitter;

#[cfg(feature = "napi-bindings")]
#[doc(hidden)]
pub use ::napi as __napi;

/// The items of a derived node's wire codec, kept only when this crate
/// is built with napi bindings, so a crate that derives `Node` needs no
/// napi dependency or feature of its own.
#[cfg(feature = "napi-bindings")]
#[doc(hidden)]
#[macro_export]
macro_rules! napi_codec {
    ($($item:item)*) => { $($item)* };
}

/// The items of a derived node's wire codec, dropped: this crate is
/// built without napi bindings.
#[cfg(not(feature = "napi-bindings"))]
#[doc(hidden)]
#[macro_export]
macro_rules! napi_codec {
    ($($item:item)*) => {};
}

/// The items of a derived node's record writer (`arena::WriteCell`), and
/// the associated items of a grammar's impls that read records, kept only
/// when this crate is built with the arena, so a crate that derives `Node`
/// needs no feature of its own.
#[cfg(feature = "arena")]
#[doc(hidden)]
#[macro_export]
macro_rules! records_codec {
    ($($items:tt)*) => { $($items)* };
}

/// The items of a derived node's record writer, and a grammar's associated
/// items that read records, dropped: this crate is built without the arena.
#[cfg(not(feature = "arena"))]
#[doc(hidden)]
#[macro_export]
macro_rules! records_codec {
    ($($items:tt)*) => {};
}

pub use verbatim::{ErrorNode, VerbatimNode};
pub use error_read::ErrorRead;
// Flat re-export for the typed render sink: the sink a render writes into,
// the trait a rendered value implements against it, and the one-writer
// one-render root call.
pub use render::{
    render_to_string, CoordinateError, Render, RenderError, RenderResult, RenderSink, SourceTable,
    WhitespaceTable,
};
// Flat re-export for the node slot carrier — generated node
// structs name it at every slot position.
pub use prepare::{Prepare, RenderContext};
pub use slot::{NodeCoordinate, SlotValue};
// ParsedTree is the owned parse result.
pub use engine::{decode_handle, error_regions, panic_msg, ErrorHolder, ErrorRegion, ErrorRegionKind, ParsedTree};
