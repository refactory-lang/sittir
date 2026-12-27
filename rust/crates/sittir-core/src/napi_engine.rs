//! The napi engine every grammar crate exposes, defined once.
//!
//! [`napi_engine!`] emits the `SittirEngine` class (its lifecycle and parse),
//! the addon's functions (read, render, edits) and the live-tree table behind
//! them. A grammar crate supplies only
//! what is actually grammar-specific — its parser hook, its node root
//! type, and its template hash — so a change to the state machine lands in one
//! place instead of once per grammar.
//!
//! ## Trees are kept, not replaced
//!
//! Reads are lazy: a parse hands back one level, and every child with
//! substructure comes back as a stub carrying the handle to hydrate it later.
//! Those handles stay live for as long as the caller holds any node, so an
//! engine that kept only the newest parse would answer a held tree's handles
//! out of a different tree — and, because handles are dense indices that
//! restart at 0, would do it silently. Every parsed tree is therefore kept,
//! keyed by the id its handles carry.
//!
//! ## Calls are functions, not methods
//!
//! A call on a live tree takes the tree's id, and a call on an engine's state
//! (its options, its built arena, its store) takes the engine's handle
//! (`SittirEngine::handle`), an external value naming the engine. Neither is
//! a method: napi-rs registers a borrow of the receiver, and of any class
//! argument, on every call, and a read or render crosses once per node.
//!
//! ## The table belongs to the addon, not to an engine
//!
//! A coordinate names a tree, not the engine that parsed it, so the table is
//! one per grammar addon: every engine of a language resolves every tree of
//! that language, and a tree outlives the engine that parsed it. It is a
//! `thread_local!`: a tree resolves only on the JavaScript thread that parsed
//! it, whose heap holds its nodes and the finalizer that disposes it. Tree ids
//! come from the engine's one counter, so no two threads' tables share an id.
//!
//! Trees are dropped when JavaScript drops its side: the boundary registers
//! each tree with a `FinalizationRegistry` and calls the addon's `disposeTree`
//! once the last object naming it is collected. An engine's `dispose` leaves
//! them alone. A thread that ends takes its table with it.

/// Emit the `SittirEngine` napi class and the addon's functions for one grammar.
///
/// - `$grammar` — the crate's [`EngineGrammar`](crate::engine::EngineGrammar) adapter.
/// - `$render_root` — the generated node root type accepted by `render`.
/// - `$any` — the grammar's any-native node: what `read` reads a node into, and
///   the parent type it reads any parent's routes with.
/// - `$options` — the grammar's `sittir_core::options::Options<Sites>` (`render::options::Options`), read through its address trie; the shape `EngineOptions.options` and `render`/`render_to_file` accept.
/// - `$render_parts` — `fn($render_root, &RenderContext) -> Result<(Source, String), _>`.
/// - `$abi` — the render node ABI version this crate was generated against.
/// - `$defaults` — `fn() -> ResolvedOptions`, the grammar's site table at its declared defaults.
#[macro_export]
macro_rules! napi_engine {
    ($grammar:ty, $render_root:ty, $any:ty, $options:ty, $render_parts:path, $abi:expr, $defaults:path) => {
        use $crate::engine::Backing as _;

        /// Refuse to load beside an engine image of another release: the
        /// addon carries the stamp it was built against, and the process
        /// holds one engine, mapped by whichever addon loaded first.
        ///
        /// The hook reads the mapped engine's stamp as data and compares it
        /// here, before any call into the engine. The loader binds that read
        /// when it maps the addon, so an engine of another version fails the
        /// load, and one of this version and another commit reaches the
        /// comparison. Only once the stamps differ does the hook call the
        /// engine, for the refusal. No other call into the engine runs before
        /// the comparison: a call may be bound lazily, and an engine of
        /// another release may not define it.
        #[::napi_derive::napi(module_exports)]
        pub fn refuse_engine_skew() -> ::napi::Result<()> {
            if ::sittir_engine::LOADED == ::sittir_engine::BUILT {
                return Ok(());
            }
            Err(::napi::Error::from_reason(::sittir_engine::refusal(env!("CARGO_PKG_NAME"), &::sittir_engine::BUILT)))
        }

        /// The engine image this process mapped: its stamp and the file it
        /// was loaded from.
        #[::napi_derive::napi(object)]
        pub struct EngineStamp {
            pub stamp: String,
            pub path: Option<String>,
        }

        /// The engine image this process mapped (`sittir_engine::loaded`).
        #[::napi_derive::napi]
        pub fn engine_stamp() -> EngineStamp {
            let (stamp, path) = ::sittir_engine::loaded();
            EngineStamp { stamp: stamp.to_string(), path }
        }

        #[::napi_derive::napi(object, object_to_js = false)]
        pub struct EngineOptions {
            /// Resolved against the grammar's site table at construction. A
            /// `render` call carrying its own options resolves them, per
            /// call, over the engine's table; an adopting parse
            /// (`NativeParseOptions::adopt_style`) replaces the engine's table
            /// with these over the defaults and its source's style.
            #[napi(ts_type = "object")]
            pub options: Option<$options>,
        }

        ::std::thread_local! {
            /// Every tree of this language still reachable from this
            /// JavaScript thread, keyed by the id its handles carry. Entries
            /// leave only via `dispose_tree`.
            static LIVE_TREES: ::std::cell::RefCell<
                ::std::collections::HashMap<$crate::types::TreeId, $crate::ParsedTree<$grammar>, $crate::heap::IndexState>,
            > = ::std::cell::RefCell::new(::std::collections::HashMap::default());
            /// What each live tree has reported to V8 as external memory,
            /// given back when the tree is dropped.
            static TREE_BUFFERS: ::std::cell::RefCell<
                ::std::collections::HashMap<$crate::types::TreeId, $crate::napi_engine::Buffers, $crate::heap::IndexState>,
            > = ::std::cell::RefCell::new(::std::collections::HashMap::default());
            /// What every tree's report has added to V8's external memory,
            /// less what its dispose gave back (`tree_memory`).
            static TREES_REPORTED: ::std::cell::Cell<i64> = const { ::std::cell::Cell::new(0) };
        }

        /// Drop one tree, giving back what it reported to V8.
        /// Called from the boundary's `FinalizationRegistry` once JavaScript
        /// has collected the last object naming it. Unknown ids are not an
        /// error — a tree can only be dropped once, and the registry has no
        /// way to know whether it already was.
        #[::napi_derive::napi]
        pub fn dispose_tree(env: ::napi::Env, tree_id: f64) {
            // Checked for the same reason `with_live_node` checks its ids:
            // `as` saturates, so `NaN` and every negative arrive as 0 —
            // and 0 is the first tree, so an unchecked cast would let a
            // nonsense id drop a live tree. Invalid input is a no-op
            // rather than an error: this is called from a finalizer,
            // where nothing is positioned to handle a throw, and
            // disposing an id that names no tree is already a no-op.
            let Ok(tree_id) = $crate::napi_engine::checked_index(tree_id, "treeId") else {
                return;
            };
            let Ok(tree_id) = u32::try_from(tree_id).map($crate::types::TreeId) else {
                return;
            };
            if let Some(mut buffers) = TREE_BUFFERS.with(|buffers| buffers.borrow_mut().remove(&tree_id)) {
                if let Ok(change) = buffers.detach(&env) {
                    TREES_REPORTED.with(|total| total.set(total.get() + change));
                }
            }
            if let Some(tree) = LIVE_TREES.with(|trees| trees.borrow_mut().remove(&tree_id)) {
                let _ = $crate::napi_engine::dispose(&env, tree);
            }
        }

        /// A claim on an id for a tree of this process, refused once each is
        /// taken.
        fn next_tree_id() -> ::napi::Result<$crate::engine::TreeClaim> {
            $crate::engine::claim_tree_id().ok_or_else(|| ::napi::Error::from_reason(format!("this process exhausted its {} tree ids", $crate::engine::MAX_TREE_ID)))
        }

        /// A second tree over the nodes and the source of the live tree
        /// `treeId`, with the sides written to that one so far as its own
        /// (`ParsedTree::copied`): the id it answers names the same nodes by
        /// the same indexes. `disposeTree` drops it. Refuses a tree that is
        /// not live.
        #[::napi_derive::napi]
        pub fn copy_tree(env: ::napi::Env, tree_id: $crate::types::TreeId) -> ::napi::Result<TreeId> {
            let claim = next_tree_id()?;
            let copy_id = claim.id();
            let copy = with_live_tree(&env, tree_id, |parsed| parsed.copied(claim).map_err(::napi::Error::from_reason))?;
            LIVE_TREES.with(|trees| $crate::engine::change_trees(trees).map(|mut trees| trees.insert(copy_id, copy))).map_err(::napi::Error::from_reason)?;
            with_live_tree(&env, copy_id, |_| Ok(copy_id.0))
        }

        /// Runs `f` on the live tree `tree_id`, refusing a tree that is not
        /// live, then reports the tree if it grew (`report_tree`).
        fn with_live_tree<R>(
            env: &::napi::Env,
            tree_id: $crate::types::TreeId,
            f: impl FnOnce(&mut $crate::ParsedTree<$grammar>) -> ::napi::Result<R>,
        ) -> ::napi::Result<R> {
            LIVE_TREES.with(|trees| {
                let mut trees = $crate::engine::change_trees(trees).map_err(::napi::Error::from_reason)?;
                let parsed = trees.get_mut(&tree_id).ok_or_else(|| $crate::napi_engine::tree_not_live(tree_id))?;
                let out = f(parsed);
                report_tree(env, tree_id, parsed)?;
                out
            })
        }

        /// Runs `f` on the live tree `tree_id` and the node at `index` of it,
        /// both checked: refuses a tree that is not live and an index naming
        /// no node of it (`with_live_tree`).
        fn with_live_node<R>(
            env: &::napi::Env,
            tree_id: $crate::types::TreeId,
            index: $crate::types::NodeIndex,
            f: impl FnOnce(&mut $crate::ParsedTree<$grammar>, $crate::types::NodeIndex) -> ::napi::Result<R>,
        ) -> ::napi::Result<R> {
            with_live_tree(env, tree_id, |parsed| {
                $crate::napi_engine::check_node(parsed, index)?;
                f(parsed, index)
            })
        }

        /// Runs `f` on the live trees, noting each tree it reads
        /// (`ReadSources`), then reports each of those that grew
        /// (`report_tree`).
        fn with_live_trees<R>(
            env: &::napi::Env,
            f: impl FnOnce(&$crate::engine::ReadSources<'_, $grammar>) -> ::napi::Result<R>,
        ) -> ::napi::Result<R> {
            let (out, read) = LIVE_TREES.with(|trees| {
                let trees = trees.borrow();
                let read = $crate::engine::ReadSources::new(&trees);
                (f(&read), read.read())
            });
            LIVE_TREES.with(|trees| {
                let mut trees = $crate::engine::change_trees(trees).map_err(::napi::Error::from_reason)?;
                read.into_iter().try_for_each(|tree_id| trees.get_mut(&tree_id).map_or(Ok(()), |parsed| report_tree(env, tree_id, parsed)))
            })?;
            out
        }

        /// Reports each live tree that grew since its last report
        /// (`report_tree`).
        fn report_live(env: &::napi::Env) -> ::napi::Result<()> {
            LIVE_TREES.with(|trees| $crate::engine::change_trees(trees).map_err(::napi::Error::from_reason)?.iter_mut().try_for_each(|(&tree_id, parsed)| report_tree(env, tree_id, parsed)))
        }

        /// Reports to V8 what the live tree `tree_id` holds natively now
        /// (`ParsedTree::native_bytes`), in place of what it reported, once a
        /// table of it grew since (`ParsedTree::take_grown`).
        fn report_tree(env: &::napi::Env, tree_id: $crate::types::TreeId, parsed: &mut $crate::ParsedTree<$grammar>) -> ::napi::Result<()> {
            if !parsed.take_grown() {
                return Ok(());
            }
            let change = TREE_BUFFERS.with(|buffers| buffers.borrow_mut().entry(tree_id).or_default().report(env, parsed.native_bytes()))?;
            TREES_REPORTED.with(|total| total.set(total.get() + change));
            Ok(())
        }

        /// What the live trees hold natively and what their reports have
        /// told V8, once every tree that grew is reported: `{ trees, counted,
        /// reported }`. A diagnostic: the two agree, and both are 0 once
        /// every tree is disposed.
        #[::napi_derive::napi(ts_return_type = "{ trees: number; counted: number; reported: number }")]
        pub fn tree_memory(env: ::napi::Env) -> ::napi::Result<$crate::napi_engine::TreeMemory> {
            report_live(&env)?;
            let (trees, counted) = LIVE_TREES.with(|trees| {
                let mut trees = $crate::engine::change_trees(trees).map_err(::napi::Error::from_reason)?;
                ::napi::Result::Ok((trees.len(), trees.values_mut().map($crate::ParsedTree::native_bytes).sum::<usize>()))
            })?;
            Ok($crate::napi_engine::TreeMemory::new(trees, counted, TREES_REPORTED.with(::std::cell::Cell::get)))
        }

        /// The node at `index` of `parsed` read into its native node, `depth`
        /// levels down, or as its text and coordinate when it is an `ERROR`.
        /// Refuses an index naming no node of the tree and a node the model
        /// has no route for, naming the kind, the child and the index.
        fn read_node(
            parsed: &$crate::ParsedTree<$grammar>,
            index: $crate::types::NodeIndex,
            depth: $crate::read::Depth,
        ) -> ::napi::Result<::napi::Either<$any, $crate::ErrorRead>> {
            $crate::napi_engine::node_or_error(parsed, index, "read panicked", || parsed.read_node::<$any>(index, depth))
        }

        /// A tree id as JavaScript holds it: a whole number.
        #[::napi_derive::napi]
        pub type TreeId = u32;

        /// A node index as JavaScript holds it: a whole number.
        #[::napi_derive::napi]
        pub type NodeIndex = u32;

        /// A child's position under its parent as JavaScript holds it: a whole number.
        #[::napi_derive::napi]
        pub type ChildPosition = u32;

        /// Number of trees still held on this thread. Diagnostics only — the
        /// boundary's disposal is driven by GC, so this is the way a test can
        /// observe that trees are actually being released.
        #[::napi_derive::napi]
        pub fn live_tree_count() -> u32 {
            LIVE_TREES.with(|trees| trees.borrow().len() as u32)
        }

        type HeldEngine = ::std::cell::RefCell<$crate::engine::Engine<$grammar>>;

        thread_local! {
            /// The grammar's site table at its declared defaults, built once
            /// for the module on the thread that calls it.
            static DEFAULTS: $crate::options::ResolvedOptions = $defaults();
        }

        /// The engine a `SittirEngine` holds, shared with each handle
        /// (`SittirEngine::handle`) the module's functions take, and the
        /// options its creation named, which an adopting parse resolves over
        /// the defaults and its source's style.
        pub struct EngineHold {
            engine: HeldEngine,
            given: Option<$options>,
        }

        impl ::std::ops::Deref for EngineHold {
            type Target = HeldEngine;
            fn deref(&self) -> &Self::Target {
                &self.engine
            }
        }

        impl EngineHold {
            /// Lay the style `source` shows over the defaults when `options`
            /// asks a parse to adopt it, under the options the engine was
            /// created with; the root of `source` is of `root`.
            fn adopt(&self, source: &str, root: $crate::types::KindId, options: Option<NativeParseOptions>) -> ::napi::Result<()> {
                if !options.and_then(|options| options.adopt_style).unwrap_or(false) {
                    return Ok(());
                }
                let grammar = <$grammar as ::std::default::Default>::default();
                let (whitespace, _) = $crate::engine::EngineGrammar::whitespace(grammar);
                let adopted = DEFAULTS.with(|defaults| $crate::options::InferredOptions::infer(source, root, defaults, $crate::engine::EngineGrammar::option_tables(grammar), whitespace).over(defaults));
                let table = match &self.given {
                    Some(given) => given.resolve(&adopted).map_err(::napi::Error::from_reason)?,
                    None => adopted,
                };
                self.engine.try_borrow_mut().map_err(|_| ::napi::Error::from_reason("the engine is in use"))?.set_options(table);
                Ok(())
            }
        }

        /// What a parse is asked to do beyond reading its source.
        #[::napi_derive::napi(object)]
        pub struct NativeParseOptions {
            /// Lay the indentation unit and the root's edges the source shows
            /// over the engine's defaults, under the options it was created
            /// with, until another adopting parse replaces them.
            pub adopt_style: Option<bool>,
        }

        type EngineCell = ::std::rc::Rc<EngineHold>;

        /// The engine `cell` holds, borrowed for one call. Refuses an
        /// engine a parse on it holds.
        fn engine_of(cell: &EngineCell) -> ::napi::Result<::std::cell::Ref<'_, $crate::engine::Engine<$grammar>>> {
            cell.try_borrow().map_err(|_| ::napi::Error::from_reason("the engine is in use"))
        }

        #[::napi_derive::napi]
        pub struct SittirEngine {
            engine: EngineCell,
        }

        #[::napi_derive::napi]
        impl SittirEngine {
            #[::napi_derive::napi(constructor)]
            pub fn new(options: Option<EngineOptions>) -> ::napi::Result<Self> {
                let given = options.and_then(|opts| opts.options);
                let table = DEFAULTS.with(|defaults| match &given {
                    Some(opts) => opts.resolve(defaults).map_err(::napi::Error::from_reason),
                    None => Ok(defaults.clone()),
                })?;
                let grammar = <$grammar as ::std::default::Default>::default();
                let engine = $crate::engine::Engine::new(grammar, table)
                .map_err(::napi::Error::from_reason)?;
                engine.written().open_builder_chunks_in_javascript();
                Ok(Self { engine: ::std::rc::Rc::new(EngineHold { engine: HeldEngine::new(engine), given }) })
            }

            /// The handle the module's functions on this engine's state take:
            /// one call reaches the engine through it with no borrow of this
            /// object.
            #[::napi_derive::napi(getter, ts_return_type = "object")]
            pub fn handle(&self) -> ::napi::bindgen_prelude::External<EngineCell> {
                ::napi::bindgen_prelude::External::new(::std::rc::Rc::clone(&self.engine))
            }

            #[::napi_derive::napi(getter)]
            pub fn render_module_hash(&self) -> ::napi::Result<&'static str> {
                Ok(engine_of(&self.engine)?.render_module_hash())
            }

            #[::napi_derive::napi(getter)]
            pub fn native_render_node_abi(&self) -> u32 {
                $abi
            }

            /// The profile build-native built this binary with, from the
            /// `SITTIR_BUILD_PROFILE` it passes the build; `undefined` for a
            /// binary build-native didn't build.
            #[::napi_derive::napi(getter, ts_return_type = "import('@sittir/types').EngineDiagnostics['buildProfile']")]
            pub fn build_profile(&self) -> ::napi::bindgen_prelude::Either<&'static str, ::napi::bindgen_prelude::Undefined> {
                const PROFILE: Option<&str> = $crate::boundary::build_profile(option_env!("SITTIR_BUILD_PROFILE"));
                match PROFILE {
                    Some(profile) => ::napi::bindgen_prelude::Either::A(profile),
                    None => ::napi::bindgen_prelude::Either::B(()),
                }
            }

            #[::napi_derive::napi]
            pub fn find_and_read(
                &mut self,
                source: String,
                pattern: String,
            ) -> ::napi::Result<String> {
                self.engine
                    .try_borrow_mut()
                    .map_err(|_| ::napi::Error::from_reason("the engine is in use"))?
                    .find_and_read(source, pattern)
                    .map_err(::napi::Error::from_reason)
            }

            /// Read and validate a file, or bytes already in memory, once. An
            /// interceptor can ask for its text after parsing, so only that
            /// case retains the snapshot.
            #[::napi_derive::napi(ts_return_type = "object")]
            pub fn read_source(&self, from: ::napi::Either<String, ::napi::bindgen_prelude::Uint8Array>, retain: bool) -> ::napi::Result<::napi::bindgen_prelude::External<$crate::napi_engine::FileSource>> {
                $crate::napi_engine::read_source(&from, retain)
            }

            /// The snapshot a parse interceptor explicitly asked to see.
            #[::napi_derive::napi]
            pub fn source_text(&self, #[napi(ts_arg_type = "object")] source: &::napi::bindgen_prelude::External<$crate::napi_engine::FileSource>) -> ::napi::Result<String> {
                source.text().map(str::to_owned)
            }

            /// Parse `source` and keep its tree, adopting its style when
            /// `options` asks (`NativeParseOptions::adopt_style`). As JSON
            /// `{ treeId, errors }`: the id `read` and `disposeTree` take, and
            /// its error regions.
            #[::napi_derive::napi]
            pub fn parse(&mut self, env: ::napi::Env, #[napi(ts_arg_type = "string | object")] mut source: $crate::napi_engine::ParseInput, options: Option<NativeParseOptions>) -> ::napi::Result<String> {
                let source = $crate::napi_engine::parse_input(&mut source)?;
                let claim = next_tree_id()?;
                let tree_id = claim.id();
                let parsed = self
                    .engine
                    .try_borrow_mut()
                    .map_err(|_| ::napi::Error::from_reason("the engine is in use"))?
                    .parse(&source, claim)
                    .map_err(::napi::Error::from_reason)?;
                self.engine.adopt(&source, $crate::read::grammar_id(&parsed.tree().root_node()), options)?;
                let json = ::serde_json::json!({
                    "treeId": tree_id,
                    "errors": parsed.error_regions(),
                })
                .to_string();
                LIVE_TREES.with(|trees| $crate::engine::change_trees(trees).map(|mut trees| trees.insert(tree_id, parsed))).map_err(::napi::Error::from_reason)?;
                with_live_tree(&env, tree_id, |_| Ok(()))?;
                Ok(json)
            }

            /// Release the engine: it frees its built arena's chunks and
            /// detaches every buffer over them (`arenaWords`, `arenaBytes`),
            /// so a record they hold no longer renders as a trivia entry. The
            /// trees it parsed stay in the addon's table, since they belong to
            /// whoever still names them.
            #[::napi_derive::napi]
            pub fn dispose(&mut self, env: ::napi::Env) -> ::napi::Result<()> {
                $crate::napi_engine::arena_release(&env, engine_of(&self.engine)?.written())
            }
        }

        /// The node at `index` of tree `treeId` read into its native node,
        /// `depth` levels down (one when absent, `Infinity` for all); index 0
        /// is the root. An `ERROR` node reads as its text and coordinate.
        /// Refuses a tree that is not live, an index past its last node,
        /// and a node the model has no route for, naming the kind, the
        /// child and the index.
        #[::napi_derive::napi(ts_return_type = "import('@sittir/types').WireNode")]
        pub fn read(env: ::napi::Env, tree_id: $crate::types::TreeId, index: $crate::types::NodeIndex, depth: Option<f64>) -> ::napi::Result<::napi::Either<$any, $crate::ErrorRead>> {
            let depth = $crate::napi_engine::depth_from_wire(depth)?;
            with_live_tree(&env, tree_id, |parsed| {
                read_node(parsed, index, depth)
            })
        }

        /// The sides of the unit children of the node at `index` of the
        /// live tree `treeId`, which their slots store as bare kinds: each
        /// `{ slot, item, leading?, trailing?, inner? }`, by its slot's wire
        /// key and its item in that slot. Refuses as `triviaSide` does.
        #[::napi_derive::napi(ts_return_type = "import('@sittir/types').UnitSidesWire[]")]
        pub fn unit_sides(env: ::napi::Env, tree_id: $crate::types::TreeId, index: $crate::types::NodeIndex) -> ::napi::Result<Vec<$crate::layout::UnitSides<<$grammar as $crate::engine::EngineGrammar>::Trivia>>> {
            with_live_node(&env, tree_id, index, |parsed, index| Ok(parsed.unit_sides(index)))
        }

        /// The stored layout of each list slot of the node at `index` of
        /// the live tree `treeId` that stores any: each `{ slot, before?,
        /// after?, separator? }`, by its slot's wire key. Refuses as
        /// `triviaSide` does.
        #[::napi_derive::napi(ts_return_type = "import('@sittir/types').SlotLayoutWire[]")]
        pub fn slot_layouts(env: ::napi::Env, tree_id: $crate::types::TreeId, index: $crate::types::NodeIndex) -> ::napi::Result<Vec<$crate::layout::SlotLayout>> {
            with_live_node(&env, tree_id, index, |parsed, index| Ok(parsed.slot_layouts(index)))
        }

        /// What `triviaSide`, `unitSides` and `slotLayouts` answer for the
        /// node at `index` of the live tree `treeId`, a root's flanks
        /// (`Flanks::word`), a list's trailing choice
        /// (`NodeLayout::trailing`), the text a directive keeps
        /// (`NodeLayout::text`), the bytes its template writes
        /// (`NodeLayout::written`) and those of it with its sides
        /// (`NodeLayout::with_sides`), in one call: `{ trivia?, units?,
        /// slots?, flanks?, trailing?, text?, written?, withSides? }`, each
        /// field and each side only when it holds something. Refuses as
        /// `triviaSide` does.
        #[::napi_derive::napi(ts_return_type = "{ trivia?: { leading?: import('@sittir/types').WireNode[]; trailing?: import('@sittir/types').WireNode[]; inner?: import('@sittir/types').WireNode[] }; units?: import('@sittir/types').UnitSidesWire[]; slots?: import('@sittir/types').SlotLayoutWire[]; flanks?: number; trailing?: boolean; text?: string; written?: import('@sittir/types').ByteSpan; withSides?: import('@sittir/types').ByteSpan }")]
        pub fn node_layout(env: ::napi::Env, tree_id: $crate::types::TreeId, index: $crate::types::NodeIndex) -> ::napi::Result<$crate::layout::NodeLayout<<$grammar as $crate::engine::EngineGrammar>::Trivia>> {
            with_live_node(&env, tree_id, index, |parsed, index| Ok(parsed.node_layout(index)))
        }

        /// The separator the list at `index` of the live tree `treeId`
        /// writes between its items, as a grammar id: the one its source
        /// spells where the slot stores one, else the one the read-time
        /// options render. Null for a node that is no list. Refuses as
        /// `triviaSide` does.
        #[::napi_derive::napi(ts_return_type = "import('../src/types.ts').TSKindId | null")]
        pub fn slot_separator(env: ::napi::Env, tree_id: $crate::types::TreeId, index: $crate::types::NodeIndex) -> ::napi::Result<Option<$crate::types::KindId>> {
            with_live_node(&env, tree_id, index, |parsed, index| Ok(parsed.slot_separator(index)))
        }

        /// A snapshot's layout of the node at `index` of the live tree
        /// `treeId` and of each node under it that a read gives a layout, as
        /// `[row, layout]` pairs in preorder (`ParsedTree::snapshot_layouts`):
        /// each with its span (`span`) from the native node that holds it and
        /// each placed extra and `ERROR` as its text, the node itself measured
        /// from the byte `holderByte`, or, when absent, from where it or its
        /// leading side begins, whichever is first. Refuses as `read` does,
        /// and a `holderByte` after the first byte the snapshot measures.
        #[::napi_derive::napi(ts_return_type = "[number, object][]")]
        pub fn snapshot_layouts(env: ::napi::Env, tree_id: $crate::types::TreeId, index: $crate::types::NodeIndex, holder_byte: Option<f64>) -> ::napi::Result<$crate::layout::SnapshotLayouts<<$grammar as $crate::engine::EngineGrammar>::Trivia>> {
            let holder_byte = holder_byte.map(|byte| $crate::napi_engine::checked_whole::<u32>(byte, "holderByte")).transpose()?;
            with_live_tree(&env, tree_id, |parsed| {
                $crate::napi_engine::answered(parsed, index, "snapshot panicked", || parsed.snapshot_layouts(index, holder_byte))
            })
        }

        /// The entries of `side` (`leading`, `trailing` or `inner`) of the
        /// node at `index` of the live tree `treeId`: the ones a write gave
        /// it, else the ones the tree's trivia placement assigns it. Refuses a
        /// tree that is not live, an index naming no node of it, and any
        /// other side.
        #[::napi_derive::napi(ts_return_type = "import('@sittir/types').WireNode[]")]
        pub fn trivia_side(
            env: ::napi::Env,
            tree_id: $crate::types::TreeId,
            index: $crate::types::NodeIndex,
            side: String,
        ) -> ::napi::Result<Vec<$crate::trivia::TriviaEntry<<$grammar as $crate::engine::EngineGrammar>::Trivia>>> {
            let side = $crate::napi_engine::trivia_side_from_wire(&side)?;
            with_live_node(&env, tree_id, index, |parsed, index| Ok(parsed.trivia_side(index, side)))
        }

        /// Replace `side` of the node at `index` of the live tree `treeId`
        /// with `entries`. A built record among them (`{ $type, $record }`)
        /// is a record of this engine's built arena, and renders from it
        /// wherever the side renders. Refuses as `triviaSide` does.
        #[::napi_derive::napi(ts_args_type = "treeId: number, index: number, side: string, entries: import('@sittir/types').WireNode[]")]
        pub fn write_trivia_side(
            env: ::napi::Env,
            tree_id: $crate::types::TreeId,
            index: $crate::types::NodeIndex,
            side: String,
            entries: Vec<$crate::trivia::TriviaEntry<<$grammar as $crate::engine::EngineGrammar>::Trivia>>,
        ) -> ::napi::Result<()> {
            let side = $crate::napi_engine::trivia_side_from_wire(&side)?;
            let store = with_live_node(&env, tree_id, index, |parsed, index| {
                parsed.write_trivia_side(index, side, entries).map_err(::napi::Error::from_reason)?;
                Ok(parsed.store().clone())
            })?;
            $crate::napi_engine::settle(&env, &store)
        }

        /// Replace each side `units` gives (`{ slot, item, leading?,
        /// trailing?, inner? }`) of a unit child of the node at `index` of
        /// the live tree `treeId`, as `writeTriviaSide` replaces a node's
        /// side; the unit sides `units` does not give stay. Refuses as
        /// `writeTriviaSide` does, and a unit no child of the node is.
        #[::napi_derive::napi(ts_args_type = "treeId: number, index: number, units: import('@sittir/types').UnitSidesWire[]")]
        pub fn write_unit_sides(
            env: ::napi::Env,
            tree_id: $crate::types::TreeId,
            index: $crate::types::NodeIndex,
            units: Vec<$crate::layout::UnitSides<<$grammar as $crate::engine::EngineGrammar>::Trivia>>,
        ) -> ::napi::Result<()> {
            let store = with_live_node(&env, tree_id, index, |parsed, index| {
                parsed.write_unit_sides(index, units).map_err(::napi::Error::from_reason)?;
                Ok(parsed.store().clone())
            })?;
            $crate::napi_engine::settle(&env, &store)
        }

        /// The text `span` covers in the source of the live tree `treeId`:
        /// one string of that span's characters, so the source itself
        /// never crosses. Refuses a tree that is not live and a span that
        /// is not one of its source's: past its end, reversed, or
        /// splitting a character.
        #[::napi_derive::napi(ts_args_type = "treeId: number, span: { start: number; end: number }", ts_return_type = "string")]
        pub fn text(tree_id: $crate::types::TreeId, span: $crate::types::Span) -> ::napi::Result<$crate::boundary::RenderedText> {
            LIVE_TREES.with(|trees| {
                let trees = trees.borrow();
                let parsed = trees.get(&tree_id).ok_or_else(|| $crate::napi_engine::tree_not_live(tree_id))?;
                parsed.text(span).map(|text| $crate::boundary::RenderedText(text.to_vec())).ok_or_else(|| {
                    ::napi::Error::from_reason(format!("{}..{} is not a span of tree {tree_id}'s source", span.start, span.end))
                })
            })
        }

        /// Whether the node at `index` of the live tree `treeId` is empty:
        /// no child of it has width. Refuses a tree that is not live and an
        /// index naming no node of it.
        #[::napi_derive::napi]
        pub fn is_empty(env: ::napi::Env, tree_id: $crate::types::TreeId, index: $crate::types::NodeIndex) -> ::napi::Result<bool> {
            with_live_node(&env, tree_id, index, |parsed, index| Ok(parsed.is_empty(index)))
        }

        /// How much of its layout the live tree `treeId` stores apart from
        /// its read-time options (`ParsedTree::stored_layout`): `{ slots }`.
        /// A diagnostic. Refuses a tree that is not live.
        #[::napi_derive::napi(ts_return_type = "{ slots: number }")]
        pub fn stored_layout(env: ::napi::Env, tree_id: $crate::types::TreeId) -> ::napi::Result<$crate::layout::StoredLayout> {
            with_live_node(&env, tree_id, $crate::types::NodeIndex::ROOT, |parsed, _| Ok(parsed.stored_layout()))
        }

        /// The work the live tree `treeId`'s layout reads have done so far
        /// (`ParsedTree::layout_work`). A diagnostic. Refuses a tree that is
        /// not live.
        #[::napi_derive::napi]
        pub fn layout_work(env: ::napi::Env, tree_id: $crate::types::TreeId) -> ::napi::Result<$crate::layout::LayoutWork> {
            with_live_node(&env, tree_id, $crate::types::NodeIndex::ROOT, |parsed, _| Ok(parsed.layout_work()))
        }

        /// One batch of a pre-order walk of the named descendants under
        /// the node `from` names (JSON, see `query::Address`), filtered to
        /// `kinds` when given and to the `where` plan (JSON, see
        /// `query::PlanSpec`) when given, resuming after the path `resume`
        /// an earlier batch returned, `depth` levels down (every level
        /// when absent), with the route from `from` to each
        /// (`query::BatchRoutes`). As JSON `{ items, resume, origin,
        /// prefixes, routes }`. Refuses a tree that is not live and a plan
        /// whose pattern the native matcher cannot compile.
        #[::napi_derive::napi]
        pub fn descendants(
            env: ::napi::Env,
            from: String,
            #[napi(ts_arg_type = "Array<import('../src/types.ts').TSKindId> | undefined | null")] kinds: Option<Vec<$crate::types::KindId>>,
            resume: Option<Vec<$crate::types::ChildPosition>>,
            limit: f64,
            plan: Option<String>,
            depth: Option<f64>,
        ) -> ::napi::Result<String> {
            let limit: u32 = $crate::napi_engine::checked_whole(limit, "limit")?;
            let depth = depth.map(|levels| $crate::napi_engine::checked_whole::<u32>(levels, "depth")).transpose()?;
            let plan = plan.map(|json| $crate::napi_engine::compile_plan(&json)).transpose()?;
            let from = $crate::napi_engine::address_from_json(&from)?;
            let kinds = kinds.unwrap_or_default();
            let (tree_id, _) = $crate::engine::decode_handle(from.tree_handle());
            with_live_tree(&env, tree_id, |parsed| {
                let batch = parsed
                    .descendants(from, &kinds, plan.as_ref(), resume.as_deref(), limit.max(1), depth)
                    .map_err(::napi::Error::from_reason)?;
                ::serde_json::to_string(&batch).map_err(|e| ::napi::Error::from_reason(e.to_string()))
            })
        }

        /// The byte offsets of the lines under the node at `index` of the
        /// live tree `treeId` (its root when absent) that begin inside a
        /// token (`byte_facts::ByteFacts::lines`): what anything that
        /// re-indents the tree's text leaves where it is. Refuses a tree
        /// that is not live and an index naming no node of it.
        #[::napi_derive::napi]
        pub fn line_starts_inside_tokens(tree_id: $crate::types::TreeId, index: Option<$crate::types::NodeIndex>) -> ::napi::Result<Vec<u32>> {
            let index = index.unwrap_or($crate::types::NodeIndex::ROOT);
            LIVE_TREES.with(|trees| {
                let trees = trees.borrow();
                let parsed = trees.get(&tree_id).ok_or_else(|| $crate::napi_engine::tree_not_live(tree_id))?;
                parsed.line_starts_inside_tokens(index).ok_or_else(|| ::napi::Error::from_reason(format!("index {index} names no node of tree {tree_id}")))
            })
        }

        /// Whether each node `addresses` names (a JSON array of
        /// `query::Address`, all in one tree) satisfies the `where` plan
        /// (JSON, see `query::PlanSpec`), in order. Refuses a tree that is
        /// not live, an address naming no node of it, and a plan whose
        /// pattern the native matcher cannot compile.
        #[::napi_derive::napi]
        pub fn plan_holds(env: ::napi::Env, addresses: String, plan: String) -> ::napi::Result<Vec<bool>> {
            let plan = $crate::napi_engine::compile_plan(&plan)?;
            let addresses: Vec<$crate::query::Address> =
                ::serde_json::from_str(&addresses).map_err(|e| ::napi::Error::from_reason(e.to_string()))?;
            let Some(first) = addresses.first() else { return Ok(Vec::new()) };
            let (tree_id, _) = $crate::engine::decode_handle(first.tree_handle());
            with_live_tree(&env, tree_id, |parsed| {
                parsed.plan_holds(&addresses, &plan).map_err(::napi::Error::from_reason)
            })
        }

        /// Render a typed node object (napi-native, numeric `$type`).
        ///
        /// The options a render takes are the call's own over the
        /// engine's. `reads` names each read `node` names records of
        /// (`refuse_other_reads`).
        #[::napi_derive::napi(
            ts_args_type = "engine: object, node: import('@sittir/types').WireNode, options?: object | undefined | null, reads?: readonly (readonly number[])[] | undefined | null",
            ts_return_type = "string"
        )]
        pub fn render(
            engine: &::napi::bindgen_prelude::External<EngineCell>,
            env: ::napi::Env,
            node: $render_root,
            options: Option<$options>,
            reads: Option<Vec<Vec<f64>>>,
        ) -> ::napi::Result<$crate::boundary::RenderedText> {
            let engine = engine_of(engine)?;
            $crate::napi_engine::refuse_other_reads(&engine, reads.as_deref())?;
            // No JavaScript runs while the table is borrowed, so the
            // borrow cannot be re-entered.
            with_live_trees(&env, |trees| {
                let resolved = render_options(&engine, options)?;
                let table = &resolved;
                let canonical = $crate::napi_engine::entry_sources(&engine, trees, |sources| {
                    let ctx = $crate::prepare::RenderContext::new(table, sources);
                    $render_parts(node, &ctx).map(|(_, canonical)| canonical)
                })
                .map_err(|e| ::napi::Error::from_reason(format!("render_node failed: {e}")))?;
                Ok($crate::boundary::RenderedText(canonical))
            })
        }

        /// The node at `index` of the live tree `treeId` rendered as `render`
        /// renders the node a read of it gives: a render root whose
        /// `leading` and `trailing` edges have no neighbour, under `options`
        /// over the engine's; `templates` renders it
        /// and each node under it that has a record from its template, each
        /// leaf and unit as its source (`render::ThroughTemplates`). Refuses a
        /// tree that is not live, an index naming no node of it, and a node
        /// whose read or render refuses.
        #[::napi_derive::napi(ts_args_type = "engine: object, treeId: number, index: number, leading: boolean, trailing: boolean, options?: object | undefined | null, templates?: boolean | undefined | null", ts_return_type = "string")]
        #[allow(clippy::too_many_arguments, reason = "each parameter is one of the JavaScript call's arguments")]
        pub fn render_at(
            engine: &::napi::bindgen_prelude::External<EngineCell>,
            env: ::napi::Env,
            tree_id: $crate::types::TreeId,
            index: $crate::types::NodeIndex,
            leading: bool,
            trailing: bool,
            options: Option<$options>,
            templates: Option<bool>,
        ) -> ::napi::Result<$crate::boundary::RenderedText> {
            let engine = engine_of(engine)?;
            with_live_trees(&env, |trees| {
                let parsed = trees.get(tree_id).ok_or_else(|| $crate::napi_engine::tree_not_live(tree_id))?;
                $crate::napi_engine::check_node(parsed, index)?;
                let table = render_options(&engine, options)?;
                let canonical = $crate::napi_engine::entry_sources(&engine, trees, |sources| {
                    let coord = parsed.row_coordinate(index).ok_or_else(|| format!("index {} names no node of tree {}", index.0, tree_id.0))?;
                    let through = $crate::render::ThroughTemplates(sources);
                    let sources: &dyn $crate::render::SourceTable = if templates == Some(true) { &through } else { sources };
                    let ctx = $crate::prepare::RenderContext::new(&table, sources);
                    $render_parts($crate::SlotValue::Coord(coord.with_changed($crate::slot::ChangedEdges { leading, trailing })), &ctx).map(|(_, canonical)| canonical).map_err(|e| e.to_string())
                })
                .map_err(|e| ::napi::Error::from_reason(format!("render_at failed: {e}")))?;
                Ok($crate::boundary::RenderedText(canonical))
            })
        }

        /// `render`'s text written to `path` (`save_rendered`), answering
        /// whether it wrote: `create` refuses a file at the path, and
        /// otherwise a file already holding the text is left untouched.
        #[::napi_derive::napi(
            ts_args_type = "engine: object, node: import('@sittir/types').WireNode, path: string, create: boolean, options?: object | undefined | null, reads?: readonly (readonly number[])[] | undefined | null"
        )]
        pub fn render_to_file(
            engine: &::napi::bindgen_prelude::External<EngineCell>,
            env: ::napi::Env,
            node: $render_root,
            path: String,
            create: bool,
            options: Option<$options>,
            reads: Option<Vec<Vec<f64>>>,
        ) -> ::napi::Result<bool> {
            let rendered = render(engine, env, node, options, reads)?;
            $crate::napi_engine::save_rendered(&path, &rendered.0, create)
        }

        /// `text`, which a render interceptor produced in JavaScript,
        /// written to `path` as a render's file sibling writes its text
        /// (`save_rendered`), answering whether it wrote.
        #[::napi_derive::napi]
        pub fn write_text(path: String, text: String, create: bool) -> ::napi::Result<bool> {
            $crate::napi_engine::save_rendered(&path, text.as_bytes(), create)
        }

        /// The options a render takes: `options` over `engine`'s, or
        /// `engine`'s own, borrowed, when the call passes none.
        fn render_options<'e>(
            engine: &'e $crate::engine::Engine<$grammar>,
            options: Option<$options>,
        ) -> ::napi::Result<::std::borrow::Cow<'e, $crate::options::ResolvedOptions>> {
            match options {
                Some(opts) => opts.resolve(engine.options()).map(::std::borrow::Cow::Owned).map_err(::napi::Error::from_reason),
                None => Ok(::std::borrow::Cow::Borrowed(engine.options())),
            }
        }

        $crate::records_codec! {
            /// The version of the arena's words (`arena::CODEC_VERSION`): the
            /// package starts no arena engine on an addon of another version.
            #[::napi_derive::napi]
            pub const RECORD_CODEC_VERSION: u32 = $crate::arena::CODEC_VERSION;
            /// The chunk-0 offset a built blank arm's cell names
            /// (`arena::cell::BLANK_UNIT`).
            #[::napi_derive::napi]
            pub const CELL_BLANK_UNIT: u32 = $crate::arena::cell::BLANK_UNIT;
            /// The bits of a `TextRef` head's length field, below its kind
            /// (`arena::text_ref::LENGTH_BITS`).
            #[::napi_derive::napi]
            pub const TEXT_REF_LENGTH_BITS: u32 = $crate::arena::text_ref::LENGTH_BITS;
            /// A whole string's `TextRef` length field (`arena::text_ref::WHOLE`).
            #[::napi_derive::napi]
            pub const TEXT_REF_WHOLE: u32 = $crate::arena::text_ref::WHOLE as u32;
            /// An extended slice's `TextRef` length field
            /// (`arena::text_ref::EXTENDED`).
            #[::napi_derive::napi]
            pub const TEXT_REF_EXTENDED: u32 = $crate::arena::text_ref::EXTENDED as u32;
            /// The bits a kind takes in a record header and a `TextRef` head,
            /// the same in every grammar (`KindId::BITS`).
            #[::napi_derive::napi]
            pub const KIND_BITS: u32 = $crate::types::KindId::BITS;
            /// The bits above a record header's kind field that no writer
            /// sets; its layout codes lie above them (`arena::cell::flag::BITS`).
            #[::napi_derive::napi]
            pub const RECORD_FLAG_BITS: u32 = $crate::arena::cell::flag::BITS;
            /// The bit a record header holds once the record is released
            /// (`arena::cell::RELEASED`).
            #[::napi_derive::napi]
            pub const RECORD_RELEASED: u32 = $crate::arena::cell::RELEASED;
            /// The layout codes a record header holds above its flags
            /// (`arena::cell::HeaderLayout`): the bits each takes, and how
            /// many its leading side and its trailing side hold.
            #[::napi_derive::napi]
            pub const LAYOUT_CODE_BITS: u32 = $crate::layout_kinds::LayoutKinds::CODE_BITS;
            #[::napi_derive::napi]
            pub const LAYOUT_LEADING_CODES: u32 = $crate::arena::cell::LEADING_CODES as u32;
            #[::napi_derive::napi]
            pub const LAYOUT_TRAILING_CODES: u32 = $crate::arena::cell::TRAILING_CODES as u32;
            /// The kind id the grammar gives the gap each layout code names
            /// (`WhitespaceTable::gap_kind`), `LAYOUT_GAP_NONE` for a gap it
            /// has no member for (`napi_engine::gap_kind_word`).
            #[::napi_derive::napi]
            pub const LAYOUT_GAP_NONE: u32 = $crate::napi_engine::LAYOUT_GAP_NONE;
            #[::napi_derive::napi]
            pub const LAYOUT_GAP_TIGHT: u32 = $crate::napi_engine::gap_kind_word::<$grammar>($crate::layout_kinds::LayoutKinds::TIGHT);
            #[::napi_derive::napi]
            pub const LAYOUT_GAP_SPACE: u32 = $crate::napi_engine::gap_kind_word::<$grammar>($crate::layout_kinds::LayoutKinds::SPACE);
            #[::napi_derive::napi]
            pub const LAYOUT_GAP_TAB: u32 = $crate::napi_engine::gap_kind_word::<$grammar>($crate::layout_kinds::LayoutKinds::TAB);
            #[::napi_derive::napi]
            pub const LAYOUT_GAP_NEWLINE: u32 = $crate::napi_engine::gap_kind_word::<$grammar>($crate::layout_kinds::LayoutKinds::NEWLINE);
            #[::napi_derive::napi]
            pub const LAYOUT_GAP_BLANKLINE: u32 = $crate::napi_engine::gap_kind_word::<$grammar>($crate::layout_kinds::LayoutKinds::BLANKLINE);
            #[::napi_derive::napi]
            pub const LAYOUT_GAP_DOUBLE_BLANKLINE: u32 = $crate::napi_engine::gap_kind_word::<$grammar>($crate::layout_kinds::LayoutKinds::DOUBLE_BLANKLINE);
            /// The words of a record header (`record::HEADER_WORDS`), the
            /// least an embedded record takes.
            #[::napi_derive::napi]
            pub const RECORD_HEADER_WORDS: u32 = $crate::record::HEADER_WORDS;
            /// The flag of a built entry's count byte the handle its
            /// builder returned holds (`count::OWNED`).
            #[::napi_derive::napi]
            pub const COUNT_OWNED: u32 = $crate::arena::count::OWNED as u32;
            /// The count a built entry's count byte saturates at
            /// (`count::SATURATED`).
            #[::napi_derive::napi]
            pub const COUNT_SATURATED: u32 = $crate::arena::count::SATURATED as u32;
            /// The tags `arenaRelease` reads (`count::held`): a record, a
            /// run, a side record, a `TextRef` or pool entry, a read's list
            /// of replaced ranges.
            #[::napi_derive::napi]
            pub const HELD_RECORD: u32 = $crate::arena::count::held::RECORD;
            #[::napi_derive::napi]
            pub const HELD_RUN: u32 = $crate::arena::count::held::RUN;
            #[::napi_derive::napi]
            pub const HELD_SIDE: u32 = $crate::arena::count::held::SIDE;
            #[::napi_derive::napi]
            pub const HELD_TEXT: u32 = $crate::arena::count::held::TEXT;
            #[::napi_derive::napi]
            pub const HELD_REPLACED: u32 = $crate::arena::count::held::REPLACED;
            #[::napi_derive::napi]
            pub const HELD_TABLE: u32 = $crate::arena::count::held::TABLE;
            /// Set beside a tag in a release batch: the caller already
            /// dropped the entry's count to zero (`arenaRelease`).
            #[::napi_derive::napi]
            pub const HELD_DROPPED: u32 = $crate::arena::count::held::DROPPED;
            /// The bits of a packed record address or string offset below its
            /// chunk (`arena::CHUNK_SHIFT`).
            #[::napi_derive::napi]
            pub const ARENA_CHUNK_SHIFT: u32 = $crate::arena::CHUNK_SHIFT;
            /// The words of an arena's first shared chunk
            /// (`arena::FIRST_CHUNK_WORDS`).
            #[::napi_derive::napi]
            pub const ARENA_FIRST_CHUNK_WORDS: u32 = $crate::arena::FIRST_CHUNK_WORDS;
            /// The words at and past which a built run takes a chunk of its
            /// own (`arena::LONG_RUN_WORDS`).
            #[::napi_derive::napi]
            pub const ARENA_LONG_RUN_WORDS: u32 = $crate::arena::LONG_RUN_WORDS;
            /// The bits of a node's key that hold its holder's address, its
            /// item and its slot word (`types::NodeId::HOLDER_BITS`,
            /// `ITEM_BITS`, `WORD_BITS`).
            #[::napi_derive::napi]
            pub const NODE_ID_HOLDER_BITS: u32 = $crate::types::NodeId::HOLDER_BITS;
            #[::napi_derive::napi]
            pub const NODE_ID_ITEM_BITS: u32 = $crate::types::NodeId::ITEM_BITS;
            #[::napi_derive::napi]
            pub const NODE_ID_WORD_BITS: u32 = $crate::types::NodeId::WORD_BITS;
            /// A side record's fields before a list's delimiters setting, each
            /// one's mask bit and its words (`arena::side::field`).
            #[::napi_derive::napi]
            pub const SIDE_FIELD_AT: u32 = $crate::arena::side::field::AT;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_EDGES: u32 = $crate::arena::side::field::EDGES;
            #[::napi_derive::napi]
            pub const SIDE_WORDS_EDGES: u32 = $crate::arena::side::field::EDGES_WORDS;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_SPAN: u32 = $crate::arena::side::field::SPAN;
            #[::napi_derive::napi]
            pub const SIDE_WORDS_SPAN: u32 = $crate::arena::side::field::SPAN_WORDS;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_SOURCE: u32 = $crate::arena::side::field::SOURCE;
            #[::napi_derive::napi]
            pub const SIDE_WORDS_SOURCE: u32 = $crate::arena::side::field::SOURCE_WORDS;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_READ: u32 = $crate::arena::side::field::READ;
            #[::napi_derive::napi]
            pub const SIDE_WORDS_READ: u32 = $crate::arena::side::field::READ_WORDS;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_CHANGED_LEADING: u32 = $crate::arena::side::field::CHANGED_LEADING;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_CHANGED_TRAILING: u32 = $crate::arena::side::field::CHANGED_TRAILING;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_DELIMITER: u32 = $crate::arena::side::field::DELIMITER;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_SEPARATOR_KIND: u32 = $crate::arena::side::field::SEPARATOR_KIND;
            /// A list's own trailing choice, two bits of the mask that take
            /// no words (`arena::side::field::TRAILING_CHOICE`).
            #[::napi_derive::napi]
            pub const SIDE_FIELD_TRAILING_CHOICE: u32 = $crate::arena::side::field::TRAILING_CHOICE;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_TRAILING_CHOICE_VALUE: u32 = $crate::arena::side::field::TRAILING_CHOICE_VALUE;
            /// An opaque token's mark, a bit of the mask that takes no words
            /// (`arena::side::field::OPAQUE_TOKEN`).
            #[::napi_derive::napi]
            pub const SIDE_FIELD_OPAQUE_TOKEN: u32 = $crate::arena::side::field::OPAQUE_TOKEN;
            /// Whether a side record's `AT` is the text its record keeps, a
            /// bit of the mask that takes no words
            /// (`arena::side::field::KEEPS_TEXT`).
            #[::napi_derive::napi]
            pub const SIDE_FIELD_KEEPS_TEXT: u32 = $crate::arena::side::field::KEEPS_TEXT;
            /// The replacement table a changed record's side record names
            /// (`arena::side::field::TABLE`), in one word.
            #[::napi_derive::napi]
            pub const SIDE_FIELD_TABLE: u32 = $crate::arena::side::field::TABLE;
            /// The words of a replacement table, of one of its rows, and the
            /// bits a row's key gives its part (`arena::replacement`).
            #[::napi_derive::napi]
            pub const TABLE_WORDS: u32 = $crate::arena::replacement::TABLE_WORDS;
            #[::napi_derive::napi]
            pub const TABLE_ROW_WORDS: u32 = $crate::arena::replacement::ROW_WORDS;
            #[::napi_derive::napi]
            pub const TABLE_ROW_PART_BITS: u32 = $crate::arena::replacement::PART_BITS;
            /// A side record of rows' fields, each one's mask bit, and the
            /// words a site takes in its table (`arena::side::RowFields`).
            #[::napi_derive::napi]
            pub const SIDE_FIELD_NEXT: u32 = $crate::arena::side::field::NEXT;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_LEADING: u32 = $crate::arena::side::field::LEADING;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_TRAILING: u32 = $crate::arena::side::field::TRAILING;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_INNER: u32 = $crate::arena::side::field::INNER;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_SITES: u32 = $crate::arena::side::field::SITES;
            #[::napi_derive::napi]
            pub const SIDE_WORDS_SITE: u32 = $crate::arena::side::field::SITE_WORDS;
            /// The code a key word holds each side as
            /// (`TriviaSide::code`), and the bits a site's key gives its
            /// side, below its item (`RowFields::SIDE_BITS`).
            #[::napi_derive::napi]
            pub const SIDE_LEADING: u32 = $crate::trivia_table::TriviaSide::Leading.code();
            #[::napi_derive::napi]
            pub const SIDE_TRAILING: u32 = $crate::trivia_table::TriviaSide::Trailing.code();
            #[::napi_derive::napi]
            pub const SIDE_INNER: u32 = $crate::trivia_table::TriviaSide::Inner.code();
            #[::napi_derive::napi]
            pub const SIDE_SITE_SIDE_BITS: u32 = $crate::arena::side::RowFields::SIDE_BITS;
            /// A read's own side record's list of replaced ranges: its mask
            /// bit, the words of one entry, and its key word's layout
            /// (`arena::side::Replaced`).
            #[::napi_derive::napi]
            pub const SIDE_FIELD_REPLACED: u32 = $crate::arena::side::field::REPLACED;
            #[::napi_derive::napi]
            pub const SIDE_WORDS_REPLACED: u32 = $crate::arena::side::field::REPLACED_WORDS;
            #[::napi_derive::napi]
            pub const SIDE_REPLACED_SIDE_BITS: u32 = $crate::arena::side::Replaced::SIDE_BITS;
            #[::napi_derive::napi]
            pub const SIDE_REPLACED_SLOT: u32 = $crate::arena::side::Replaced::SLOT;
            #[::napi_derive::napi]
            pub const SIDE_REPLACED_SITE_SHIFT: u32 = $crate::arena::side::Replaced::SITE_SHIFT;
            /// A side record's fields after a list's settings, up to a parsed
            /// node's run, the words a slot entry takes and the one that holds
            /// its separator, a node's packed word's kind mask and its alias
            /// and record bits, and the words a run's row entry takes before
            /// its alias (`arena::side::field`, `arena::side::RUN_ROW_WORDS`).
            #[::napi_derive::napi]
            pub const SIDE_FIELD_FLANKS: u32 = $crate::arena::side::field::FLANKS;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_SLOTS: u32 = $crate::arena::side::field::SLOTS;
            #[::napi_derive::napi]
            pub const SIDE_WORDS_SLOT_ENTRY: u32 = $crate::arena::side::field::SLOT_ENTRY_WORDS;
            #[::napi_derive::napi]
            pub const SIDE_SLOT_ENTRY_SEPARATOR: u32 = $crate::arena::side::field::SLOT_ENTRY_SEPARATOR;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_PARENT: u32 = $crate::arena::side::field::PARENT;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_NODE: u32 = $crate::arena::side::field::NODE;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_DEPTH: u32 = $crate::arena::side::field::DEPTH;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_RUN: u32 = $crate::arena::side::field::RUN;
            #[::napi_derive::napi]
            pub const NODE_KIND_MASK: u32 = $crate::arena::side::field::NODE_KIND_MASK;
            #[::napi_derive::napi]
            pub const NODE_ALIASED: u32 = $crate::arena::side::field::NODE_ALIASED;
            #[::napi_derive::napi]
            pub const NODE_RECORD: u32 = $crate::arena::side::field::NODE_RECORD;
            #[::napi_derive::napi]
            pub const RUN_ROW_WORDS: u32 = $crate::arena::side::RUN_ROW_WORDS;
            /// The side field naming the site of the cell that names its
            /// record's own node (`arena::side::field`).
            #[::napi_derive::napi]
            pub const SIDE_FIELD_AT_SITE: u32 = $crate::arena::side::field::AT_SITE;
            #[::napi_derive::napi]
            pub const SIDE_WORDS_AT_SITE: u32 = $crate::arena::side::field::AT_SITE_WORDS;
            /// The field of a read's own side record that names the side
            /// record of its spans and positions, that one's positions, its
            /// first field, and the words of a position: the address of a
            /// value with a text of its own and its bytes in the source
            /// (`arena::SideRecord::positions`).
            #[::napi_derive::napi]
            pub const SIDE_FIELD_SPANS_AND_POSITIONS: u32 = $crate::arena::side::field::SPANS_AND_POSITIONS;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_POSITIONS: u32 = $crate::arena::side::field::POSITIONS;
            #[::napi_derive::napi]
            pub const SIDE_WORDS_POSITION: u32 = $crate::arena::side::field::POSITION_WORDS;
            /// A source entry's head bytes (`arena::source`).
            #[::napi_derive::napi]
            pub const SOURCE_HEAD_BYTES: u32 = $crate::arena::source::HEAD_BYTES;

            /// Whether the records a read of `source` leaves answer its nodes
            /// as the tree a parse of it gives does (`Engine::backer_parity`):
            /// `{ nodes, differing, first? }`, `first` an index in the tree. The read's records stay in the engine's arena. A
            /// diagnostic. Refuses an engine in use or disposed, and a
            /// read the model refuses.
            #[::napi_derive::napi(ts_args_type = "engine: object, source: string")]
            pub fn backer_parity(engine: &::napi::bindgen_prelude::External<EngineCell>, env: ::napi::Env, source: String) -> ::napi::Result<$crate::napi_engine::BackerParityRead> {
                let parity = {
                    let mut engine = engine.try_borrow_mut().map_err(|_| ::napi::Error::from_reason("the engine is in use"))?;
                    ::std::panic::catch_unwind(::std::panic::AssertUnwindSafe(|| engine.backer_parity::<$any>(&source)))
                        .map_err(|payload| ::napi::Error::from_reason($crate::panic_msg(&*payload, "backer parity panicked")))?
                        .map_err(::napi::Error::from_reason)?
                };
                $crate::napi_engine::report_built(&env, engine_of(engine)?.written())?;
                Ok($crate::napi_engine::BackerParityRead::new(parity))
            }

            /// The record at `address` of the built arena `owner` holds, a
            /// built one or one a read left, rendered as a render root whose
            /// `leading` and `trailing` edges have no neighbour, from the
            /// arena alone (`Engine::render_at`), with the sides `owner`
            /// holds: the engine that built the arena, which its records'
            /// side writes went to. Its options are `options` over this
            /// engine's; its layout's line breaks take their newline. `read` is the read the
            /// record's route starts at (`RouteRead`). Refuses an address
            /// naming no record its words admit, a read that did not write
            /// the record (`refuse_other_read`), a `source` no read wrote,
            /// and a record whose render refuses.
            #[::napi_derive::napi(ts_args_type = "engine: object, owner: object, address: number, leading: boolean, trailing: boolean, options: object | undefined | null, read: readonly [number, number] | undefined", ts_return_type = "string")]
            pub fn arena_render(engine: &::napi::bindgen_prelude::External<EngineCell>, owner: &::napi::bindgen_prelude::External<EngineCell>, address: f64, leading: bool, trailing: bool, options: Option<$options>, read: $crate::napi_engine::RouteRead) -> ::napi::Result<$crate::boundary::RenderedText> {
                let engine = engine_of(engine)?;
                let owner = engine_of(owner)?;
                let at = $crate::arena::Address($crate::napi_engine::checked_whole(address, "address")?);
                let changed = $crate::slot::ChangedEdges { leading, trailing };
                let chunks = owner.written().built();
                let built = chunks.readable().map_err(|e| ::napi::Error::from_reason(e.to_string()))?;
                $crate::napi_engine::refuse_other_read(built, read, at)?;
                let table = render_options(&engine, options)?;
                let canonical = ::std::panic::catch_unwind(::std::panic::AssertUnwindSafe(|| owner.render_at(built, at, changed, &table, false, $crate::napi_engine::admit_entry::<$grammar>)))
                    .map_err(|payload| ::napi::Error::from_reason($crate::panic_msg(&*payload, "arena_render panicked")))?
                    .map_err(|e| ::napi::Error::from_reason(format!("arena_render failed: {e}")))?;
                Ok($crate::boundary::RenderedText(canonical))
            }

            /// Runs `f` on the node the key `node` names (`NodeId::key`) in
            /// the read its route starts at (`supplied_read`): the
            /// tree over the read's records, made for this call, and the id
            /// the call gives the node. Refuses an engine already disposed, a
            /// number that is no key, a read no longer the one named, and a
            /// name the read holds no record of.
            fn with_read_node<R>(
                engine: &::napi::bindgen_prelude::External<EngineCell>,
                node: f64,
                read: $crate::napi_engine::RouteRead,
                f: impl FnOnce(&$crate::engine::Records<'_, $grammar>, $crate::types::NodeIndex) -> ::napi::Result<R>,
            ) -> ::napi::Result<R> {
                let engine = engine_of(engine)?;
                let name = $crate::napi_engine::named_key(node)?;
                let read = $crate::napi_engine::supplied_read(&engine, name, read)?;
                engine
                    .read_named(read, name, f)
                    .map_err(|e| ::napi::Error::from_reason(e.to_string()))?
                    .ok_or_else(|| ::napi::Error::from_reason(format!("the read at {} wrote no record at {}", read.at.0, name.address())))?
            }

            /// `renderAt` for the node a read left in the built arena that
            /// the key `node` names: rendered as a render root whose
            /// `leading` and `trailing` edges have no neighbour, under
            /// `options` over the engine's, from the arena alone; `templates`
            /// as `renderAt`. `read` is the read the node's route starts at
            /// (`RouteRead`). Refuses an engine already disposed, a number
            /// that is no key, a read no longer the one named or that did not
            /// write the name's record, a name no read's record holds, and a
            /// node whose render refuses.
            #[::napi_derive::napi(ts_args_type = "engine: object, node: number, leading: boolean, trailing: boolean, options: object | undefined | null, templates: boolean | undefined | null, read: readonly [number, number] | undefined", ts_return_type = "string")]
            #[allow(clippy::too_many_arguments, reason = "each parameter is one of the JavaScript call's arguments")]
            pub fn arena_render_at(engine: &::napi::bindgen_prelude::External<EngineCell>, node: f64, leading: bool, trailing: bool, options: Option<$options>, templates: Option<bool>, read: $crate::napi_engine::RouteRead) -> ::napi::Result<$crate::boundary::RenderedText> {
                let engine = engine_of(engine)?;
                let name = $crate::napi_engine::named_key(node)?;
                let built = engine.written().built();
                built.readable().map_err(|e| ::napi::Error::from_reason(e.to_string()))?;
                $crate::napi_engine::refuse_other_read(&built, read, $crate::arena::Address(name.address()))?;
                let refused = |e: $crate::arena::ArenaError| ::napi::Error::from_reason(format!("render_at failed: {e}"));
                let table = render_options(&engine, options)?;
                let changed = $crate::slot::ChangedEdges { leading, trailing };
                if name.site().is_none() {
                    let canonical = ::std::panic::catch_unwind(::std::panic::AssertUnwindSafe(|| engine.render_at(&built, $crate::arena::Address(name.address()), changed, &table, templates == Some(true), $crate::napi_engine::admit_entry::<$grammar>)))
                        .map_err(|payload| ::napi::Error::from_reason($crate::panic_msg(&*payload, "render_at panicked")))?
                        .map_err(|e| ::napi::Error::from_reason(format!("render_at failed: {e}")))?;
                    return Ok($crate::boundary::RenderedText(canonical));
                }
                let trees = $crate::engine::SourceRecords::new(&engine, &built, $crate::napi_engine::admit_entry::<$grammar>);
                let read = $crate::engine::ReadSources::over(&trees);
                let no_node = || ::napi::Error::from_reason(format!("no read wrote a node named {name:?}"));
                let at = $crate::slot::NodeIdOrCoordinate::NodeId { id: name, edges: None, changed, facet: None };
                read.holding(at).and_then(|tree| tree.index_named(name)).ok_or_else(no_node)?;
                let through = $crate::render::ThroughTemplates(&read);
                let sources: &dyn $crate::render::SourceTable = if templates == Some(true) { &through } else { &read };
                let ctx = $crate::prepare::RenderContext::new(&table, sources);
                let canonical = <$grammar as $crate::arena::RecordGrammar>::render_source(engine.grammar(), at, &ctx)
                    .map_err(|e| ::napi::Error::from_reason(format!("render_at failed: {e}")))?;
                Ok($crate::boundary::RenderedText(canonical))
            }

            /// `snapshotLayouts` for the node a read left that the key
            /// `node` names, as `[key, layout]` pairs in preorder, each
            /// node a record or a slot names by its key (`NodeId::key`). Refuses as
            /// `with_read_node` and as `snapshotLayouts`.
            #[::napi_derive::napi(ts_return_type = "[number, object][]")]
            pub fn arena_snapshot_layouts(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, node: f64, holder_byte: Option<f64>, #[napi(ts_arg_type = "readonly [number, number] | undefined")] read: $crate::napi_engine::RouteRead) -> ::napi::Result<Vec<(f64, Box<$crate::layout::NodeLayout<<$grammar as $crate::engine::EngineGrammar>::Trivia>>)>> {
                let holder_byte = holder_byte.map(|byte| $crate::napi_engine::checked_whole::<u32>(byte, "holderByte")).transpose()?;
                with_read_node(engine, node, read, |tree, index| {
                    Ok($crate::napi_engine::answered(tree, index, "snapshot panicked", || tree.snapshot_layouts(index, holder_byte))?
                        .into_iter()
                        .filter_map(|(index, layout)| $crate::napi_engine::node_key(tree, index).map(|key| (key, layout)))
                        .collect())
                })
            }

            /// The bytes of the unit the key `node` names, a site of a
            /// record the read `read` left (as `with_read_node` takes it), in
            /// that read's source, as `{ start, end }`. Refuses an engine
            /// already disposed, a number that is no key, a read no longer
            /// the one named, a name whose record lies outside it, and a site
            /// the source's parse finds no unit at.
            #[::napi_derive::napi(ts_return_type = "import('@sittir/types').ByteSpan")]
            pub fn read_unit_span(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, node: f64, #[napi(ts_arg_type = "readonly [number, number] | undefined")] read: $crate::napi_engine::RouteRead) -> ::napi::Result<$crate::types::Span> {
                let engine = engine_of(engine)?;
                let name = $crate::napi_engine::named_key(node)?;
                let read = $crate::napi_engine::supplied_read(&engine, name, read)?;
                engine.read_unit_span(read, name).map_err(|e| ::napi::Error::from_reason(e.to_string()))
            }

            /// `slotLayouts` for the node a read left that the key `node` names.
            #[::napi_derive::napi(ts_return_type = "import('@sittir/types').SlotLayoutWire[]")]
            pub fn arena_slot_layouts(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, node: f64, #[napi(ts_arg_type = "readonly [number, number] | undefined")] read: $crate::napi_engine::RouteRead) -> ::napi::Result<Vec<$crate::layout::SlotLayout>> {
                with_read_node(engine, node, read, |tree, index| Ok(tree.slot_layouts(index)))
            }

            /// `storedLayout` for the records of the source of the node a read
            /// left that the key `node` names: `{ slots }`. A diagnostic.
            #[::napi_derive::napi(ts_return_type = "{ slots: number }")]
            pub fn arena_stored_layout(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, node: f64, #[napi(ts_arg_type = "readonly [number, number] | undefined")] read: $crate::napi_engine::RouteRead) -> ::napi::Result<$crate::layout::StoredLayout> {
                with_read_node(engine, node, read, |tree, _| Ok(tree.stored_layout()))
            }

            /// `slotSeparator` for the node a read left that the key `node` names.
            #[::napi_derive::napi(ts_return_type = "import('../src/types.ts').TSKindId | null")]
            pub fn arena_slot_separator(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, node: f64, #[napi(ts_arg_type = "readonly [number, number] | undefined")] read: $crate::napi_engine::RouteRead) -> ::napi::Result<Option<$crate::types::KindId>> {
                with_read_node(engine, node, read, |tree, index| Ok(tree.slot_separator(index)))
            }

            /// `isEmpty` for the node a read left that the key `node` names.
            #[::napi_derive::napi]
            pub fn arena_is_empty(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, node: f64, #[napi(ts_arg_type = "readonly [number, number] | undefined")] read: $crate::napi_engine::RouteRead) -> ::napi::Result<bool> {
                with_read_node(engine, node, read, |tree, index| Ok(tree.is_empty(index)))
            }

            /// `descendants` for a node a read left records of in the built
            /// arena: `from` names it past the call (JSON, see
            /// `query::NamedAddress`), and the batch names each node it
            /// finds and its start the same way (`query::NamedBatch`), with
            /// the route from the start to each (`query::BatchRoutes`), as
            /// JSON `{ items, resume, origin, prefixes, routes }`. `read` is
            /// the read the node's route starts at (`supplied_read`).
            /// Refuses an engine already disposed, a read no longer live, a
            /// name of a record it did not leave, and a plan whose pattern
            /// the native matcher cannot compile.
            #[::napi_derive::napi]
            #[allow(clippy::too_many_arguments, reason = "each parameter is one of the JavaScript call's arguments")]
            pub fn arena_descendants(
                #[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>,
                from: String,
                #[napi(ts_arg_type = "Array<import('../src/types.ts').TSKindId> | undefined | null")] kinds: Option<Vec<$crate::types::KindId>>,
                resume: Option<Vec<$crate::types::ChildPosition>>,
                limit: f64,
                plan: Option<String>,
                depth: Option<f64>,
                #[napi(ts_arg_type = "readonly [number, number] | undefined")] read: $crate::napi_engine::RouteRead,
            ) -> ::napi::Result<String> {
                let engine = engine_of(engine)?;
                let limit: u32 = $crate::napi_engine::checked_whole(limit, "limit")?;
                let depth = depth.map(|levels| $crate::napi_engine::checked_whole::<u32>(levels, "depth")).transpose()?;
                let plan = plan.map(|json| $crate::napi_engine::compile_plan(&json)).transpose()?;
                let from: $crate::query::NamedAddress = ::serde_json::from_str(&from).map_err(|e| ::napi::Error::from_reason(format!("not a node address: {e}")))?;
                let read = $crate::napi_engine::supplied_read(&engine, from.name(), read)?;
                let batch = engine
                    .descendants_of(read, from, &kinds.unwrap_or_default(), plan.as_ref(), resume.as_deref(), limit.max(1), depth)
                    .map_err(::napi::Error::from_reason)?;
                ::serde_json::to_string(&batch).map_err(|e| ::napi::Error::from_reason(e.to_string()))
            }

            /// `planHolds` for nodes a read left records of in the built
            /// arena: `addresses` (a JSON array of `query::NamedAddress`)
            /// names each past the call, all in `read`, the read their
            /// routes start at (`supplied_read`). Refuses an engine already
            /// disposed, a read no longer live, a name of a record it did
            /// not leave, and a plan whose pattern the native matcher cannot
            /// compile.
            #[::napi_derive::napi]
            pub fn arena_plan_holds(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, addresses: String, plan: String, #[napi(ts_arg_type = "readonly [number, number] | undefined")] read: $crate::napi_engine::RouteRead) -> ::napi::Result<Vec<bool>> {
                let engine = engine_of(engine)?;
                let plan = $crate::napi_engine::compile_plan(&plan)?;
                let addresses: Vec<$crate::query::NamedAddress> = ::serde_json::from_str(&addresses).map_err(|e| ::napi::Error::from_reason(e.to_string()))?;
                let Some(first) = addresses.first() else { return Ok(Vec::new()) };
                let read = $crate::napi_engine::supplied_read(&engine, first.name(), read)?;
                engine.plan_holds_of(read, &addresses, &plan).map_err(::napi::Error::from_reason)
            }

            /// Chunk `chunk` of the built arena, which a read wrote into, with
            /// no copy: for a chunk of its records, `data`, a `Uint32Array`
            /// over every word of it; for a `TextRef` chunk, `refs`; and
            /// `meta`, a `Uint8Array` over its meta, as `arenaWords` answers a
            /// chunk. A chunk of its sources lends its meta alone: its text
            /// crosses through `readEntryText`. Null for a chunk no read
            /// wrote. A chunk's memory never moves while the
            /// chunk lives, so a view taken once stays good and shows every
            /// later write: the entries a later read appends past an earlier
            /// one's in the open chunk they share, and a word written in
            /// place, such as a read's list of replaced ranges. A reader
            /// keeps no copy of such a word. Freeing the chunk, or disposing
            /// the engine, detaches both. Refuses an engine already disposed
            /// and a runtime that does not allow external array buffers.
            #[::napi_derive::napi(ts_return_type = "{ allocation: number; data: Uint32Array; meta: Uint8Array } | { allocation: number; refs: Uint32Array; meta: Uint8Array } | { allocation: number; meta: Uint8Array } | null")]
            pub fn read_words(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, env: ::napi::Env, chunk: f64) -> ::napi::Result<Option<$crate::napi_engine::Made>> {
                let engine = engine_of(engine)?;
                let chunk: u32 = $crate::napi_engine::checked_whole(chunk, "chunk")?;
                $crate::napi_engine::read_chunk(&env, engine.written(), chunk)
            }

            /// The bytes of a built arena entry, optionally limited to a
            /// UTF-8 span. For a sequence of nearby reads, `limit` lets the
            /// returned span extend to the last character boundary at or
            /// before that byte, without relaxing either requested bound.
            /// Refuses an engine already disposed and an address naming no
            /// entry the arena holds.
            #[::napi_derive::napi(ts_return_type = "string")]
            pub fn read_entry_text(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, env: ::napi::Env, entry: f64, start: Option<f64>, end: Option<f64>, limit: Option<f64>) -> ::napi::Result<$crate::napi_engine::Made> {
                let engine = engine_of(engine)?;
                let entry = $crate::arena::Address($crate::napi_engine::checked_whole(entry, "entry")?);
                $crate::napi_engine::entry_text(&env, engine.written(), entry, start, end, limit)
            }

            /// Parse `source` with `engine` and keep no tree: the read
            /// leaves the source's text and every node's record in the
            /// engine's built arena (`Engine::parse_records`), adopting the
            /// source's style when `options` asks. As JSON `{ root, source,
            /// length, read, errors }`: the address of the root's record, null
            /// when its reader writes none; the address of the source's entry
            /// and the bytes its text takes; the address of the read's own
            /// side record; and its error regions. Refuses an engine in use, a parse that fails,
            /// and what the read or the arena refuses.
            #[::napi_derive::napi]
            pub fn parse_records(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, env: ::napi::Env, #[napi(ts_arg_type = "string | object")] mut source: $crate::napi_engine::ParseInput, options: Option<NativeParseOptions>) -> ::napi::Result<String> {
                let source = $crate::napi_engine::parse_input(&mut source)?;
                let parsed = engine
                    .try_borrow_mut()
                    .map_err(|_| ::napi::Error::from_reason("the engine is in use"))?
                    .parse_records::<$any>(&source)
                    .map_err(::napi::Error::from_reason)?;
                let root = match parsed.root {
                    Some(at) => {
                        let owner = engine_of(engine)?;
                        let built = owner.written().built();
                        $crate::arena::ArenaRead::header_kind(&*built, at).map_err(|e| ::napi::Error::from_reason(e.to_string()))?
                    }
                    None => $crate::types::KindId::ERROR,
                };
                engine.adopt(&source, root, options)?;
                $crate::napi_engine::report_built(&env, engine_of(engine)?.written())?;
                Ok(::serde_json::json!({
                    "root": parsed.root.map(|at| at.0),
                    "source": parsed.source.0,
                    "length": source.len(),
                    "read": parsed.read.0,
                    "allocation": parsed.allocation.0,
                    "errors": parsed.errors,
                })
                .to_string())
            }

            /// `arena_render`'s text written to `path` (`save_rendered`),
            /// answering whether it wrote.
            #[::napi_derive::napi(ts_args_type = "engine: object, owner: object, address: number, leading: boolean, trailing: boolean, path: string, create: boolean, options: object | undefined | null, read: readonly [number, number] | undefined")]
            #[allow(clippy::too_many_arguments, reason = "each parameter is one of the JavaScript call's arguments")]
            pub fn arena_render_to_file(engine: &::napi::bindgen_prelude::External<EngineCell>, owner: &::napi::bindgen_prelude::External<EngineCell>, address: f64, leading: bool, trailing: bool, path: String, create: bool, options: Option<$options>, read: $crate::napi_engine::RouteRead) -> ::napi::Result<bool> {
                let rendered = arena_render(engine, owner, address, leading, trailing, options, read)?;
                $crate::napi_engine::save_rendered(&path, &rendered.0, create)
            }

            /// The lone built leaf of `kind` whose `TextRef` the built
            /// arena `owner` holds at `text`, rendered as a render root whose
            /// `leading` and `trailing` edges have no neighbour, under
            /// `options` over this engine's, with `sides`, the sides the
            /// leaf holds (`{ leading?, trailing?, inner? }`), each the cells
            /// its entries are kept as in `owner`'s arena, whose counts the
            /// caller holds through the call: a root has no site in the
            /// store. Refuses a kind no node of the grammar is written as,
            /// a `TextRef` of another kind or naming no text the arena's pool
            /// holds, a side by any other name, a cell that is no side's entry, and a
            /// leaf whose render refuses.
            #[allow(clippy::too_many_arguments, reason = "each parameter is one of the JavaScript call's arguments")]
            #[::napi_derive::napi(ts_args_type = "engine: object, owner: object, kind: number, text: number, sides: { leading?: readonly number[], trailing?: readonly number[], inner?: readonly number[] } | undefined | null, leading: boolean, trailing: boolean, options?: object | undefined | null", ts_return_type = "string")]
            pub fn render_built_leaf(
                engine: &::napi::bindgen_prelude::External<EngineCell>,
                owner: &::napi::bindgen_prelude::External<EngineCell>,
                kind: u32,
                text: u32,
                sides: Option<::std::collections::HashMap<String, Vec<u32>>>,
                leading: bool,
                trailing: bool,
                options: Option<$options>,
            ) -> ::napi::Result<$crate::boundary::RenderedText> {
                let engine = engine_of(engine)?;
                let owner = engine_of(owner)?;
                let kind = $crate::types::KindId(u16::try_from(kind).map_err(|_| ::napi::Error::from_reason(format!("kind {kind} is wider than a kind")))?);
                let table = render_options(&engine, options)?;
                let sides = sides.into_iter().flatten().map(|(side, cells)| Ok(($crate::napi_engine::trivia_side_from_wire(&side)?, cells))).collect::<::napi::Result<Vec<_>>>()?;
                let root = owner.written().root_leaf(sides).map_err(|e| ::napi::Error::from_reason(e.to_string()))?;
                let canonical = {
                    let chunks = owner.written().built();
                    chunks.readable().map_err(|e| ::napi::Error::from_reason(e.to_string())).and_then(|built| {
                        let changed = $crate::slot::ChangedEdges { leading, trailing };
                        ::std::panic::catch_unwind(::std::panic::AssertUnwindSafe(|| owner.render_built_leaf(built, kind, $crate::arena::Address(text), &root, changed, &table, $crate::napi_engine::admit_entry::<$grammar>)))
                            .map_err(|payload| ::napi::Error::from_reason($crate::panic_msg(&*payload, "render_built_leaf panicked")))?
                            .map_err(|e| ::napi::Error::from_reason(format!("render_built_leaf failed: {e}")))
                    })
                };
                Ok($crate::boundary::RenderedText(canonical?))
            }

            /// `render_built_leaf`'s text written to `path`
            /// (`save_rendered`), answering whether it wrote.
            #[allow(clippy::too_many_arguments, reason = "each parameter is one of the JavaScript call's arguments")]
            #[::napi_derive::napi(ts_args_type = "engine: object, owner: object, kind: number, text: number, sides: { leading?: readonly number[], trailing?: readonly number[], inner?: readonly number[] } | undefined | null, leading: boolean, trailing: boolean, path: string, create: boolean, options?: object | undefined | null")]
            pub fn render_built_leaf_to_file(
                engine: &::napi::bindgen_prelude::External<EngineCell>,
                owner: &::napi::bindgen_prelude::External<EngineCell>,
                kind: u32,
                text: u32,
                sides: Option<::std::collections::HashMap<String, Vec<u32>>>,
                leading: bool,
                trailing: bool,
                path: String,
                create: bool,
                options: Option<$options>,
            ) -> ::napi::Result<bool> {
                let rendered = render_built_leaf(engine, owner, kind, text, sides, leading, trailing, options)?;
                $crate::napi_engine::save_rendered(&path, &rendered.0, create)
            }

            /// A new chunk of `length` words of the built arena this
            /// engine's builders write, zeroed: `{ chunk, allocation, data,
            /// meta, freed, sealed }`, its number, the allocation identity
            /// that hand-out of the number took, a `Uint32Array` over its
            /// native memory, which the builders write records into, a
            /// `Uint8Array` over its counts' meta (`count`), the chunks
            /// freed since the last chunk was made, and the chunk this one
            /// sealed with a `Uint8Array` over its meta, now sized for the
            /// entries it holds, the old one detached. `own`, a chunk one
            /// entry takes whole, which seals none and leaves the open one
            /// open (`ArenaChunks::alloc_own_words`). A trivia entry this
            /// engine's store answers renders from it. Refuses an empty
            /// chunk, a shared one past a chunk's words, an engine already
            /// disposed, and a runtime that does not allow external array
            /// buffers.
            #[::napi_derive::napi(ts_return_type = "{ chunk: number; allocation: number; data: Uint32Array; meta: Uint8Array; freed: number[]; sealed?: { chunk: number; meta: Uint8Array } }")]
            pub fn arena_words(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, env: ::napi::Env, length: f64, own: bool) -> ::napi::Result<$crate::napi_engine::Made> {
                let engine = engine_of(engine)?;
                let length: u32 = $crate::napi_engine::checked_whole(length, "length")?;
                $crate::napi_engine::built_chunk(&env, engine.written(), $crate::arena::ChunkKind::Words, length, own)
            }

            /// The chunk of the built arena's strings that builders append
            /// text to, with at least `least` bytes past those written into
            /// it: the open one while it has the room, else a new one
            /// native sizes. Answered as `arenaWords` answers a chunk of
            /// words, its `data` a `Uint8Array`; its meta holds the cell
            /// count, then the bytes written, where the next entry goes.
            #[::napi_derive::napi(ts_return_type = "{ chunk: number; allocation: number; data: Uint8Array; meta: Uint8Array; freed: number[] }")]
            pub fn arena_bytes(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, env: ::napi::Env, least: f64) -> ::napi::Result<$crate::napi_engine::Made> {
                let engine = engine_of(engine)?;
                let least: u32 = $crate::napi_engine::checked_whole(least, "least")?;
                $crate::napi_engine::built_chunk(&env, engine.written(), $crate::arena::ChunkKind::Strings, least, false)
            }

            /// The `TextRef` chunk builders append their leaves' whole
            /// `TextRef`s to, with at least `least` words past those written
            /// into it: the open one while it has the room, else a new one.
            /// Answered as `arenaWords` answers a chunk of words; its meta
            /// holds the chunk's count, then the words written, where the
            /// next `TextRef` goes.
            #[::napi_derive::napi(ts_return_type = "{ chunk: number; allocation: number; data: Uint32Array; meta: Uint8Array; freed: number[] }")]
            pub fn arena_text_refs(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, env: ::napi::Env, least: f64) -> ::napi::Result<$crate::napi_engine::Made> {
                let engine = engine_of(engine)?;
                let least: u32 = $crate::napi_engine::checked_whole(least, "least")?;
                $crate::napi_engine::built_chunk(&env, engine.written(), $crate::arena::ChunkKind::TextRefs, least, false)
            }

            /// Takes `more` counts more of the built entry at `address`,
            /// whose count saturated. Refuses an address no entry starts at
            /// and a count that has not saturated.
            #[::napi_derive::napi]
            pub fn arena_bump(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, address: f64, more: f64) -> ::napi::Result<()> {
                let engine = engine_of(engine)?;
                let address = $crate::arena::Address($crate::napi_engine::checked_whole(address, "address")?);
                let more = $crate::napi_engine::checked_whole(more, "count")?;
                engine.written().built_mut().bump(address, more).map_err(|e| ::napi::Error::from_reason(e.to_string()))?;
                Ok(())
            }

            /// Releases each entry `batch` names, as pairs of its address,
            /// a builder's or a read's, and its form: a record (`held` 0), a
            /// run (1), a side record (2) or a `TextRef` or pool entry (3), with
            /// `HELD_DROPPED` set beside it when the caller already dropped
            /// the entry's count to zero. Any other entry gives back one
            /// count. An entry whose count reaches zero releases what it
            /// holds, and a chunk left holding nothing live is freed and its
            /// buffers detached. Refuses a batch of an odd length and an
            /// unknown form before releasing any entry; otherwise releases
            /// every entry and refuses with the first of a count below zero,
            /// an address no entry starts at, and an engine already disposed.
            /// Answers the chunks freed since JavaScript was last told, a
            /// read's or a builder's, or null when there are none; a refused
            /// batch answers none and leaves them to be told next.
            #[::napi_derive::napi]
            pub fn arena_release(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, env: ::napi::Env, batch: ::napi::bindgen_prelude::Float64Array) -> ::napi::Result<Option<Vec<u32>>> {
                let engine = engine_of(engine)?;
                let entries = $crate::napi_engine::released_entries(&batch)?;
                let released = engine.written().release_batch(entries).map_err(|e| ::napi::Error::from_reason(e.to_string()));
                $crate::napi_engine::settle(&env, engine.written())?;
                released?;
                Ok($crate::napi_engine::take_freed(engine.written()))
            }

            /// Copies what each pair of `batch` names, a cell and its form, a
            /// record's (`held` 0) or a run's (1), with every record, run and
            /// side record under it, and puts the copy's cell in its source's
            /// place. The records of one parsed tree are copied together and
            /// share nothing with it but the source. Four words before the
            /// pairs say where to write what builders placed: the words chunk
            /// they append to, its first free word, how many of its blocks are
            /// ranked, and 1 for a batch that goes on; the word and the blocks
            /// are moved on past what the call placed. Answers 0 once every
            /// copy is whole, else the words the next entry needs: the same
            /// batch then goes on in a chunk with that room, and for
            /// `longRunWords` or more in one of just that length. A cell whose
            /// copy is not begun is 0, and each other holds a count, also when
            /// the call refuses a batch of an odd length, an unknown form or a
            /// released record. An engine already disposed refuses, the batch
            /// left as it was.
            #[::napi_derive::napi]
            pub fn arena_copy(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, env: ::napi::Env, batch: ::napi::bindgen_prelude::Uint32ArraySlice) -> ::napi::Result<u32> {
                $crate::napi_engine::arena_copy(&env, engine_of(engine)?.written(), batch)
            }

            /// The changed records the last batch of copies copied, each one's
            /// address and then its copy's, whose side record names the
            /// replacement table of its source's: the table has no rows of the
            /// copy.
            #[::napi_derive::napi]
            pub fn arena_copied_changed(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>) -> ::napi::Result<Vec<u32>> {
                Ok($crate::napi_engine::arena_copied_changed(engine_of(engine)?.written()))
            }

            /// The bytes the built arena's chunks take, and of them the
            /// bytes their counts take: `{ chunks, counts }`. A diagnostic.
            #[::napi_derive::napi(ts_return_type = "{ chunks: number; counts: number; live: number }")]
            pub fn arena_memory(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineCell>, env: ::napi::Env) -> ::napi::Result<$crate::napi_engine::Made> {
                let engine = engine_of(engine)?;
                $crate::napi_engine::arena_memory(&env, engine.written())
            }

            /// Refuses, by name, a runtime that does not allow external
            /// array buffers, which arena node storage reads every chunk
            /// through.
            #[::napi_derive::napi]
            pub fn external_buffers(env: ::napi::Env) -> ::napi::Result<()> {
                $crate::napi_engine::check_external_buffers(&env)
            }
        }
    };
}

/// Take a JavaScript number that is meant to be an index, or say why it is not.
///
/// Rust's `as` cast is saturating: `NaN as u64` is 0, and so is any negative.
/// Left to the cast, a nonsense handle would name tree 0 node 0 — the root —
/// and be answered as though it were a real request. Every rejection here is a
/// value that would otherwise have been silently rounded into a valid one.
pub fn checked_index(value: f64, label: impl std::fmt::Display) -> napi::Result<u64> {
    use crate::types::NotWhole;
    crate::types::exact_whole(value).map_err(|why| {
        napi::Error::from_reason(match why {
            NotWhole::NotFinite => format!("{label} must be a finite number"),
            NotWhole::Negative => format!("{label} must not be negative (got {value})"),
            NotWhole::Fraction => format!("{label} must be a whole number (got {value})"),
            NotWhole::BeyondExact => format!("{label} {value} is beyond the exact-integer range"),
        })
    })
}

/// A JavaScript number that is meant to be a whole number of `T`: checked as
/// `checked_index` checks it, then in `T`'s width. napi's own integer readers
/// wrap a negative, truncate a fraction and read `NaN` as 0, so every whole
/// number crossing in is read as a double and narrowed here.
pub fn checked_whole<T: TryFrom<u64>>(value: f64, label: impl std::fmt::Display) -> napi::Result<T> {
    let whole = checked_index(value, &label)?;
    T::try_from(whole).map_err(|_| napi::Error::from_reason(format!("{label} {whole} does not fit a {}", std::any::type_name::<T>())))
}

/// A validated UTF-8 snapshot. Ordinary reads move its allocation into the
/// parse call. Only an interceptor may need to borrow it again afterwards.
pub struct FileSource {
    text: Option<String>,
    retain: bool,
}

impl FileSource {
    /// The original file text, while the snapshot is available.
    ///
    /// # Errors
    ///
    /// A one-use snapshot that has already been consumed.
    pub fn text(&self) -> napi::Result<&str> {
        self.text.as_deref().ok_or_else(consumed_source)
    }
}

fn consumed_source() -> napi::Error {
    napi::Error::from_reason("the native source has already been consumed")
}

/// Load a snapshot of the file at a path, or of a copy of the bytes, without
/// making a JavaScript string of it.
///
/// # Errors
///
/// An unreadable or invalid UTF-8 source.
pub fn read_source(from: &napi::Either<String, napi::bindgen_prelude::Uint8Array>, retain: bool) -> napi::Result<napi::bindgen_prelude::External<FileSource>> {
    let text = match from {
        napi::Either::A(path) => crate::file_io::read_source(std::path::Path::new(path)).map_err(|error| error.to_string()),
        napi::Either::B(bytes) => String::from_utf8(bytes.to_vec()).map_err(|error| format!("the source is not valid UTF-8 (byte {})", error.utf8_error().valid_up_to())),
    }
    .map_err(napi::Error::from_reason)?;
    let size = if retain { text.capacity() } else { 0 };
    Ok(napi::bindgen_prelude::External::new_with_size_hint(FileSource { text: Some(text), retain }, size))
}

/// The two inputs accepted by both parse paths.
pub type ParseInput = napi::Either<String, napi::bindgen_prelude::ExternalRef<FileSource>>;

/// Borrow a string or take the bytes of a one-use file snapshot.
///
/// # Errors
///
/// A one-use snapshot that has already been consumed.
pub fn parse_input(source: &mut ParseInput) -> napi::Result<std::borrow::Cow<'_, str>> {
    use std::borrow::Cow;
    match source {
        napi::Either::A(text) => Ok(Cow::Borrowed(text)),
        napi::Either::B(file) => {
            if file.retain {
                file.text().map(Cow::Borrowed)
            } else {
                file.text.take().map(Cow::Owned).ok_or_else(consumed_source)
            }
        }
    }
}

/// `text` written to `path` by the one writer (`file_io::write_file`): a new
/// file when `create`, refusing a file at the path, and otherwise a
/// replacement that leaves a file already holding `text` untouched. The file
/// holds the bytes as rendered, unchecked. Answers whether it wrote; a
/// refusal carries the writer's message, which names the path.
pub fn save_rendered(path: &str, text: &[u8], create: bool) -> napi::Result<bool> {
    let mode = if create { crate::file_io::WriteMode::CreateNew } else { crate::file_io::WriteMode::Replace };
    crate::file_io::write_file(std::path::Path::new(path), text, mode).map_err(|error| napi::Error::from_reason(error.to_string()))
}

/// A `where` plan from its JSON (`query::PlanSpec`), compiled; a pattern the
/// native matcher cannot compile is refused.
pub fn compile_plan(json: &str) -> napi::Result<crate::query::Plan> {
    serde_json::from_str::<crate::query::PlanSpec>(json)
        .map_err(|e| e.to_string())
        .and_then(crate::query::Plan::compile)
        .map_err(napi::Error::from_reason)
}

/// A node's address from its JSON (`query::Address`).
pub fn address_from_json(json: &str) -> napi::Result<crate::query::Address> {
    serde_json::from_str(json).map_err(|e| napi::Error::from_reason(format!("not a node address: {e}")))
}

/// A read's depth from its wire form: absent is one level,
/// `Infinity` every level, and anything else must be a whole number of
/// levels, at least one.
pub fn depth_from_wire(depth: Option<f64>) -> napi::Result<crate::read::Depth> {
    let Some(levels) = depth else {
        return Ok(crate::read::Depth::ONE);
    };
    if levels == f64::INFINITY {
        return Ok(crate::read::Depth::All);
    }
    crate::types::exact_whole(levels)
        .ok()
        .and_then(|whole| u32::try_from(whole).ok())
        .and_then(std::num::NonZeroU32::new)
        .map(crate::read::Depth::Levels)
        .ok_or_else(|| napi::Error::from_reason(format!("depth {levels} is not a whole number of levels (at least 1) or Infinity")))
}

/// What the live trees hold natively and what their reports have told V8
/// (`tree_memory`), in bytes.
#[napi_derive::napi(object)]
pub struct TreeMemory {
    pub trees: u32,
    pub counted: f64,
    pub reported: f64,
}

impl TreeMemory {
    #[must_use]
    #[allow(clippy::cast_precision_loss, reason = "a byte count below 2^53, which a double holds exactly")]
    pub fn new(trees: usize, counted: usize, reported: i64) -> Self {
        Self { trees: crate::types::narrow(trees), counted: counted as f64, reported: reported as f64 }
    }
}

/// What `backerParity` answers: the nodes compared, how many differ, and the
/// first that does.
#[cfg(feature = "arena")]
#[napi_derive::napi(object)]
pub struct BackerParityRead {
    pub nodes: u32,
    pub differing: u32,
    pub first: Option<u32>,
}

#[cfg(feature = "arena")]
impl BackerParityRead {
    #[must_use]
    pub fn new(parity: crate::arena::BackerParity) -> Self {
        let crate::arena::BackerParity { nodes, differing, first } = parity;
        Self { nodes, differing, first }
    }
}

/// The value `gap_kind_word` answers for a gap the grammar has no member
/// for: no kind id is this wide.
pub const LAYOUT_GAP_NONE: u32 = u32::MAX;

/// The kind id `G` gives the gap `gap` (`WhitespaceTable::gap_kind`), else
/// `LAYOUT_GAP_NONE`.
#[must_use]
pub const fn gap_kind_word<G: crate::engine::EngineGrammar>(gap: crate::layout_kinds::LayoutKinds) -> u32 {
    match G::WHITESPACE.gap_kind(gap) {
        #[allow(clippy::cast_lossless, reason = "a const fn cannot call From")]
        Some(kind) => kind.0 as u32,
        None => LAYOUT_GAP_NONE,
    }
}

/// A trivia side's wire name (`trivia_side_from_wire`).
#[must_use]
pub fn trivia_side_to_wire(side: crate::trivia_table::TriviaSide) -> &'static str {
    use crate::trivia_table::TriviaSide;
    match side {
        TriviaSide::Leading => "leading",
        TriviaSide::Trailing => "trailing",
        TriviaSide::Inner => "inner",
    }
}

/// A trivia side from its wire name: `leading`, `trailing` or `inner`.
pub fn trivia_side_from_wire(side: &str) -> napi::Result<crate::trivia_table::TriviaSide> {
    use crate::trivia_table::TriviaSide;
    match side {
        "leading" => Ok(TriviaSide::Leading),
        "trailing" => Ok(TriviaSide::Trailing),
        "inner" => Ok(TriviaSide::Inner),
        other => Err(napi::Error::from_reason(format!("{other:?} is not a trivia side (leading, trailing or inner)"))),
    }
}

/// Refuses an index that names no node of `parsed`, by its stamped node
/// count (`ParsedTree::names`), without moving to it.
pub fn check_node<G: crate::engine::EngineGrammar>(parsed: &crate::ParsedTree<G>, index: crate::types::NodeIndex) -> napi::Result<()> {
    if parsed.names(index) {
        Ok(())
    } else {
        Err(no_node(parsed, index))
    }
}

/// The refusal for an index that names no node of `parsed`.
#[must_use]
pub fn no_node<G: crate::engine::EngineGrammar, B: crate::engine::Backing<G>>(parsed: &B, index: crate::types::NodeIndex) -> napi::Error {
    let holder = parsed.handle_tree().map_or_else(|| "its source".to_owned(), |tree| format!("tree {tree}"));
    napi::Error::from_reason(format!("index {index} names no node of {holder}"))
}

/// What `read` answers for the node at `index` of `parsed`
/// (`ParsedTree::read_node`): the node, or the `ERROR` holding it, refused as
/// `answered` refuses.
///
/// # Errors
///
/// Those refusals.
pub fn node_or_error<G: crate::engine::EngineGrammar, T>(
    parsed: &crate::ParsedTree<G>,
    index: crate::types::NodeIndex,
    what: &str,
    read: impl FnOnce() -> Option<Result<crate::engine::NodeRead<T>, crate::read::ReadError>>,
) -> napi::Result<napi::Either<T, crate::ErrorRead>> {
    Ok(match answered(parsed, index, what, read)? {
        crate::engine::NodeRead::Node(node) => napi::Either::A(node),
        crate::engine::NodeRead::Error(error) => napi::Either::B(error),
    })
}

/// What `answer` gives for the node at `index` of `parsed`. Refuses an index
/// naming no node of the tree, an answer that panicked (`what`), and a node
/// the model refuses, naming the kind, the child and the index.
///
/// # Errors
///
/// Those refusals.
pub fn answered<G: crate::engine::EngineGrammar, B: crate::engine::Backing<G>, T>(
    parsed: &B,
    index: crate::types::NodeIndex,
    what: &str,
    answer: impl FnOnce() -> Option<Result<T, crate::read::ReadError>>,
) -> napi::Result<T> {
    let answer = std::panic::catch_unwind(std::panic::AssertUnwindSafe(answer)).map_err(|payload| napi::Error::from_reason(crate::panic_msg(&*payload, what)))?;
    answer.ok_or_else(|| no_node(parsed, index))?.map_err(|refusal| napi::Error::from_reason(refusal.describe(&G::kind_name)))
}

/// The refusal for an address into a tree this thread does not hold.
#[must_use]
pub fn tree_not_live(tree_id: crate::types::TreeId) -> napi::Error {
    napi::Error::from_reason(format!(
        "tree {tree_id} is not live (never parsed on this thread, or already released)"
    ))
}

/// An element of an arena chunk: its Rust type, paired with the typed array
/// JavaScript reads it through.
pub trait ChunkElement: Copy {
    const TYPE: napi::sys::napi_typedarray_type;
}

impl ChunkElement for u32 {
    const TYPE: napi::sys::napi_typedarray_type = napi::sys::TypedarrayType::uint32_array;
}

impl ChunkElement for u8 {
    const TYPE: napi::sys::napi_typedarray_type = napi::sys::TypedarrayType::uint8_array;
}

/// The refusal of a runtime that does not allow external array buffers,
/// such as Electron's sandboxed renderer under V8's memory cage.
pub const EXTERNAL_BUFFERS_REFUSED: &str = "arena node storage needs external array buffers, which this runtime does not allow; use nodeStorage: 'object'";

/// A weak reference to a JavaScript value: it does not keep the value
/// alive, and reads as nothing once the value is collected.
#[cfg(feature = "arena")]
struct WeakValue(napi::sys::napi_ref);

// SAFETY: as `napi::Ref` is: a reference is made, read and deleted only on
// the JavaScript thread, each inside a call that hands over its `env`.
#[cfg(feature = "arena")]
unsafe impl Send for WeakValue {}
// SAFETY: as above; a shared reference reads nothing outside such a call.
#[cfg(feature = "arena")]
unsafe impl Sync for WeakValue {}

#[cfg(feature = "arena")]
impl WeakValue {
    fn new(env: &napi::Env, value: napi::sys::napi_value) -> napi::Result<Self> {
        let mut raw = std::ptr::null_mut();
        // SAFETY: `value` is live in `env`; a reference of count 0 is weak.
        napi::check_status!(unsafe { napi::sys::napi_create_reference(env.raw(), value, 0, &raw mut raw) })?;
        Ok(Self(raw))
    }

    fn get(&self, env: &napi::Env) -> napi::Result<Option<napi::sys::napi_value>> {
        let mut value = std::ptr::null_mut();
        // SAFETY: the reference was made in this addon's env and is not deleted.
        napi::check_status!(unsafe { napi::sys::napi_get_reference_value(env.raw(), self.0, &raw mut value) })?;
        Ok((!value.is_null()).then_some(value))
    }

    fn delete(self, env: &napi::Env) -> napi::Result<()> {
        // SAFETY: the reference was made in this addon's env, and `self` is its only owner.
        napi::check_status!(unsafe { napi::sys::napi_delete_reference(env.raw(), self.0) })
    }
}

/// Drops the share of a chunk's memory a buffer's finalizer holds.
#[cfg(feature = "arena")]
unsafe extern "C" fn release_share<T: crate::arena::ChunkUnit>(_env: napi::sys::napi_env, _data: *mut std::ffi::c_void, hint: *mut std::ffi::c_void) {
    // SAFETY: `hint` is the box `external_view` leaked for this buffer, and
    // the finalizer runs once.
    drop(unsafe { Box::from_raw(hint.cast::<std::sync::Arc<crate::arena::ChunkMem<T>>>()) });
}

/// A typed array over every element of `mem`, with no copy: an external
/// array buffer whose finalizer holds a share of the memory, so the buffer
/// never names freed memory.
///
/// # Errors
///
/// `EXTERNAL_BUFFERS_REFUSED` where the runtime refuses external buffers,
/// and any other status napi refuses with.
#[cfg(feature = "arena")]
fn external_view<T: ChunkElement + crate::arena::ChunkUnit>(env: &napi::Env, mem: std::sync::Arc<crate::arena::ChunkMem<T>>) -> napi::Result<napi::sys::napi_value> {
    let (data, bytes, len) = (mem.as_ptr().cast::<std::ffi::c_void>(), mem.byte_len(), mem.len());
    let hint = Box::into_raw(Box::new(mem)).cast::<std::ffi::c_void>();
    let mut buffer = std::ptr::null_mut();
    // SAFETY: `data` names `bytes` bytes that live while `hint`'s share does,
    // and the finalizer takes back `hint`.
    let status = unsafe { napi::sys::napi_create_external_arraybuffer(env.raw(), data, bytes, Some(release_share::<T>), hint, &raw mut buffer) };
    if status != napi::sys::Status::napi_ok {
        // SAFETY: napi made no buffer, so nothing else takes back `hint`.
        drop(unsafe { Box::from_raw(hint.cast::<std::sync::Arc<crate::arena::ChunkMem<T>>>()) });
        if status == napi::sys::Status::napi_no_external_buffers_allowed {
            return Err(napi::Error::from_reason(EXTERNAL_BUFFERS_REFUSED));
        }
        napi::check_status!(status)?;
    }
    let mut array = std::ptr::null_mut();
    // SAFETY: `buffer` is live in `env` and holds `len` elements of `T`.
    napi::check_status!(unsafe { napi::sys::napi_create_typedarray(env.raw(), T::TYPE, len, buffer, 0, &raw mut array) })?;
    Ok(array)
}

/// Refuses, by name, a runtime that does not allow external array buffers.
///
/// # Errors
///
/// `EXTERNAL_BUFFERS_REFUSED`, or any other status napi refuses with.
#[cfg(feature = "arena")]
pub fn check_external_buffers(env: &napi::Env) -> napi::Result<()> {
    external_view(env, crate::arena::ChunkMem::<u8>::zeroed(1)).map(|_| ())
}

/// The buffers JavaScript reads one arena's chunks through, by chunk, each
/// held weakly so a freed chunk can detach it, the bytes of the arena's
/// memory reported to V8, and the chunks freed since JavaScript was last told.
#[cfg(feature = "arena")]
#[derive(Default)]
pub struct Buffers {
    held: std::collections::HashMap<(bool, u32), WeakValue, crate::heap::IndexState>,
    meta: std::collections::HashMap<u32, WeakValue, crate::heap::IndexState>,
    reported: Reported,
    unreported: Vec<u32>,
}

/// The native memory a holder has reported to V8 (`napi_adjust_external_memory`).
#[derive(Debug, Default)]
pub struct Reported(i64);

impl Reported {
    /// Reports `bytes` to V8 in place of what was reported, and answers the
    /// change.
    ///
    /// # Errors
    ///
    /// A status napi refuses with.
    pub fn report(&mut self, env: &napi::Env, bytes: usize) -> napi::Result<i64> {
        let now = i64::try_from(bytes).unwrap_or(i64::MAX);
        let change = now - self.0;
        if change != 0 {
            let mut adjusted = 0;
            // SAFETY: a plain accounting call on the JavaScript thread.
            napi::check_status!(unsafe { napi::sys::napi_adjust_external_memory(env.raw(), change, &raw mut adjusted) })?;
            self.0 = now;
        }
        Ok(change)
    }
}

// SAFETY: as `WeakValue`: every reference is read and deleted only on the
// JavaScript thread, inside a call that hands over its `env`.
#[cfg(feature = "arena")]
unsafe impl Send for Buffers {}

#[cfg(feature = "arena")]
impl std::fmt::Debug for Buffers {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Buffers").field("chunks", &self.held.len()).field("reported", &self.reported.0).field("unreported", &self.unreported).finish_non_exhaustive()
    }
}

#[cfg(feature = "arena")]
impl Buffers {
    /// The typed array JavaScript reads chunk `chunk` (of the string chunks
    /// when `bytes`) through: the one it was given while that lives, else a
    /// new one over `mem`.
    ///
    /// # Errors
    ///
    /// As `external_view`, and a reference napi refuses to make or read.
    pub fn view<T: ChunkElement + crate::arena::ChunkUnit>(&mut self, env: &napi::Env, bytes: bool, chunk: u32, mem: impl FnOnce() -> Option<std::sync::Arc<crate::arena::ChunkMem<T>>>) -> napi::Result<Option<Made>> {
        if let Some(weak) = self.held.get(&(bytes, chunk)) {
            if let Some(array) = weak.get(env)? {
                return Ok(Some(Made(array)));
            }
        }
        let Some(mem) = mem() else { return Ok(None) };
        let array = external_view(env, mem)?;
        if let Some(stale) = self.held.insert((bytes, chunk), WeakValue::new(env, array)?) {
            stale.delete(env)?;
        }
        Ok(Some(Made(array)))
    }

    /// Reports `bytes`, the memory the buffers' holder takes now, to V8, in
    /// place of what was reported, and answers the change.
    ///
    /// # Errors
    ///
    /// A status napi refuses with.
    pub fn report(&mut self, env: &napi::Env, bytes: usize) -> napi::Result<i64> {
        self.reported.report(env, bytes)
    }

    /// Holds `array`, the buffer over chunk `chunk`'s meta, weakly, so
    /// freeing the chunk detaches it.
    ///
    /// # Errors
    ///
    /// A reference napi refuses to make or let go of.
    pub fn hold_meta(&mut self, env: &napi::Env, chunk: u32, array: napi::sys::napi_value) -> napi::Result<()> {
        match self.meta.insert(chunk, WeakValue::new(env, array)?) {
            Some(stale) => stale.delete(env),
            None => Ok(()),
        }
    }

    /// Holds `array`, the buffer over chunk `chunk`'s meta since it sealed,
    /// weakly, and detaches the buffer over its meta before.
    ///
    /// # Errors
    ///
    /// A reference or status napi refuses.
    pub fn reseat_meta(&mut self, env: &napi::Env, chunk: u32, array: napi::sys::napi_value) -> napi::Result<()> {
        match self.meta.insert(chunk, WeakValue::new(env, array)?) {
            Some(old) => detach_weak(env, old),
            None => Ok(()),
        }
    }

    /// Detaches every buffer over chunk `chunk` that lives, its meta's
    /// included, and lets go of each reference.
    ///
    /// # Errors
    ///
    /// A status napi refuses with.
    pub fn detach_chunk(&mut self, env: &napi::Env, chunk: u32) -> napi::Result<()> {
        let held = [false, true].into_iter().filter_map(|bytes| self.held.remove(&(bytes, chunk)));
        held.chain(self.meta.remove(&chunk)).try_for_each(|weak| detach_weak(env, weak))
    }

    /// Detaches every buffer that lives, so it reads as empty, lets go of
    /// each reference, reports the holder's memory as gone, and answers the
    /// change.
    ///
    /// # Errors
    ///
    /// A status napi refuses with.
    pub fn detach(&mut self, env: &napi::Env) -> napi::Result<i64> {
        let held: Vec<WeakValue> = self.held.drain().map(|(_, weak)| weak).chain(self.meta.drain().map(|(_, weak)| weak)).collect();
        held.into_iter().try_for_each(|weak| detach_weak(env, weak))?;
        self.report(env, 0)
    }
}

/// Detaches the buffer under `weak`'s typed array when it lives, and lets go
/// of the reference.
#[cfg(feature = "arena")]
fn detach_weak(env: &napi::Env, weak: WeakValue) -> napi::Result<()> {
    if let Some(array) = weak.get(env)? {
        let (mut kind, mut len, mut data, mut buffer, mut offset) = (0, 0, std::ptr::null_mut(), std::ptr::null_mut(), 0);
        // SAFETY: `array` is a live typed array this addon made.
        napi::check_status!(unsafe { napi::sys::napi_get_typedarray_info(env.raw(), array, &raw mut kind, &raw mut len, &raw mut data, &raw mut buffer, &raw mut offset) })?;
        // SAFETY: `buffer` is the external buffer `external_view` made.
        napi::check_status!(unsafe { napi::sys::napi_detach_arraybuffer(env.raw(), buffer) })?;
    }
    weak.delete(env)
}

/// Without the arena no buffer is made over a chunk: only the holder's
/// memory is reported.
#[cfg(not(feature = "arena"))]
#[derive(Default)]
pub struct Buffers {
    reported: Reported,
}

#[cfg(not(feature = "arena"))]
impl Buffers {
    /// As the arena build's `Buffers::report`.
    ///
    /// # Errors
    ///
    /// A status napi refuses with.
    pub fn report(&mut self, env: &napi::Env, bytes: usize) -> napi::Result<i64> {
        self.reported.report(env, bytes)
    }

    /// Reports the holder's memory as gone, and answers the change: there is
    /// no buffer to detach.
    ///
    /// # Errors
    ///
    /// A status napi refuses with.
    pub fn detach(&mut self, env: &napi::Env) -> napi::Result<i64> {
        self.report(env, 0)
    }
}

/// A value a call made in its env, returned to JavaScript as it is.
pub struct Made(napi::sys::napi_value);

impl napi::bindgen_prelude::ToNapiValue for Made {
    unsafe fn to_napi_value(_env: napi::sys::napi_env, val: Self) -> napi::Result<napi::sys::napi_value> {
        Ok(val.0)
    }
}

impl napi::bindgen_prelude::TypeName for Made {
    fn type_name() -> &'static str {
        "Object"
    }

    fn value_type() -> napi::ValueType {
        napi::ValueType::Object
    }
}

/// A chunk of the built arena `store` holds, of `kind`: the string chunk
/// builders append text to with at least `length` bytes of room
/// (`ArenaChunks::open_strings`), the `TextRef` chunk they append to with
/// at least `length` words of room (`ArenaChunks::open_text_refs`), or a new
/// chunk of `length` words: shared (`ArenaChunks::alloc_words`), or, `own`,
/// one entry takes whole (`ArenaChunks::alloc_own_words`).
/// Answers `{ chunk, allocation, data, meta, freed, sealed }`: its number,
/// the allocation identity that hand-out of the number took
/// (`ArenaChunks::allocation`), the typed arrays over it and its meta, held
/// weakly in the store's buffers and reported to V8, the chunks freed since
/// JavaScript was last told, and the word chunk it sealed with its new meta,
/// the old one detached.
///
/// # Errors
///
/// What `ArenaChunks` refuses, a chunk of units, which no builder opens,
/// and what `Buffers::view` does.
#[cfg(feature = "arena")]
pub fn built_chunk<T>(env: &napi::Env, store: &crate::trivia_store::TriviaStore<T>, kind: crate::arena::ChunkKind, length: u32, own: bool) -> napi::Result<Made> {
    use crate::arena::ChunkKind;
    use napi::JsValue;
    let refused = |e: crate::arena::ArenaError| napi::Error::from_reason(e.to_string());
    let mut buffers = store.buffers();
    let (chunk, data, meta, sealed) = match kind {
        ChunkKind::Strings => {
            let made = store.built_mut().open_strings(length).map_err(refused)?;
            (made.chunk, buffers.view::<u8>(env, true, made.chunk, || Some(made.mem))?, made.meta, made.sealed)
        }
        ChunkKind::TextRefs => {
            let made = store.built_mut().open_text_refs(length).map_err(refused)?;
            (made.chunk, buffers.view::<u32>(env, false, made.chunk, || Some(made.mem))?, made.meta, made.sealed)
        }
        ChunkKind::Words => {
            let made = if own { store.built_mut().alloc_own_words(length) } else { store.built_mut().alloc_words(length) }.map_err(refused)?;
            (made.chunk, buffers.view::<u32>(env, false, made.chunk, || Some(made.mem))?, made.meta, made.sealed)
        }
        ChunkKind::Units => return Err(napi::Error::from_reason("no builder opens chunk 0, which holds no memory")),
    };
    let data = data.ok_or_else(|| napi::Error::from_reason("a built chunk made no buffer"))?;
    let allocation = store.built().allocation(chunk).ok_or_else(|| napi::Error::from_reason(format!("the built chunk {chunk} is not live")))?;
    let meta = external_view::<u8>(env, meta)?;
    buffers.hold_meta(env, chunk, meta)?;
    let sealed = sealed
        .map(|(sealed, meta)| -> napi::Result<napi::bindgen_prelude::Object<'_>> {
            let meta = external_view::<u8>(env, meta)?;
            buffers.reseat_meta(env, sealed, meta)?;
            let mut object = napi::bindgen_prelude::Object::new(env)?;
            napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "chunk", sealed)?;
            napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "meta", Made(meta))?;
            Ok(object)
        })
        .transpose()?;
    settle_buffers(*env, &mut buffers, store)?;
    let mut object = napi::bindgen_prelude::Object::new(env)?;
    if let Some(sealed) = sealed {
        napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "sealed", sealed)?;
    }
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "chunk", chunk)?;
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "allocation", allocation.0)?;
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "data", data)?;
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "meta", Made(meta))?;
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "freed", std::mem::take(&mut buffers.unreported))?;
    Ok(Made(object.raw()))
}

/// `{ chunks, counts, live }`: the bytes the built arena `store` holds takes,
/// of them the bytes its counts take, and the entries it holds that are not
/// yet released.
///
/// # Errors
///
/// What making the object refuses.
#[cfg(feature = "arena")]
pub fn arena_memory<T>(env: &napi::Env, store: &crate::trivia_store::TriviaStore<T>) -> napi::Result<Made> {
    use napi::JsValue;
    let built = store.built();
    let mut object = napi::bindgen_prelude::Object::new(env)?;
    #[allow(clippy::cast_precision_loss, reason = "a byte count well below 2^53")]
    let (chunks, counts, live) = (built.allocated_bytes() as f64, built.count_bytes() as f64, built.live_entries() as f64);
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "chunks", chunks)?;
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "counts", counts)?;
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "live", live)?;
    Ok(Made(object.raw()))
}

/// Detaches the buffers over each chunk the built arena `store` holds freed
/// since the last call, and reports its memory now to V8. Every call that
/// can free a chunk ends here, so no buffer over a freed chunk outlives the
/// call that freed it.
///
/// # Errors
///
/// A status napi refuses with.
#[cfg(feature = "arena")]
pub fn settle<T>(env: &napi::Env, store: &crate::trivia_store::TriviaStore<T>) -> napi::Result<()> {
    settle_buffers(*env, &mut store.buffers(), store)
}

#[cfg(feature = "arena")]
fn settle_buffers<T>(env: napi::Env, buffers: &mut Buffers, store: &crate::trivia_store::TriviaStore<T>) -> napi::Result<()> {
    let freed = store.built_mut().take_freed();
    freed.iter().try_for_each(|&chunk| buffers.detach_chunk(&env, chunk))?;
    buffers.unreported.extend(freed);
    buffers.report(&env, store.built().allocated_bytes()).map(drop)
}

/// Without the arena no chunk is freed.
///
/// # Errors
///
/// None.
#[cfg(not(feature = "arena"))]
pub fn settle<T>(_env: &napi::Env, _store: &crate::trivia_store::TriviaStore<T>) -> napi::Result<()> {
    Ok(())
}

/// The chunks `store` freed since JavaScript was last told, now told, or
/// `None` when there are none.
#[cfg(feature = "arena")]
#[must_use]
pub fn take_freed<T>(store: &crate::trivia_store::TriviaStore<T>) -> Option<Vec<u32>> {
    let freed = std::mem::take(&mut store.buffers().unreported);
    (!freed.is_empty()).then_some(freed)
}

/// Without the arena no chunk is freed.
#[cfg(not(feature = "arena"))]
#[must_use]
pub fn take_freed<T>(_store: &crate::trivia_store::TriviaStore<T>) -> Option<Vec<u32>> {
    None
}

/// Drops `tree`, then settles its store (`settle`) when that freed what a
/// view into the store's buffers may read: a built record a side of the
/// tree held (`ParsedTree::release_sides`).
///
/// # Errors
///
/// What `settle` refuses.
#[cfg(feature = "arena")]
pub fn dispose<G: crate::engine::EngineGrammar>(env: &napi::Env, mut tree: crate::engine::ParsedTree<G>) -> napi::Result<()> {
    if !tree.release_sides() {
        return Ok(());
    }
    let store = crate::engine::Backing::store(&tree).clone();
    drop(tree);
    settle(env, &store)
}

/// Drops `tree`: without the arena no chunk is freed.
///
/// # Errors
///
/// None.
#[cfg(not(feature = "arena"))]
pub fn dispose<G: crate::engine::EngineGrammar>(_env: &napi::Env, tree: crate::engine::ParsedTree<G>) -> napi::Result<()> {
    drop(tree);
    Ok(())
}

/// The entries a release batch names (`arena_release`): each pair of
/// numbers an address and its form, with whether its caller already dropped
/// its count to zero (`held::DROPPED`).
///
/// # Errors
///
/// A batch of an odd length, a number that is not a whole `u32`, and a
/// form `Held::of` refuses.
#[cfg(feature = "arena")]
pub fn released_entries(batch: &[f64]) -> napi::Result<Vec<(crate::arena::count::Held, bool)>> {
    use crate::arena::count::{held, Held};
    let (pairs, rest) = batch.as_chunks::<2>();
    if !rest.is_empty() {
        return Err(napi::Error::from_reason(format!("a release batch holds pairs, not {} numbers", batch.len())));
    }
    pairs
        .iter()
        .map(|&[at, form]| {
            let at = crate::arena::Address(checked_whole(at, "address")?);
            let form: u32 = checked_whole(form, "held")?;
            let entry = Held::of(form & !held::DROPPED, at).map_err(|e| napi::Error::from_reason(e.to_string()))?;
            Ok((entry, form & held::DROPPED != 0))
        })
        .collect()
}

/// The changed records the last batch of copies copied, each one's address
/// and then its copy's (`ArenaChunks::copied_changed`).
#[cfg(feature = "arena")]
#[must_use]
pub fn arena_copied_changed<T>(store: &crate::trivia_store::TriviaStore<T>) -> Vec<u32> {
    store.built().copied_changed().iter().flat_map(|&(from, to)| [from.0, to.0]).collect()
}

/// Copies what the pairs of `batch` name (`ArenaChunks::copy_built`), its
/// first four words `[chunk, word, ranked, resumes]`, of which it moves on
/// the word and the ranked blocks, and of which the last answers how many
/// changed records it copied (`arena_copied_changed`). A call that opened or
/// freed a chunk of a read's records settles the store (`settle`).
///
/// # Errors
///
/// A batch without its first words, what `ArenaChunks::copy_built` refuses,
/// and what `settle` does.
#[cfg(feature = "arena")]
pub fn arena_copy<T>(env: &napi::Env, store: &crate::trivia_store::TriviaStore<T>, mut batch: napi::bindgen_prelude::Uint32ArraySlice) -> napi::Result<u32> {
    let words = batch.len();
    // SAFETY: a native call runs no JavaScript, no other slice of the batch
    // is live, and JavaScript passes an array of its own, never a view of a
    // chunk.
    let Some(([chunk, word, ranked, resumes], pairs)) = unsafe { batch.as_mut() }.split_first_chunk_mut() else {
        return Err(napi::Error::from_reason(format!("a batch of copies starts with 4 numbers, and this one holds {words}")));
    };
    let mut tail = crate::arena::Tail { chunk: *chunk, word: *word, ranked: *ranked };
    let (copied, changed) = {
        let mut built = store.built_mut();
        let before = built.allocated_bytes();
        let copied = built.copy_built(pairs, &mut tail, *resumes != 0);
        *resumes = crate::types::narrow(built.copied_changed().len());
        (copied, built.allocated_bytes() != before)
    };
    (*word, *ranked) = (tail.word, tail.ranked);
    if changed {
        settle(env, store)?;
    }
    copied.map_err(|e| napi::Error::from_reason(e.to_string()))
}

/// Detaches every buffer over the built arena `store` holds, then frees its
/// chunks (`ArenaChunks::release_all`).
///
/// # Errors
///
/// A status napi refuses with.
#[cfg(feature = "arena")]
pub fn arena_release<T>(env: &napi::Env, store: &crate::trivia_store::TriviaStore<T>) -> napi::Result<()> {
    store.buffers().detach(env)?;
    store.built_mut().release_all();
    Ok(())
}

/// Without the arena a store holds no built arena chunks.
///
/// # Errors
///
/// None.
#[cfg(not(feature = "arena"))]
pub fn arena_release<T>(_env: &napi::Env, _store: &crate::trivia_store::TriviaStore<T>) -> napi::Result<()> {
    Ok(())
}

/// The table one call renders through: a node a coordinate names is the
/// live `trees`', and a node named by its id the engine's arena's
/// (`records`, over `built`, the call's one borrow of it). A trivia entry's
/// built record renders from `built` too, with this table as its context's,
/// so the entries inside it render here too.
#[cfg(feature = "arena")]
struct ArenaSources<'a, 't, 'r, G: crate::arena::RecordGrammar> {
    grammar: G,
    trees: &'a crate::engine::ReadSources<'t, G>,
    records: &'a crate::engine::ReadSources<'r, G, crate::engine::Records<'r, G>>,
    built: &'a crate::arena::ArenaChunks,
    store: &'a crate::trivia_store::TriviaStore<G::Trivia>,
}

#[cfg(feature = "arena")]
impl<G: crate::arena::RecordGrammar> ArenaSources<'_, '_, '_, G> {
    /// The table that holds the node `at` names.
    fn table(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> &dyn crate::render::SourceTable {
        match at {
            crate::slot::NodeIdOrCoordinate::NodeId { .. } => self.records,
            crate::slot::NodeIdOrCoordinate::Coordinate(_) => self.trees,
        }
    }
}

#[cfg(feature = "arena")]
impl<G: crate::arena::RecordGrammar> crate::render::SourceTable for ArenaSources<'_, '_, '_, G>
where
    G::Trivia: crate::boundary::DecodesKind,
{
    fn source_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
        self.table(at).source_of(at)
    }

    fn same_source(&self, one: crate::slot::NodeIdOrCoordinate<'_>, other: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        std::ptr::addr_eq(self.table(one), self.table(other)) && self.table(one).same_source(one, other)
    }

    fn byte_facts(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&crate::byte_facts::ByteFacts> {
        self.table(at).byte_facts(at)
    }

    fn breaks_spelled(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> crate::line_endings::BreakSpelling {
        self.table(at).breaks_spelled(at)
    }

    fn kind_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<crate::types::KindId> {
        self.table(at).kind_of(at)
    }

    fn for_each_descendant(&self, at: crate::slot::NodeIdOrCoordinate<'_>, visit: &mut dyn FnMut(crate::types::KindId, &[u8]) -> bool) {
        self.table(at).for_each_descendant(at, visit);
    }

    fn for_each_edge_level(&self, at: crate::slot::NodeIdOrCoordinate<'_>, side: crate::options::Side, f: &mut dyn FnMut(crate::render::EdgeLevel)) {
        self.table(at).for_each_edge_level(at, side, f);
    }

    fn spelled_end_kind(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<crate::types::KindId> {
        self.table(at).spelled_end_kind(at)
    }

    fn depth_move(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> i32 {
        self.table(at).depth_move(at)
    }

    fn sides(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<Box<dyn crate::trivia::FramedTrivia>> {
        self.table(at).sides(at)
    }

    fn frames(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> crate::trivia::Frames {
        self.table(at).frames(at)
    }

    fn holes(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Result<Vec<crate::trivia::Hole>, crate::render::RenderError> {
        self.table(at).holes(at)
    }

    fn slot_layouts(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Vec<crate::layout::SlotLayout> {
        self.table(at).slot_layouts(at)
    }

    fn renders_through_template(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        self.table(at).renders_through_template(at)
    }

    fn renders_as_source(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        self.table(at).renders_as_source(at)
    }

    fn seat_through(&self, at: crate::slot::NodeIdOrCoordinate<'_>, wrappers: &[Option<crate::options::SeatPath>], seat: &dyn Fn(crate::types::KindId) -> Option<crate::types::SiteId>) -> Option<crate::types::SiteId> {
        self.table(at).seat_through(at, wrappers, seat)
    }

    fn read_node(&self, coord: &crate::slot::NodeCoordinate, read: &mut dyn FnMut(&mut crate::tree_sitter::TreeCursor<'_>, &mut crate::read::ReadCtx<'_>)) -> bool {
        self.table(coord.into()).read_node(coord, read)
    }

    fn span_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<crate::types::Span> {
        self.table(at).span_of(at)
    }

    fn stamp_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<crate::types::KindId> {
        self.table(at).stamp_of(at)
    }

    fn same_node(&self, one: crate::types::NodeId, other: crate::types::NodeId) -> bool {
        self.records.same_node(one, other)
    }

    fn is_source_root(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        self.table(at).is_source_root(at)
    }

    fn render_record_entry(&self, record: crate::trivia::RecordRef, held: &dyn std::any::Any, options: &crate::options::ResolvedOptions, w: &mut dyn crate::render::RenderSink) -> crate::render::RenderResult {
        use crate::render::RenderError;
        admit_entry::<G>(record.kind).map_err(RenderError::Record)?;
        let store = held
            .downcast_ref::<crate::trivia_store::TriviaStore<G::Trivia>>()
            .ok_or(RenderError::Record(crate::arena::ArenaError::Unwritable("a trivia entry's store is another grammar's")))?;
        if store != self.store {
            return Err(RenderError::Record(crate::arena::ArenaError::Unwritable("a trivia entry's store is another engine's")));
        }
        let arena = self.built.readable().map_err(RenderError::Record)?;
        crate::arena::render_record_entry(self.grammar, arena, record, store, self.trees, &crate::prepare::RenderContext::new(options, self), w)
    }

    fn is_built(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        self.table(at).is_built(at)
    }

    fn record_root(&self, id: crate::types::NodeId) -> Option<crate::arena::RecordRoot<'_>> {
        self.records.record_root(id)
    }

    fn render_through_template(&self, at: crate::slot::NodeIdOrCoordinate<'_>, options: &crate::options::ResolvedOptions, table: &dyn crate::render::SourceTable, w: &mut dyn crate::render::RenderSink) -> crate::render::RenderResult {
        self.table(at).render_through_template(at, options, table, w)
    }
}

/// The buffers JavaScript reads chunk `chunk` of `store`'s built arena
/// through, when a read wrote the chunk: `{ data, meta }` for a words chunk
/// of its records, `{ refs, meta }` for a `TextRef` chunk, and `{ meta }`
/// alone for a string chunk of its sources, whose bytes JavaScript never
/// holds; the meta held weakly, so freeing the chunk detaches it. Each
/// carries `allocation`, the chunk's allocation identity
/// (`ArenaChunks::allocation`).
///
/// # Errors
///
/// What making the buffer refuses.
#[cfg(feature = "arena")]
pub fn read_chunk<T>(env: &napi::Env, store: &crate::trivia_store::TriviaStore<T>, chunk: u32) -> napi::Result<Option<Made>> {
    use napi::JsValue;
    let built = store.built();
    let mut buffers = store.buffers();
    let (data, meta) = if let Some(read) = built.parsed_mem(chunk) {
        let Some(data) = buffers.view::<u32>(env, false, chunk, || Some(read.mem))? else { return Ok(None) };
        (Some(("data", data)), read.meta)
    } else if let Some(read) = built.parsed_string_mem(chunk) {
        (None, read.meta)
    } else if let Some(read) = built.text_refs_mem(chunk) {
        let Some(data) = buffers.view::<u32>(env, false, chunk, || Some(read.mem))? else { return Ok(None) };
        (Some(("refs", data)), read.meta)
    } else {
        return Ok(None);
    };
    let Some(allocation) = built.allocation(chunk) else { return Ok(None) };
    let meta = external_view::<u8>(env, meta)?;
    buffers.hold_meta(env, chunk, meta)?;
    let mut object = napi::bindgen_prelude::Object::new(env)?;
    if let Some((name, data)) = data {
        napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, name, data)?;
    }
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "allocation", allocation.0)?;
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "meta", Made(meta))?;
    Ok(Some(Made(object.raw())))
}

/// The text of the entry at `entry` of `store`'s built arena as one
/// JavaScript string (`boundary::js_string`).
///
/// # Errors
///
/// An address naming no entry the arena holds, and what making the string
/// refuses.
#[cfg(feature = "arena")]
pub fn entry_text<T>(env: &napi::Env, store: &crate::trivia_store::TriviaStore<T>, entry: crate::arena::Address, start: Option<f64>, end: Option<f64>, limit: Option<f64>) -> napi::Result<Made> {
    let chunks = store.built();
    let built = chunks.readable().map_err(|e| napi::Error::from_reason(e.to_string()))?;
    let text = crate::arena::ArenaRead::entry_text(built, entry).map_err(|e| napi::Error::from_reason(e.to_string()))?;
    let text = match (start, end) {
        (None, None) if limit.is_none() => text,
        (Some(start), Some(end)) => {
            let start: usize = checked_whole(start, "start")?;
            let end: usize = checked_whole(end, "end")?;
            let boundary = |at| text.get(at).is_none_or(|b: &u8| b & 0xc0 != 0x80);
            if start > end || end > text.len() || !boundary(start) || !boundary(end) {
                return Err(napi::Error::from_reason(format!("{start}..{end} is not a UTF-8 span of the entry")));
            }
            let mut past = match limit {
                None => end,
                Some(limit) => checked_whole::<usize>(limit, "limit")?.clamp(end, text.len()),
            };
            while !boundary(past) {
                past -= 1;
            }
            &text[start..past]
        }
        _ => return Err(napi::Error::from_reason("a span needs both start and end")),
    };
    // SAFETY: `env` is the call's, so it is live.
    unsafe { crate::boundary::js_string(env.raw(), text) }.map(Made)
}

/// The name the key `key` spells (`NodeId::from_key`).
///
/// # Errors
///
/// A number that is no key.
#[cfg(feature = "arena")]
pub fn named_key(key: f64) -> napi::Result<crate::types::NodeId> {
    crate::types::NodeId::from_key(key).ok_or_else(|| napi::Error::from_reason(format!("{key} names no node a read left")))
}

/// The read the route to a call's node starts at, as an entry takes it:
/// `[address of its own side record, allocation identity]` (`read_key`), or
/// undefined for a route that names no read. Every call says which, so an
/// entry's typing requires it.
#[cfg(feature = "arena")]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct RouteRead(pub Option<crate::arena::ReadIdentity>);

#[cfg(feature = "arena")]
impl napi::bindgen_prelude::FromNapiValue for RouteRead {
    unsafe fn from_napi_value(env: napi::sys::napi_env, value: napi::sys::napi_value) -> napi::Result<Self> {
        // SAFETY: napi calls `from_napi_value` with `value` live in `env`.
        let read = unsafe { Option::<Vec<f64>>::from_napi_value(env, value)? };
        read.map(|read| read_key(&read)).transpose().map(Self)
    }
}

/// The read `[address of its own side record, allocation identity]` spells.
///
/// # Errors
///
/// A read that is not two whole numbers.
#[cfg(feature = "arena")]
pub fn read_key(read: &[f64]) -> napi::Result<crate::arena::ReadIdentity> {
    match *read {
        [at, allocation] => Ok(crate::arena::ReadIdentity { at: crate::arena::Address(checked_whole(at, "read")?), allocation: crate::arena::AllocationIdentity(checked_whole(allocation, "allocation")?) }),
        _ => Err(napi::Error::from_reason(format!("a read is its address and its allocation identity, not {read:?}"))),
    }
}

/// Refuses the record at `record` of `built` under `read` when that read is
/// no longer live or did not write it; a route that names no read is refused
/// nothing.
///
/// # Errors
///
/// What `ArenaChunks::read_wrote` refuses, and a record the read did not
/// write.
#[cfg(feature = "arena")]
pub fn refuse_other_read(built: &crate::arena::ArenaChunks, RouteRead(read): RouteRead, record: crate::arena::Address) -> napi::Result<()> {
    let Some(read) = read else { return Ok(()) };
    if built.read_wrote(read, record).map_err(|e| napi::Error::from_reason(e.to_string()))? {
        return Ok(());
    }
    Err(napi::Error::from_reason(format!("the read at {} wrote no record at {}", read.at.0, record.0)))
}

/// Refuses the node data a call renders when it names a record its read
/// did not leave: `reads` holds, for each read the data names records of,
/// the read (`read_key`) and those records' addresses, each checked as
/// `refuse_other_read` checks it.
///
/// # Errors
///
/// What `read_key` and `refuse_other_read` refuse.
#[cfg(feature = "arena")]
pub fn refuse_other_reads<G: crate::arena::RecordGrammar>(engine: &crate::engine::Engine<G>, reads: Option<&[Vec<f64>]>) -> napi::Result<()> {
    let Some(reads) = reads else { return Ok(()) };
    let built = engine.written().built();
    for named in reads {
        let (read, records) = named.split_at(named.len().min(2));
        let read = RouteRead(Some(read_key(read)?));
        for &record in records {
            refuse_other_read(&built, read, crate::arena::Address(checked_whole(record, "record")?))?;
        }
    }
    Ok(())
}

/// Without the arena no node data names a record.
///
/// # Errors
///
/// None.
#[cfg(not(feature = "arena"))]
pub fn refuse_other_reads<G: crate::engine::EngineGrammar>(_engine: &crate::engine::Engine<G>, _reads: Option<&[Vec<f64>]>) -> napi::Result<()> {
    Ok(())
}

/// The read a call over `name` reads: the one its route starts at, or, for a
/// route that names none, the one `name`'s record names
/// (`Engine::read_holding`).
///
/// # Errors
///
/// A name whose record names no read.
#[cfg(feature = "arena")]
pub fn supplied_read<G: crate::arena::RecordGrammar>(engine: &crate::engine::Engine<G>, name: crate::types::NodeId, RouteRead(read): RouteRead) -> napi::Result<crate::arena::ReadIdentity> {
    match read {
        Some(read) => Ok(read),
        None => engine
            .read_holding(name)
            .map_err(|e| napi::Error::from_reason(e.to_string()))?
            .ok_or_else(|| napi::Error::from_reason(format!("no read wrote the record at {}", name.address()))),
    }
}

/// The key of the node `tree`, made for one call over a source's records,
/// knows by `index` (`NodeId::key`); none for a node no record or slot
/// names, which nothing past the call can ask after.
#[cfg(feature = "arena")]
#[must_use]
pub fn node_key<G: crate::arena::RecordGrammar>(tree: &crate::engine::Records<'_, G>, index: crate::types::NodeIndex) -> Option<f64> {
    tree.name_at(index).map(crate::types::NodeId::key)
}

/// Reports to V8 what `store`'s built arena holds natively now, and detaches
/// the buffers of the chunks freed since the last report.
///
/// # Errors
///
/// What detaching a buffer or the report refuses.
#[cfg(feature = "arena")]
pub fn report_built<T>(env: &napi::Env, store: &crate::trivia_store::TriviaStore<T>) -> napi::Result<()> {
    settle_buffers(*env, &mut store.buffers(), store)
}

/// Whether a side may hold a built record of `kind`: `Ok` for a kind `G`'s
/// trivia type decodes and for an `ERROR`, a read's record whose render
/// writes its source text; else `ArenaError::UnknownKind` naming that type
/// and the kind, by `G`'s name for it (`AdmitEntry`).
#[cfg(feature = "arena")]
pub fn admit_entry<G: crate::arena::RecordGrammar>(kind: crate::types::KindId) -> Result<(), crate::arena::ArenaError>
where
    G::Trivia: crate::boundary::DecodesKind,
{
    use crate::boundary::DecodesKind;
    if kind == crate::types::KindId::ERROR || G::Trivia::decodes(kind) { Ok(()) } else { Err(crate::arena::ArenaError::UnknownKind { kind, name: Some(G::kind_name(kind)), owner: G::Trivia::OWNER }) }
}

/// `f` over the table a call renders through: the live `trees`, and the
/// nodes of `engine`'s arena, which the call borrows once, here, and which
/// each trivia entry's built record renders from (`ArenaSources`).
#[cfg(feature = "arena")]
pub fn entry_sources<G: crate::arena::RecordGrammar, R>(
    engine: &crate::engine::Engine<G>,
    trees: &crate::engine::ReadSources<'_, G>,
    f: impl FnOnce(&dyn crate::render::SourceTable) -> R,
) -> R
where
    G::Trivia: crate::boundary::DecodesKind,
{
    let built = engine.written().built();
    let records = crate::engine::SourceRecords::new(engine, &built, admit_entry::<G>);
    let read = crate::engine::ReadSources::over(&records);
    f(&ArenaSources { grammar: engine.grammar(), trees, records: &read, built: &built, store: engine.written() })
}

/// `f` over the table a call renders through: the live `trees`; without the
/// arena no trivia entry names a built record.
#[cfg(not(feature = "arena"))]
pub fn entry_sources<G: crate::engine::EngineGrammar, R>(
    _engine: &crate::engine::Engine<G>,
    trees: &crate::engine::ReadSources<'_, G>,
    f: impl FnOnce(&dyn crate::render::SourceTable) -> R,
) -> R {
    f(trees)
}
