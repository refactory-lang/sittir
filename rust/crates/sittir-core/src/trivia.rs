//! `NodeTrivia` — the trivia a node carries, and where it renders.
//!
//! A side holds its owner's entries in source order (`trivia_table`): leading
//! entries render before the owner, trailing entries after it, and inner
//! entries at the inner site of an owner with no child. The side's layout
//! entries are its line layout: an entry with no breaking layout entry
//! between it and its owner shares the owner's line.

use crate::heap::HeapBytes;
use crate::layout_kinds::LayoutKinds;
use crate::render::{Render, RenderResult, RenderSink};
use crate::types::KindId;
use crate::slot::SlotValue;

/// One trivia entry: the node, the coordinate of one, or a record of an
/// engine's built arena, which renders from that arena where the side that
/// holds it renders, as a coordinate renders from its tree.
#[derive(Debug, Clone, PartialEq)]
pub enum TriviaEntry<T> {
    Value(SlotValue<T>),
    #[cfg(feature = "arena")]
    Record(RecordEntry<T>),
}

impl<T: HeapBytes> HeapBytes for TriviaEntry<T> {
    fn heap_bytes(&self) -> usize {
        match self {
            Self::Value(value) => value.heap_bytes(),
            #[cfg(feature = "arena")]
            Self::Record(entry) => entry.heap_bytes(),
        }
    }
}

impl<T> TriviaEntry<T> {
    pub fn new(value: SlotValue<T>) -> Self {
        Self::Value(value)
    }

    /// The node or coordinate the entry holds; `None` for a record.
    #[must_use]
    pub fn value(&self) -> Option<&SlotValue<T>> {
        match self {
            Self::Value(value) => Some(value),
            #[cfg(feature = "arena")]
            Self::Record(_) => None,
        }
    }

    #[cfg_attr(not(feature = "arena"), allow(clippy::unnecessary_wraps, reason = "an entry is a built record only in the arena build"))]
    fn value_mut(&mut self) -> Option<&mut SlotValue<T>> {
        match self {
            Self::Value(value) => Some(value),
            #[cfg(feature = "arena")]
            Self::Record(_) => None,
        }
    }
}

/// A record of an engine's built arena, by its kind and its address, that a
/// side write was given as an entry.
#[cfg(feature = "arena")]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct RecordRef {
    pub kind: KindId,
    pub at: crate::arena::Address,
}

#[cfg(feature = "arena")]
impl HeapBytes for RecordRef {
    fn heap_bytes(&self) -> usize {
        let Self { kind: _, at: _ } = self;
        0
    }
}

/// A built record a side holds. Read from a store, it holds that store,
/// which holds the record's own sides and reaches the arena that wrote it.
#[cfg(feature = "arena")]
#[derive(Debug, Clone, PartialEq)]
pub struct RecordEntry<T> {
    pub record: RecordRef,
    pub store: Option<crate::trivia_store::TriviaStore<T>>,
    /// Set on a record a read left whose node renders as its source bytes.
    pub as_source: Option<SourceEntry>,
}

/// What a record a read left renders as its source with: its bytes, the
/// read's own side record, which names the source they index, and the seams
/// prepare gave it.
#[cfg(feature = "arena")]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SourceEntry {
    pub span: crate::types::Span,
    pub read: crate::arena::Address,
    pub edges: Option<crate::slot::CoordinateEdges>,
}

/// The store a record entry holds is a handle on its engine's store, whose
/// rows are counted where they are written.
#[cfg(feature = "arena")]
impl<T> HeapBytes for RecordEntry<T> {
    fn heap_bytes(&self) -> usize {
        let Self { record, store: _, as_source: _ } = self;
        record.heap_bytes()
    }
}

impl<T: Render + 'static> Render for TriviaEntry<T> {
    fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
        match self {
            Self::Value(value) => value.render(w),
            #[cfg(feature = "arena")]
            Self::Record(RecordEntry { record, as_source: Some(source), .. }) => {
                crate::slot::write_coordinate(crate::slot::NodeIdOrCoordinate::NodeId { id: crate::types::NodeId::record(record.at.0), edges: source.edges, changed: crate::slot::ChangedEdges::default(), facet: None }, false, w)
            }
            #[cfg(feature = "arena")]
            Self::Record(entry) => {
                let store = entry.store.as_ref().ok_or(crate::render::RenderError::Record(crate::arena::ARENA_RELEASED))?;
                w.render_record_entry(entry.record, store)
            }
        }
    }
}

/// A trivia value that is whitespace answers its gap kind: it is merged into
/// the gap it sits in (`RenderSink::trivia_seam`), replacing that gap's
/// default, instead of being written as a line of its own.
/// A depth member (`indent`, `dedent`) answers the change it makes to the
/// excess indentation (`RenderSink::layout_depth`) instead, and
/// `depth_member` is the member that makes the change `delta`'s sign names.
/// A trivia value holds no sides of its own: an extra gets no extras.
pub trait TriviaSeam: 'static {
    fn seam_gap(&self) -> Option<LayoutKinds> {
        None
    }

    fn depth(&self) -> i32 {
        0
    }

    #[must_use]
    fn depth_member(_delta: i32) -> Option<Self>
    where
        Self: Sized,
    {
        None
    }
}

impl<T: TriviaSeam> TriviaEntry<T> {
    fn seam_gap(&self) -> Option<LayoutKinds> {
        match self.value() {
            Some(SlotValue::Node(value)) => value.seam_gap(),
            Some(SlotValue::Coord(_)) | None => None,
        }
    }

    /// The change a depth member makes to the excess indentation; 0 for any
    /// other entry.
    pub fn depth(&self) -> i32 {
        match self.value() {
            Some(SlotValue::Node(value)) => value.depth(),
            Some(SlotValue::Coord(_)) | None => 0,
        }
    }

    /// Whether the entry is layout: a whitespace member, merged into its
    /// gap, or a depth member.
    pub fn is_layout(&self) -> bool {
        self.seam_gap().is_some() || self.depth() != 0
    }

    /// Whether the entry is layout that breaks the line.
    fn breaks(&self) -> bool {
        self.seam_gap().is_some_and(LayoutKinds::breaks)
    }
}

/// `entries` without the layout runs at the edge toward a neighbour that
/// changed: on the leading side the runs before the first entry that is not
/// layout, on the trailing side those after the last. Those runs spelled the
/// gap to the old neighbour; the new seam takes its default. An inner side
/// has no such edge.
pub fn without_edge_runs<E>(entries: &mut Vec<E>, side: crate::trivia_table::TriviaSide, is_layout: impl Fn(&E) -> bool) {
    use crate::trivia_table::TriviaSide;
    match side {
        TriviaSide::Leading => {
            let first = entries.iter().position(|entry| !is_layout(entry)).unwrap_or(entries.len());
            entries.drain(..first);
        }
        TriviaSide::Trailing => {
            let last = entries.iter().rposition(|entry| !is_layout(entry)).map_or(0, |at| at + 1);
            entries.truncate(last);
        }
        TriviaSide::Inner => {}
    }
}

/// `entries` of a side whose neighbour changed: without its edge runs
/// (`without_edge_runs`), and closed by `member`'s depth members that undo
/// what the runs it keeps still change the excess. Those changes counted
/// against the node's excess in the source, not where the side now renders:
/// the side's lines keep their level against its new neighbour, and what
/// follows the side (the node after a leading side, the next sibling after a
/// trailing one) starts at the level the side started on.
pub fn on_changed_edge<E>(
    entries: &mut Vec<E>,
    side: crate::trivia_table::TriviaSide,
    is_layout: impl Fn(&E) -> bool,
    depth: impl Fn(&E) -> i32,
    member: impl Fn(i32) -> Option<E>,
) {
    use crate::trivia_table::TriviaSide;
    without_edge_runs(entries, side, is_layout);
    let net: i32 = entries.iter().map(&depth).sum();
    if side != TriviaSide::Inner {
        entries.extend((0..net.unsigned_abs()).filter_map(|_| member(-net.signum())));
    }
}

impl<T: crate::prepare::Prepare> crate::prepare::Prepare for NodeTrivia<T> {
    /// Every entry is prepared like a slot value: a coordinate entry takes its
    /// kind's edges, as a coordinate in a slot does.
    fn prepare(&mut self, ctx: &crate::prepare::RenderContext<'_>) -> Result<(), crate::render::RenderError> {
        let sides = self.leading.iter_mut().chain(self.trailing.iter_mut());
        for entry in sides.chain(self.inner.iter_mut()).flatten() {
            #[cfg(feature = "arena")]
            if let TriviaEntry::Record(RecordEntry { record, as_source: Some(source), .. }) = entry {
                let at = crate::slot::NodeIdOrCoordinate::of(crate::types::NodeId::record(record.at.0));
                at.resolve(ctx.sources)?;
                source.edges = crate::prepare::coordinate_edges(at, source.edges, ctx);
                continue;
            }
            if let Some(value) = entry.value_mut() {
                value.prepare(ctx)?;
            }
        }
        Ok(())
    }
}

/// Trivia read from source and detached from its tree: the text the reader
/// captured, with the kind the reader stamped on it. It writes that kind's
/// edges around the text, as a rendered node of the kind does.
#[derive(Debug, Clone, PartialEq)]
pub struct TriviaText {
    pub kind: KindId,
    pub text: String,
    /// In a snapshot, where the entry lies: its span measured from the start
    /// of its owner's holder.
    pub span: Option<crate::points::PointSpan>,
    /// The in-line whitespace a caller writes right before and right after
    /// an entry the source fixes in place (an `ERROR` region, a line
    /// continuation), empty where it touches the tokens beside it, and
    /// `None` where none is written. The entry writes it verbatim around
    /// itself, in place of any seam. A read writes none.
    pub before: Option<String>,
    pub after: Option<String>,
    /// Those of the text's bytes, for an `ERROR` a read seats, or an edit
    /// carries on: which of its line breaks are a token's. An entry without
    /// them keeps each as it is spelled.
    pub facts: Option<Box<crate::byte_facts::ByteFacts>>,
}

impl HeapBytes for TriviaText {
    fn heap_bytes(&self) -> usize {
        let Self { kind: _, text, span, before, after, facts } = self;
        text.heap_bytes() + span.heap_bytes() + before.heap_bytes() + after.heap_bytes() + facts.heap_bytes()
    }
}

impl TriviaText {
    /// The entry of `kind` with `text` and nothing else: no place in a
    /// snapshot and no adjacency.
    #[must_use]
    pub fn of(kind: KindId, text: &str) -> Self {
        Self { kind, text: text.to_owned(), span: None, before: None, after: None, facts: None }
    }

    /// The entry of `kind` with the text `text` holds, each bad sequence
    /// replaced (`utf8::string`), and nothing else.
    #[must_use]
    pub fn of_bytes(kind: KindId, text: &[u8]) -> Self {
        Self { kind, text: crate::utf8::string(text), span: None, before: None, after: None, facts: None }
    }

    /// Whether the entry writes itself verbatim with the whitespace a caller
    /// gave it, in place of any seam.
    #[must_use]
    pub fn verbatim(&self) -> bool {
        self.before.is_some() || self.after.is_some()
    }

    /// The entry of `kind` spanning `span` of `source`, with no adjacency,
    /// `at` where a snapshot places it.
    #[must_use]
    pub fn of_snapshot(kind: KindId, source: crate::utf8::Text<'_>, span: crate::types::Span, at: crate::points::PointSpan) -> Self {
        Self { span: Some(at), ..Self::of(kind, &source.slice(span.range()).owned()) }
    }

    /// The `ERROR` spanning `span` of `source`, whose bytes' facts are
    /// `facts`, as a live read seats it.
    #[must_use]
    pub fn of_error(source: crate::utf8::Text<'_>, span: crate::types::Span, facts: &crate::byte_facts::ByteFacts) -> Self {
        Self { facts: Some(Box::new(facts.of_part(span))), ..Self::of(KindId::ERROR, &source.slice(span.range()).owned()) }
    }
}

impl TriviaText {
    /// Write an entry of `kind` with `text` and no adjacency, as a built
    /// entry renders: an `ERROR` as its text between the seams the options
    /// write beside it, its last token joining what follows; any other
    /// between its kind's edges, holding the line end its kind leaves. Such
    /// an entry's text ends its line, so the line breaks that end it are
    /// layout (`RenderSink::layout_text_bytes`); an `ERROR`'s are layout
    /// between the tokens it holds, by the `facts` of its bytes
    /// (`RenderSink::error_text_bytes`), which also say whether what follows
    /// it starts a new line (`ByteFacts::owes_break`), and without those its
    /// own.
    /// A `\r` that ends the text of either belongs to the break after it
    /// (`line_endings::without_swallowed_cr`).
    pub(crate) fn write(kind: KindId, text: &[u8], facts: Option<&crate::byte_facts::ByteFacts>, w: &mut dyn RenderSink) -> RenderResult {
        let text = crate::line_endings::without_swallowed_cr(text);
        if kind == KindId::ERROR {
            if !text.is_empty() {
                w.join_arm(crate::render::JoinArm::NEXT);
            }
            let Some(facts) = facts else { return w.text(text) };
            w.error_text_bytes(text, facts)?;
            if facts.owes_break(crate::types::Span::whole(text)) {
                w.hold_line_end(crate::render::LineHold::Terminated);
            }
            return Ok(());
        }
        crate::layout::write_kept_text(kind, crate::options::Edges::NONE, text, w)?;
        w.end_line_after(kind);
        Ok(())
    }
}

impl Render for TriviaText {
    fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
        if self.verbatim() {
            let text = crate::line_endings::without_swallowed_cr(self.text.as_bytes());
            return w.with_swallow_cr(self.kind != KindId::ERROR, |w| w.verbatim(self.before.as_deref().map(str::as_bytes), text, self.after.as_deref().map(str::as_bytes)));
        }
        Self::write(self.kind, self.text.as_bytes(), self.facts.as_deref(), w)
    }
}

impl crate::prepare::Prepare for TriviaText {
    fn prepare(&mut self, _ctx: &crate::prepare::RenderContext<'_>) -> Result<(), crate::render::RenderError> {
        Ok(())
    }
}

/// The trivia one node owns. Mirrors `NodeTrivia` in `@sittir/types`.
#[derive(Debug, Clone, PartialEq)]
pub struct NodeTrivia<T> {
    pub leading: Option<Vec<TriviaEntry<T>>>,
    pub trailing: Option<Vec<TriviaEntry<T>>>,
    pub inner: Option<Vec<TriviaEntry<T>>>,
}

impl<T: HeapBytes> HeapBytes for NodeTrivia<T> {
    fn heap_bytes(&self) -> usize {
        let Self { leading, trailing, inner } = self;
        leading.heap_bytes() + trailing.heap_bytes() + inner.heap_bytes()
    }
}

impl<T> Default for NodeTrivia<T> {
    fn default() -> Self {
        Self {
            leading: None,
            trailing: None,
            inner: None,
        }
    }
}

/// The trivia type of the grammar a node belongs to: what a coordinate
/// of it carries as outside trivia, and whose frames its wire codec runs
/// in. Codegen states it once per grammar (`grammar_nodes!`).
pub trait HasTrivia {
    type Trivia: TriviaItem + HasTrivia<Trivia = Self::Trivia>;
}

impl<T: HasTrivia> HasTrivia for Box<T> {
    type Trivia = T::Trivia;
}

/// A grammar's trivia type built from what a read finds: an extra's text and
/// kind (the variant that takes a `TriviaText`), or a layout member by its
/// kind and the text it spans (its variant). Codegen implements it once per
/// grammar.
pub trait FromTriviaText: Sized {
    fn from_text(text: TriviaText) -> Self;
    /// The layout member `text` reads as, by its kind, or `None` when its
    /// kind is none of the grammar's layout members. A whitespace member is
    /// a unit, whatever its text; a member that carries text (a line
    /// continuation) keeps it, with its adjacency.
    fn from_layout(text: TriviaText) -> Option<Self>;
}

/// A node family that keeps no trivia drops what a read finds.
impl FromTriviaText for () {
    fn from_text(_: TriviaText) -> Self {}

    fn from_layout(_: TriviaText) -> Option<Self> {
        Some(())
    }
}

/// Text holds no whitespace member.
impl FromTriviaText for TriviaText {
    fn from_text(text: TriviaText) -> Self {
        text
    }

    fn from_layout(_: TriviaText) -> Option<Self> {
        None
    }
}

impl<T: FromTriviaText> FromTriviaText for Box<T> {
    fn from_text(text: TriviaText) -> Self {
        Box::new(T::from_text(text))
    }

    fn from_layout(text: TriviaText) -> Option<Self> {
        T::from_layout(text).map(Box::new)
    }
}

/// What a grammar's trivia type provides to frame a coordinate: its render,
/// its prepare walk, its heap count and, with the bindings, its wire decode.
#[cfg(not(feature = "napi-bindings"))]
pub trait TriviaItem: Render + TriviaSeam + crate::prepare::Prepare + HeapBytes + Clone + PartialEq + std::fmt::Debug + 'static + crate::codec::Nodes {}

#[cfg(not(feature = "napi-bindings"))]
impl<T: Render + TriviaSeam + crate::prepare::Prepare + HeapBytes + Clone + PartialEq + std::fmt::Debug + 'static + crate::codec::Nodes> TriviaItem for T {}

#[cfg(feature = "napi-bindings")]
pub trait TriviaItem:
    Render + TriviaSeam + crate::prepare::Prepare + HeapBytes + Clone + PartialEq + std::fmt::Debug + 'static + ::napi::bindgen_prelude::FromNapiValue + crate::codec::Frames
{
}

#[cfg(feature = "napi-bindings")]
impl<T: Render + TriviaSeam + crate::prepare::Prepare + HeapBytes + Clone + PartialEq + std::fmt::Debug + 'static + ::napi::bindgen_prelude::FromNapiValue + crate::codec::Frames>
    TriviaItem for T
{
}

/// A test's trivia type, which never crosses the boundary: decoding one from
/// JavaScript or encoding one to it refuses, and it holds no node. Its napi
/// items expand to nothing when this crate is built without napi bindings,
/// like a derived node's codec (`napi_codec!`).
#[doc(hidden)]
#[macro_export]
macro_rules! refuse_napi_codec {
    ($trivia:ty) => {
        impl $crate::codec::Parts<$trivia> for $trivia {
            fn parts(self, _: &mut ::std::vec::Vec<<$trivia as $crate::codec::Nodes>::Whole>) {}
        }
        impl $crate::codec::Dismantle<$trivia> for $trivia {
            fn dismantle(self, _: &mut ::std::vec::Vec<<$trivia as $crate::codec::Nodes>::Whole>) {}
        }
        $crate::napi_codec! {
            impl $crate::__napi::bindgen_prelude::FromNapiValue for $trivia {
                unsafe fn from_napi_value(_: $crate::__napi::sys::napi_env, _: $crate::__napi::sys::napi_value) -> $crate::__napi::Result<Self> {
                    Err($crate::__napi::Error::from_reason(concat!(stringify!($trivia), " does not cross the boundary")))
                }
            }
            impl $crate::__napi::bindgen_prelude::ToNapiValue for $trivia {
                unsafe fn to_napi_value(_: $crate::__napi::sys::napi_env, _: Self) -> $crate::__napi::Result<$crate::__napi::sys::napi_value> {
                    Err($crate::__napi::Error::from_reason(concat!(stringify!($trivia), " does not cross the boundary")))
                }
            }
            $crate::nodeless_steps!($trivia; $trivia);
            impl $crate::codec::Codec<$trivia> for $trivia {
                type DecodeWait = !;
                type EncodeWait = !;
                unsafe fn decode(env: $crate::__napi::sys::napi_env, value: $crate::__napi::sys::napi_value, _: &mut ::core::option::Option<<$trivia as $crate::codec::Frames>::DecodeFrame>) -> $crate::__napi::Result<$crate::codec::Begun<Self, Self::DecodeWait>> {
                    // SAFETY: this fn requires `value` to be live in `env`.
                    unsafe { <Self as $crate::__napi::bindgen_prelude::FromNapiValue>::from_napi_value(env, value) }.map($crate::codec::Begun::Whole)
                }
                unsafe fn decoded(_: $crate::__napi::sys::napi_env, wait: Self::DecodeWait, _: <$trivia as $crate::codec::Nodes>::Whole, _: &mut ::core::option::Option<<$trivia as $crate::codec::Frames>::DecodeFrame>) -> $crate::__napi::Result<$crate::codec::Begun<Self, Self::DecodeWait>> {
                    match wait {}
                }
                unsafe fn encode(self, env: $crate::__napi::sys::napi_env, _: &mut ::core::option::Option<<$trivia as $crate::codec::Frames>::EncodeFrame>) -> $crate::__napi::Result<$crate::codec::Begun<$crate::__napi::sys::napi_value, Self::EncodeWait>> {
                    // SAFETY: this fn requires a live `env`.
                    unsafe { <Self as $crate::__napi::bindgen_prelude::ToNapiValue>::to_napi_value(env, self) }.map($crate::codec::Begun::Whole)
                }
                unsafe fn encoded(_: $crate::__napi::sys::napi_env, wait: Self::EncodeWait, _: $crate::__napi::sys::napi_value, _: &mut ::core::option::Option<<$trivia as $crate::codec::Frames>::EncodeFrame>) -> $crate::__napi::Result<$crate::codec::Begun<$crate::__napi::sys::napi_value, Self::EncodeWait>> {
                    match wait {}
                }
                unsafe fn encode_whole(self, env: $crate::__napi::sys::napi_env) -> $crate::__napi::Result<$crate::__napi::sys::napi_value> {
                    // SAFETY: this fn requires a live `env`.
                    unsafe { <Self as $crate::__napi::bindgen_prelude::ToNapiValue>::to_napi_value(env, self) }
                }
            }
        }
    };
}

/// Trivia that frames what a node renders: its leading entries before, its
/// trailing entries after, and its inner entries where its inner site is.
pub trait Framing {
    fn frame_leading(&self, w: &mut dyn RenderSink) -> RenderResult;
    fn frame_trailing(&self, w: &mut dyn RenderSink) -> RenderResult;
    fn frame_inner(&self, w: &mut dyn RenderSink) -> RenderResult;
}

impl<T: Render + TriviaSeam> Framing for NodeTrivia<T> {
    fn frame_leading(&self, w: &mut dyn RenderSink) -> RenderResult {
        self.render_leading(w)
    }

    fn frame_trailing(&self, w: &mut dyn RenderSink) -> RenderResult {
        self.render_trailing(w)
    }

    fn frame_inner(&self, w: &mut dyn RenderSink) -> RenderResult {
        self.render_inner(w)
    }
}

/// The outside trivia a folded coordinate renders between, with its
/// grammar's trivia type erased, so a coordinate carries it whatever its
/// slot's node type.
pub trait FramedTrivia: Framing + std::fmt::Debug {
    fn prepare(&mut self, ctx: &crate::prepare::RenderContext<'_>) -> Result<(), crate::render::RenderError>;
    fn boxed_clone(&self) -> Box<dyn FramedTrivia>;
    fn as_any(&self) -> &dyn std::any::Any;
    fn into_any(self: Box<Self>) -> Box<dyn std::any::Any>;
    fn same_as(&self, other: &dyn FramedTrivia) -> bool;
}

/// The sides a coordinate's bytes render between: its node's own, when it
/// holds any, and then those of each item inside its bytes that holds trivia
/// at its edges for it, outermost first.
#[derive(Debug, Default)]
pub struct Frames {
    pub own: Option<Box<dyn FramedTrivia>>,
    pub items: Vec<Box<dyn FramedTrivia>>,
}

impl Frames {
    /// Every frame, outermost first.
    #[must_use]
    pub fn into_vec(self) -> Vec<Box<dyn FramedTrivia>> {
        self.own.into_iter().chain(self.items).collect()
    }

    pub fn iter_mut(&mut self) -> impl Iterator<Item = &mut Box<dyn FramedTrivia>> {
        self.own.iter_mut().chain(self.items.iter_mut())
    }
}

/// A parsed node, as what fills the hole of its inner side: the node,
/// written through its template (`RenderSink::render_through_template`).
#[derive(Debug, Clone)]
pub struct ThroughTemplate {
    pub at: crate::slot::NodeIdOrOwnedCoordinate,
}

impl Framing for ThroughTemplate {
    fn frame_leading(&self, _: &mut dyn RenderSink) -> RenderResult {
        Ok(())
    }

    fn frame_trailing(&self, _: &mut dyn RenderSink) -> RenderResult {
        Ok(())
    }

    fn frame_inner(&self, w: &mut dyn RenderSink) -> RenderResult {
        w.render_through_template(self.at.at())
    }
}

impl FramedTrivia for ThroughTemplate {
    fn prepare(&mut self, _: &crate::prepare::RenderContext<'_>) -> Result<(), crate::render::RenderError> {
        Ok(())
    }

    fn boxed_clone(&self) -> Box<dyn FramedTrivia> {
        Box::new(self.clone())
    }

    fn as_any(&self) -> &dyn std::any::Any {
        self
    }

    fn into_any(self: Box<Self>) -> Box<dyn std::any::Any> {
        self
    }

    fn same_as(&self, other: &dyn FramedTrivia) -> bool {
        other.as_any().downcast_ref::<Self>().is_some_and(|other| other.at == self.at)
    }
}

/// A range of a parsed node's source that a side of the read's list of
/// replaced ranges replaces, and what fills it through the writer: a
/// leading or trailing side's written entries, with that side's seams; for
/// an inner side, the node that holds it, whose bytes are the range,
/// through its template, whose seams an inner side's are.
///
/// `line` is where the node whose side it is starts, whose line a line the
/// writer breaks inside the hole indents to; `after_node` whether the text
/// before the hole is that node's, so the line end it holds is kept
/// (`RenderSink::end_lines_after`): a trailing side's, save a unit's, whose
/// hole follows the unit's own text. `node` names that node, and `from` the
/// first node of its line within the sliced node when that is another node:
/// a line the writer breaks inside the hole indents one unit more for each
/// level the templates from `from` down to `node` open.
#[derive(Debug)]
pub struct Hole {
    pub range: std::ops::Range<u32>,
    pub side: crate::trivia_table::TriviaSide,
    pub fill: Box<dyn FramedTrivia>,
    pub line: u32,
    pub after_node: bool,
    pub node: crate::slot::NodeIdOrOwnedCoordinate,
    pub from: Option<crate::slot::NodeIdOrOwnedCoordinate>,
}

impl Hole {
    /// Writes what fills the range, as its side's owner frames it
    /// (`Framing`).
    pub fn fill(&self, w: &mut dyn RenderSink) -> RenderResult {
        match self.side {
            crate::trivia_table::TriviaSide::Leading => self.fill.frame_leading(w),
            crate::trivia_table::TriviaSide::Trailing => self.fill.frame_trailing(w),
            crate::trivia_table::TriviaSide::Inner => self.fill.frame_inner(w),
        }
    }
}

impl<T: TriviaItem> FramedTrivia for NodeTrivia<T> {
    fn prepare(&mut self, ctx: &crate::prepare::RenderContext<'_>) -> Result<(), crate::render::RenderError> {
        crate::prepare::Prepare::prepare(self, ctx)
    }

    fn boxed_clone(&self) -> Box<dyn FramedTrivia> {
        Box::new(self.clone())
    }

    fn as_any(&self) -> &dyn std::any::Any {
        self
    }

    fn into_any(self: Box<Self>) -> Box<dyn std::any::Any> {
        self
    }

    fn same_as(&self, other: &dyn FramedTrivia) -> bool {
        other.as_any().downcast_ref::<Self>() == Some(self)
    }
}

impl Clone for Box<dyn FramedTrivia> {
    fn clone(&self) -> Self {
        self.boxed_clone()
    }
}

/// A join written between trivia entries, or between an entry and its owner
/// (`RenderSink::trivia_join`). It is a fact of the source layout, so it
/// holds its gap at trivia strength, but it never takes away a line break the
/// entry before it left pending: a line-terminated entry's after edge breaks
/// the line, and whatever follows a line comment on its row would be
/// swallowed by it. Where the output already stands at a line start (an
/// entry whose span includes its terminator), the join is already made.
fn join(gap: LayoutKinds, w: &mut dyn RenderSink) {
    if w.ends_line() {
        return;
    }
    if keeps_break(gap, true, w) {
        w.trivia_seam(LayoutKinds::NEWLINE);
    } else {
        w.trivia_join(gap);
    }
}

/// A whitespace entry's text, which replaces the seam at its gap. Right
/// after an entry (`after_entry`) it is kept to at least the line break that
/// entry left pending; anywhere else it replaces the gap's seam, save that a
/// blank-line entry leaves a wider seam standing, so the gap takes the larger
/// of the two (`SpacingWriter::trivia_seam`).
fn whitespace(gap: LayoutKinds, after_entry: bool, w: &mut dyn RenderSink) {
    if keeps_break(gap, after_entry, w) {
        w.trivia_seam(LayoutKinds::NEWLINE);
    } else {
        w.trivia_seam(gap);
    }
}

/// Whether a gap right after an entry (`after_entry`) keeps the line break
/// that entry left pending, where `gap` breaks no line.
fn keeps_break(gap: LayoutKinds, after_entry: bool, w: &dyn RenderSink) -> bool {
    after_entry && w.pending_break() && !gap.breaks()
}

/// Render `entries` joined by `between`, a whitespace entry taking the
/// place of the join at its gap. Each entry's own edges write what follows
/// it; only the joins are written here.
fn render_joined<T: Render + TriviaSeam>(entries: &[TriviaEntry<T>], between: LayoutKinds, w: &mut dyn RenderSink) -> RenderResult {
    let mut after_entry = false;
    for entry in entries {
        if entry.depth() != 0 {
            w.layout_depth(entry.depth());
            continue;
        }
        if let Some(gap) = entry.seam_gap() {
            whitespace(gap, after_entry, w);
            after_entry = false;
            continue;
        }
        if after_entry {
            join(between, w);
        }
        entry.render(w)?;
        after_entry = true;
    }
    Ok(())
}

/// Hold a run of same-line trailing entries in the sink, joined as
/// `render_joined` joins them.
fn defer_run<T: Render + TriviaSeam>(run: &[TriviaEntry<T>], w: &mut dyn RenderSink) -> RenderResult {
    w.defer_trailing(&mut |w| render_joined(run, LayoutKinds::SPACE, w))
}

impl<T: Render + TriviaSeam> NodeTrivia<T> {
    /// Leading entries, before the owner renders. Each layout entry takes the
    /// place of the join at its gap; where none stands, an entry joins the
    /// next entry, or the owner, on its line.
    pub fn render_leading(&self, w: &mut dyn RenderSink) -> RenderResult {
        let leading = self.leading.as_deref().unwrap_or(&[]);
        render_joined(leading, LayoutKinds::SPACE, w)?;
        if leading.last().is_some_and(|entry| !entry.is_layout()) {
            join(LayoutKinds::SPACE, w);
        }
        Ok(())
    }

    /// Trailing entries, after the owner renders, in source order. The run
    /// before the first breaking layout entry shares the owner's line and is
    /// seated right after the owner; when it is layout alone it writes no
    /// text to seat, and merges into the gap after the owner. The rest render after it, each layout
    /// entry taking the place of the join at its gap and an entry with none
    /// joining the one before it on its line; the seam the owner left (its
    /// after edge) is written after them.
    pub fn render_trailing(&self, w: &mut dyn RenderSink) -> RenderResult {
        let trailing = self.trailing.as_deref().unwrap_or(&[]);
        let own = trailing.iter().position(TriviaEntry::breaks).unwrap_or(trailing.len());
        let (same_line, own_line) = trailing.split_at(own);
        if same_line.iter().all(TriviaEntry::is_layout) {
            render_joined(same_line, LayoutKinds::SPACE, w)?;
        } else {
            defer_run(same_line, w)?;
            w.seat_trailing()?;
        }
        if !own_line.is_empty() {
            w.seat_trailing()?;
            let owner_seam = w.take_seam();
            render_joined(own_line, LayoutKinds::SPACE, w)?;
            if let Some(seam) = owner_seam {
                w.restore_seam(seam);
            }
        }
        Ok(())
    }

    /// The inner entries, where the owner renders its inner site: one per
    /// line when the site starts a line (the start of a block body, which the
    /// body's own indent and dedent frame, or output standing at a line
    /// start, as at the grammar root), and joined by spaces anywhere else.
    pub fn render_inner(&self, w: &mut dyn RenderSink) -> RenderResult {
        let Some(entries) = self.inner.as_ref() else {
            return Ok(());
        };
        let between = if w.at_body_start() || w.ends_line() { LayoutKinds::NEWLINE } else { LayoutKinds::SPACE };
        render_joined(entries, between, w)
    }
}

impl<T: TriviaSeam> NodeTrivia<T> {
    /// The node's sides once its neighbour changed on `changed`'s edges:
    /// each such side without its edge runs (`on_changed_edge`), and none
    /// where nothing is left.
    pub fn trim_changed(&mut self, changed: crate::slot::ChangedEdges) {
        use crate::trivia_table::TriviaSide;
        for (side, entries) in [(TriviaSide::Leading, &mut self.leading), (TriviaSide::Trailing, &mut self.trailing)] {
            if let Some(list) = entries.as_mut().filter(|_| changed.on(side)) {
                on_changed_edge(list, side, TriviaEntry::is_layout, TriviaEntry::depth, |delta| T::depth_member(delta).map(|member| TriviaEntry::new(SlotValue::Node(member))));
                if list.is_empty() {
                    *entries = None;
                }
            }
        }
    }
}

/// Whether a node's trivia holds inner entries.
#[must_use]
pub fn has_inner<T: Render + TriviaSeam>(trivia: Option<&NodeTrivia<T>>) -> bool {
    trivia.is_some_and(|trivia| trivia.inner.as_ref().is_some_and(|entries| !entries.is_empty()))
}

/// The inner entries of a node's trivia, if it has any.
pub fn render_inner<T: Render + TriviaSeam>(trivia: Option<&NodeTrivia<T>>, w: &mut dyn RenderSink) -> RenderResult {
    match trivia {
        Some(trivia) => trivia.render_inner(w),
        None => Ok(()),
    }
}

#[cfg(feature = "napi-bindings")]
impl<T: crate::codec::WireNode> ::napi::bindgen_prelude::FromNapiValue
    for TriviaEntry<T>
{
    /// A built record is `{ $type, $record }`, its kind and its address.
    /// Any other entry is a slot value: a node, a coordinate, bare text, a
    /// whitespace member's kind id, or text with its stamped kind (`{ $type,
    /// $text }`, which the entry type decodes).
    unsafe fn from_napi_value(
        env: ::napi::sys::napi_env,
        napi_val: ::napi::sys::napi_value,
    ) -> ::napi::Result<Self> {
        #[cfg(feature = "arena")]
        // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
        if unsafe { crate::slot::node_value_type(env, napi_val)? } == ::napi::ValueType::Object {
            // SAFETY: `napi_val` is a live object in `env`.
            if let Some(at) = unsafe { crate::boundary::property_whole::<u32>(env, napi_val, c"$record", "TriviaEntry")? } {
                // SAFETY: `napi_val` is a live object in `env`.
                let kind = unsafe { crate::boundary::required(env, napi_val, c"$type", "TriviaEntry")? };
                return Ok(Self::Record(RecordEntry { record: RecordRef { kind, at: crate::arena::Address(at) }, store: None, as_source: None }));
            }
        }
        // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
        Ok(Self::new(unsafe { SlotValue::from_napi_value(env, napi_val)? }))
    }
}

#[cfg(feature = "napi-bindings")]
impl<T: crate::codec::WireNode> ::napi::bindgen_prelude::FromNapiValue
    for NodeTrivia<T>
{
    unsafe fn from_napi_value(
        env: ::napi::sys::napi_env,
        napi_val: ::napi::sys::napi_value,
    ) -> ::napi::Result<Self> {
        use crate::boundary::property;
        Ok(Self {
            // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
            leading: unsafe { property(env, napi_val, c"leading")? },
            // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
            trailing: unsafe { property(env, napi_val, c"trailing")? },
            // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
            inner: unsafe { property(env, napi_val, c"inner")? },
        })
    }
}

#[cfg(feature = "napi-bindings")]
impl<T: crate::codec::WireNode> ::napi::bindgen_prelude::ToNapiValue for NodeTrivia<T> {
    /// `{ leading?, trailing?, inner? }`, each only when present.
    unsafe fn to_napi_value(env: ::napi::sys::napi_env, val: Self) -> ::napi::Result<::napi::sys::napi_value> {
        use crate::boundary::{object_with_present, present};
        // SAFETY: napi calls `to_napi_value` with a live `env`, and every value encoded here is created in it.
        let leading = unsafe { present(env, c"leading", val.leading)? };
        // SAFETY: napi calls `to_napi_value` with a live `env`, and every value encoded here is created in it.
        let trailing = unsafe { present(env, c"trailing", val.trailing)? };
        // SAFETY: napi calls `to_napi_value` with a live `env`, and every value encoded here is created in it.
        let inner = unsafe { present(env, c"inner", val.inner)? };
        // SAFETY: napi calls `to_napi_value` with a live `env`, and every value encoded here is created in it.
        unsafe { object_with_present(env, &[leading, trailing, inner]) }
    }
}

#[cfg(feature = "napi-bindings")]
impl<T: crate::codec::WireNode> ::napi::bindgen_prelude::ToNapiValue for TriviaEntry<T> {
    /// The value's own form; a built record, its `{ $type, $record }`.
    unsafe fn to_napi_value(env: ::napi::sys::napi_env, val: Self) -> ::napi::Result<::napi::sys::napi_value> {
        match val {
            // SAFETY: napi calls `to_napi_value` with a live `env`, and every value encoded here is created in it.
            Self::Value(value) => unsafe { SlotValue::to_napi_value(env, value) },
            #[cfg(feature = "arena")]
            Self::Record(RecordEntry { record: RecordRef { kind, at }, as_source: Some(source), .. }) => {
                use crate::boundary::{object_with_present, present};
                // SAFETY: napi calls `to_napi_value` with a live `env`, and every value encoded here is created in it.
                unsafe { object_with_present(env, &[present(env, c"$node", Some(at.0))?, present(env, c"$span", Some(source.span))?, present(env, c"$type", Some(u32::from(kind.0)))?]) }
            }
            #[cfg(feature = "arena")]
            Self::Record(RecordEntry { record: RecordRef { kind, at }, .. }) => {
                use crate::boundary::{object_with_present, present};
                // SAFETY: napi calls `to_napi_value` with a live `env`, and every value encoded here is created in it.
                unsafe { object_with_present(env, &[present(env, c"$type", Some(kind.0))?, present(env, c"$record", Some(at.0))?]) }
            }
        }
    }
}

/// The facts that crossed under `$facts` beside the text `text` of `obj`
/// (`ByteFacts::numbers`); none for a value without any.
///
/// # Safety
///
/// `obj` is an object live in `env`.
#[cfg(feature = "napi-bindings")]
pub(crate) unsafe fn facts_beside(env: ::napi::sys::napi_env, obj: ::napi::sys::napi_value, text: &str) -> ::napi::Result<Option<Box<crate::byte_facts::ByteFacts>>> {
    // SAFETY: the caller's `obj` is an object live in `env`.
    let numbers = unsafe { crate::boundary::property::<Vec<u32>>(env, obj, c"$facts")? };
    Ok(numbers.map(|numbers| Box::new(crate::byte_facts::ByteFacts::of_numbers(&numbers, text.as_bytes()))))
}

/// `{ $type, $text, span?, $before?, $after?, $facts? }`, the type and the
/// text required.
#[cfg(feature = "napi-bindings")]
impl ::napi::bindgen_prelude::FromNapiValue for TriviaText {
    unsafe fn from_napi_value(env: ::napi::sys::napi_env, napi_val: ::napi::sys::napi_value) -> ::napi::Result<Self> {
        // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
        let obj = unsafe { crate::boundary::object(env, napi_val)? };
        // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
        let text: String = unsafe { crate::boundary::required(env, obj, c"$text", "TriviaText")? };
        Ok(Self {
            // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
            kind: unsafe { crate::boundary::required(env, obj, c"$type", "TriviaText")? },
            // SAFETY: `obj` is the object above.
            facts: unsafe { facts_beside(env, obj, &text)? },
            text,
            // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
            span: unsafe { crate::boundary::property(env, obj, c"span")? },
            // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
            before: unsafe { crate::boundary::property(env, obj, c"$before")? },
            // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
            after: unsafe { crate::boundary::property(env, obj, c"$after")? },
        })
    }
}

/// `{ $type, $text, span?, $before?, $after?, $facts? }`.
#[cfg(feature = "napi-bindings")]
impl ::napi::bindgen_prelude::ToNapiValue for TriviaText {
    unsafe fn to_napi_value(env: ::napi::sys::napi_env, val: Self) -> ::napi::Result<::napi::sys::napi_value> {
        use crate::boundary::{object_with_present, present};
        // SAFETY: napi calls `to_napi_value` with a live `env`, and every value encoded here is created in it.
        unsafe {
            object_with_present(env, &[
                present(env, c"$type", Some(val.kind.0))?,
                present(env, c"$text", Some(val.text))?,
                present(env, c"span", val.span)?,
                present(env, c"$before", val.before)?,
                present(env, c"$after", val.after)?,
                present(env, c"$facts", val.facts.and_then(|facts| facts.numbers()))?,
            ])
        }
    }
}

#[cfg(test)]
mod tests {
    use super::on_changed_edge;
    use crate::trivia_table::TriviaSide;

    /// `'\n'` a line break, `'+'`/`'-'` depth members, any other a comment.
    fn changed(side: TriviaSide, entries: &str) -> String {
        let mut entries: Vec<char> = entries.chars().collect();
        let depth = |entry: &char| match entry {
            '+' => 1,
            '-' => -1,
            _ => 0,
        };
        on_changed_edge(&mut entries, side, |entry| matches!(entry, '\n' | '+' | '-'), depth, |delta| Some(if delta > 0 { '+' } else { '-' }));
        entries.into_iter().collect()
    }

    #[test]
    fn a_changed_leading_edge_keeps_its_comments_against_the_new_neighbour_and_starts_the_node_at_its_level() {
        assert_eq!(changed(TriviaSide::Leading, "\n+a\n-b\n++c\n"), "a\n-b\n++c\n-");
        assert_eq!(changed(TriviaSide::Leading, "\n+a\n+"), "a\n+-");
    }

    #[test]
    fn a_changed_trailing_edge_leaves_the_next_sibling_at_the_level_the_node_ends_on() {
        assert_eq!(changed(TriviaSide::Trailing, "\n+a\n+"), "\n+a-");
        assert_eq!(changed(TriviaSide::Trailing, "a\n-b\n+"), "a\n-b+");
    }

    #[test]
    fn a_balanced_side_keeps_every_depth_member() {
        assert_eq!(changed(TriviaSide::Leading, "\na\n-b\n++c\n-"), "a\n-b\n++c\n-");
    }
}
