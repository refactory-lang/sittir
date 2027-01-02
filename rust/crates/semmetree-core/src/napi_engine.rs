//! The napi engine every grammar crate exposes, defined once.
//!
//! [`napi_engine!`] emits the addon's functions (an engine's creation and
//! release, parse, read, render, edits) and the live-tree table behind them. A grammar crate supplies only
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
//! (its options, its built arena) takes the engine's handle (`createEngine`),
//! an external value that owns the engine and lets one call in at a time
//! (`EngineHold`). There is no class: napi-rs registers a borrow of a
//! receiver, and of any class argument, on every call in one table behind a
//! lock of the whole process, and a read or render crosses once per node.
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

/// Emit the addon's functions for one grammar.
///
/// - `$grammar` — the crate's [`EngineGrammar`](crate::engine::EngineGrammar) adapter.
/// - `$render_root` — the generated node root type accepted by `render`.
/// - `$any` — the grammar's any-native node: what `read` reads a node into, and
///   the parent type it reads any parent's routes with.
/// - `$options` — the grammar's `semmetree_core::options::Options<Sites>` (`render::options::Options`), read through its address trie; the shape `EngineOptions.options` and `render`/`render_to_file` accept.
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
            if ::semmetree_engine::LOADED == ::semmetree_engine::BUILT {
                return Ok(());
            }
            Err(::napi::Error::from_reason(::semmetree_engine::refusal(env!("CARGO_PKG_NAME"), &::semmetree_engine::BUILT)))
        }

        /// The engine image this process mapped: its stamp and the file it
        /// was loaded from.
        #[::napi_derive::napi(object)]
        pub struct EngineStamp {
            pub stamp: String,
            pub path: Option<String>,
        }

        /// The engine image this process mapped (`semmetree_engine::loaded`).
        #[::napi_derive::napi]
        pub fn engine_stamp() -> EngineStamp {
            let (stamp, path) = ::semmetree_engine::loaded();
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
                drop(tree);
            }
        }

        /// A claim on an id for a tree of this process, refused once each is
        /// taken.
        fn next_tree_id() -> ::napi::Result<$crate::engine::TreeClaim> {
            $crate::engine::claim_tree_id().ok_or_else(|| ::napi::Error::from_reason(format!("this process exhausted its {} tree ids", $crate::engine::MAX_TREE_ID)))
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

        thread_local! {
            /// The grammar's site table at its declared defaults, built once
            /// for the module on the thread that calls it.
            static DEFAULTS: $crate::options::ResolvedOptions = $defaults();
        }

        /// The engine a handle owns, and the options its creation named, which
        /// an adopting parse resolves over the defaults and its source's
        /// style.
        pub struct EngineHandle {
            hold: $crate::engine_hold::EngineHold<$crate::engine::Engine<$grammar>>,
            given: Option<$options>,
        }

        impl EngineHandle {
            /// The engine, entered for the call `call`
            /// (`EngineHold::enter`).
            fn enter(&self, call: &'static str) -> ::napi::Result<$crate::engine_hold::Entered<'_, $crate::engine::Engine<$grammar>>> {
                let entered = self.hold.enter(call).map_err(|refused| ::napi::Error::from_reason(refused.to_string()))?;
                $crate::napi_engine::begin_call(&entered)?;
                Ok(entered)
            }

            /// The engine that built what the call `call` renders, entered
            /// beside `first`, the engine it renders through
            /// (`EngineHold::enter_beside`). One disposed is refused as its
            /// arena released.
            fn beside<'a>(&'a self, first: &'a $crate::engine_hold::Entered<'a, $crate::engine::Engine<$grammar>>, call: &'static str) -> ::napi::Result<$crate::engine_hold::Beside<'a, $crate::engine::Engine<$grammar>>> {
                let beside = self.hold.enter_beside(first, call).map_err($crate::napi_engine::owner_refused)?;
                $crate::napi_engine::begin_call(&beside)?;
                Ok(beside)
            }

            /// Lay the style `source` shows over the defaults when `options`
            /// asks a parse to adopt it, under the options `engine`, this
            /// handle's, was created with; the root of `source` is of `root`.
            fn adopt(&self, engine: &mut $crate::engine::Engine<$grammar>, source: &str, root: $crate::types::KindId, options: Option<NativeParseOptions>) -> ::napi::Result<()> {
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
                engine.set_options(table);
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

        /// A new engine under `options`, owned by the handle answered: each
        /// function over an engine takes the handle, and one runs at a time.
        #[::napi_derive::napi(ts_return_type = "object")]
        pub fn create_engine(options: Option<EngineOptions>) -> ::napi::Result<::napi::bindgen_prelude::External<EngineHandle>> {
            let given = options.and_then(|opts| opts.options);
            let table = DEFAULTS.with(|defaults| match &given {
                Some(opts) => opts.resolve(defaults).map_err(::napi::Error::from_reason),
                None => Ok(defaults.clone()),
            })?;
            let grammar = <$grammar as ::std::default::Default>::default();
            let mut engine = $crate::engine::Engine::new(grammar, table).map_err(::napi::Error::from_reason)?;
            engine.arena_mut().open_builder_chunks_in_javascript();
            Ok(::napi::bindgen_prelude::External::new(EngineHandle { hold: $crate::engine_hold::EngineHold::new(engine), given }))
        }

        /// The hash of the render module this addon was built with.
        #[::napi_derive::napi]
        pub fn render_module_hash() -> &'static str {
            $crate::engine::EngineGrammar::render_module_hash(<$grammar as ::std::default::Default>::default())
        }

        /// The version of the node form this addon's renders take.
        #[::napi_derive::napi]
        pub fn native_render_node_abi() -> u32 {
            $abi
        }

        /// The profile build-native built this binary with, from the
        /// `SMTREE_BUILD_PROFILE` it passes the build; `undefined` for a
        /// binary build-native didn't build.
        #[::napi_derive::napi(ts_return_type = "import('@semmetree/types').EngineDiagnostics['buildProfile']")]
        pub fn build_profile() -> ::napi::bindgen_prelude::Either<&'static str, ::napi::bindgen_prelude::Undefined> {
            const PROFILE: Option<&str> = $crate::boundary::build_profile(option_env!("SMTREE_BUILD_PROFILE"));
            match PROFILE {
                Some(profile) => ::napi::bindgen_prelude::Either::A(profile),
                None => ::napi::bindgen_prelude::Either::B(()),
            }
        }

        #[::napi_derive::napi]
        pub fn find_and_read(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, source: String, pattern: String) -> ::napi::Result<String> {
            engine.enter("findAndRead")?.find_and_read(source, pattern).map_err(::napi::Error::from_reason)
        }

        /// Read and validate a file, or bytes already in memory, once. An
        /// interceptor can ask for its text after parsing, so only that
        /// case retains the snapshot.
        #[::napi_derive::napi(ts_return_type = "object")]
        pub fn read_source(from: ::napi::Either<String, ::napi::bindgen_prelude::Uint8Array>, retain: bool) -> ::napi::Result<::napi::bindgen_prelude::External<$crate::napi_engine::FileSource>> {
            $crate::napi_engine::read_source(&from, retain)
        }

        /// The snapshot a parse interceptor explicitly asked to see.
        #[::napi_derive::napi]
        pub fn source_text(#[napi(ts_arg_type = "object")] source: &::napi::bindgen_prelude::External<$crate::napi_engine::FileSource>) -> ::napi::Result<String> {
            source.text().map(str::to_owned)
        }

        /// Parse `source` and keep its tree, adopting its style when
        /// `options` asks (`NativeParseOptions::adopt_style`). As JSON
        /// `{ treeId, errors }`: the id `read` and `disposeTree` take, and
        /// its error regions.
        #[::napi_derive::napi]
        pub fn parse(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env, #[napi(ts_arg_type = "string | object")] mut source: $crate::napi_engine::ParseInput, options: Option<NativeParseOptions>) -> ::napi::Result<String> {
            let source = $crate::napi_engine::parse_input(&mut source)?;
            let claim = next_tree_id()?;
            let tree_id = claim.id();
            let parsed = {
                let mut entered = engine.enter("parse")?;
                let parsed = entered.parse(&source, claim).map_err(::napi::Error::from_reason)?;
                engine.adopt(&mut entered, &source, $crate::read::grammar_id(&parsed.tree().root_node()), options)?;
                parsed
            };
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
        /// whoever still names them. No call enters the engine again, and
        /// disposing it again does nothing.
        #[::napi_derive::napi]
        pub fn dispose(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env) -> ::napi::Result<()> {
            let mut entered = match engine.hold.enter("dispose") {
                Ok(entered) => entered,
                Err($crate::engine_hold::Refused::Disposed { .. }) => return Ok(()),
                Err(refused) => return Err(::napi::Error::from_reason(refused.to_string())),
            };
            $crate::napi_engine::arena_release(&env, entered.arena_mut())?;
            entered.dispose();
            Ok(())
        }

        /// The node at `index` of tree `treeId` read into its native node,
        /// `depth` levels down (one when absent, `Infinity` for all); index 0
        /// is the root. An `ERROR` node reads as its text and coordinate.
        /// Refuses a tree that is not live, an index past its last node,
        /// and a node the model has no route for, naming the kind, the
        /// child and the index.
        #[::napi_derive::napi(ts_return_type = "import('@semmetree/types').WireNode")]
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
        #[::napi_derive::napi(ts_return_type = "import('@semmetree/types').UnitSidesWire[]")]
        pub fn unit_sides(env: ::napi::Env, tree_id: $crate::types::TreeId, index: $crate::types::NodeIndex) -> ::napi::Result<Vec<$crate::layout::UnitSides<<$grammar as $crate::engine::EngineGrammar>::Trivia>>> {
            with_live_node(&env, tree_id, index, |parsed, index| Ok(parsed.unit_sides(index)))
        }

        /// The stored layout of each list slot of the node at `index` of
        /// the live tree `treeId` that stores any: each `{ slot, before?,
        /// after?, separator? }`, by its slot's wire key. Refuses as
        /// `triviaSide` does.
        #[::napi_derive::napi(ts_return_type = "import('@semmetree/types').SlotLayoutWire[]")]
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
        /// slots?, flanks?, trailing?, text?, written?, withSides?, stretches? }`, each
        /// field and each side only when it holds something. Refuses as
        /// `triviaSide` does.
        #[::napi_derive::napi(ts_return_type = "{ trivia?: { leading?: import('@semmetree/types').WireNode[]; trailing?: import('@semmetree/types').WireNode[]; inner?: import('@semmetree/types').WireNode[] }; units?: import('@semmetree/types').UnitSidesWire[]; slots?: import('@semmetree/types').SlotLayoutWire[]; flanks?: number; trailing?: boolean; text?: string; written?: import('@semmetree/types').ByteSpan; withSides?: import('@semmetree/types').ByteSpan; stretches?: import('@semmetree/types').ByteSpan[][] }")]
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
        /// node at `index` of the live tree `treeId`: the ones the tree's
        /// trivia placement assigns it. Refuses a tree that is not live, an
        /// index naming no node of it, and any other side.
        #[::napi_derive::napi(ts_return_type = "import('@semmetree/types').WireNode[]")]
        pub fn trivia_side(
            env: ::napi::Env,
            tree_id: $crate::types::TreeId,
            index: $crate::types::NodeIndex,
            side: String,
        ) -> ::napi::Result<Vec<$crate::trivia::TriviaEntry<<$grammar as $crate::engine::EngineGrammar>::Trivia>>> {
            let side = $crate::napi_engine::trivia_side_from_wire(&side)?;
            with_live_node(&env, tree_id, index, |parsed, index| Ok(parsed.trivia_side(index, side)))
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

        /// One batch of the walk `descendants` makes, under each node
        /// `starts` names in turn (a JSON array of `query::Address`, all in
        /// one tree), each start itself a hit too where it passes. `resume`
        /// is the start and the path an earlier batch stopped at. As JSON
        /// `{ parts, resume }` (`query::StartsBatch`). Refuses what
        /// `descendants` refuses.
        #[::napi_derive::napi]
        pub fn descendants_of_each(
            env: ::napi::Env,
            starts: String,
            #[napi(ts_arg_type = "Array<import('../src/types.ts').TSKindId> | undefined | null")] kinds: Option<Vec<$crate::types::KindId>>,
            resume_start: Option<u32>,
            resume_path: Option<Vec<$crate::types::ChildPosition>>,
            limit: f64,
            plan: Option<String>,
        ) -> ::napi::Result<String> {
            let limit: u32 = $crate::napi_engine::checked_whole(limit, "limit")?;
            let plan = plan.map(|json| $crate::napi_engine::compile_plan(&json)).transpose()?;
            let starts: Vec<$crate::query::Address> = ::serde_json::from_str(&starts).map_err(|e| ::napi::Error::from_reason(e.to_string()))?;
            let Some(first) = starts.first() else { return Err(::napi::Error::from_reason("descendantsOfEach takes at least one start")) };
            let kinds = kinds.unwrap_or_default();
            let (tree_id, _) = $crate::engine::decode_handle(first.tree_handle());
            with_live_tree(&env, tree_id, |parsed| {
                let resume = resume_start.zip(resume_path.as_deref());
                let batch = parsed.descendants_of_each(&starts, &kinds, plan.as_ref(), resume, limit.max(1)).map_err(::napi::Error::from_reason)?;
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
            ts_args_type = "engine: object, node: import('@semmetree/types').WireNode, options?: object | undefined | null, reads?: readonly (readonly number[])[] | undefined | null",
            ts_return_type = "string"
        )]
        pub fn render(
            engine: &::napi::bindgen_prelude::External<EngineHandle>,
            env: ::napi::Env,
            node: $render_root,
            options: Option<$options>,
            reads: Option<Vec<Vec<f64>>>,
        ) -> ::napi::Result<$crate::boundary::RenderedText> {
            let engine = engine.enter("render")?;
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
            engine: &::napi::bindgen_prelude::External<EngineHandle>,
            env: ::napi::Env,
            tree_id: $crate::types::TreeId,
            index: $crate::types::NodeIndex,
            leading: bool,
            trailing: bool,
            options: Option<$options>,
            templates: Option<bool>,
        ) -> ::napi::Result<$crate::boundary::RenderedText> {
            let engine = engine.enter("renderAt")?;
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
            ts_args_type = "engine: object, node: import('@semmetree/types').WireNode, path: string, create: boolean, options?: object | undefined | null, reads?: readonly (readonly number[])[] | undefined | null"
        )]
        pub fn render_to_file(
            engine: &::napi::bindgen_prelude::External<EngineHandle>,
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
            /// run, a side record, a `TextRef` or pool entry, a result's
            /// replacement table.
            #[::napi_derive::napi]
            pub const HELD_RECORD: u32 = $crate::arena::count::held::RECORD;
            #[::napi_derive::napi]
            pub const HELD_RUN: u32 = $crate::arena::count::held::RUN;
            #[::napi_derive::napi]
            pub const HELD_SIDE: u32 = $crate::arena::count::held::SIDE;
            #[::napi_derive::napi]
            pub const HELD_TEXT: u32 = $crate::arena::count::held::TEXT;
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
            /// Whether the parser added a word to a record, a bit of the
            /// mask that takes no words (`arena::side::field::HOLDS_MISSING`).
            #[::napi_derive::napi]
            pub const SIDE_FIELD_HOLDS_MISSING: u32 = $crate::arena::side::field::HOLDS_MISSING;
            /// Whether a built record lies under a record, a bit of the mask
            /// that takes no words (`arena::side::field::HOLDS_BUILT`).
            #[::napi_derive::napi]
            pub const SIDE_FIELD_HOLDS_BUILT: u32 = $crate::arena::side::field::HOLDS_BUILT;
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
            /// A side record's fields after a list's settings, the words a
            /// slot entry takes and the one that holds its separator
            /// (`arena::side::field`).
            #[::napi_derive::napi]
            pub const SIDE_FIELD_FLANKS: u32 = $crate::arena::side::field::FLANKS;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_SLOTS: u32 = $crate::arena::side::field::SLOTS;
            #[::napi_derive::napi]
            pub const SIDE_WORDS_SLOT_ENTRY: u32 = $crate::arena::side::field::SLOT_ENTRY_WORDS;
            #[::napi_derive::napi]
            pub const SIDE_SLOT_ENTRY_SEPARATOR: u32 = $crate::arena::side::field::SLOT_ENTRY_SEPARATOR;
            #[::napi_derive::napi]
            pub const SIDE_FIELD_DEPTH: u32 = $crate::arena::side::field::DEPTH;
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
            pub fn backer_parity(engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env, source: String) -> ::napi::Result<$crate::napi_engine::BackerParityRead> {
                let mut engine = engine.enter("backerParity")?;
                let parity = ::std::panic::catch_unwind(::std::panic::AssertUnwindSafe(|| engine.backer_parity::<$any>(&source)))
                    .map_err(|payload| ::napi::Error::from_reason($crate::panic_msg(&*payload, "backer parity panicked")))?
                    .map_err(::napi::Error::from_reason)?;
                $crate::napi_engine::settle(&env, engine.arena_mut())?;
                Ok($crate::napi_engine::BackerParityRead::new(parity))
            }

            /// The record at `address` of the built arena `owner` holds, a
            /// built one or one a read left, rendered as a render root whose
            /// `leading` and `trailing` edges have no neighbour, from the
            /// arena alone (`Engine::render_at`), with the sides `owner`
            /// holds: the engine that built the arena, which its records'
            /// side writes went to. Its options are `options` over this
            /// engine's; its layout's line breaks take their newline. `read` is the read the
            /// record's route starts at (`RouteRead`), and `text` and `start`
            /// say where its bytes lie (`named_place`). Refuses an address
            /// naming no record its words admit, a read that did not write
            /// the record (`refuse_other_read`), a `source` no read wrote,
            /// and a record whose render refuses.
            #[::napi_derive::napi(ts_args_type = "engine: object, owner: object, address: number, leading: boolean, trailing: boolean, options: object | undefined | null, read: readonly [number, number] | undefined, text: number | undefined, start: number | undefined", ts_return_type = "string")]
            #[allow(clippy::too_many_arguments, reason = "each parameter is one of the JavaScript call's arguments")]
            pub fn arena_render(engine: &::napi::bindgen_prelude::External<EngineHandle>, owner: &::napi::bindgen_prelude::External<EngineHandle>, address: f64, leading: bool, trailing: bool, options: Option<$options>, read: $crate::napi_engine::RouteRead, text: Option<f64>, start: Option<f64>) -> ::napi::Result<$crate::boundary::RenderedText> {
                let engine = engine.enter("arenaRender")?;
                let owner = owner.beside(&engine, "arenaRender")?;
                let at = $crate::arena::Address($crate::napi_engine::checked_whole(address, "address")?);
                let changed = $crate::slot::ChangedEdges { leading, trailing };
                let chunks = owner.built();
                let built = chunks.readable().map_err(|e| ::napi::Error::from_reason(e.to_string()))?;
                $crate::napi_engine::refuse_other_read(built, read, at)?;
                let own = $crate::napi_engine::named_place(text, start)?;
                let table = render_options(&engine, options)?;
                let canonical = ::std::panic::catch_unwind(::std::panic::AssertUnwindSafe(|| owner.render_at(built, at, own, changed, &table, false, $crate::napi_engine::admit_entry::<$grammar>)))
                    .map_err(|payload| ::napi::Error::from_reason($crate::panic_msg(&*payload, "arena_render panicked")))?
                    .map_err(|e| ::napi::Error::from_reason(format!("arena_render failed: {e}")))?;
                Ok($crate::boundary::RenderedText(canonical))
            }

            /// `arenaRender` for the record at `address` of this engine's
            /// own arena, under the engine's options and with no read, whose
            /// output is also kept as a text of the arena's pool
            /// (`ArenaChunks::keep_output`): `[text, words, slots]`. `words`
            /// is empty for a print that keeps nothing. Else it starts with
            /// the output's entry, one hold of which is the caller's, how
            /// many records follow, the output's length in bytes, the
            /// flanks a read of it as a file would stamp (`Flanks::word`) and
            /// what its places leave open: 1 where the print wrote bytes of
            /// a source in no one piece (`Placed::uncopied`), 2 more where it
            /// copied some to two places (`ArenaChunks::output_copies_twice`)
            /// and 4 more where a record it wrote through a frame of its own
            /// has no place below (`Placed::unplaced`):
            /// then three words for each record the print wrote through a
            /// frame of its own, its address and where its own bytes start
            /// and end in the output; then five for each
            /// value of a changed holder written anew, its holder's address,
            /// its slot as an index into `slots`, its item, and where its
            /// bytes start and end. Refuses as `arenaRender`.
            #[cfg(feature = "arena")]
            #[::napi_derive::napi(ts_args_type = "engine: object, address: number, leading: boolean, trailing: boolean", ts_return_type = "[text: string, words: number[], slots: string[]]")]
            pub fn arena_publish(engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env, address: f64, leading: bool, trailing: bool) -> ::napi::Result<($crate::boundary::RenderedText, Vec<u32>, Vec<String>)> {
                let mut engine = engine.enter("arenaPublish")?;
                let (canonical, placed) = print_placed(&engine, address, leading, trailing)?;
                let (words, slots) = $crate::napi_engine::keep_published(&env, &mut engine, &canonical, placed)?;
                Ok(($crate::boundary::RenderedText(canonical), words, slots))
            }

            /// `arenaPublish` whose output is written to `path`
            /// (`save_rendered`) in place of its text, and kept once that
            /// succeeded: `[wrote, words, slots]`. An output the arena then
            /// refuses to keep is not kept, and the call answers that it
            /// wrote, since the file stands.
            #[cfg(feature = "arena")]
            #[::napi_derive::napi(ts_args_type = "engine: object, address: number, leading: boolean, trailing: boolean, path: string, create: boolean", ts_return_type = "[wrote: boolean, words: number[], slots: string[]]")]
            pub fn arena_publish_to_file(engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env, address: f64, leading: bool, trailing: bool, path: String, create: bool) -> ::napi::Result<(bool, Vec<u32>, Vec<String>)> {
                let mut engine = engine.enter("arenaPublishToFile")?;
                let (canonical, placed) = print_placed(&engine, address, leading, trailing)?;
                let wrote = $crate::napi_engine::save_rendered(&path, &canonical, create)?;
                let (words, slots) = $crate::napi_engine::keep_published(&env, &mut engine, &canonical, placed).unwrap_or_default();
                Ok((wrote, words, slots))
            }

            /// The print of the record at `address` of `engine`'s own arena,
            /// under the engine's options and with no read, and where it
            /// landed (`Engine::render_placed`).
            #[cfg(feature = "arena")]
            fn print_placed(engine: &$crate::engine::Engine<$grammar>, address: f64, leading: bool, trailing: bool) -> ::napi::Result<(Vec<u8>, Option<$crate::spacing::Placed>)> {
                let at = $crate::arena::Address($crate::napi_engine::checked_whole(address, "address")?);
                let changed = $crate::slot::ChangedEdges { leading, trailing };
                let built = engine.built().readable().map_err(|e| ::napi::Error::from_reason(e.to_string()))?;
                ::std::panic::catch_unwind(::std::panic::AssertUnwindSafe(|| engine.render_placed(built, at, changed, $crate::napi_engine::admit_entry::<$grammar>)))
                    .map_err(|payload| ::napi::Error::from_reason($crate::panic_msg(&*payload, "arena_publish panicked")))?
                    .map_err(|e| ::napi::Error::from_reason(format!("arena_render failed: {e}")))
            }

            /// Has the subtrees the records of `records` root and the leaves
            /// of the `TextRef`s of `leaves`, what changed records of the
            /// tree whose root is at `owner` hold, the records of `beside`,
            /// what their sides hold (six words of `holders` say of each
            /// changed record where its bytes in the output start and end,
            /// how many of the three are its, and how many of its leaves, the
            /// first ones, its sides hold), and those of `builtRecords` and
            /// `builtLeaves`, what its built records hold, move onto the
            /// output at `to`, the one the last `arenaPublish` kept: what
            /// lies inside the subtrees a part each turn of `arenaDrain`, or
            /// when `arenaFinishMoves` asks, the rest now. Gives each leaf that
            /// print wrote anew a `TextRef` of its bytes there:
            /// `written` holds four words for each, the address of the record
            /// or the run its cell is in, how many words past that address
            /// the cell is, and where its bytes start and end. All or none:
            /// it answers the places among the changed records of those that
            /// can't stand there, none when all moved, after which another
            /// call without them can follow, and `null` where no call can
            /// (`ArenaChunks::move_to_output`).
            #[cfg(feature = "arena")]
            #[::napi_derive::napi(ts_args_type = "engine: object, owner: number, to: number, holders: number[], records: number[], leaves: number[], beside: number[], builtRecords: number[], builtLeaves: number[], written: number[]")]
            #[allow(clippy::too_many_arguments, reason = "each parameter is one of the JavaScript call's arguments")]
            pub fn arena_move_to_output(engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env, owner: f64, to: f64, holders: Vec<u32>, records: Vec<u32>, leaves: Vec<u32>, beside: Vec<u32>, built_records: Vec<u32>, built_leaves: Vec<u32>, written: Vec<u32>) -> ::napi::Result<Option<Vec<u32>>> {
                let mut engine = engine.enter("arenaMoveToOutput")?;
                let owner = $crate::arena::Address($crate::napi_engine::checked_whole(owner, "owner")?);
                let to = $crate::arena::Address($crate::napi_engine::checked_whole(to, "to")?);
                $crate::napi_engine::move_to_output(&env, engine.arena_mut(), <$grammar as $crate::engine::EngineGrammar>::read_shape(), owner, to, [&holders, &records, &leaves, &beside, &built_records, &built_leaves], &written)
            }

            /// Finishes the moves the tree whose root is at `owner` waits
            /// for since `arenaMoveToOutput`, or with `parts`, the addresses
            /// of records of it, and `holders`, those of the records that
            /// hold them, up to its root, those of what the first hold and of
            /// the subtrees they lie in, and no other, with no `parts` those
            /// of the subtrees among `holders`, and answers whether
            /// the tree waits for none any more
            /// (`ArenaChunks::finish_moves`).
            #[cfg(feature = "arena")]
            #[::napi_derive::napi(ts_args_type = "engine: object, owner: number, parts?: number[], holders?: number[]")]
            pub fn arena_finish_moves(engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env, owner: f64, parts: Option<Vec<u32>>, holders: Option<Vec<u32>>) -> ::napi::Result<bool> {
                let mut engine = engine.enter("arenaFinishMoves")?;
                let owner = $crate::arena::Address($crate::napi_engine::checked_whole(owner, "owner")?);
                let [parts, holders] = [parts, holders].map(|at| at.map(|at| at.into_iter().map($crate::arena::Address).collect::<Vec<_>>()));
                let parts = (parts.is_some() || holders.is_some()).then(|| $crate::arena::Parts { records: parts.as_deref().unwrap_or_default(), holders: holders.as_deref().unwrap_or_default() });
                $crate::napi_engine::finish_moves(&env, engine.arena_mut(), owner, parts)
            }

            /// Runs `f` on the node the key `node` names (`NodeId::key`) in
            /// the read its route starts at (`supplied_read`), in a record
            /// whose bytes lie where `own` says (`named_place`): the
            /// tree over the read's records, made for this call, and the id
            /// the call gives the node. Refuses an engine already disposed, a
            /// number that is no key, a read no longer the one named, and a
            /// name the read holds no record of.
            fn with_read_node<R>(
                engine: &::napi::bindgen_prelude::External<EngineHandle>,
                call: &'static str,
                node: f64,
                read: $crate::napi_engine::RouteRead,
                own: (Option<f64>, Option<f64>),
                f: impl FnOnce(&$crate::engine::Records<'_, $grammar>, $crate::types::NodeIndex) -> ::napi::Result<R>,
            ) -> ::napi::Result<R> {
                let engine = engine.enter(call)?;
                let name = $crate::napi_engine::named_key(node)?;
                let read = $crate::napi_engine::supplied_read(name, read)?;
                engine
                    .read_named(read, name, $crate::napi_engine::named_place(own.0, own.1)?, f)
                    .map_err(|e| ::napi::Error::from_reason(e.to_string()))?
                    .ok_or_else(|| ::napi::Error::from_reason(format!("the read at {} wrote no record at {}", read.at.0, name.address())))?
            }

            /// `renderAt` for the node a read left in the built arena that
            /// the key `node` names: rendered as a render root whose
            /// `leading` and `trailing` edges have no neighbour, under
            /// `options` over the engine's, from the arena alone; `templates`
            /// as `renderAt`. `read` is the read the node's route starts at
            /// (`RouteRead`), and `text` and `start` say where the bytes of
            /// the record it names lie (`named_place`). Refuses an engine
            /// already disposed, a number
            /// that is no key, a read no longer the one named or that did not
            /// write the name's record, a name no read's record holds, and a
            /// node whose render refuses.
            #[::napi_derive::napi(ts_args_type = "engine: object, node: number, leading: boolean, trailing: boolean, options: object | undefined | null, templates: boolean | undefined | null, read: readonly [number, number] | undefined, text: number | undefined, start: number | undefined", ts_return_type = "string")]
            #[allow(clippy::too_many_arguments, reason = "each parameter is one of the JavaScript call's arguments")]
            pub fn arena_render_at(engine: &::napi::bindgen_prelude::External<EngineHandle>, node: f64, leading: bool, trailing: bool, options: Option<$options>, templates: Option<bool>, read: $crate::napi_engine::RouteRead, text: Option<f64>, start: Option<f64>) -> ::napi::Result<$crate::boundary::RenderedText> {
                let engine = engine.enter("arenaRenderAt")?;
                let own = $crate::napi_engine::named_place(text, start)?;
                let name = $crate::napi_engine::named_key(node)?;
                let built = engine.built();
                built.readable().map_err(|e| ::napi::Error::from_reason(e.to_string()))?;
                $crate::napi_engine::refuse_other_read(built, read, $crate::arena::Address(name.address()))?;
                let refused = |e: $crate::arena::ArenaError| ::napi::Error::from_reason(format!("render_at failed: {e}"));
                let table = render_options(&engine, options)?;
                let changed = $crate::slot::ChangedEdges { leading, trailing };
                if name.site().is_none() {
                    let canonical = ::std::panic::catch_unwind(::std::panic::AssertUnwindSafe(|| engine.render_at(&built, $crate::arena::Address(name.address()), own, changed, &table, templates == Some(true), $crate::napi_engine::admit_entry::<$grammar>)))
                        .map_err(|payload| ::napi::Error::from_reason($crate::panic_msg(&*payload, "render_at panicked")))?
                        .map_err(|e| ::napi::Error::from_reason(format!("render_at failed: {e}")))?;
                    return Ok($crate::boundary::RenderedText(canonical));
                }
                let trees = $crate::engine::SourceRecords::new(&engine, &built, $crate::napi_engine::admit_entry::<$grammar>);
                let read = $crate::engine::ReadSources::over(&trees);
                let no_node = || ::napi::Error::from_reason(format!("no read wrote a node named {name:?}"));
                let bytes = $crate::arena::Holder::named(built, $crate::arena::Address(name.address()), own.into()).map_err(refused)?.bytes;
                let at = $crate::slot::NodeIdOrCoordinate::NodeId { id: name, bytes, edges: None, changed, facet: None };
                read.holding(at).and_then(|tree| tree.index_named(name, bytes.into())).ok_or_else(no_node)?;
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
            pub fn arena_snapshot_layouts(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, node: f64, holder_byte: Option<f64>, #[napi(ts_arg_type = "readonly [number, number] | undefined")] read: $crate::napi_engine::RouteRead, text: Option<f64>, start: Option<f64>) -> ::napi::Result<Vec<(f64, Box<$crate::layout::NodeLayout<<$grammar as $crate::engine::EngineGrammar>::Trivia>>)>> {
                let holder_byte = holder_byte.map(|byte| $crate::napi_engine::checked_whole::<u32>(byte, "holderByte")).transpose()?;
                with_read_node(engine, "arenaSnapshotLayouts", node, read, (text, start), |tree, index| {
                    Ok($crate::napi_engine::answered(tree, index, "snapshot panicked", || tree.snapshot_layouts(index, holder_byte))?
                        .into_iter()
                        .filter_map(|(index, layout)| $crate::napi_engine::node_key(tree, index).map(|key| (key, layout)))
                        .collect())
                })
            }

            /// `slotLayouts` for the node a read left that the key `node` names.
            #[::napi_derive::napi(ts_return_type = "import('@semmetree/types').SlotLayoutWire[]")]
            pub fn arena_slot_layouts(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, node: f64, #[napi(ts_arg_type = "readonly [number, number] | undefined")] read: $crate::napi_engine::RouteRead, text: Option<f64>, start: Option<f64>) -> ::napi::Result<Vec<$crate::layout::SlotLayout>> {
                with_read_node(engine, "arenaSlotLayouts", node, read, (text, start), |tree, index| Ok(tree.slot_layouts(index)))
            }

            /// `storedLayout` for the records of the source of the node a read
            /// left that the key `node` names: `{ slots }`. A diagnostic.
            #[::napi_derive::napi(ts_return_type = "{ slots: number }")]
            pub fn arena_stored_layout(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, node: f64, #[napi(ts_arg_type = "readonly [number, number] | undefined")] read: $crate::napi_engine::RouteRead, text: Option<f64>, start: Option<f64>) -> ::napi::Result<$crate::layout::StoredLayout> {
                with_read_node(engine, "arenaStoredLayout", node, read, (text, start), |tree, _| Ok(tree.stored_layout()))
            }

            /// `slotSeparator` for the node a read left that the key `node` names.
            #[::napi_derive::napi(ts_return_type = "import('../src/types.ts').TSKindId | null")]
            pub fn arena_slot_separator(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, node: f64, #[napi(ts_arg_type = "readonly [number, number] | undefined")] read: $crate::napi_engine::RouteRead, text: Option<f64>, start: Option<f64>) -> ::napi::Result<Option<$crate::types::KindId>> {
                with_read_node(engine, "arenaSlotSeparator", node, read, (text, start), |tree, index| Ok(tree.slot_separator(index)))
            }

            /// `descendants` for a node a read left records of in the built
            /// arena: `from` names it past the call (JSON, see
            /// `query::NamedAddress`), and the batch names each node it
            /// finds and its start the same way (`query::NamedBatch`), with
            /// the route from the start to each (`query::BatchRoutes`), as
            /// JSON `{ items, resume, origin, prefixes, routes, offsets }`. `read` is
            /// the read the node's route starts at (`supplied_read`), and
            /// `text` and `start` say where the bytes of the record `from`
            /// names lie (`named_place`).
            /// Refuses an engine already disposed, a read no longer live, a
            /// name of a record it did not leave, and a plan whose pattern
            /// the native matcher cannot compile.
            #[::napi_derive::napi]
            #[allow(clippy::too_many_arguments, reason = "each parameter is one of the JavaScript call's arguments")]
            pub fn arena_descendants(
                #[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>,
                from: String,
                #[napi(ts_arg_type = "Array<import('../src/types.ts').TSKindId> | undefined | null")] kinds: Option<Vec<$crate::types::KindId>>,
                resume: Option<Vec<$crate::types::ChildPosition>>,
                limit: f64,
                plan: Option<String>,
                depth: Option<f64>,
                #[napi(ts_arg_type = "readonly [number, number] | undefined")] read: $crate::napi_engine::RouteRead,
                text: Option<f64>,
                start: Option<f64>,
            ) -> ::napi::Result<String> {
                let engine = engine.enter("arenaDescendants")?;
                let limit: u32 = $crate::napi_engine::checked_whole(limit, "limit")?;
                let depth = depth.map(|levels| $crate::napi_engine::checked_whole::<u32>(levels, "depth")).transpose()?;
                let plan = plan.map(|json| $crate::napi_engine::compile_plan(&json)).transpose()?;
                let from: $crate::query::NamedAddress = ::serde_json::from_str(&from).map_err(|e| ::napi::Error::from_reason(format!("not a node address: {e}")))?;
                let read = $crate::napi_engine::supplied_read(from.name(), read)?;
                let batch = engine
                    .descendants_of(read, (from, $crate::napi_engine::named_place(text, start)?), &kinds.unwrap_or_default(), plan.as_ref(), resume.as_deref(), limit.max(1), depth)
                    .map_err(::napi::Error::from_reason)?;
                ::serde_json::to_string(&batch).map_err(|e| ::napi::Error::from_reason(e.to_string()))
            }

            /// `descendantsOfEach` for parts of a built or changed tree in
            /// the built arena that stand as they were read: `starts` (a
            /// JSON array of `query::NamedAddress`) names each by its record,
            /// of one read or several, whose bytes lie where `places` says
            /// (`place_at`), and the batch names what it finds as
            /// `arenaDescendants` does. Refuses an engine already disposed,
            /// a record that is no such part, and a plan whose pattern the
            /// native matcher cannot compile.
            #[::napi_derive::napi]
            #[allow(clippy::too_many_arguments, reason = "each parameter is one of the JavaScript call's arguments")]
            pub fn arena_descendants_of_each(
                #[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>,
                starts: String,
                #[napi(ts_arg_type = "Array<import('../src/types.ts').TSKindId> | undefined | null")] kinds: Option<Vec<$crate::types::KindId>>,
                resume_start: Option<u32>,
                resume_path: Option<Vec<$crate::types::ChildPosition>>,
                limit: f64,
                plan: Option<String>,
                places: Option<Vec<u32>>,
            ) -> ::napi::Result<String> {
                let engine = engine.enter("arenaDescendantsOfEach")?;
                let limit: u32 = $crate::napi_engine::checked_whole(limit, "limit")?;
                let plan = plan.map(|json| $crate::napi_engine::compile_plan(&json)).transpose()?;
                let starts: Vec<$crate::query::NamedAddress> = ::serde_json::from_str(&starts).map_err(|e| ::napi::Error::from_reason(e.to_string()))?;
                let starts: Vec<_> = starts.iter().enumerate().map(|(n, start)| ($crate::arena::Address(start.name().address()), $crate::napi_engine::place_at(places.as_deref(), n))).collect();
                let batch = engine
                    .descendants_of_each(&starts, &kinds.unwrap_or_default(), plan.as_ref(), resume_start.zip(resume_path.as_deref()), limit.max(1))
                    .map_err(::napi::Error::from_reason)?;
                ::serde_json::to_string(&batch).map_err(|e| ::napi::Error::from_reason(e.to_string()))
            }

            /// `planHolds` for nodes a read left records of in the built
            /// arena: `addresses` (a JSON array of `query::NamedAddress`)
            /// names each past the call, all in `read`, the read their
            /// routes start at (`supplied_read`), in records whose bytes lie
            /// where `places` says (`place_at`). Refuses an engine already
            /// disposed, a read no longer live, a name of a record it did
            /// not leave, and a plan whose pattern the native matcher cannot
            /// compile.
            #[::napi_derive::napi]
            pub fn arena_plan_holds(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, addresses: String, plan: String, #[napi(ts_arg_type = "readonly [number, number] | undefined")] read: $crate::napi_engine::RouteRead, places: Option<Vec<u32>>) -> ::napi::Result<Vec<bool>> {
                let engine = engine.enter("arenaPlanHolds")?;
                let plan = $crate::napi_engine::compile_plan(&plan)?;
                let addresses: Vec<$crate::query::NamedAddress> = ::serde_json::from_str(&addresses).map_err(|e| ::napi::Error::from_reason(e.to_string()))?;
                let addresses: Vec<_> = addresses.into_iter().enumerate().map(|(n, address)| (address, $crate::napi_engine::place_at(places.as_deref(), n))).collect();
                let Some((first, _)) = addresses.first() else { return Ok(Vec::new()) };
                let read = $crate::napi_engine::supplied_read(first.name(), read)?;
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
            /// one's in the open chunk they share. A freed chunk's views
            /// stand over its memory until JavaScript was told of it, and
            /// are detached once no chunk took that memory; disposing the
            /// engine detaches both. Refuses an engine already disposed
            /// and a runtime that does not allow external array buffers.
            #[::napi_derive::napi(ts_return_type = "{ allocation: number; data: Uint32Array; meta: Uint8Array } | { allocation: number; refs: Uint32Array; meta: Uint8Array } | { allocation: number; meta: Uint8Array } | null")]
            pub fn read_words(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env, chunk: f64) -> ::napi::Result<Option<$crate::napi_engine::Made>> {
                let mut engine = engine.enter("readWords")?;
                let chunk: u32 = $crate::napi_engine::checked_whole(chunk, "chunk")?;
                $crate::napi_engine::read_chunk(&env, engine.arena_mut(), chunk)
            }

            /// The bytes of a built arena entry, optionally limited to a
            /// UTF-8 span. For a sequence of nearby reads, `limit` lets the
            /// returned span extend to the last character boundary at or
            /// before that byte, without relaxing either requested bound.
            /// Refuses an engine already disposed and an address naming no
            /// entry the arena holds.
            #[::napi_derive::napi(ts_return_type = "string")]
            pub fn read_entry_text(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env, entry: f64, start: Option<f64>, end: Option<f64>, limit: Option<f64>) -> ::napi::Result<$crate::napi_engine::Made> {
                let engine = engine.enter("readEntryText")?;
                let entry = $crate::arena::Address($crate::napi_engine::checked_whole(entry, "entry")?);
                $crate::napi_engine::entry_text(&env, engine.built(), entry, start, end, limit)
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
            pub fn parse_records(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env, #[napi(ts_arg_type = "string | object")] mut source: $crate::napi_engine::ParseInput, options: Option<NativeParseOptions>) -> ::napi::Result<String> {
                let source = $crate::napi_engine::parse_input(&mut source)?;
                let mut entered = engine.enter("parseRecords")?;
                let parsed = entered.parse_records::<$any>(&source).map_err(::napi::Error::from_reason)?;
                let root = match parsed.root {
                    Some(at) => $crate::arena::ArenaRead::header_kind(entered.built(), at).map_err(|e| ::napi::Error::from_reason(e.to_string()))?,
                    None => $crate::types::KindId::ERROR,
                };
                engine.adopt(&mut entered, &source, root, options)?;
                $crate::napi_engine::settle(&env, entered.arena_mut())?;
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
            #[::napi_derive::napi(ts_args_type = "engine: object, owner: object, address: number, leading: boolean, trailing: boolean, path: string, create: boolean, options: object | undefined | null, read: readonly [number, number] | undefined, text: number | undefined, start: number | undefined")]
            #[allow(clippy::too_many_arguments, reason = "each parameter is one of the JavaScript call's arguments")]
            pub fn arena_render_to_file(engine: &::napi::bindgen_prelude::External<EngineHandle>, owner: &::napi::bindgen_prelude::External<EngineHandle>, address: f64, leading: bool, trailing: bool, path: String, create: bool, options: Option<$options>, read: $crate::napi_engine::RouteRead, text: Option<f64>, start: Option<f64>) -> ::napi::Result<bool> {
                let rendered = arena_render(engine, owner, address, leading, trailing, options, read, text, start)?;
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
                engine: &::napi::bindgen_prelude::External<EngineHandle>,
                owner: &::napi::bindgen_prelude::External<EngineHandle>,
                kind: u32,
                text: u32,
                sides: Option<::std::collections::HashMap<String, Vec<u32>>>,
                leading: bool,
                trailing: bool,
                options: Option<$options>,
            ) -> ::napi::Result<$crate::boundary::RenderedText> {
                let engine = engine.enter("renderBuiltLeaf")?;
                let owner = owner.beside(&engine, "renderBuiltLeaf")?;
                let kind = $crate::types::KindId(u16::try_from(kind).map_err(|_| ::napi::Error::from_reason(format!("kind {kind} is wider than a kind")))?);
                let table = render_options(&engine, options)?;
                let sides = sides.into_iter().flatten().map(|(side, cells)| Ok(($crate::napi_engine::trivia_side_from_wire(&side)?, cells))).collect::<::napi::Result<Vec<_>>>()?;
                let root = owner.written().root_leaf(owner.built(), sides).map_err(|e| ::napi::Error::from_reason(e.to_string()))?;
                let canonical = {
                    let chunks = owner.built();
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
                engine: &::napi::bindgen_prelude::External<EngineHandle>,
                owner: &::napi::bindgen_prelude::External<EngineHandle>,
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
            /// `Uint8Array` over its counts' meta (`count`), the freed
            /// chunks JavaScript was not told of, and the chunk this one
            /// sealed with a `Uint8Array` over its meta, now sized for the
            /// entries it holds. `told` is as `arenaRelease` takes it.
            /// A call that fails leaves the open chunk open and frees
            /// none. `own`, a chunk one
            /// entry takes whole, which seals none and leaves the open one
            /// open (`ArenaChunks::alloc_own_words`). A trivia entry this
            /// engine's store answers renders from it. Refuses an empty
            /// chunk, a shared one past a chunk's words, an engine already
            /// disposed, and a runtime that does not allow external array
            /// buffers.
            #[::napi_derive::napi(ts_return_type = "{ chunk: number; allocation: number; data: Uint32Array; meta: Uint8Array; freed: number[]; sealed?: { chunk: number; meta: Uint8Array } }")]
            pub fn arena_words(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env, length: f64, own: bool, told: Option<f64>) -> ::napi::Result<$crate::napi_engine::Made> {
                let mut engine = engine.enter("arenaWords")?;
                let length: u32 = $crate::napi_engine::checked_whole(length, "length")?;
                let told = $crate::napi_engine::told_of(told)?;
                $crate::napi_engine::built_chunk(&env, engine.arena_mut(), $crate::arena::ChunkKind::Words, length, own, told)
            }

            /// The chunk of the built arena's strings that builders append
            /// text to, with at least `least` bytes past those written into
            /// it: the open one while it has the room, else a new one
            /// native sizes. Answered as `arenaWords` answers a chunk of
            /// words, its `data` a `Uint8Array`; its meta holds the cell
            /// count, then the bytes written, where the next entry goes.
            #[::napi_derive::napi(ts_return_type = "{ chunk: number; allocation: number; data: Uint8Array; meta: Uint8Array; freed: number[] }")]
            pub fn arena_bytes(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env, least: f64, told: Option<f64>) -> ::napi::Result<$crate::napi_engine::Made> {
                let mut engine = engine.enter("arenaBytes")?;
                let least: u32 = $crate::napi_engine::checked_whole(least, "least")?;
                let told = $crate::napi_engine::told_of(told)?;
                $crate::napi_engine::built_chunk(&env, engine.arena_mut(), $crate::arena::ChunkKind::Strings, least, false, told)
            }

            /// The `TextRef` chunk builders append their leaves' whole
            /// `TextRef`s to, with at least `least` words past those written
            /// into it: the open one while it has the room, else a new one.
            /// Answered as `arenaWords` answers a chunk of words; its meta
            /// holds the chunk's count, then the words written, where the
            /// next `TextRef` goes.
            #[::napi_derive::napi(ts_return_type = "{ chunk: number; allocation: number; data: Uint32Array; meta: Uint8Array; freed: number[] }")]
            pub fn arena_text_refs(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env, least: f64, told: Option<f64>) -> ::napi::Result<$crate::napi_engine::Made> {
                let mut engine = engine.enter("arenaTextRefs")?;
                let least: u32 = $crate::napi_engine::checked_whole(least, "least")?;
                let told = $crate::napi_engine::told_of(told)?;
                $crate::napi_engine::built_chunk(&env, engine.arena_mut(), $crate::arena::ChunkKind::TextRefs, least, false, told)
            }

            /// Takes `more` counts more of the built entry at `address`,
            /// whose count saturated. Refuses an address no entry starts at
            /// and a count that has not saturated.
            #[::napi_derive::napi]
            pub fn arena_bump(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, address: f64, more: f64) -> ::napi::Result<()> {
                let mut engine = engine.enter("arenaBump")?;
                let address = $crate::arena::Address($crate::napi_engine::checked_whole(address, "address")?);
                let more = $crate::napi_engine::checked_whole(more, "count")?;
                engine.built_mut().bump(address, more).map_err(|e| ::napi::Error::from_reason(e.to_string()))?;
                Ok(())
            }

            /// Releases each entry `batch` names, as pairs of its address,
            /// a builder's or a read's, and its form: a record (`held` 0), a
            /// run (1), a side record (2) or a `TextRef` or pool entry (3), with
            /// `HELD_DROPPED` set beside it when the caller already dropped
            /// the entry's count to zero. Any other entry gives back one
            /// count. An entry whose count reaches zero releases what it
            /// holds, and a chunk left holding nothing live is freed, its
            /// memory kept until JavaScript was told of it. Refuses a batch of an odd length and an
            /// unknown form before releasing any entry; otherwise releases
            /// every entry and refuses with the first of a count below zero,
            /// an address no entry starts at, and an engine already disposed.
            /// `told` is how many freed chunks JavaScript was told of so far,
            /// by this call's answers and the chunk answers' (`arenaWords`):
            /// the memory and the numbers of those are handed out again from
            /// here on, and of no chunk freed since. Answers the freed
            /// chunks JavaScript was not told of, a read's or a builder's,
            /// the one freed first first, or null when there are none; a
            /// refused batch answers none, and the next answer names them.
            #[::napi_derive::napi]
            pub fn arena_release(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env, batch: ::napi::bindgen_prelude::Float64Array, told: Option<f64>) -> ::napi::Result<Option<Vec<u32>>> {
                let mut engine = engine.enter("arenaRelease")?;
                let told = $crate::napi_engine::told_of(told)?;
                let entries = $crate::napi_engine::released_entries(&batch)?;
                $crate::napi_engine::told(engine.arena_mut(), told);
                let released = engine.built_mut().release_batch(entries).map_err(|e| ::napi::Error::from_reason(e.to_string()));
                $crate::napi_engine::settle(&env, engine.arena_mut())?;
                released?;
                Ok($crate::napi_engine::untold(engine.arena_mut()))
            }

            /// Copies what each pair of `batch` names, a cell and its form, a
            /// record's (`held` 0) or a run's (1), with every record, run and
            /// side record under it, and puts the copy's cell in its source's
            /// place. A copy of a record a read left shares nothing with that
            /// read but the text both name. Four words before the pairs say
            /// where to write: the words chunk builders append to, its first
            /// free word, how many of its blocks are ranked, and 1 for a batch
            /// that goes on; the word and the blocks are moved on past what the
            /// call placed. Answers 0 once every
            /// copy is whole, else the words the next entry needs: the same
            /// batch then goes on in a chunk with that room, and for
            /// `longRunWords` or more in one of just that length. A cell whose
            /// copy is not begun is 0, and each other holds a count, also when
            /// the call refuses a batch of an odd length, an unknown form or a
            /// released record. An engine already disposed refuses, the batch
            /// left as it was.
            #[::napi_derive::napi]
            pub fn arena_copy(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env, batch: ::napi::bindgen_prelude::Uint32ArraySlice) -> ::napi::Result<u32> {
                $crate::napi_engine::arena_copy(&env, engine.enter("arenaCopy")?.arena_mut(), batch)
            }

            /// The changed records the last batch of copies copied, each one's
            /// address and then its copy's, whose side record names the
            /// replacement table of its source's: the table has no rows of the
            /// copy.
            #[::napi_derive::napi]
            pub fn arena_copied_changed(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>) -> ::napi::Result<Vec<u32>> {
                Ok($crate::napi_engine::arena_copied_changed(engine.enter("arenaCopiedChanged")?.built()))
            }

            /// Where what the sides of the record at `at` hold stands in the
            /// text its own bytes are of, each found by its text: the first and
            /// last byte its template writes, then for each part the word and
            /// item of its site, both 0 for the record's own side, 0 for the
            /// leading side, 1 for a value and 2 for the trailing side, and its
            /// first and last byte. A side that a token of the value's holder
            /// divides is one part for each stretch of it, in the order they
            /// stand in. A value is there with `values` alone, one
            /// that has a text of its own. Last, only where there is such a
            /// side, one word for the sides on which a read leaves out of the
            /// record's bytes what its first or last value holds there: 1 for
            /// the leading and 2 for the trailing side. `text` and `start` say
            /// where the record's bytes lie (`named_place`). Refuses an engine
            /// already disposed, and a record that names no bytes.
            #[::napi_derive::napi]
            pub fn arena_standing(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, at: f64, values: bool, text: Option<f64>, start: Option<f64>) -> ::napi::Result<Vec<u32>> {
                let at = $crate::arena::Address($crate::napi_engine::checked_whole(at, "record")?);
                let mut engine = engine.enter("arenaStanding")?;
                engine.standing_words(at, $crate::napi_engine::named_place(text, start)?, values).map_err(|e| ::napi::Error::from_reason(e.to_string()))
            }

            /// The bytes of the record at `at` from where its first value
            /// starts to where its last one ends, in the text its own bytes
            /// are of: on a side where a token of the record's own stands past
            /// that value, the record's own edge. `text` and `start` are as
            /// `arenaStanding` takes them. Refuses an engine already
            /// disposed, and a record that names no bytes.
            #[::napi_derive::napi]
            pub fn arena_reach(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, at: f64, text: Option<f64>, start: Option<f64>) -> ::napi::Result<Vec<u32>> {
                let at = $crate::arena::Address($crate::napi_engine::checked_whole(at, "record")?);
                engine.enter("arenaReach")?.reach_words(at, $crate::napi_engine::named_place(text, start)?).map_err(|e| ::napi::Error::from_reason(e.to_string()))
            }

            /// The bytes the built arena's chunks take, of them the bytes
            /// their counts take, and the entries not yet released in the
            /// words chunks `builders` names, pairs of a chunk's number and
            /// its allocation identity: `{ chunks, counts, live }`. A
            /// diagnostic.
            #[::napi_derive::napi(ts_return_type = "{ chunks: number; counts: number; live: number }")]
            pub fn arena_memory(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env, builders: ::napi::bindgen_prelude::Float64Array) -> ::napi::Result<$crate::napi_engine::Made> {
                let engine = engine.enter("arenaMemory")?;
                $crate::napi_engine::arena_memory(&env, engine.built(), &builders)
            }

            /// Refuses, by name, a runtime that does not allow external
            /// array buffers, which arena node storage reads every chunk
            /// through.
            #[::napi_derive::napi]
            pub fn external_buffers(env: ::napi::Env) -> ::napi::Result<()> {
                $crate::napi_engine::check_external_buffers(&env)
            }

            /// One turn of the engine's cleanup, which the binding runs
            /// from the event loop once chunks were freed or a print was
            /// published: published trees move on (`arenaMoveToOutput`), and
            /// the memory of freed chunks no chunk took since is given up,
            /// each buffer detached and then left to its finalizer, within
            /// `budget` (`drain`). `told` is as `arenaRelease` takes it. Answers
            /// `{ more, freed }`: whether another turn has work, and the
            /// freed chunks JavaScript was not told of.
            #[cfg(feature = "arena")]
            #[::napi_derive::napi]
            pub fn arena_drain(#[napi(ts_arg_type = "object")] engine: &::napi::bindgen_prelude::External<EngineHandle>, env: ::napi::Env, budget: f64, told: Option<f64>) -> ::napi::Result<$crate::napi_engine::Drained> {
                let budget = $crate::napi_engine::checked_whole(budget, "budget")?;
                let told = $crate::napi_engine::told_of(told)?;
                let mut engine = engine.enter("arenaDrain")?;
                $crate::napi_engine::told(engine.arena_mut(), told);
                $crate::napi_engine::drain(&env, engine.arena_mut(), budget)
            }

            /// `[made, pinned, viewed, detached, freed]`: this thread's
            /// counts of buffers made over arena chunk memory, of pins
            /// taken on them, of arrays made over them, of buffers
            /// detached, and of exported chunks their buffers' finalizers
            /// freed. A diagnostic: tests tell a chunk
            /// the arena let go of from memory that was freed by it.
            #[cfg(feature = "arena")]
            #[::napi_derive::napi]
            pub fn arena_buffer_counts() -> Vec<f64> {
                $crate::napi_engine::buffer_counts()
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

/// A strong reference to a buffer made over a chunk's memory: while it is
/// held the buffer lives, and so does the memory its finalizer owns.
#[cfg(feature = "arena")]
struct Pin(napi::sys::napi_ref);

#[cfg(feature = "arena")]
impl Pin {
    fn new(env: &napi::Env, buffer: napi::sys::napi_value) -> napi::Result<Self> {
        fault(Fault::Pin)?;
        let mut raw = std::ptr::null_mut();
        // SAFETY: `buffer` is live in `env`; a reference of count 1 is strong.
        napi::check_status!(unsafe { napi::sys::napi_create_reference(env.raw(), buffer, 1, &raw mut raw) })?;
        Ok(Self(raw))
    }

    fn get(&self, env: &napi::Env) -> napi::Result<napi::sys::napi_value> {
        let mut value = std::ptr::null_mut();
        // SAFETY: the reference was made in this addon's env and is not deleted.
        napi::check_status!(unsafe { napi::sys::napi_get_reference_value(env.raw(), self.0, &raw mut value) })?;
        if value.is_null() {
            return Err(napi::Error::from_reason(BUFFER_GONE));
        }
        Ok(value)
    }
}

/// The refusal of a chunk whose buffer no longer stands over its memory:
/// one detached or transferred from JavaScript.
pub const BUFFER_GONE: &str = "the buffer over an arena chunk is detached or not over the chunk's memory";

/// A step of an export or a retirement a test makes fail.
#[cfg(feature = "arena")]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Fault {
    Create,
    Pin,
    View,
    Detach,
}

#[cfg(feature = "arena")]
impl Fault {
    const NAMES: [(&'static str, Self); 4] = [("create", Self::Create), ("pin", Self::Pin), ("view", Self::View), ("detach", Self::Detach)];
}

/// The variable a test names the fault in, as `<step>:<n>`: the `n`th time
/// the step runs on a thread it fails, once.
pub const FAULT_VARIABLE: &str = "SMTREE_ARENA_FAULT";

#[cfg(feature = "arena")]
thread_local! {
    static FAULT: std::cell::Cell<Option<(Fault, u32)>> = std::cell::Cell::new(std::env::var(FAULT_VARIABLE).ok().and_then(|named| {
        let (step, nth) = named.split_once(':')?;
        let fault = Fault::NAMES.iter().find(|(name, _)| *name == step)?.1;
        Some((fault, nth.parse().ok().filter(|&nth| nth > 0)?))
    }));
    /// Buffers made, pins taken, arrays made over them, buffers detached,
    /// and exported chunks their finalizers freed, on this thread.
    static BUFFER_COUNTS: std::cell::Cell<[u64; 5]> = const { std::cell::Cell::new([0; 5]) };
    /// The env this thread's pins were made in, in which they are read.
    static PIN_ENV: std::cell::Cell<napi::sys::napi_env> = const { std::cell::Cell::new(std::ptr::null_mut()) };
}

#[cfg(feature = "arena")]
const MADE: usize = 0;
#[cfg(feature = "arena")]
const PINNED: usize = 1;
#[cfg(feature = "arena")]
const VIEWED: usize = 2;
#[cfg(feature = "arena")]
const DETACHED: usize = 3;
#[cfg(feature = "arena")]
const FREED: usize = 4;

/// Counts one more of `which` on this thread. A thread whose locals are
/// gone, as at its exit, counts nothing.
#[cfg(feature = "arena")]
fn count_buffer(which: usize) {
    let _ = BUFFER_COUNTS.try_with(|counts| {
        let mut now = counts.get();
        now[which] += 1;
        counts.set(now);
    });
}

/// Fails where a test asked `step` to (`FAULT_VARIABLE`).
#[cfg(feature = "arena")]
fn fault(step: Fault) -> napi::Result<()> {
    FAULT.with(|fault| match fault.get() {
        Some((named, left)) if named == step => {
            fault.set((left > 1).then_some((named, left - 1)));
            if left == 1 {
                return Err(napi::Error::from_reason(format!("{FAULT_VARIABLE} failed {step:?}")));
            }
            Ok(())
        }
        _ => Ok(()),
    })
}

/// Where the buffer under the strong reference `reference` stands now
/// (`Pinned::extent`): none for a reference napi cannot read, and a null
/// address for a buffer that was detached.
#[cfg(feature = "arena")]
unsafe fn pinned_extent(reference: *mut std::ffi::c_void) -> Option<(*mut u8, usize)> {
    let env = PIN_ENV.get();
    let (mut buffer, mut data, mut bytes) = (std::ptr::null_mut(), std::ptr::null_mut(), 0);
    // SAFETY: the caller holds the reference, made in `env` on this thread.
    if unsafe { napi::sys::napi_get_reference_value(env, reference.cast(), &raw mut buffer) } != napi::sys::Status::napi_ok || buffer.is_null() {
        return None;
    }
    // SAFETY: `buffer` is the array buffer the reference keeps.
    (unsafe { napi::sys::napi_get_arraybuffer_info(env, buffer, &raw mut data, &raw mut bytes) } == napi::sys::Status::napi_ok).then_some((data.cast(), bytes))
}

/// Frees the chunk memory a buffer's finalizer owns.
#[cfg(feature = "arena")]
unsafe extern "C" fn free_exported<T: crate::arena::ChunkUnit>(_env: napi::sys::napi_env, _data: *mut std::ffi::c_void, hint: *mut std::ffi::c_void) {
    // SAFETY: `hint` is the box `external_buffer` leaked for this buffer, and
    // the finalizer runs once.
    drop(unsafe { Box::from_raw(hint.cast::<crate::arena::ChunkMem<T>>()) });
    count_buffer(FREED);
}

/// An array buffer over `mem`, with no copy, whose finalizer owns the
/// memory and alone frees it.
///
/// # Errors
///
/// `EXTERNAL_BUFFERS_REFUSED` where the runtime refuses external buffers,
/// and any other status napi refuses with, each with the memory, which no
/// buffer was made over.
#[cfg(feature = "arena")]
fn external_buffer<T: crate::arena::ChunkUnit>(env: &napi::Env, mem: crate::arena::ChunkMem<T>) -> Result<napi::sys::napi_value, (crate::arena::ChunkMem<T>, napi::Error)> {
    if let Err(failed) = fault(Fault::Create) {
        return Err((mem, failed));
    }
    let (data, bytes) = (mem.at().as_ptr().cast::<std::ffi::c_void>(), mem.at().byte_len());
    let hint = Box::into_raw(Box::new(mem));
    let mut buffer = std::ptr::null_mut();
    // SAFETY: `data` names `bytes` bytes that live until the finalizer
    // drops `hint`, which only it does once the buffer is made.
    let status = unsafe { napi::sys::napi_create_external_arraybuffer(env.raw(), data, bytes, Some(free_exported::<T>), hint.cast(), &raw mut buffer) };
    if status != napi::sys::Status::napi_ok {
        // SAFETY: napi made no buffer, so nothing else takes back `hint`.
        let mem = *unsafe { Box::from_raw(hint) };
        let refused = if status == napi::sys::Status::napi_no_external_buffers_allowed { napi::Error::from_reason(EXTERNAL_BUFFERS_REFUSED) } else { napi::Error::new(napi::Status::from(status), "no external array buffer was made") };
        return Err((mem, refused));
    }
    count_buffer(MADE);
    Ok(buffer)
}

/// The address and the bytes of `buffer`: null and none once it is detached.
///
/// # Errors
///
/// A status napi refuses with.
#[cfg(feature = "arena")]
fn extent(env: &napi::Env, buffer: napi::sys::napi_value) -> napi::Result<(*mut std::ffi::c_void, usize)> {
    let (mut data, mut bytes) = (std::ptr::null_mut(), 0);
    // SAFETY: `buffer` is a live array buffer this addon made.
    napi::check_status!(unsafe { napi::sys::napi_get_arraybuffer_info(env.raw(), buffer, &raw mut data, &raw mut bytes) })?;
    Ok((data, bytes))
}

/// A typed array over every element of `buffer`.
///
/// # Errors
///
/// A status napi refuses with.
#[cfg(feature = "arena")]
fn array_over<T: ChunkElement>(env: &napi::Env, buffer: napi::sys::napi_value) -> napi::Result<Made> {
    fault(Fault::View)?;
    let (_, bytes) = extent(env, buffer)?;
    let mut array = std::ptr::null_mut();
    // SAFETY: `buffer` is live in `env` and holds `bytes` bytes.
    napi::check_status!(unsafe { napi::sys::napi_create_typedarray(env.raw(), T::TYPE, bytes / std::mem::size_of::<T>(), buffer, 0, &raw mut array) })?;
    count_buffer(VIEWED);
    Ok(Made(array))
}

/// `[made, pinned, viewed, detached, freed]`: this thread's counts of
/// buffers made over chunk memory, of pins taken on them, of arrays made
/// over them, of buffers detached, and of exported chunks their buffers'
/// finalizers freed.
#[cfg(feature = "arena")]
#[must_use]
pub fn buffer_counts() -> Vec<f64> {
    #[allow(clippy::cast_precision_loss, reason = "counts well below 2^53")]
    BUFFER_COUNTS.get().map(|count| count as f64).to_vec()
}

/// Refuses, by name, a runtime that does not allow external array buffers.
///
/// # Errors
///
/// `EXTERNAL_BUFFERS_REFUSED`, or any other status napi refuses with.
#[cfg(feature = "arena")]
pub fn check_external_buffers(env: &napi::Env) -> napi::Result<()> {
    external_buffer(env, crate::arena::ChunkMem::<u8>::zeroed(1)).map(drop).map_err(|(_, refused)| refused)
}

/// The buffers made over one arena's chunk memory, each under the number
/// the memory names it by (`Mem::Exported`) and pinned, so the memory its
/// finalizer owns stands while the arena uses it; those given up and still
/// to detach; and the bytes of the arena's memory reported to V8.
#[cfg(feature = "arena")]
pub struct Buffers {
    pins: std::collections::HashMap<crate::arena::BufferId, Pin, crate::heap::IndexState>,
    made: u32,
    retiring: Vec<crate::arena::BufferId>,
    /// Whether a buffer was made over memory the arena uses and no pin was
    /// taken: its holder lets go of the arena before it answers.
    lost: bool,
    /// The env the pins were made in, for an arena collected with them.
    env: napi::sys::napi_env,
    reported: Reported,
}

#[cfg(feature = "arena")]
impl Default for Buffers {
    fn default() -> Self {
        Self { pins: std::collections::HashMap::default(), made: 0, retiring: Vec::new(), lost: false, env: std::ptr::null_mut(), reported: Reported::default() }
    }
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

// SAFETY: as `napi::Ref` is: every reference is made, read and deleted
// only on the JavaScript thread, each inside a call that hands over its
// `env`, or in the finalizer of the engine that holds them, which runs
// there too.
#[cfg(feature = "arena")]
unsafe impl Send for Buffers {}

#[cfg(feature = "arena")]
impl std::fmt::Debug for Buffers {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Buffers").field("pins", &self.pins.len()).field("retiring", &self.retiring).field("reported", &self.reported.0).finish_non_exhaustive()
    }
}

#[cfg(feature = "arena")]
impl Drop for Buffers {
    /// Lets go of the pins of an arena collected without being released:
    /// the buffers are JavaScript's alone from here, and each frees its
    /// memory when it is collected. No buffer is read or detached.
    fn drop(&mut self) {
        for (_, pin) in self.pins.drain() {
            // SAFETY: the reference was made in `env`, which outlives every
            // finalizer it runs, and this is its only owner.
            let _ = unsafe { napi::sys::napi_delete_reference(self.env, pin.0) };
        }
    }
}

#[cfg(feature = "arena")]
impl Buffers {
    /// A typed array JavaScript reads `mem` through: over the buffer pinned
    /// for it, else over a new one, which takes the memory for its
    /// finalizer to free and is pinned under a number `mem` keeps.
    ///
    /// # Errors
    ///
    /// As `external_buffer`, with the memory still the arena's; a pin napi
    /// refuses, after which the arena is lost (`lost`); `BUFFER_GONE` for a
    /// buffer detached or no longer over `mem`; and an array napi refuses,
    /// with the buffer still pinned.
    pub fn view<T: ChunkElement + crate::arena::ChunkUnit>(&mut self, env: &napi::Env, calls: crate::arena::CallsAt, mem: &mut crate::arena::Mem<T>) -> napi::Result<Made> {
        if let Some(buffer) = mem.buffer() {
            let pin = self.pins.get(&buffer).ok_or_else(|| napi::Error::from_reason(BUFFER_GONE))?;
            let buffer = pin.get(env)?;
            let (data, bytes) = extent(env, buffer)?;
            if bytes != mem.byte_len() || (bytes != 0 && data != mem.at().as_ptr().cast()) {
                return Err(napi::Error::from_reason(BUFFER_GONE));
            }
            return array_over::<T>(env, buffer);
        }
        self.pins.try_reserve(1).map_err(|e| napi::Error::from_reason(e.to_string()))?;
        let number = crate::arena::BufferId(self.made);
        let Some(owner) = mem.export(number) else { return Err(napi::Error::from_reason(BUFFER_GONE)) };
        let buffer = match external_buffer(env, owner) {
            Ok(buffer) => buffer,
            Err((owner, refused)) => {
                mem.take_back(owner);
                return Err(refused);
            }
        };
        self.made += 1;
        let pin = Pin::new(env, buffer).inspect_err(|_| self.lost = true)?;
        count_buffer(PINNED);
        mem.pin(crate::arena::Pinned { reference: pin.0.cast(), extent: pinned_extent }, calls);
        self.pins.insert(number, pin);
        self.env = env.raw();
        PIN_ENV.set(env.raw());
        array_over::<T>(env, buffer)
    }

    /// Whether a buffer stands over memory the arena uses with no pin
    /// (`view`): nothing keeps that memory, so the arena is to be released
    /// before its holder answers.
    #[must_use]
    pub fn lost(&self) -> bool {
        self.lost
    }

    /// The pins held now.
    #[must_use]
    pub fn pinned(&self) -> usize {
        self.pins.len()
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

    /// Detaches the buffer `number`, so every array over it reads as empty,
    /// then lets go of its pin: its memory is freed when the buffer is
    /// collected.
    ///
    /// # Errors
    ///
    /// A status napi refuses with; the pin is then still held.
    fn retire(&mut self, env: &napi::Env, number: crate::arena::BufferId) -> napi::Result<()> {
        let Some(pin) = self.pins.get(&number) else { return Ok(()) };
        let buffer = pin.get(env)?;
        fault(Fault::Detach)?;
        let mut detached = false;
        // SAFETY: `buffer` is the array buffer `external_buffer` made.
        napi::check_status!(unsafe { napi::sys::napi_is_detached_arraybuffer(env.raw(), buffer, &raw mut detached) })?;
        if !detached {
            // SAFETY: as above.
            napi::check_status!(unsafe { napi::sys::napi_detach_arraybuffer(env.raw(), buffer) })?;
        }
        count_buffer(DETACHED);
        let Some(pin) = self.pins.remove(&number) else { return Ok(()) };
        // SAFETY: the reference was made in this addon's env, and the pin
        // taken out of the table is its only owner.
        napi::check_status!(unsafe { napi::sys::napi_delete_reference(env.raw(), pin.0) })
    }

    /// Retires the buffers `given` up and those an earlier call could not
    /// (`retire`): one that fails again waits for the next call.
    ///
    /// # Errors
    ///
    /// The first status napi refused with, once every buffer was tried.
    pub fn retire_given(&mut self, env: &napi::Env, given: Vec<crate::arena::BufferId>) -> napi::Result<()> {
        self.retiring.extend(given);
        let mut failed = Ok(());
        for number in std::mem::take(&mut self.retiring) {
            if let Err(refused) = self.retire(env, number) {
                self.retiring.push(number);
                failed = failed.and(Err(refused));
            }
        }
        failed
    }

    /// Retires every buffer (`retire`), reports the holder's memory as
    /// gone, and answers the change.
    ///
    /// # Errors
    ///
    /// The first status napi refused with, once every buffer was tried: the
    /// buffers that failed are still pinned.
    pub fn detach(&mut self, env: &napi::Env) -> napi::Result<i64> {
        let all = self.pins.keys().copied().collect();
        self.retiring.clear();
        self.retire_given(env, all)?;
        self.report(env, 0)
    }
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

/// A chunk of the arena's, of `kind`: the string chunk
/// builders append text to with at least `length` bytes of room
/// (`ArenaChunks::open_strings`), the `TextRef` chunk they append to with
/// at least `length` words of room (`ArenaChunks::open_text_refs`), or a new
/// chunk of `length` words: shared (`ArenaChunks::alloc_words`), or, `own`,
/// one entry takes whole (`ArenaChunks::alloc_own_words`).
/// Answers `{ chunk, allocation, data, meta, freed, sealed }`: its number,
/// the allocation identity that hand-out of the number took
/// (`ArenaChunks::allocation`), the typed arrays over it and its meta, held
/// weakly in the arena's buffers and reported to V8, the freed chunks
/// JavaScript was not told of, and the word chunk it sealed with its new
/// meta. `told` is how many freed chunks JavaScript was told of
/// (`ArenaChunks::told`). A call that fails undoes the opening
/// (`ArenaChunks::undo_open`): the chunk the new one replaced is open
/// again, and none is freed.
///
/// # Errors
///
/// What `ArenaChunks` refuses, a chunk of units, which no builder opens,
/// and what `Buffers::view` does.
#[cfg(feature = "arena")]
pub fn built_chunk(env: &napi::Env, arena: &mut crate::engine::BuiltArena, kind: crate::arena::ChunkKind, length: u32, own: bool, told: u64) -> napi::Result<Made> {
    arena.chunks.told(told);
    let made = chunk_made(*env, arena, kind, length, own);
    release_lost(*env, arena);
    made
}

/// Releases `arena` when a buffer was made over memory it uses and could
/// not be pinned (`Buffers::lost`): nothing keeps that memory, so no call
/// reads the arena again. The buffers that will not detach stay pinned.
#[cfg(feature = "arena")]
fn release_lost(env: napi::Env, arena: &mut crate::engine::BuiltArena) {
    if arena.buffers.lost() {
        let _ = arena.buffers.detach(&env);
        arena.chunks.release_all();
    }
}

#[cfg(feature = "arena")]
fn chunk_made(env: napi::Env, arena: &mut crate::engine::BuiltArena, kind: crate::arena::ChunkKind, length: u32, own: bool) -> napi::Result<Made> {
    use crate::arena::ChunkKind;
    let env = &env;
    let refused = |e: crate::arena::ArenaError| napi::Error::from_reason(e.to_string());
    let crate::engine::BuiltArena { chunks, buffers } = arena;
    let open = match kind {
        ChunkKind::Strings => chunks.open_chunk(1),
        ChunkKind::TextRefs => chunks.open_chunk(2),
        ChunkKind::Words | ChunkKind::Units => None,
    };
    chunks.defer_open();
    let opened = match kind {
        ChunkKind::Strings => chunks.open_strings(length).map(|made| (made.chunk, None)),
        ChunkKind::TextRefs => chunks.open_text_refs(length).map(|made| (made.chunk, None)),
        ChunkKind::Words if own => chunks.alloc_own_words(length).map(|made| (made.chunk, None)),
        ChunkKind::Words => chunks.open_words(length).map(|(made, replaced)| (made.chunk, replaced)),
        ChunkKind::Units => Err(crate::arena::ArenaError::Unwritable("no builder opens chunk 0, which holds no memory")),
    };
    let (chunk, sealed) = match opened {
        Ok(opened) => opened,
        Err(e) => {
            chunks.undo_open(None);
            return Err(refused(e));
        }
    };
    let viewed = chunk_views(*env, chunks, buffers, kind, chunk, sealed);
    match viewed {
        Ok(_) => chunks.keep_open(),
        Err(_) => chunks.undo_open((open != Some(chunk)).then_some(chunk)),
    }
    viewed
}

/// What `built_chunk` answers for the chunk `chunk` of `kind`, just made
/// or still open, which replaced the word chunk `replaced` as the open one.
/// That chunk is sealed here, last and only when the answer was made: its
/// smaller meta and the array over it are made first
/// (`ArenaChunks::sized_meta`), and the chunk takes that meta once nothing
/// can fail any more (`ArenaChunks::seal`). JavaScript learns of a seal from
/// this answer alone, so a call that fails leaves the chunk counting in the
/// meta JavaScript reads.
#[cfg(feature = "arena")]
fn chunk_views(env: napi::Env, chunks: &mut crate::arena::ArenaChunks, buffers: &mut Buffers, kind: crate::arena::ChunkKind, chunk: u32, replaced: Option<u32>) -> napi::Result<Made> {
    let dead = chunks.replaced_dead();
    let mut sized = replaced.filter(|&replaced| dead != Some(replaced)).and_then(|replaced| chunks.sized_meta(replaced).map(|meta| (replaced, meta)));
    let answered = chunk_answer(env, chunks, buffers, kind, chunk, sized.as_mut().map(|(replaced, meta)| (*replaced, meta)), dead);
    match (sized, &answered) {
        (Some((replaced, meta)), Ok(_)) => chunks.seal(replaced, meta),
        (Some((_, meta)), Err(_)) => chunks.unseal(meta),
        (None, _) => {}
    }
    answered
}

/// The answer of `chunk_views`, `sealed` the chunk it is about to seal with
/// the meta that chunk is to take.
#[cfg(feature = "arena")]
fn chunk_answer(env: napi::Env, chunks: &mut crate::arena::ArenaChunks, buffers: &mut Buffers, kind: crate::arena::ChunkKind, chunk: u32, sealed: Option<(u32, &mut crate::arena::Mem<u8>)>, dead: Option<u32>) -> napi::Result<Made> {
    use crate::arena::ChunkKind;
    use napi::JsValue;
    let env = &env;
    let gone = |chunk: u32| napi::Error::from_reason(format!("the built chunk {chunk} is not live"));
    let calls = chunks.calls(chunk);
    let data = match kind {
        ChunkKind::Strings => buffers.view(env, calls, chunks.bytes_part(chunk).ok_or_else(|| gone(chunk))?)?,
        _ => buffers.view(env, calls, chunks.words_part(chunk).ok_or_else(|| gone(chunk))?)?,
    };
    let allocation = chunks.allocation(chunk).ok_or_else(|| gone(chunk))?;
    let meta = buffers.view(env, calls, chunks.meta_part(chunk).ok_or_else(|| gone(chunk))?)?;
    settle_buffers(*env, chunks, buffers)?;
    let sealed = sealed
        .map(|(sealed, meta)| -> napi::Result<napi::bindgen_prelude::Object<'_>> {
            let meta = buffers.view(env, chunks.calls(sealed), meta)?;
            let mut object = napi::bindgen_prelude::Object::new(env)?;
            napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "chunk", sealed)?;
            napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "meta", meta)?;
            Ok(object)
        })
        .transpose()?;
    let mut object = napi::bindgen_prelude::Object::new(env)?;
    if let Some(sealed) = sealed {
        napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "sealed", sealed)?;
    }
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "chunk", chunk)?;
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "allocation", allocation.0)?;
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "data", data)?;
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "meta", meta)?;
    let mut freed = chunks.untold();
    freed.extend(dead);
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "freed", freed)?;
    Ok(Made(object.raw()))
}

/// `{ chunks, counts, live }`: the bytes the arena `built` takes,
/// of them the bytes its counts take, and the entries not yet released in
/// the words chunks `builders` names, pairs of a chunk's number and its
/// allocation identity (`ArenaChunks::live_entries`).
///
/// # Errors
///
/// A number that is no whole one, an odd count of them, and what making
/// the object refuses.
#[cfg(feature = "arena")]
pub fn arena_memory(env: &napi::Env, built: &crate::arena::ArenaChunks, builders: &[f64]) -> napi::Result<Made> {
    use napi::JsValue;
    let (pairs, odd) = builders.as_chunks::<2>();
    if !odd.is_empty() {
        return Err(napi::Error::from_reason(format!("builder chunks come in pairs, not {} numbers", builders.len())));
    }
    let named = pairs.iter().map(|&[chunk, allocation]| Ok((checked_whole(chunk, "chunk")?, crate::arena::AllocationIdentity(checked_whole(allocation, "allocation")?)))).collect::<napi::Result<Vec<_>>>()?;
    let mut object = napi::bindgen_prelude::Object::new(env)?;
    #[allow(clippy::cast_precision_loss, reason = "a byte count well below 2^53")]
    let (chunks, counts, live) = (built.allocated_bytes() as f64, built.count_bytes() as f64, built.live_entries(&named) as f64);
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "chunks", chunks)?;
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "counts", counts)?;
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "live", live)?;
    Ok(Made(object.raw()))
}

/// Detaches the buffers over the spare memory `arena` keeps past its bound
/// (`ArenaChunks::settle_spares`), and reports to V8 the memory it keeps
/// now (`ArenaChunks::kept_bytes`). Every call that can free a chunk ends
/// here.
///
/// # Errors
///
/// A status napi refuses with.
#[cfg(feature = "arena")]
pub fn settle(env: &napi::Env, arena: &mut crate::engine::BuiltArena) -> napi::Result<()> {
    settle_buffers(*env, &mut arena.chunks, &mut arena.buffers)
}

#[cfg(feature = "arena")]
fn settle_buffers(env: napi::Env, chunks: &mut crate::arena::ArenaChunks, buffers: &mut Buffers) -> napi::Result<()> {
    let retired = buffers.retire_given(&env, chunks.settle_spares());
    buffers.report(&env, chunks.kept_bytes())?;
    retired
}

/// `settle` after work that stands: a buffer it could not detach waits for
/// the next call that settles or the next turn of the cleanup, and the
/// memory is reported again then, so the caller's work is not refused for
/// it.
#[cfg(feature = "arena")]
fn settle_done(env: napi::Env, arena: &mut crate::engine::BuiltArena) {
    drop(settle_buffers(env, &mut arena.chunks, &mut arena.buffers));
}

/// How many cells of a published tree one buffer given up counts as in a
/// turn's budget.
#[cfg(feature = "arena")]
const BUFFER_COST: usize = 256;

/// One turn of `arena`'s cleanup: moves on what published trees kept
/// unchanged (`ArenaChunks::move_on`), then gives up spare memory no chunk
/// took, each buffer detached and then let go of, and tries again those an
/// earlier call could not detach. `budget` is how many cells the first may
/// visit, each buffer counting as `BUFFER_COST` of them. Moves that are
/// refused wait, and the rest of the turn goes on with what is left of
/// `budget`. Answers whether work is left for another turn.
///
/// # Errors
///
/// A status napi refuses with; the buffers that failed wait for the next
/// turn.
#[cfg(feature = "arena")]
pub fn drain(env: &napi::Env, arena: &mut crate::engine::BuiltArena, mut budget: usize) -> napi::Result<Drained> {
    arena.chunks.forget_output();
    let refused = arena.chunks.move_on(&mut budget).err().map(|refused| refused.to_string());
    let given = arena.chunks.drain_spares(budget.div_ceil(BUFFER_COST));
    arena.buffers.retire_given(env, given)?;
    arena.buffers.report(env, arena.chunks.kept_bytes())?;
    let freed = arena.chunks.untold();
    Ok(Drained { more: !freed.is_empty() || arena.chunks.moves_wait() || arena.chunks.spares_wait() || !arena.buffers.retiring.is_empty(), freed, refused })
}

/// What `arenaDrain` answers: whether another turn has work, the freed
/// chunks JavaScript was not told of (`ArenaChunks::untold`), and why moves
/// of a published tree were refused in the turn, if any were.
#[cfg(feature = "arena")]
#[napi_derive::napi(object)]
pub struct Drained {
    pub more: bool,
    pub freed: Vec<u32>,
    pub refused: Option<String>,
}

/// How many freed chunks a caller says JavaScript was told of: none for a
/// caller that says nothing, so that no freed memory is handed out again on
/// its word.
///
/// # Errors
///
/// A count that is no whole number.
pub fn told_of(told: Option<f64>) -> napi::Result<u64> {
    told.map_or(Ok(0), |told| checked_whole(told, "told"))
}

/// Takes JavaScript's word that it was told of `told` freed chunks of
/// `arena` (`ArenaChunks::told`).
#[cfg(feature = "arena")]
pub fn told(arena: &mut crate::engine::BuiltArena, told: u64) {
    arena.chunks.told(told);
}

/// Without the arena no chunk is freed.
#[cfg(not(feature = "arena"))]
pub fn told(_arena: &mut crate::engine::BuiltArena, _told: u64) {}

/// Without the arena no chunk is freed.
///
/// # Errors
///
/// None.
#[cfg(not(feature = "arena"))]
pub fn settle(_env: &napi::Env, _arena: &mut crate::engine::BuiltArena) -> napi::Result<()> {
    Ok(())
}

/// The freed chunks of `arena` JavaScript was not told of
/// (`ArenaChunks::untold`), or `None` when there are none.
#[cfg(feature = "arena")]
#[must_use]
pub fn untold(arena: &mut crate::engine::BuiltArena) -> Option<Vec<u32>> {
    let freed = arena.chunks.untold();
    (!freed.is_empty()).then_some(freed)
}

/// Without the arena no chunk is freed.
#[cfg(not(feature = "arena"))]
#[must_use]
pub fn untold(_arena: &mut crate::engine::BuiltArena) -> Option<Vec<u32>> {
    None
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

/// Keeps `out`, a print of `engine`'s own arena that left `placed`, as a
/// text of that arena's pool (`ArenaChunks::keep_output`), and answers what
/// `arenaPublish` does beside the text; nothing for a print that left
/// nothing or keeps nothing.
///
/// # Errors
///
/// What the pool refuses a text.
#[cfg(feature = "arena")]
pub fn keep_published<G: crate::arena::RecordGrammar>(env: &napi::Env, engine: &mut crate::engine::Engine<G>, out: &[u8], placed: Option<crate::spacing::Placed>) -> napi::Result<(Vec<u32>, Vec<String>)> {
    use crate::line_endings::BreakSpelling;
    let Some(placed) = placed else { return Ok((Vec::new(), Vec::new())) };
    let whole = |at: usize| u32::try_from(at).ok();
    let length = u32::try_from(out.len()).map_err(|_| napi::Error::from_reason("an output past what an entry holds"))?;
    let frames: Vec<[u32; 3]> = placed.frames.iter().filter_map(|frame| Some([frame.node.as_record()?, whole(frame.out.start)?, whole(frame.out.end)?])).collect();
    let mut values = Vec::new();
    let mut slots: Vec<String> = Vec::new();
    for value in &placed.values {
        let slot = slots.iter().position(|slot| **slot == *value.slot).unwrap_or_else(|| {
            slots.push(value.slot.to_string());
            slots.len() - 1
        });
        if let (Some(slot), Some(start), Some(end)) = (whole(slot), whole(value.out.start), whole(value.out.end)) {
            values.extend([value.holder.address(), slot, u32::from(value.item), start, end]);
        }
    }
    let spelling = match engine.options().newline.as_str() {
        "\n" => BreakSpelling::Lf,
        "\r\n" => BreakSpelling::Crlf,
        _ => BreakSpelling::Other,
    };
    let flanks = match crate::utf8::trim_start(out).len() {
        0 => crate::layout_kinds::Flanks::default(),
        left => crate::layout_kinds::Flanks::beside(out, crate::types::narrow(out.len() - left), crate::types::narrow(placed.end.min(out.len()))),
    };
    let records = whole(frames.len()).ok_or_else(|| napi::Error::from_reason("more records than a word counts"))?;
    let open = u32::from(placed.uncopied) + 4 * u32::from(placed.unplaced);
    let kept = engine.built_mut().keep_output(out, placed, spelling).map_err(|e| napi::Error::from_reason(e.to_string()))?;
    let open = open + 2 * u32::from(engine.built_mut().output_copies_twice());
    settle_done(*env, engine.arena_mut());
    let Some(entry) = kept else { return Ok((Vec::new(), Vec::new())) };
    let answer = [entry.0, records, length, flanks.word(), open];
    Ok((answer.into_iter().chain(frames.into_iter().flatten()).chain(values).collect(), slots))
}

/// `arenaMoveToOutput` on `arena`.
///
/// # Errors
///
/// What `ArenaChunks::move_to_output` refuses.
#[cfg(feature = "arena")]
pub fn move_to_output(env: &napi::Env, arena: &mut crate::engine::BuiltArena, shape: crate::arena::ReadShape, owner: crate::arena::Address, to: crate::arena::Address, [holders, unchanged @ ..]: [&[u32]; 6], written: &[u32]) -> napi::Result<Option<Vec<u32>>> {
    let [records, leaves, beside, built_records, built_leaves] = &unchanged.map(|words| words.iter().map(|&word| crate::arena::Address(word)).collect::<Vec<_>>());
    let moved = arena.chunks.move_to_output(shape, owner, to, crate::arena::Unchanged { holders: holders.as_chunks().0, records, leaves, beside, built_records, built_leaves }, written.as_chunks().0);
    settle_done(*env, arena);
    moved.map_err(|e| napi::Error::from_reason(e.to_string()))
}

/// `arenaFinishMoves` on `arena`.
///
/// # Errors
///
/// What `ArenaChunks::finish_moves` refuses.
#[cfg(feature = "arena")]
pub fn finish_moves(env: &napi::Env, arena: &mut crate::engine::BuiltArena, owner: crate::arena::Address, parts: Option<crate::arena::Parts<'_>>) -> napi::Result<bool> {
    let finished = arena.chunks.finish_moves(owner, parts);
    settle_done(*env, arena);
    finished.map_err(|e| napi::Error::from_reason(e.to_string()))
}

/// The changed records the last batch of copies copied, each one's address
/// and then its copy's (`ArenaChunks::copied_changed`).
#[cfg(feature = "arena")]
#[must_use]
pub fn arena_copied_changed(built: &crate::arena::ArenaChunks) -> Vec<u32> {
    built.copied_changed().iter().flat_map(|&(from, to)| [from.0, to.0]).collect()
}

/// Copies what the pairs of `batch` name (`ArenaChunks::copy_built`), its
/// first four words `[chunk, word, ranked, resumes]`, of which it moves on
/// the word and the ranked blocks, and of which the last answers how many
/// changed records it copied (`arena_copied_changed`). A call that opened or
/// freed a chunk of a read's records settles the arena (`settle`).
///
/// # Errors
///
/// A batch without its first words, what `ArenaChunks::copy_built` refuses,
/// and what `settle` does.
#[cfg(feature = "arena")]
pub fn arena_copy(env: &napi::Env, arena: &mut crate::engine::BuiltArena, mut batch: napi::bindgen_prelude::Uint32ArraySlice) -> napi::Result<u32> {
    let words = batch.len();
    // SAFETY: a native call runs no JavaScript, no other slice of the batch
    // is live, and JavaScript passes an array of its own, never a view of a
    // chunk.
    let Some(([chunk, word, ranked, resumes], pairs)) = unsafe { batch.as_mut() }.split_first_chunk_mut() else {
        return Err(napi::Error::from_reason(format!("a batch of copies starts with 4 numbers, and this one holds {words}")));
    };
    let mut tail = crate::arena::Tail { chunk: *chunk, word: *word, ranked: *ranked };
    let (copied, changed) = {
        let built = &mut arena.chunks;
        let before = built.allocated_bytes();
        let copied = built.copy_built(pairs, &mut tail, *resumes != 0);
        *resumes = crate::types::narrow(built.copied_changed().len());
        (copied, built.allocated_bytes() != before)
    };
    (*word, *ranked) = (tail.word, tail.ranked);
    if changed {
        settle(env, arena)?;
    }
    copied.map_err(|e| napi::Error::from_reason(e.to_string()))
}

/// Counts a call that enters `engine`'s arena (`ArenaChunks::begin_call`).
///
/// # Errors
///
/// `BUFFER_GONE` once a buffer over the arena's memory was found detached
/// or over other memory.
#[cfg(feature = "arena")]
pub fn begin_call<G: crate::engine::EngineGrammar>(engine: &crate::engine::Engine<G>) -> napi::Result<()> {
    if engine.built().begin_call() {
        return Ok(());
    }
    Err(napi::Error::from_reason(BUFFER_GONE))
}

/// Without the arena no buffer is made over an engine's memory.
///
/// # Errors
///
/// None.
#[cfg(not(feature = "arena"))]
pub fn begin_call<G: crate::engine::EngineGrammar>(_engine: &crate::engine::Engine<G>) -> napi::Result<()> {
    Ok(())
}

/// What a call answers when the engine that built what it renders refused
/// it: one disposed, as its arena released.
#[must_use]
pub fn owner_refused(refused: crate::engine_hold::Refused) -> napi::Error {
    #[cfg(feature = "arena")]
    if matches!(refused, crate::engine_hold::Refused::Disposed { .. }) {
        return napi::Error::from_reason(crate::arena::ARENA_RELEASED.to_string());
    }
    napi::Error::from_reason(refused.to_string())
}

/// Frees the chunks of `arena` (`ArenaChunks::release_all`), then detaches
/// every buffer over them.
///
/// # Errors
///
/// A status napi refuses with: the arena is released all the same, and
/// the buffers that would not detach stay pinned for the next call.
#[cfg(feature = "arena")]
pub fn arena_release(env: &napi::Env, arena: &mut crate::engine::BuiltArena) -> napi::Result<()> {
    arena.chunks.release_all();
    arena.buffers.detach(env).map(drop)
}

/// Without the arena a store holds no built arena chunks.
///
/// # Errors
///
/// None.
#[cfg(not(feature = "arena"))]
pub fn arena_release(_env: &napi::Env, _arena: &mut crate::engine::BuiltArena) -> napi::Result<()> {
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

    fn slot_layouts(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Vec<crate::layout::SlotLayout> {
        self.table(at).slot_layouts(at)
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

    fn render_record_entry(&self, record: crate::trivia::RecordRef, options: &crate::options::ResolvedOptions, w: &mut dyn crate::render::RenderSink) -> crate::render::RenderResult {
        use crate::render::RenderError;
        admit_entry::<G>(record.kind).map_err(RenderError::Record)?;
        let arena = self.built.readable().map_err(RenderError::Record)?;
        crate::arena::render_record_entry(self.grammar, arena, record, self.store, &crate::prepare::RenderContext::new(options, self), w)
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
/// through, for a chunk it holds none of yet: `{ data, meta }` for a words
/// chunk, `{ refs, meta }` for a `TextRef` chunk, and `{ meta }` alone for a
/// string chunk, whose bytes only the builder that opened it holds; the meta held weakly, and detached once its chunk is freed and no chunk took its memory. Each
/// carries `allocation`, the chunk's allocation identity
/// (`ArenaChunks::allocation`).
///
/// # Errors
///
/// What making the buffer refuses.
#[cfg(feature = "arena")]
pub fn read_chunk(env: &napi::Env, arena: &mut crate::engine::BuiltArena, chunk: u32) -> napi::Result<Option<Made>> {
    let read = chunk_read(*env, arena, chunk);
    release_lost(*env, arena);
    read
}

#[cfg(feature = "arena")]
fn chunk_read(env: napi::Env, arena: &mut crate::engine::BuiltArena, chunk: u32) -> napi::Result<Option<Made>> {
    use napi::JsValue;
    let env = &env;
    let crate::engine::BuiltArena { chunks: built, buffers } = arena;
    let name = if built.shared_words(chunk).is_some() {
        Some("data")
    } else if built.text_refs_mem(chunk).is_some() {
        Some("refs")
    } else if built.strings_chunk(chunk).is_some() {
        None
    } else {
        return Ok(None);
    };
    let Some(allocation) = built.allocation(chunk) else { return Ok(None) };
    let calls = built.calls(chunk);
    let data = match (name, built.words_part(chunk)) {
        (Some(name), Some(mem)) => Some((name, buffers.view(env, calls, mem)?)),
        _ => None,
    };
    let Some(meta) = built.meta_part(chunk) else { return Ok(None) };
    let meta = buffers.view(env, calls, meta)?;
    let mut object = napi::bindgen_prelude::Object::new(env)?;
    if let Some((name, data)) = data {
        napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, name, data)?;
    }
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "allocation", allocation.0)?;
    napi::bindgen_prelude::JsObjectValue::set_named_property(&mut object, "meta", meta)?;
    Ok(Some(Made(object.raw())))
}

/// The text of the entry at `entry` of the arena `chunks` as one
/// JavaScript string (`boundary::js_string`).
///
/// # Errors
///
/// An address naming no entry the arena holds, and what making the string
/// refuses.
#[cfg(feature = "arena")]
pub fn entry_text(env: &napi::Env, chunks: &crate::arena::ArenaChunks, entry: crate::arena::Address, start: Option<f64>, end: Option<f64>, limit: Option<f64>) -> napi::Result<Made> {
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

/// Where the bytes of a record a call names start, as JavaScript told
/// it from the records that hold that one: the pool entry `text` they are in
/// and the byte `start` they start at; none for a caller that says
/// neither, and for a record with no bytes of its own (0).
///
/// # Errors
///
/// A number that is no address or no byte.
#[cfg(feature = "arena")]
pub fn named_place(text: Option<f64>, start: Option<f64>) -> napi::Result<Option<crate::arena::TextPlace>> {
    let Some((text, start)) = text.zip(start) else { return Ok(None) };
    Ok(text_place(checked_whole(text, "text")?, checked_whole(start, "start")?))
}

/// `named_place` of the record a call names at `n` of several, two numbers of
/// `places` for each.
#[cfg(feature = "arena")]
#[must_use]
pub fn place_at(places: Option<&[u32]>, n: usize) -> Option<crate::arena::TextPlace> {
    let &[text, start] = places?.get(2 * n..2 * n + 2)? else { return None };
    text_place(text, start)
}

#[cfg(feature = "arena")]
fn text_place(text: u32, start: u32) -> Option<crate::arena::TextPlace> {
    (text != 0).then_some(crate::arena::TextPlace { entry: crate::arena::Address(text), start })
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
    let built = engine.built();
    for named in reads {
        let (read, records) = named.split_at(named.len().min(2));
        let read = RouteRead(Some(read_key(read)?));
        for &record in records {
            refuse_other_read(built, read, crate::arena::Address(checked_whole(record, "record")?))?;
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

/// The read a call over `name` reads: the one its route starts at.
///
/// # Errors
///
/// A route that starts at no read, a built or a changed tree's: no record
/// says which read left it.
#[cfg(feature = "arena")]
pub fn supplied_read(name: crate::types::NodeId, RouteRead(read): RouteRead) -> napi::Result<crate::arena::ReadIdentity> {
    read.ok_or_else(|| napi::Error::from_reason(format!("the route of the node at {} starts at no read", name.address())))
}

/// The key of the node `tree`, made for one call over a source's records,
/// knows by `index` (`NodeId::key`); none for a node no record or slot
/// names, which nothing past the call can ask after.
#[cfg(feature = "arena")]
#[must_use]
pub fn node_key<G: crate::arena::RecordGrammar>(tree: &crate::engine::Records<'_, G>, index: crate::types::NodeIndex) -> Option<f64> {
    tree.name_at(index).map(crate::types::NodeId::key)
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
    let built = engine.built();
    let records = crate::engine::SourceRecords::new(engine, built, admit_entry::<G>);
    let read = crate::engine::ReadSources::over(&records);
    f(&ArenaSources { grammar: engine.grammar(), trees, records: &read, built, store: engine.written() })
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
