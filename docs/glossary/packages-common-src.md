# `packages/common/src` — Function Glossary

### `packages/common/src/create-engine.ts::loadLanguage`

Loads a language's hooks once per descriptor object: later engines for the same descriptor reuse the same promise. A failed load is not cached, so a later call retries; it rejects with `failed to load language "<name>"`, carrying the original error as its `cause`.

### `packages/common/src/create-engine.ts::loadBuilders`

Loads one of a language's modules an engine needs beside its namespace: the record builders for an engine storing records, for every engine the setters and the draft builders, and for one with the default builders what a slot of a draft calls to take what the config takes (`resolveSlot`), since neither a `$with` nor a callback can wait for a load. A failure names the module and the language and carries the original error as its `cause`.

### `packages/common/src/create-engine.ts::nativeEngineOptions`

The one mapping from an engine's options to its native engine's: `format` passes through, and `render` becomes the native `options`. Absent keys stay absent.

### `packages/common/src/create-engine.ts::assembleEngine`

Builds one engine from a language's descriptor and loaded hooks: it creates the native engine from the mapped options, an `EngineIdentity` and the handle that shares it with every node the engine stamps, and exposes the language's guards (`guardsOf`: the descriptor's own `is` when it was composed for that descriptor) and kind ids (`language.kinds`), the same objects on every engine of the language, and a scoped `build`. The node guards (`isNode`, `isErrorNode`, `isEmptyNode`) are each their free counterpart in `@semmetree/common/utils` and a same-language check on the node's stamp, and none asks what made a node: a node of another engine of the language passes, a node of another language does not even when the kind id is valid in both, and a value with no stamp never does. They read only the stamp's language, so they still accept the nodes of a disposed engine. `isEmptyNode` also requires a kind with an inner side and no content, and narrows through the language's `empty` map. `parse` reads through the native engine, binds the tree to the handle so lazily expanded children are stamped too, and wraps the root, which carries the parse's ERROR and MISSING regions as `$errors` (the native read reports them and the boundary stamps them on the read root); under `errors: 'throw'` it throws `ParseErrors` with that list in place of wrapping a root that has any; `diagnostics.parseAndRead` is the same read and bind without the wrapper, next to the native build's profile. `render` takes a node, or a callback that receives the scoped builders, and renders it through this engine, with this engine's options under the call's. A node stamped with another language is refused, naming both; that is one check on the node, not a walk. A node may hold parts parsed by any engines of the language, alive or disposed: a parsed part crosses as a coordinate that names its tree, and the language's addon holds every live tree, so the render does not depend on which engine parsed what. `admit` is chosen once at assembly alongside `settle` (`admitterOf`, which reads the verify mode and the structure table); `dispose` swaps the handle's engine for the identity and counts a release on the handle's arena (`Arena::engineDisposed`) before releasing the native engine; it releases no tree, since a tree lives as long as a parsed object names it. `types` is type-only and has no run-time value.

The `intercept` option activates parse, render and file middleware. The same parse chain surrounds `parse` and `read`. The first call to `call.source()` makes a string from the file snapshot. Raw `diagnostics.parseAndRead` bypasses the chain. Render checks language ownership before invoking its chain, including when a hook short-circuits. `release` refuses a node of another engine, of the same language too, by the engine the node itself names (`handleOf`). A leaf built on its own names none and holds nothing, so releasing one does nothing. File hooks run before a pending write or creation commits.

The engine object and its `EngineIdentity` are frozen, so no member can be reassigned; the identity holds the caller's `options` as given, and that object stays the caller's.

`is` on the engine is the language's table built with the language's kind test (`guardsOf`), so `engine.is.<kind>` and `engine.is.<supertype>` check the language as `isNode` does; the package-level `is` has no engine and stays a check on the kind id alone. The engine's query hooks carry the same kind test (`kindTestOf`), so `ofType` and the guards run one function.

### `packages/common/src/create-engine.ts::scopeBuilders`

A builder namespace run through an engine's own build scope: the same `scopedBuild` proxy, handle, `settle` and build middleware the engine's `build` has. Tooling that holds builder namespaces `build` does not expose (a grammar's raw factory map, the `ir` module's entries) scopes them here, so there is one scope and a `'runtime'` engine checks what they build. It throws for an object `createEngine` did not make. The call it scopes them with is the engine's own, the one closure `build` uses. A second closure of the same function at the wrapper's one call site keeps V8 from specialising that call on either, and every builder the engine hands out then costs more once both have run.

### `packages/common/src/testing.ts::portableOn`

A strict engine's portable half for a test: the projection as `read`, the generated build functions as `build`, reached by the structure's `$path`, and `rebuilt`, which renders what a structure builds or returns the refusal's message. A test that pins a path the grammar has no function for yet compares `rebuilt` with that refusal, so the test fails when the path's claims land and the refusal is gone. It takes a strict engine and not a portable one, since a test also reads the nodes themselves.

### `packages/common/src/testing.ts::PortableOn`

What `portableOn` returns for a language.

### `packages/common/src/engine-scope.ts::OpenDraft`

A callback's builders while it runs: the namespace bound to its session, the session itself, and the handle of the engine whose node is edited.

### `packages/common/src/engine-scope.ts::DraftEditors`

What an engine edits a node with, held on its handle (`EngineHandle.editors`): `open`, which opens the builders of one callback (a new `DraftSession` and the engine's selected namespace, strict or loose, with every call made in that session; the caller ends the session), and the two editors, `withDraft` and `updateDraft`, each of which opens one and runs a callback on a node through it (`draftCopy`, `draftUpdate`). `createEngine` puts them there, because the members that call them are written in `utils.ts`, which `with-draft.ts` imports: through the handle the members reach the editor without a module cycle, and a node finds them through the handle it already reaches (`handleOf`) with no table keyed by engine.

### `packages/common/src/engine-scope.ts::editorOf`

The editors of the engine `node` belongs to (`DraftEditors`), asked once per edit, before anything else: a node of no engine is refused (`NOT_EDITABLE`), and a node of a disposed engine with `ENGINE_DISPOSED`, the text a render, a builder and a setter of that engine give, so `$update`, `$withEdits` and `$trivia.with` say what every other call says after `engine.dispose()` rather than what a freed record or a missing session would.

### `packages/common/src/engine-scope.ts::editorsOf`

The editors of the engine `handle` belongs to, with the refusals `editorOf` describes. A leaf literal asks with the handle it carries.

### `packages/common/src/engine-scope.ts::ENGINE_DISPOSED`

The refusal of a call on a node of a disposed engine, one text for `renderText` and `editorOf`.

### `packages/common/src/engine-scope.ts::handleOf`

The handle of the engine a node belongs to: the one an object view holds, or the one its tree is bound to for a record or leaf handle (`bindTree`). `undefined` for anything else, a leaf built on its own and a part of a draft included.

### `packages/common/src/create-engine.ts::settlerOf`

The handle's `settle`, chosen once when the engine is assembled: the identity in the default `'compileTimeOnly'` mode, or, in `'runtime'` mode, `verifyStructure` over the language's structure table with one `seen` set for the engine. So no build or rebuild tests the mode; two engines in one process keep their own. A refusal is raised when the outermost call returns, and its message names the kind and the slot.

### `packages/common/src/create-engine.ts::admitterOf`

The handle's `admit`, chosen once at assembly like `settle`: `undefined` in the default `'compileTimeOnly'` mode, so a generated site (`currentHandle()?.admit?.(…)`) evaluates none of its arguments and the check costs nothing when it is off, and in `'runtime'` mode a lookup of the kind's row in the structure table followed by `checkInput`, passing the optional key list of a caller that holds the input to other keys than the row's: a slot admitted by itself (`admitSlot`) and a form's config (`formConfig`). A site that runs before the builder places its input passes `keysOnly`, and `checkInput` then looks at the keys alone, not at the kinds given. A kind id with no row, or one that is not a number, admits anything. The mode is never read per call, and every caller calls `handle.admit` rather than `checkInput`.

### `packages/common/src/create-engine.ts::ownAdmitterOf`

The handle's `admitOwn`, chosen once at assembly: `undefined` in the default mode, and in `'runtime'` mode a check that throws for a node of another kind, naming the builder's kind and the node's.

### `packages/common/src/create-engine.ts::HeldMembers`

The wrappers one holder keeps for the members read under it, each with the member it wraps, when `scopedBuild` keeps one per path.

### `packages/common/src/create-engine.ts::scopedBuild`

The builder namespace with every call made through `call` (`BuilderCall`): for the engine's own `build` that runs it, including its build middleware, inside the engine's handle (`engineCall`), and for a callback's `build` inside the callback's own (`DraftSession.build`). Each function and namespace it reaches through an own property is wrapped, so nested variant builders and their `strict` and `coerce` flavours are scoped like the top-level ones, and a builder that calls another builder keeps the same handle. The result of each call, after its middleware, passes through the handle's `settle`.

A wrapper is made when its path is first read and kept while that path holds the same member, so the same path returns the same one, and a member replaced in the table is wrapped anew. It tells `call` that path, as the caller writes it (`build.string`), which a callback's session names when it refuses an option later and a refusal of extra arguments names. Without `perPath` one wrapper is kept per value, so two names of one builder share it. With `checking`, which an engine under `verifyStructure: 'runtime'` gives, each holder keeps its own, so two paths to one builder are two functions and each knows its own path, and each makes its call through the `BuilderCall` that `checking` gives for its `NameRoot`. The first read of a path then also makes that call, its name root where the path starts a new one, and a map for the members read under it. Without it every wrapper calls `call`, so the check adds nothing to a call.

### `packages/common/src/create-engine.ts::Builder`

Any builder of a namespace, as a scoped call reaches it: its arguments are the caller's, checked by the builder.

### `packages/common/src/create-engine.ts::BuilderCall`

How a scoped builder namespace makes one call: the builder it reached, the `this` it was called on and its arguments. `scopedBuild` walks a namespace the same way for the engine's own builders and for a callback's, and only this differs.

### `packages/common/src/create-engine.ts::engineCall`

The call the engine's own `build` makes: the builder runs with the engine's handle in scope and its result passes through `settle`, as one `call` of the engine's storage, so a builder that throws leaves the nodes it was given as they were. When that leaves the storage with no build open, it places the comments the build held for its leaves (`commentOncePlaced`). An edit callback places its leaves' comments the same way once the edit is made. A portable build table marked by `placingBuilds` is scoped onto an engine with this call's twin instead (`placingEngineCall`): where the builder set a placing, the first build fails and is rolled back, and the structure's copy with its comments moved is built in its place. A draft builder does the same, with nothing to roll back (`placingDraftCall`).

### `packages/common/src/create-engine.ts::draftCall`

The call the builders of one callback make: it runs in the callback's session. It is a function of the module and not written where the session is opened, because a closure made there would hold everything the engine is assembled from, and a builder the callback kept would then keep the engine. What it holds is the session, which lets go of the engine when the callback ends.

### `packages/common/src/create-engine.ts::interceptorChain`

Captures the active hooks of one operation and composes them in registration order: the first is outermost and its `next` enters the following hook or the existing operation. Empty hooks are skipped, and no active hooks returns undefined so the engine retains its direct path. Each call has its own continuation; a hook may short-circuit, replace the result or propagate an error. Build, parse and render share this one chain implementation. Hooks are bound to their owning interceptor before composition, and later edits to the caller's interceptor array do not change the engine.

### `packages/common/src/create-engine.ts::interceptedRender`

A lazy output handle whose text is produced through render middleware. The hook receives the resolved node and engine render options overlaid by per-call options. The native output handle is created at the original render boundary, preserving the native node snapshot taken there; its text stays lazy. `next` materializes that handle through the supplied continuation, which also measures native rendering when metrics are enabled. Capture alone does not format text or record metrics; a short circuit bypasses both. Saving the output writes its materialized text through `writeText`, the native writer, so a save writes what `toString` returns. Disposing the outer handle disposes both handles, including an inner handle that was never materialized. The outer handle caches successful transformed text once, so `toString`, `print` and `save` share the same bytes; a short circuit never materializes the native output. Disposal retains the existing output refusal.

### `packages/common/src/create-engine.ts::assemblePortableSurface`

The portable surface: the language's identity; its portable `kinds` and guards, made by the language's structures module from the descriptor's `kinds.portable` and `is.portable` (`guardsOf`, so an engine of a copied descriptor gets the copy's). The module's guards also take structures, and it adds a guard and a kind for each vocabulary path the language never reads, so neither object is the descriptor's; the generated build functions and projection, loaded with it; and the parse, render and release of the strict engine it is built on. A language whose hooks carry no portable modules (its grammar has no bindings) is refused with its name.

### `packages/common/src/create-engine.ts::mergeRenderOptions`

The options a render interceptor sees: the engine's render options with the call's laid over them, key by key, and the `layout` group merged one level down, so a call that sets only `layout.newline` leaves the engine's `layout.indent` in place. The native render resolves the same way over the engine's table; this is the object form of that result for middleware.

### `packages/common/src/create-engine.ts::createEngine`

The entry point. `{ api: 'portable' }` loads the language and assembles a portable surface (`assemblePortableSurface`); otherwise it refuses unimplemented options, loads the language (once per descriptor), and assembles an engine. Engines share no state: each owns its native engine and its options. Its `render` option is inferred `const` and checked by `RenderOptionsCheck`, so an indent unit outside the language's indent characters, or a key the language's options do not declare, fails to compile.

### `packages/common/src/engine-scope.ts::LiveEngine`

An engine's identity plus its `render` and `query`: what a node's `$render` and `$query` reach through its handle. The public `Engine` satisfies it structurally.

### `packages/common/src/engine-scope.ts::EngineHandle`

The one object an engine shares with every node it stamps. `current` is the live engine, or its identity once the engine is disposed, so swapping it detaches every node of that engine at once with no registry of nodes and no walk over them. A node holds the handle strongly, so `$render` never depends on when the collector runs. `lineGapsOf` is the engine's line-gap query while it lives, the one `readTrivia` derives a read node's whitespace from; dispose removes it, so a detached node reads only the trivia it stores. `settle` is what a build or rebuild hands its result through before returning it (`settlerOf`). `admit(kindId, args, declared?, keysOnly?)`, present only when the engine verifies structure at run time, is what a call's input is handed to before the build is trusted (`admitterOf`); `keysOnly` checks the config keys and not the membership of unresolved values; `declared` is the key list a refine form passes, since the parent kind's row would refuse its valid keys: each generated raw builder and loose coercer of a kind whose row has `config` or `lists` calls it first, through `currentHandle()`, with its own kind id and the arguments it was given (`admitStatement`). `admitOwn(kindId, input)`, present only when the engine verifies structure at run time, is what a loose builder hands a node it is given in place of its input: such a node is the builder's result, so one of another kind would be a wrong result. By default the builder gives the node back and asks nothing. Only the branch that returns a node calls it, so a build from a config or a text pays nothing in either mode.

`trivia` is the language's trivia facts with builders that run in whatever scope calls them, where the engine's own `trivia` builders enter the engine. A draft makes its comment texts through these, so a comment is staged with the rest of the edit instead of becoming a record of its own.

`builders` is the builder module the engine's builders dispatch to (`engineBuilders`): the storage module the engine loaded, or a draft session's builders. `arena`, when present, is what the record builders write into; `objects` is there instead for an engine that keeps its nodes as objects (`ObjectStorage`). `withNode` is the language's setters, which every `$with` runs through in either storage (`setterOf`); `verifyStored` is the writer check a record builder runs on the values it stores (`storedVerifierOf`). `editors` is what the engine edits a node with (`DraftEditors`): the members `$update`, `$withEdits` and `$trivia.with` reach the editor through it (`editorOf`).

### `packages/common/src/engine-scope.ts::inEngine`

Runs a synchronous call with a handle in scope and restores the previous one afterwards, also when the call throws. Every builder call, wrap and lazy child hydration, and `$with` and `$trivia` setter runs inside it, so a node created there is stamped with that engine's handle. It never wraps an `await`: the scope is a module-level variable that only a synchronous call may hold.

### `packages/common/src/engine-scope.ts::sameLanguage`

Whether two engine identities are of one language: the same descriptor object, the key a language loads under, not the same name. An engine renders another engine's node only when this holds, and the engine's node guards test the same predicate, so "same language" has one definition.

### `packages/common/src/engine-scope.ts::engineOf`

The engine a value belongs to, asked by whatever is about to use the value as a node: `query`, `render`, `$update`, and the admission of a builder's children. It is `ownerOf`, except that a part of a draft is refused, since a part goes only to the builders of its own callback (`PartEdit`). A parsed leaf passes and is refused exactly as a stamped node of its language is.

### `packages/common/src/engine-scope.ts::ownerOf`

What a value answers when it is asked whose it is: what its `$engine()` returns, or for a value with no stamp, the engine that read the tree it holds (a parsed leaf is plain data with no `$engine`, but it holds its tree's token, and `bindTree` recorded that tree's engine). `undefined` for a value with neither: not an object, a built node outside an engine, or a copy that lost its token. For a node that is its engine, and for a part of a draft the edit it belongs to (`PartEdit`). Both have a `language`, so the language check of a guard is one question for either, and parts cost a guard on a node nothing.

### `packages/common/src/engine-scope.ts::PartEdit`

What a part of a draft gives in place of an engine: the language of the node being edited, the refusal for anything that would use the part as a node, and what a slot of the part itself holds where the slot's accessor goes on through a wrapper. The editor implements it (`DraftEdit`); it is declared here so that a guard needs no import of the editor.

### `packages/common/src/engine-scope.ts::PartEdit::refuse`

Throws: a part reached something that is no builder of its own callback (`GIVEN_ELSEWHERE`).

### `packages/common/src/engine-scope.ts::PartEdit::held`

What the slot of `part` that `accessor` names holds itself, not going on through a wrapper.

### `packages/common/src/engine-scope.ts::PartEdit::setSides`

Replaces sides of a part in one call, for a node's own `$trivia.with` (`DraftEdit::setSides`). A callback has no way to it: in a draft each side is assigned.

### `packages/common/src/engine-scope.ts::Part`

The base class of the editor's views, declared where a guard can reach it. A list of a draft is no instance of it but an array; `isPart` covers both.

### `packages/common/src/engine-scope.ts::Part::$engine`

The member a node has under the same name, so a value is asked whose it is in one way (`ownerOf`). It gives a function and is no method: the array that stands for a list of a draft passes its members on from the part behind it, and a method called on the array would not reach that part.

### `packages/common/src/engine-scope.ts::isPart`

Whether a value that has a kind is a part of a draft and not a node: an instance of `Part`, or a JavaScript array, which a draft shows a list as and which no node is. Both tests look at the object's type alone, not at a property, whose look-up is slow where many kinds of node pass.

### `packages/common/src/engine-scope.ts::bindTree`

Records the engine handle that read a tree (`TreeEngineHandle`), so the wrap layer and `hydrateStored` can find it from the tree alone.

### `packages/common/src/engine-scope.ts::TreeEngineHandle`

The handle a parsed tree is bound to: an `EngineHandle` that also carries the engine's generated `hydrate`. Only `createEngine` binds trees, so only its handle needs it; a handle that only scopes factory calls (a validator's, a test's) has none. `hydrateStored` reads it, so a stored coordinate always hydrates and never falls back to the raw value. `view` shows stored data as a node (`ViewNode`). An edit asks it for the language's slot functions (`slots`), and for which kinds a slot takes (`structure`, `membership`).

### `packages/common/src/engine-scope.ts::ViewNode`

The language's function that shows stored data as a node (`viewNode`, which `objects/views.ts` generates). `data` is what a tree stores and `route` the view's place in its tree (`ObjectLink`), `null` for a node no route reaches. `given` and `contents` are what a builder or an edit was given for the items of a list it shows, so that items the caller holds already stay the list's members (`holdBuiltItems`, `holdOwnedItems`).

### `packages/common/src/engine-scope.ts::hydrateStored`

A coordinate a built node stores, as the parsed node it names: the coordinate's tree token selects the engine that read it, and that engine's generated `hydrate` reads and wraps it, so what a built holder, a parsed holder and a query return are `$equals` one another. Any other value passes through unchanged. A coordinate is refused rather than returned raw: one that holds no token (a copy, `assertHoldsTree`), one whose engine was disposed or whose tree was released (the message names the tree; both by `liveTreeOf`), and one read through an engine of another language. A factory resolves a list owner's read stub through it before sizing the list, and a trivia reader an entry (`hydrateTriviaEntry`).

### `packages/common/src/engine-scope.ts::liveTreeOf`

The tree a coordinate names: the one its token stands for, or the handle a caller found for it. Refused when the coordinate holds no token (`assertHoldsTree`), and when the tree was released or its engine disposed; the message names the tree.

### `packages/common/src/utils.ts::isNodeValue`

Whether a value is a node or a coordinate (`isNode` or `isCoordinate`): the one test every coercer, `isNodeOfKind` and `configFieldOr` ask, so a coordinate a built node stores is taken as the node it names wherever a node is. The one array that can be a node is a list of a draft, while a builder of its callback runs. No array is a coordinate, so a plain one is told apart without that test, which every list builder would otherwise pay.

### `packages/common/src/stored-slot.ts::linkOf`

The link the children of an object-storage view are routed under, `null` for a view no route reaches. A read through a root holds the root's data for the rest of the run (`ObjectStorage::keep`), so `$update` through the child it gives finds the tree, whatever became of the root's view.

### `packages/common/src/stored-slot.ts::linked`

The link one step below `link`: item `item` of `key`, -1 in a slot of one value.

### `packages/common/src/stored-slot.ts::readChild`

What a stored coordinate names, read from its live tree (`liveTreeOf`): the native read's data in object storage, a view in arena storage. Object storage keeps the data with the coordinate object (`keepDataRead`), which stays in its holder's data as long as nothing takes its place. So an update, which ends every view of its tree, has only what it changed read again: the next read of a list costs a view for each item and no native call. A copy of the coordinate finds the data there too (`dataReadAt`), and whether its tree is live is asked of the parsed tree's own handle (`parsedTreeOf`), so that it takes no handle of its own before it has something to read. Nothing writes into data that was read: a node that changes gets data of its own.

### `packages/common/src/data-read.ts::DATA_READ`

The member of a stored coordinate that holds the data read through it, and the object the data was read for. A symbol, so native code, which takes a coordinate's fields by name, never sees it, and a member of the coordinate rather than an entry of a map, so that a copy by spread carries it at no cost: a list given whole copies thousands of coordinates, and most of them are never read. The owner tells a coordinate that read its data from a copy that only carries it.

### `packages/common/src/data-read.ts::keepDataRead`

Keeps the data a native read gave with the coordinate it was read through.

### `packages/common/src/data-read.ts::dataReadAt`

The data already read through a coordinate, or none. A coordinate that carries the data of the node it was copied from gets a copy of it the first time, under its own token (`copyUnder`), and keeps that: what a native read through it would give, without the call. The copy is its own because the two nodes are: each is told apart, edited and released by its token.

### `packages/common/src/data-read.ts::copyUnder`

A copy of data that was read, each part that holds its tree holding it through `token` instead. A coordinate in it is copied with what was read there, so the levels below are copied when they are read in turn.

### `packages/common/src/stored-slot.ts::childView`

What a slot's or a side's stored value reads as, at the place `route` names: data as its view, a coordinate as the view of what it names, and anything else (a kind id, a flag, text, a node that is a view already) as it is. `handle` is the holder's; a holder without one gives a parsed child the engine of its tree.

### `packages/common/src/handle.ts::takeMembers`

Gives a root handle the members of the view an edit made of it and drops those the new one lacks, such as an index past the end of a shorter list, so every reference to the root sees the edit. The handle keeps its own methods, its link and the errors its parse reported.

### `packages/common/src/tree-token.ts::registerTree`

Records the tree handle a call of `parse` made under the tree's token, so anything holding the token reaches the handle (`treeOf`). A weak entry: the handle lives exactly as long as the token, which every node of the tree holds.

### `packages/common/src/tree-token.ts::treeOf`

The tree handle of the parsed tree a node belongs to, through the token the node holds (`treeOfToken`); `undefined` for a node that holds no tree (a built node, a draft, a copy that lost its token).

### `packages/common/src/tree-token.ts::mintTreeToken`

The token of a tree this thread parsed: it names the native tree by its id.

### `packages/common/src/tree-token.ts::copyTreeToken`

A token for copies of the nodes `token` stands for. It names the same native tree, holds the parsed tree's own token, through which the copies are read, and has a number of its own, which tells the copies from the nodes they were made of (`nodeNameOf`).

### `packages/common/src/tree-token.ts::isCopyToken`

Whether a token is that of a copy (`copyTreeToken`), not of the tree `parse` returned.

### `packages/common/src/tree-token.ts::treeStandsAsRead`

Whether the tree a node stands in is as its read left it, which is what gives the node a position, a query and a snapshot. In object storage a copy is told by its token (`isCopyToken`), and a node of a tree a builder or an edit made by its route's root (`ObjectRoot.read`), also where nobody changed the node itself. In arena storage the route already says it: a node of such a tree holds no token (`treeTokenOf`) and has no position. `link` is the node's route, for data that is not in a view yet. Data and a coordinate with no route are judged by their token alone.

### `packages/common/src/tree-token.ts::nodeNameOf`

What names a parsed node of object storage among all nodes: its handle, and for a copy the number of its token. Two copies of one node, and a copy and its original, have the same handle and are different nodes.

### `packages/common/src/tree-token.ts::parsedTreeOf`

The handle of the parsed tree a node's token stands for, a copy's token too. `treeOf` answers a copy with a handle of its own, made the first time it is asked for: a dozen functions bound to the copy's token, which only a native read through the copy needs.

### `packages/common/src/tree-token.ts::holdsTree`

Whether a node holds the token of a parsed tree (`namesTree`): what tells a coordinate that can be read from one that only looks like it.

### `packages/common/src/tree-token.ts::namesTree`

Whether a token stands for a parsed tree of this thread, without making a copy's handle.

### `packages/common/src/tree-token.ts::treeOfToken`

The tree handle a token stands for. A copy's is made when it is first asked for (`TreeHandle.copied`), so a copied node that nobody reads costs no handle.

### `packages/common/src/query.ts::queryFacet`

Makes a parsed node's query facet, for a node with structure and for a leaf alike (a leaf's kind has no slots, and nothing lies below it): a Proxy over the node, its address, its kind and its tree, with one handler shared by every facet (`FACET`). It refuses a node that holds no tree or has no address, and says how to get a tree: render the node, parse the text, and query the root that parse returns. The facet answers `$children`, `$descendants` and the accessors of the kind's slots, each with a new lazy view, and refuses any other string key except `then`. `then` and a symbol key read as `undefined`: an async function that returns a facet resolves its value by reading `then`, so refusing it would make that return reject. A slot named `then` would still read as its view. The facet cannot be written. It keeps the link the queried node had when the query was made (`startAt`): a root's handle comes to stand for the tree an `$update` made, and a hit of the tree before it must never be routed into that one.

### `packages/common/src/query.ts::TreeQuery`

The two native query calls a tree handle carries: a batch of a descendant walk, and a plan evaluated over a list of addresses. Each takes the read the nodes' routes start at, `undefined` for a built root (`BUILT_OWNER`) and in object storage, which ignores it. `createNativeEngine` fills it on each parse's tree handle.

### `packages/common/src/query.ts::BatchRoutes`

The routes from a walk's start to the nodes of one batch, as the native walk writes them (`query::BatchRoutes`), so a hit carries the same route its accessors would give it. `prefixes` holds `PREFIX_LENGTH` numbers for each step, first the entry of the step before it, -1 for the walk's start. In arena storage a step leads to a record: its address, and the word and item of the cell naming it in its holder. In object storage it leads to any node a slot stores: the holder's kind, the slot's number, and the item, -1 in a slot that holds one value. `routes` holds one entry for each item of the batch: its own step, or for an arena's leaf the one of the record that holds it. -2 (`NO_ROUTE`) stands for an item no route leads to: a unit, or a node no slot stores. Every holder is there, those an accessor flattens too.

### `packages/common/src/query.ts::BATCH_GROWTH`

How many times as many nodes each call of a walk asks for as the call before it, the first asking for one. The first result costs one minimal call, and a terminal that stops early leaves unused at most about three times what it used. Each call lists the children of every node on its resume path again, so under one very long list the calls must be few, and they are only while the batches keep growing.

### `packages/common/src/query.ts::LARGEST_BATCH`

The most nodes one call of a walk asks for. A batch crosses as one string and is held whole until its last node is handed out, about 6 MB at this size, so its size needs a bound. Under a list of a million items the calls it leaves still cost less than the items do.

### `packages/common/src/query.ts::splitPlan`

Splits a view's steps into those the source runs before any node is hydrated (`early`) and those after (`late`). Declarative steps (`ofKinds`, `where`, `slice`) are early until the first opaque step (`filter`, `map`, `flatMap`); everything from there on is late, in order. Nothing moves past an opaque step: a callback receives each element's index, so filtering by kind or slot before it would renumber what it sees.

### `packages/common/src/query.ts::QueryView`

What `view` returns, typed loosely inside the module: the read-only array verbs over `unknown` nodes. Callers see it as `View<T>` from `@semmetree/types`, which carries the node types; the module only needs the shape.

### `packages/common/src/query.ts::view`

A lazy sequence: a source (a slot's items, or a walk under a node to a depth) and its steps. It returns a plain object whose verbs close over those three values. There is no class, prototype or `this`, so a verb can be passed around detached. A verb that adds a step returns `view` of the same source with that step appended; a terminal runs the plan through `run` and hands the items to the matching module function. Every closure forwards in one line, so the logic lives in the module functions and is shared by every view. The cost is that each view allocates its own closures (about five times the heap of a class instance, and about six times the build time).

### `packages/common/src/query.ts::sliceStep`

The `slice` step, with its bounds counted as an array counts them: truncated toward zero, `NaN` as zero, a negative counted from the end.

### `packages/common/src/query.ts::ofTypeSteps`

The steps an `ofType` call adds. A kind id becomes one `ofKinds` step over every type a node of that kind can have (`membership.membersOf`: the kind, a supertype's members, a polymorph's arms, an enum kind's member ids), resolved once when the step is added, the test the language's `is.*` guards make; nothing restamps a node's type to pass it. A portable kind or a portable namespace (`portablePathArgument`) becomes an `ofKinds` step over the kinds the language's generated query module gives for its path (`queryPaths`), the same kinds its guard admits. A path those kinds decide needs nothing more; otherwise a `filter` step follows that tests each node, or bare kind id, with the guard's own test, so `ofType` and the guards cannot disagree. The filter is opaque, so the steps after it run over hydrated nodes, and the kinds stay known for a later `where`. A path the language does not read, or a grammar without bindings, gives an empty `ofKinds` step, which yields nothing without a native call. Anything else, a kind name passed by mistake among it, is refused at the call rather than read as an empty result.

The step holds its kinds as a set, which each route reads. Pushed into a walk, or run over the tree's own entries, it reads membership alone: those elements are the tree's, so of its language. Run over elements after an opaque step, which may have put anything in their place, it is the language's kind test (`kindTest`, from `kindTestOf`), the test the language's guards are built with, so an element of another language never passes, as for the guards, and a bare kind id does.

### `packages/common/src/query.ts::narrowed`

The kinds a node can have after one more `ofKinds` step: the step's set for the first step, then those of the earlier steps' set the step also holds, in the earlier order. An empty set means no node passes every step.

### `packages/common/src/query.ts::whereStep`

The `where` step: the plan its callback records for each kind, kept with the step. The callback runs when the step is added, so a malformed condition fails at the call and a variable the callback reads has the value of that moment: for each kind the earlier `ofKinds` steps allow when they are known, otherwise once against a recorder with no kind, and then for each kind the first time the view meets a node of it. It runs against that kind's recorder, so each slot it reads compiles to that kind's number for the slot, keyed by the kind, and a kind lacking a slot the callback reads is refused there. A view run many times records nothing again. Another `where` call with the same callback does, since what the callback reads may have changed.

### `packages/common/src/query.ts::run`

Iterates a view. It splits the plan, runs the early steps over entries (a kind, an address and a way to hydrate) from the source, and hydrates only what survives them. It then runs the late steps over nodes. An edit of the tree ends the view: each hit is refused once the tree the query began in was changed (`hydrated`), also one its batch had fetched. Being a generator, it stops pulling as soon as the consumer stops.

### `packages/common/src/query.ts::slotEntries`

The entries of a slot source (`viewedItems`). A slot's items are already read with their node, so the early steps run over them in memory, and `where` runs as one native call per kind. Refused, as a walk is, once the tree the query began in was changed.

### `packages/common/src/query.ts::viewedItems`

What a view of a slot goes over: the items the slot's accessor returns, and for a slot that counts a repeated keyword the keyword's kind id as many times as it is written. The accessor's count itself is no item: `ofType` would take it for a kind id. The presence of a keyword that can't be repeated stays the one item `true` or `false`.

### `packages/common/src/query.ts::walkEntries`

The entries of a walk source. The steps `pushdown` takes go into the native walk; the rest of the early steps run over each batch's entries, and a `where` among them makes one `planHolds` call per kind.

### `packages/common/src/query.ts::pushdown`

The leading run of `ofKinds` and `where` steps that can go into the native walk. Each `ofKinds` narrows the types the walk selects (`narrowed`), and an empty set is `'none'`, which yields nothing without a call. Plans are joined by `and`. A `where` goes native only when every kind its elements can have compiles it to the same plan; the run stops at the first step that cannot.

### `packages/common/src/query.ts::batches`

Calls the native walk repeatedly, for one node and then for `BATCH_GROWTH` times as many at each call up to `LARGEST_BATCH`, resuming from the cursor each call returns. One batch of entries is yielded per call, so a terminal that has its answer makes no further calls. Each batch becomes entries through `entriesOf`. A call is refused once the tree the query began in was changed (`refuseEnded`), before any node of it is read. In arena storage a release refuses it too, since the records are gone.

### `packages/common/src/query.ts::entriesOf`

The entries of one batch, by the storage the query started in: `treeEntries` or `recordEntries`. The bare id of a node its read stores as a unit goes through `entryOfItem`, as a slot's item does. Any other entry holds a node's kind, its address and its own link, never the batch, so a view that outlives the query keeps no other hit's route. Its `hydrate` makes the view under the tree's engine (`inTreeEngine`), so a match is read only when the caller asks for it. Refuses a batch without a route for each item.

### `packages/common/src/query.ts::treeEntries`

The entries of an object-storage batch. Each node is read by its coordinate and shown at its own place (`childView`), so the view has the `$link` its holder's accessor would give it and `$update` finds its way back. Each call makes a new view, `$equals` the one the accessor returns. A node no route leads to, and every node of a query whose receiver has no route itself, is shown with none: it reads as any other, and `$update` refuses it. A query yields each parser node once, as its alias envelope where an envelope and its content share one node.

### `packages/common/src/query.ts::recordEntries`

The entries of an arena batch. A node with a record of its own (`NamedRecord`) is made by its address (`Arena.node`) and takes the link of the record that holds it, with the word and item of its own cell; a leaf, named by its holder and site, is made through `Arena.named` and takes its holder's link. A leaf named by its `TextRef` (`NamedLeaf`) takes its kind from it. An entry keeps the address of its record, not the item the batch gave, so the batch's own objects die young.

The entries of a part of a changed tree have no read to be asked in, so each is given to the JavaScript evaluator as its record (`StoredRecord`).

### `packages/common/src/query.ts::routeLinks`

The link of each entry of a batch's `prefixes`, made by `next` when first asked for and shared by every hit under that step, from the link of the entry before it up to `start`, the receiver's.

### `packages/common/src/query.ts::find`

The `find` terminal: the first item the predicate accepts, or the first item when there is no predicate.

### `packages/common/src/query.ts::findIndex`

The position of the first item the predicate accepts, or -1. `some`, `every` and `includes` are built on it; `includes` compares by occurrence.

### `packages/common/src/query.ts::reduce`

The `reduce` terminal, as an array reduces. The initial value is passed as a rest list so that an explicit `undefined` initial value can be told apart from none; an empty view with no initial value is refused.

### `packages/common/src/query.ts::forEach`

The `forEach` terminal.

### `packages/common/src/query.ts::at`

The `at` terminal. A non-negative index stops at that item; a negative one must read the whole sequence to count from the end.

### `packages/common/src/query.ts::StoredNode`

A node as a condition reads it in object storage: the data it stores, its route from the root (none under a node that has none), the engine handle its texts are printed through, and the view of it, made only when a text has to be printed.

### `packages/common/src/query.ts::storedNodeOf`

A node object as the condition evaluator reads it (`StoredNode`).

### `packages/common/src/query.ts::storedItems`

How the JavaScript evaluator (`planSubjects`) reads the slots of a node in object storage, by the numbers a condition names them by: a keyword's presence or count as that many keywords, the blank arm of an optional preference as no value, and any other value as it is stored, so a word the grammar spells more than one way is compared as written. A token whose parts were not read has no slots.

A node that still stands as it was read is compared by the bytes its own coordinate spans, as Rust compares it. A changed or built one has no such bytes and is compared by its rendered text, without its own leading and trailing comments. A comment that a node inside it holds at its edge stays in that text.

### `packages/common/src/query.ts::recordItems`

`storedItems` for arena storage: how the JavaScript evaluator reads the slots of a built or changed tree's records (`valuesIn`). Both go through one reading of keywords, words and texts (`itemsOver`).

### `packages/common/src/query.ts::whereHolds`

Keeps the entries of a batch whose slots satisfy a `where` condition. A node that was built or changed is asked here (`holds` over `storedItems` or `recordItems`). The other entries are grouped by kind, by the tree they were read in and by the read their routes start at, the receiver's for a walk's and the node's own for a slot's item, the plan of each kind comes from the step (`whereStep`) and is evaluated natively over the group's addresses in one call. An entry that is not a parsed node has no slots to read and is refused.

### `packages/common/src/query.ts::sharedPlan`

The one plan a `where` pushes down with a walk over several kinds: each kind's plan (`whereStep`) merged (`mergedAt`), or `undefined` when the kinds' plans differ in more than their slot numbers, and each batch then runs per kind.

### `packages/common/src/query.ts::mergedAt`

Plans merged position by position: equal values stay, arrays of one length and objects of one key set merge item by item, and the `slots` maps union (`mergedSlots`), each kind keeping its own number; any other difference is a `CONFLICT`.

### `packages/common/src/query.ts::mergedSlots`

The `slots` maps of several kinds' plans as one, or `CONFLICT` when one kind has two numbers among them. The kinds a view selects are distinct, but a plan also names the nodes an accessor reads through, and two kinds can read through one such kind.

### `packages/common/src/query.ts::CONFLICT`

What `mergedAt` answers for plans that differ in more than their slot numbers.

### `packages/common/src/query.ts::recorder`

What a `where` callback receives: a Proxy whose members are the accessors of a kind, each recording the slot's number, keyed by the kind (`SlotSubject`): a slot that holds a keyword's presence gets a presence member (`presenceRef`), any other slot a text member with `eq`, `match` and `is` (`slotFlagRef`, reading the kind's row of `querySlotFlags` for the slot). Each member of a known kind is named `<kind>.<slot>`, so a slot compared in the wrong form (a text on a boolean slot, a boolean on a text slot) is refused naming both, whether at the `where` call or when a view whose kinds were not known runs. The key `is` is the flag test (`flagRef`). Any other key, an assignment and a call are refused. A view whose element kinds are not yet known checks the callback at the `where` call against every accessor of the grammar (`everyAccessor`, each an `shapeRef`), recording no slot (`NO_SLOT`), so its shape is refused early and each kind's slots, and whether each takes a text or a boolean, when it runs. A pattern crosses as its source; a flag has no native equivalent and is refused rather than dropped. The callback of a slot's `some` gets the recorder of one kind its item can be, with the names of every kind the item can be (`among`): a name another of them has gives a condition that is not about this kind (`SKIPPED_REF`), and a name none has is refused, naming the slot that holds them.

### `packages/common/src/query.ts::itemsMeeting`

What `some` of a slot records. Without a callback it is a `present` over the values the accessor returns. With one, the callback runs once for each kind the slot can hold (`querySlotKinds`), a kind the condition is not about is left out, the other plans are merged into as few arms as they allow (`mergedArms`), and one `child` step asks for an item one arm holds on. A single arm over every kind needs no kind test, since a slot number is keyed by its kind; otherwise each arm is guarded by the kinds it was recorded for, or a `not` would hold on a kind left out. A slot that holds only texts is refused, because a text has no slots, and so is a condition about no kind at all, which asks one item for slots no one kind has together and could never match. Inside another `some`, `among` are the kinds the outer item can be. A name or flag that only the items of another of them have, or a slot that holds items only there, leaves this kind out (`SKIPS`), so the outer condition is refused only when it is about none of them.

### `packages/common/src/query.ts::shapeSome`

`some` where the view's kinds are not yet known: the callback runs once against every accessor of the grammar, so its shape is refused early, and records nothing.

### `packages/common/src/query.ts::mergedArms`

The plans of several kinds as arms, each with the kinds it stands for: a kind joins the first arm its plan merges with (`mergedAt`), and starts one of its own otherwise, as when its accessor reads through more nodes than the others'.

### `packages/common/src/query.ts::NEVER`

A plan that holds on nothing: what a condition records for a kind it is not about.

### `packages/common/src/query.ts::SKIPS`

Whether a condition, recorded for one kind, is not about that kind, because it reads a slot or a modifier only other kinds have. `and` is about a kind when both sides are, `or` when either is, and `not` when its condition is, so an alternative still tests the side that applies.

### `packages/common/src/query.ts::SKIPPED_REF`

The slot of a kind that doesn't have it, inside `some`: every test on it gives a condition that is not about the kind. The arguments are checked by the kinds that have the slot.

### `packages/common/src/query.ts::slotsOf`

A kind's query slots by accessor, each its path (`pathOf`), the keyword its row names (`undefined` for a text slot) and that keyword's kind id, read once per table and kind. What its accessor reads through comes from the generated `querySlotPaths`, asked then too.

### `packages/common/src/query.ts::SlotPath`

Where the values of a slot's accessor are: the subject of the slot itself, then one for each node the accessor reads through, the outermost first, and the level whose slot holds the list (`QuerySlotPath`).

### `packages/common/src/query.ts::pathOf`

A slot's path: its own number, keyed by its kind, and the steps `querySlotPaths` gives for it.

### `packages/common/src/query.ts::heldAt`

A test asked of the values a slot's accessor returns: a `child` step for every level but the last, and the test over the last one. A place goes to the level that holds the list, which is a step when each item of the list is itself read through.

### `packages/common/src/query.ts::flagRef`

A recorder's `is`: for a known kind, the plan `queryModifiers` gives the flag; a flag the kind does not declare is refused naming the kind, and a flag whose plan is `null`, one that depends on the node's context, is refused naming both. Before the view's kinds are known it checks only that some kind of the grammar declares the flag (`queryModifiers.isDeclared`), recording no plan (`ALWAYS`), and each kind's compilation decides when the view runs, as the slot members' shape check does. Inside `some`, a flag this kind lacks and another kind the item can be declares gives a condition that is not about this kind (`SKIPS`).

### `packages/common/src/query.ts::slotFlagRef`

A text slot's `is`: the test `querySlotModifiers` gives for the kind, the slot's accessor and the flag. The test's `types` record an `is` leaf over the slot, which holds when a value the slot holds is of a kind that always carries the flag: a membership test the native walk runs on the id the read stores for each value, kind-id leaves included, with no text compared at run time. Its `kinds` record a `child` step over the slot whose condition holds on a node that is one of those kinds and passes that kind's own plan for the flag (`carriedBy`). The two combine by `or` (`anyOf`), and are asked of the slot the accessor's value is held in (`heldAt`). A flag with no test is refused naming the slot, unless the same slot of another kind the item can be (`among`) has one: then the condition is not about this kind (`SKIPS`). One whose answer is a refusal is refused naming the kind whose context decides it.

### `packages/common/src/query.ts::anyOf`

The plan that holds when one of `plans` holds: the plan itself when there is one, `or` over them otherwise.

### `packages/common/src/query.ts::carriedBy`

The condition, run on a node a slot holds, that the node is of `kind` (an `is` leaf on the node itself) and passes the kind's plan for `flag` from `queryModifiers`. The guard comes first because the kind's plan names slots by that kind's numbers: on a node of another kind its leaves read nothing, and a negation among them would hold. Both functions are generated from one set of plans, so a kind a slot's test lists without a plan of its own is refused as a mismatch.

### `packages/common/src/query.ts::shapeFlagRef`

A slot's `is` in the check a `where` runs before its view's kinds are known: some kind's slot of that accessor must declare the flag (`querySlotModifiers.isDeclared`), and the check records no plan (`ALWAYS`); each kind's compilation decides when the view runs.

### `packages/common/src/query.ts::ALWAYS`

The plan that always holds (`and` over no plans), which the shape check records for a flag.

### `packages/common/src/query.ts::NO_SLOT`

The path of a slot recorded before its view's kinds are known: it numbers no kind. Only the shape check records it, and its plan is never run.

### `packages/common/src/query.ts::shapeRef`

An accessor's member in the check a `where` runs before its view's kinds are known: it takes `eq` of a text or a boolean, `match`, `is` (`shapeFlagRef`) and `some` (`shapeSome`), and refuses any other argument. Whether the slot takes a text or a boolean is left to each kind's compilation when the view runs. A view narrowed by a type-guard `filter` has a static element type the recorder's type already checks, but no run-time kinds, and one accessor can be a boolean slot in one kind and a text slot in another (typescript's `type`), so a grammar-wide choice would refuse a query its type accepts.

### `packages/common/src/query.ts::presenceRef`

The member of a slot that holds a keyword's presence. `eq(true)` records a `present` leaf over the slot and `eq(false)` an `absent` one, so the leaf carries no boolean. The two are not each other's negation: on a node without the slot both fail, and only `eq(true).not()` holds. A text, and `match`, are refused with a message naming `eq(true)` and `eq(false)`, never compiled to a text leaf that would match the keyword's spelling.

### `packages/common/src/query.ts::textRef`

The text comparisons over the values a slot's accessor returns, or over the one at the place given, inside the nodes the accessor reads through (`heldAt`). `slotRef` spreads them for the whole slot and calls it again for `at`, so both are refused and recorded by one code.

### `packages/common/src/query.ts::countRef`

A slot's `count()`: each of the five comparisons as one `count` leaf, by its `min` and `below`. The leaf tests that the node has the slot, so `eq(0)`, `lt` and `lte` fail on a node without it, where a negated minimum would hold. A list the accessor reads through other nodes to is counted inside them. A node missing on the way holds no items, so a comparison that none passes holds there too: each step is then `or` over the holder's slot being `absent` and the step into it. `lt(0)` is passed by no number and takes no such arm.

### `packages/common/src/query.ts::wholeCount`

The operand of a count's comparison, refused unless it is a whole number from 0. The bounds a leaf carries are whole and never negative, and no other number can be right there.

### `packages/common/src/query-pattern.ts::patternRefusal`

Why a pattern cannot be a condition's, or nothing when it can: JavaScript's own message when the source is not valid under `u`, or the construct that has no equal in the native evaluator (`unmatchedNatively`). The `where` recorder and the generator's reading of a `#match?` predicate both refuse by it, so no plan holds a pattern that only one evaluator can answer. A pattern the native matcher finds too large, or whose property it doesn't know, passes here and is refused where the plan is compiled (`semmetree-core`'s `pattern.rs`), since only that library can tell.

### `packages/common/src/query-pattern.ts::unmatchedNatively`

The first construct of a pattern that Rust's `regex` has no equal for, as a refusal names it: a back-reference, a look-ahead, a look-behind or an inline flag. A lookalike inside a class or behind a backslash is text and is skipped.

### `packages/common/src/query-pattern.ts::CONSTRUCTS`

The spellings `unmatchedNatively` tells apart, one named group a construct. An escape and a whole class match without a group, so nothing inside them is taken for a construct. It assumes a source that is valid under `u`, where a class holds no unescaped `]`.

### `packages/common/src/engine-scope.ts::inTreeEngine`

Runs a call inside the handle of the engine that read a tree, or plainly when the tree is bound to none. Every wrap of a read node goes through it, so a child hydrated long after the parse returned, outside any engine call, is stamped with the reading engine.

### `packages/common/src/engine-scope.ts::viewInScope`

The view of a read node's unwrapped data, made by the engine in scope: its handle's `view`, which its storage chose. A generated read module calls it for data that no record view shows, so it names no storage's views itself. Throws outside an engine, where no storage is known.

### `packages/common/src/engine-scope.ts::currentHandle`

The handle in scope, or `undefined` outside any engine call. A node built with none has no engine.

### `packages/common/src/engine-scope.ts::isLive`

Whether a handle's `current` is a live engine rather than an identity, told by the presence of a `render` member.

### `packages/common/src/engine-scope.ts::foreignEngine`

The engine a value belongs to when that engine is of another language than `identity` (`engineOf`, `sameLanguage`), else `undefined`: a value with no stamp is never foreign. The one predicate behind every cross-language refusal: an engine's `render` and `query` of a root node, and a builder's or an edit's children (`admitChildren`). Each caller names the two languages in its own message.

### `packages/common/src/engine-scope.ts::admitChildren`

The refusal of a child from another language's engine for the record builders, which a direct call, a call through an engine's build table and a `$with` all reach. It runs the one per-slot check (`admitEngines`); an object builder makes the same check as it stores each child (`placeSlot`). `slots` maps each slot's config key to its value; a list's items are each checked, one level down and no further. A child of another language throws `cannot build a <language> <kind> with a <language> node in its <slot>`. A child of an engine of the same language that stores its nodes differently (`stampEngineStorage`) throws too: an object node and a record never hold one another, so neither backend has a case for the other's nodes. It is the early refusal: a foreign coordinate that reaches the native engine another way names no tree of it and is refused at lookup.

### `packages/common/src/engine-scope.ts::hydrateOn`

A value as an accessor of a node of a tree returns it, through the generated `hydrate` of the engine the tree is bound to (`hydrateWith` with the grammar's wrap): node data is wrapped as its kind's node, and anything else passes through. A tree bound to no engine returns the value as it is. `hydrateStored` reaches the same `hydrate` from a coordinate's own tree token; this takes the tree from the caller, for data that names no tree, such as a trivia entry written into a tree's table.

### `packages/common/src/engine.ts::createRenderHandle`

A lazily rendered text: the render runs on first use and its text is cached. `save` is required and writes the render through the engine while the text has not been produced; once it has, `writeText` writes the cached text instead. `release`, when given, runs on dispose, which drops the cached text; any use after that throws `rendered text disposed`.

### `packages/common/src/engine.ts::NativeEngineDiagnostics`

The public `EngineDiagnostics` fixed to the native engine's types (a root that carries the whole-file span, a `TreeHandle`). Reached through `SemmetreeEngine.diagnostics` rather than the engine's own surface, because it returns raw read data, nodes holding a coordinate for each child past the read's depth; the public entry point is `parse`, which wraps what these produce.

### `packages/common/src/engine.ts::depthOf`

The level count a native read takes for a set of parse options: one by default, else the options' `depth` (`Infinity` reads the whole tree). The parse reads its root at that depth and caches the root under it, so `depth` has one meaning at the boundary.

### `packages/common/src/engine.ts::nativeLanguageEngine`

Adapts one grammar's native engine to the language hooks' native engine shape, the same for every grammar. `render` passes the call's flat options as the render options the native engine resolves over its own, and none when the call has none or an empty object. `parseAndRead` returns the native read untouched; the engine that owns the result binds its tree. `buildProfile` is the native build's compile profile.

### `packages/common/src/engine.ts::NativeModuleLike::createEngine`

Makes an engine and answers its handle, which owns it: nothing else holds the engine, and it goes with the handle. Every function of the module over an engine takes the handle first, and one such call runs on an engine at a time. The module has no engine class, because napi keeps every class instance it hands to Rust in one table behind a lock of the whole process.

### `packages/common/src/engine.ts::NativeModuleLike::dispose`

Frees the chunks of the engine a handle owns and detaches every buffer over them, without waiting for the handle to be collected. The trees the engine parsed stay in the module's table for whoever still names them.

### `packages/common/src/engine.ts::NativeModuleLike::arenaDrain`

One cleanup turn over the engine a handle owns: gives up the memory of at most `budget` freed chunks that no chunk took, detaches their buffers, and tries again each buffer an earlier call could not detach. `told` is the count `arenaRelease` takes. It answers `more`, whether work is left, and `freed`, the freed chunks JavaScript was not told of yet, so a chunk freed in a call that told nothing (a refused release, a read, a copy) reaches the arena's sweep within a turn. It throws the first refusal once every buffer was tried.

### `packages/common/src/engine.ts::NativeModuleLike::arenaRelease`

The crossing of a batch of releases to the engine a handle owns. Its last argument, `told`, is how many freed chunks the engine's answers have named so far (those of `arenaRelease`, `arenaWords`, `arenaBytes`, `arenaTextRefs` and `arenaDrain`). Native code keeps the memory and the number of a freed chunk until that count covers it, and only then lets another chunk take them: while JavaScript has not heard of a freed chunk its arrays still stand over that chunk's memory, and its arena still names the chunk. An answer that was lost, because the call threw, is named again by the next answer, since the count did not move. A caller that passes no count tells of none.

### `packages/common/src/engine.ts::NativeModuleLike::arenaWords`

`NativeEngineLike.arenaWords` on the engine a handle owns, with `told` as `NativeModuleLike.arenaRelease` takes it. A call that fails after native code made the chunk undoes the opening: the chunk the new one replaced is the open one again and none is freed, so the arena's own record of its open chunk stays true.

### `packages/common/src/engine.ts::NativeModuleLike::arenaTextRefs`

`NativeEngineLike.arenaTextRefs` on the engine a handle owns, with `told` and a failed call as `NativeModuleLike.arenaWords` has them.

### `packages/common/src/engine.ts::NativeEngineLike`

The shared TypeScript contract of a grammar addon. Record lookup, deep hydration, typed candidate metadata, chunk copies, address rendering, candidate rendering and built-record rendering are independent capabilities. Built-record rendering borrows a built arena's chunks for the one call, without copying them, and refuses a chunk that is not a typed array of its kind over an ordinary `ArrayBuffer`: a `SharedArrayBuffer` could be written by another thread while the render reads it. Candidate enumeration exports only coordinates and addresses from the native typed record tree. Candidate rendering renders a native parsed row or record with its outer trivia excluded; it does not export node fields.

### `packages/common/src/engine.ts::createNativeEngine`

Creates a grammar's native engine with object or arena reads. Its diagnostic parse retains a tree immediately and reads the root on demand; any root read stamps the parse errors. Public parsing still requests and wraps that root. Tree tokens retain native storage independently of engine disposal, and render handles retain their node's trees.

Renders through the calling engine's native instance, so that engine supplies render defaults for object nodes and record views alike. A view of a built record (`handleArenaOf`) renders from its arena's chunks, which the render handle borrows for one native call each time it renders (`arenaRender`); the arena holds every parsed tree its records name. A view read from a parsed tree supplies its tree and record address; its tree reader owns storage access and carries no render callback. Either renders as a render root whose edges have no neighbour (`rootEdges`). Deferred render handles retain the input node, which keeps every source tree it names alive until the render finishes.

Parses and registers a native tree, retaining its token in the bound read closures. The returned root getter reads the root at the requested depth. Code retaining only the tree can query metadata, hydrate records and render natively without exporting root data. All root reads stamp the parse's error regions. The tree keeps none of them: its root's data names every item of the file, and an edited tree has data of its own.

### `packages/common/src/utils.ts::isNode`

Whether a value is a semmetree node, built or parsed: an object with a numeric `$type` that is a view of a tree (`isObjectNode`, `isHandle`), holds a parsed tree (`treeTokenOf`), or carries the brand (`NODE_BRAND`). Nothing structural counts: storage (`_` keys), text, `$_layout` or a string key make no node, so a factory config, a JSON copy or a string-key copy of a node is not one. It is the run-time side of the fact the types admit by (`NodeMarker`), so the two cannot disagree. A spread copy keeps what the node holds, and stays one. The data object storage keeps under a view is none: it is read through its view. `isNodeValue` adds coordinates.

### `packages/common/src/node-brand.ts::NODE_BRAND`

The symbol of an object that is a node and has nothing else to show it: a leaf a builder made alone, a part of a draft while its callback runs, and a bare position an edit hands on. A view of a tree is known by its storage and a parsed node by its tree, so neither carries it, and generated code writes none. It says that the object is a node, not who made it.

### `packages/common/src/utils.ts::isErrorNode`

Whether a value is a node of the `ERROR` kind (`ERROR_KIND_ID`): a node (`isNode`) whose `$type` is that kind. It asks nothing about what made the node, so an `ERROR` a read left in a slot or among a node's sides counts, and so do a copy of one and a node built of that kind. `triviaEntryOf` takes such a node as a side entry as it is, and the portable projection counts a node that is or holds one as erred (`erred`). `engine.isErrorNode` adds the language check.

### `packages/common/src/runtime.ts::module`

The runtime helpers generated code calls, exported through `@semmetree/common/utils`. `bindRuntime` is the one piece that depends on a grammar; every other helper here is grammar-free and generated code imports it directly.

### `packages/common/src/runtime.ts::NamespacePart`

One member (`Node` or `Loose`) of kind `K`'s namespace in a grammar type map; `never` for a key the map does not have.

### `packages/common/src/runtime.ts::GrammarRuntime`

The runtime a grammar binds, one generic signature per guard over its type map:
- `isNode`'s kind-parameterised overload narrows to `Extract<Node, AnyUntypedNode>`, not `Node`: the namespaces carry keyword kinds whose `Node` is the bare id, and an id is never node data, so with the plain `Node` the predicate would contain numbers and stop narrowing ids away in every `coerceTo*` `isNode(input)` check.
- The node members (`$render`, `$trivia`, `$engine`) are written in each node's literal by the factories and wraps, typed by the map's trivia union. A node built inside an engine's scope renders, edits and takes trivia through that engine; one built outside any scope carries no engine and refuses each of those.

### `packages/common/src/runtime.ts::bindRuntime`

Binds the runtime to a grammar's type map. `isNode` is the shared implementation, retyped by the map; the runtime has no facts of its own, because a node's trivia facts come from its engine. Emptiness is a guard on the engine, which knows the kinds with an inner side.

### `packages/common/src/runtime.ts::rejectBareText`

`rejectBareText(value, where, expected)` is the bare-text refusal a `'runtime'` engine's structure verifier makes for a node-only slot (no builder calls it): a string or a bigint throws `<where>: a strict factory takes a built node, not a string; expected <expected>, or use .coerce` (naming which it was). Arrays are checked element-wise, the message naming the index of the item that fails (`not a string at index 1`), and every other value passes through unchanged. A number passes, because a slot that also holds fixed-text kinds stores their kind ids as numbers and the guard cannot tell a kind id from a scalar; where the slot holds no such kind, the native render refuses the number, naming the slot (`renders from a node, not a kind id`). A bigint is never a kind id, and the native node would drop it without a word, so it is refused here. The loose surface (`.coerce`) is where text becomes a node. A slot that stores only kind ids (a kind enum with no node value) takes no guard: its strict input is one of its declared fixed values, not a leaf's text, so an option's function (`optionSlotFunction`) maps a matching string to its id.

### `packages/common/src/verify-structure.ts::NamedMembership`

The kind membership table a `'runtime'` engine's structure verifier reads, with the engine's way to name a kind id (`nameOf`, the engine's `kindName`), so a refusal can name the kinds it speaks of, and to show stored data as a node (`view`), for a check that reads through accessors. The membership a grammar generates has neither; `createEngine` adds them.

### `packages/common/src/verify-structure.ts::verifyStructure`

`verifyStructure(value, table, seen)` checks a built node against the facts its generated types prove: each kind's row in the language's structure table (`StructureRow`). Each node's row is checked by `checkRow`: a required slot holds a value (`Missing required slot '<slot>' on <kind>`), a non-empty list holds an item (`<label>: requires at least one element`, an absent list included), a `final` list ends with a node of its last kind (`checkFinal`), and a node-only slot holds no bare text, through `rejectBareText` so the message is the builder's, no non-node value (`rejectNonNode`), and no node of a kind the slot does not admit (`rejectForeignKind`). A `runtime` engine therefore refuses a node of a kind the slot does not admit, with the strict factory's message. Booleans, kind ids and texts go through `requireScalar`. The row of an opaque token is not checked, since it has a text in place of slots. It walks depth-first through every slot value that is an object or an array, so a node is checked wherever it sits. It checks the node it is given whatever wrote it, and below it every node that holds no parsed tree (`treeTokenOf`): what a builder made and what an edit changed, whichever engine ran it. A coordinate or an untouched parsed node has the shape its parse checked. A node of an arena, built or parsed, is skipped too (`isArenaNode`): a built record's builder checked its values as it wrote them. A node joins `seen` after it and everything under it pass, so one engine's per-engine set walks each built node once, and a refused node is refused again on the next walk. An engine in `verifyStructure: 'runtime'` mode runs it on the result of each top-level build and rebuild; in the default mode nothing calls it, and the native decode refuses a malformed node at render.

### `packages/common/src/verify-structure.ts::checkInput`

`checkInput(row, args, declared, membership, own)` checks the arguments a builder was called with against the kind's row, where `verifyStructure` checks the node that came out, because a built node holds neither a key the kind does not declare nor an item the builder dropped. `declared` is the config keys to check against and defaults to the row's own `config`. A form writes a node of its parent kind with its own narrowed config, so it passes its own key list: the parent's row would refuse the form's valid keys. A config-first kind's plain-object first argument whose key is outside `declared` plus the row's `options`, and does not start with `$`, throws `<kind>: undeclared config key '<key>'`. A kind whose builder takes its items spread (a row with `lists` and no `config`) is checked the way its coercer reads its arguments: a first argument that is a plain object, carries no `$type` and holds only option keys is the options bag and is skipped; a bag that holds at least one option key and another key, with more arguments following, throws `<kind>: undeclared option '<key>'`; and a sole remaining config object that carries a list key is a keyed config, unless its `$type` names a kind other than `own`, the row's own kind id: such a config is one item (`isItemConfig`), whose keys its own coercer checks. The keys of a keyed config must be the row's list names or options, else `<kind>: undeclared config key '<key>'`. Any other plain object is read as a loose child and is not refused here: a lone object whose keys are not all options reaches the coercer's resolver, whose error names the keys that are neither slots nor options of the candidate kinds. A nested config or an options bag aimed at a child is checked by the child's own coercer, so the same rules hold at every hop. The list check reads the items the coercer would use: a spread coercer splits its leading options first and then unwraps a single array or keyed config, so the check does the same. Checking the container first would let `statementBlock.coerce({}, [statement, null])` drop the `null` before the raw builder could see it. Each `lists` entry that does not admit holes is read with `listInput`; an `undefined` or `null` item throws `<kind>.<property>: absent item at index <i>`. A list that admits holes is skipped. A fold placed at a narrowed position is not checked here, since a positional argument and a `$with` value never reach a config key; `checkRow` checks the node the builder produced. Where the kind takes a config (`declared` is given), a first argument that is neither a plain object nor absent throws `<kind>: takes a config, not <what it was given>`, because the builder would read no key of it and leave it out. A builder that reads its kind's own text turns that text into its config, or builds from it, before the check. Where the kind takes its items spread, a string, a node or a coordinate is an item and passes.

### `packages/common/src/verify-structure.ts::isConfigInput`

A plain object that is not an array and not a node value. Only such an input has keys a config check can read.

### `packages/common/src/verify-structure.ts::listInput`

The items of one list-valued input, read from a builder's arguments for the list's arrival. A `'key'` arrival reads the array under the list's slot name in the config (the first argument), or nothing when the config holds no array there. A numeric arrival is a spread builder's rest arguments: a single array argument is the list; a single config holding the slot name, and not tagged as another kind, supplies its value, wrapped as one item when it is not an array; otherwise the arguments are the items. A leading options object before the rest is skipped, unless the single argument is itself a keyed config.

### `packages/common/src/runtime.ts::strictBooleanStorage`

A strict builder's storage for a boolean-keyword slot: bare text (a string or a bigint) is stored as given, so a `'runtime'` engine's verifier refuses it as `a boolean` and the native decode refuses it at render. Every other value stores as `coerceBooleanKeywordStorage` stores it. The loose surface stores keyword text through `coerceBooleanKeywordStorage` itself, so `'mut'` still reads as `true` there.

### `packages/common/src/runtime.ts::admitAliasContent`

The runtime half of `aliasContentAdmission`: it maps an array element-wise unless it is a list of a draft given as a node, reads a value's id from its `$type` (or the value itself when it is a stored kind id), and hands both to `build`, a `switch` over the ids whose cases build the aliases; its default gives the value back.

### `packages/common/src/utils.ts::isNodeOfKind`

Whether a value is a node of one kind id, a coordinate of that kind included (`isNodeValue`). It answers a boolean and never narrows. Narrowing an argument typed as a union that holds a node's `.Bound` beside its storage type filters the members against each other, and that comparison exceeds the checker's depth on deeply nested grammars; a caller that already knows what it will do with a hit casts once instead.

### `packages/common/src/utils.ts::isNodeWhere`

Whether a value is a node, a coordinate included (`isNodeValue`), whose kind id a test holds for. The test is generated code, one `switch` on the kind id (`kindTestValue`), and it runs once whatever the number of kinds. A value with no kind id never reaches it.

### `packages/common/src/utils.ts::isWrapperConfig`

Whether an input is read as a wrapper-shaped config for the key `key`: a config object (not a node, not an array, and carrying no `$type` unless it is the owner's own) that holds the key or is empty. It is the one condition behind `configFieldOr`'s choice between reading the key and falling back to treating the input as the child's own config, and the guard under which a single-slot coercer admits the input against its own row first. A list's coercer asks it of a sole argument, with the list's items key. An object that fails it is the child's config, and the child's own admission checks it. It only answers. `configFieldOr` and a list's coercer also refuse a config that can be no one else's.

### `packages/common/src/utils.ts::configArguments`

The arguments a config of a list stands for: its items, as one array, after the list's options where the list takes any (`optionKeys`). The items are the value under the list's key, one value alone counting as a list of it and a left-out key as no items. Each option key the config holds joins the options `given` before it, and one that is in both is refused, because neither outranks the other.

### `packages/common/src/utils.ts::isItemConfig`

Whether an input is a config that names, by its `$type`, a kind other than the `holders`: an object, not a node, not an array, tagged with none of them. A coercer whose one slot holds a list asks it with its own kind and the list's, so one tagged config is read as one item, as several arguments are read as several items: rust's `dynamicType({ $type: kinds.GenericType, … })` builds `dyn` over one bound. It is asked only where the list's coercer records no bare input (`bareAcceptClosure`); a list that records one finds the item by its kind id.

### `packages/common/src/utils.ts::isFormConfig`

Whether what a form that leaves one slot was given is the config holding that slot, and not the slot's value. It is the test a kind with one slot applies (`isWrapperConfig`), with one case more: a config tagged with the form's own kind that also gives a slot the form sets is a whole node of that kind, so it is the value (`bang({ $type: PrefixUnaryExpression, operator: '-', expression: 'x' })` builds `! - x`). An untagged one is still read as the config, so the structure check can refuse the slot by name.

### `packages/common/src/utils.ts::formConfig`

The config a form was given, after the engine's check has seen it: a slot the form sets is refused as a key the kind does not declare there, under `'runtime'` only. A node is refused there too, one of the form's own kind as well: it would be copied into the config the form builds from, and the kind's builder gives back a copy of a node with the slots it had, without what the form sets. The key list is built only when an engine checks. Returns the config itself.

### `packages/common/src/utils.ts::formArgument`

The value a form whose one slot holds one kind was given: a node of that kind, or nothing, as it is; anything else is that kind's own arguments, so its builder is called with them. A form that takes a config there has told it apart first (`isFormConfig`).

### `packages/common/src/utils.ts::configFieldOr`

The value of the key `key` when the input is a config object (not a node, not an array) that carries it, else `orElse()`. An empty object is a config too, one that leaves the slot out (`undefined`), never the slot's content: `build.parameters({})` is `build.parameters()`. The fallback is a thunk so it runs only when no config was given, which keeps a bare-input refusal from firing for a config. A config tagged with the owner's own kind that lacks the key and holds another is refused: the message names the owner by its kind, the first key that is neither the owner's nor one of its options, and the key the owner takes. Such a config can't be content, and a kind that can hold itself would hand it back to its own coercer without end. The refusal sits where the answer was already no, so every other input is asked the same questions in the same order. It takes and returns `unknown` for the reason `isNodeOfKind` never narrows: the `in` and `!isNode` narrowing it replaces relates the members of a `.Bound`-bearing union. A coordinate is a node value, never a config (`isNodeValue`).

### `packages/common/src/utils.ts::orDefault`

The value, or the default's when it is absent. The default's type is not an inference site (`NoInfer`), so the result is the value's own type and the checker never reduces the value's union against the default's, which is what a `??` expression does and what exceeds the depth on a union that holds a node's `.Bound` beside its storage type.

### `packages/common/src/utils.ts::LIST_VIEW_MEMBERS`

The names a list node takes from `ReadonlyArray`: its non-mutating methods and `length`. `toString` and `toLocaleString` are not among them; every object already has them. A compile-time check keeps the method list equal to `ReadonlyArray`'s own, so the runtime cannot miss a method the type promises. The emitter refuses a list whose accessors or options take one of these names.

### `packages/common/src/utils.ts::isGroupConfig`

Whether a value is a group's config object rather than a node: a non-empty plain object without a `$type` whose keys all pass `keys`, the test for the group's config keys. The overlay factories, the elements setters (`elementsWith`) and the list-slot setters share it, so a config object means the same thing on every surface.

### `packages/common/src/node-data.ts::treeHandleOf`

The handle a node's coordinate names it by (`$_layout.at.$treeHandle`), which packs its tree and its descendant index; `undefined` for a node with no coordinate. The fold uses it to decide a node still names its tree and emits it as the coordinate's `$treeHandle`; the generated wrap uses it to recognize a node that arrived as a coordinate.

### `packages/common/src/node-data.ts::unitSidesOf`

The sides of a node's unit children, by slot and item (`NodeLayout.units`): the ones it holds, else its live tree's for a parsed node. A node an edit made holds its own, written as the edit was made. The render fold and `$snapshot()` both take a node's unit sides from here; the native side imports none, so a node that sends none has none.

### `packages/common/src/node-data.ts::UnitSides`

A node's unit sides with the tree whose table gave them, through which their entries are read. There is no tree when the node holds the sides itself.

### `packages/common/src/node-data.ts::unitSideEntries`

The entries on one side of one unit of a node, with the tree they are read through. A draft shows the comments beside a kind id from here.

### `packages/common/src/node-data.ts::slotsOf`

The stored layout of a node's list slots (`NodeLayout.slots`), which applies to every gap of its slot, kept or inserted: the ones it holds, else its live tree's for a parsed node. `undefined` when none answers.

### `packages/common/src/node-data.ts::layoutOf`

A node's comments and layout as data: its own sides (`sidesOf`), its units' (`unitSidesOf`) and its list slots' stored layout (`slotsOf`), each only where it has any. A parsed node whose tree is in object storage gives all three in one native call (`TreeHandle.nodeLayout`), where each reader would make its own, and a file's root with them its flanks (`flanksBeside`). It is what a copy of a node must be given to print as the node does, since a copy looks nothing up on the node it came from. A snapshot takes them from here, and so does a tool that copies a node into plain data. A comment of the source is a coordinate that holds its tree, so the data is good while that tree lives.

### `packages/common/src/node-data.ts::CarriedLayout`

The part of a node's layout that a node made from it takes over (`layoutOf`, `storedLayoutOf`): its sides, its units' sides, its list slots' stored layout, a root's flanks, a list's own trailing choice, and the text of a directive (`NodeDataLayout.text`), which only a copy with no slot changed takes over.

### `packages/common/src/node-data.ts::editNameOf`

The name an edit gave an item (`nameEdit`), or `undefined` for one no edit made, and for one whose source is gone.

### `packages/common/src/node-data.ts::nameEdit`

Names the root an edit made after the item it was made from, for the comments beside a list's keywords: when the edited item is given to a list in place of that item, the keywords after it are still found by it (`originsOf`). The name is a string for a node with an address, and for a built node of object storage an object of its own that both share, so it holds neither tree. An edit of an edit passes the name on while the first one stands nowhere, and is named after its place once that one was placed: the item it came from is then the one in that place. In arena storage the name holds only while the chunk of the record it names is allocated as it was (`Arena::allocationAt`), since the number of a freed chunk is given out again.

### `packages/common/src/node-data.ts::keepName`

The data `made`, which an `$update` in object storage puts in the place of `from`, gets the name that edits of `from` were given (`nameEdit`), if there is one. The changed node still stands where it stood, so an edit made from it before the update still counts as that node's for the comments beside keywords. Arena storage writes over the node's record, whose address is the name, and needs no such step.

### `packages/common/src/node-data.ts::originsOf`

Where each item a list is given comes from: its place in the list that is set, and whether it is that very item (`same`) or an edit of it. `undefined` is an item the list did not give. It takes time and memory linear in the two lists. The one rule for a list whose items stand in wrappers (`inOwnWrappers`) and one whose items don't (`unitPlaces`, where `wrappers` and `contents` are the same list). `names` says what names an item itself (`own`) and what names the one it came from (`source`, `namesIn`); a record's cells are named by the record or the site each is (`cellNameOf`), as a given item is. The items given are asked, and not what the edit made of them, since a copy is another node. `known` says it for the items whose place the caller knows (`KnownOrigins`): they are taken first, and by nothing else.

A place is claimed once, in this order: by its wrapper given whole, by its content, then by an edit of either. So an unchanged item is never passed over for an edit of it, and a node a list holds more than once takes its places in order. An edit's place says only where the units after it stand, so edits are looked for only where both lists hold a unit.

Units have no identity. An item with a place starts a run, and a unit is the unit of its kind at the same count in the run after the last such item before it, or after the start. An item with no place starts none, so a new item put between a kept node and a unit leaves the unit in that node's run. A unit no run places pairs, in order, with a unit of its kind nothing placed, so two different units that swapped places both keep their sides.

Identical units align by order within a run: nothing tells two units of one kind apart, so removing or reordering identical units among themselves keeps their sides by position, not by the unit the caller meant. Removing the first of two commented `;` units keeps the first unit's comment on the `;` that remains. Two edits of one node that stand in one list are told apart by order as well. A draft knows which unit it moved and has no such limit (`KnownOrigins`).

### `packages/common/src/node-data.ts::namesIn`

The names `originsOf` asks for the items of a list in `arena`, or in object storage with none: `own` is `nodeIdentity` on both sides, and `source` is what an item was made from, asked of the items given alone (`editNameOf`). An item the list holds is only itself: that it was itself made from another one says nothing about where it stands now.

### `packages/common/src/node-data.ts::ItemNames`

What names an item of a list itself (`own`) and what names the item it came from (`source`), for the items an edit was given (`given`) and for those the list holds (`held`), for `originsOf`. Two items with one name are one; an item without a name is never found again.

### `packages/common/src/node-data.ts::KindView`

How the crossing tells kinds apart. `isWrapper`: whether a kind id is one a rebuild constructs around an existing node (`TriviaFacts.rebuildWrappers`), which `evidenceOf` asks before looking through an entry. Every caller names its view: the engine's render passes the grammar's facts, and data with no such kinds (a test's hand-written nodes, a probe's data) passes `PLAIN_KINDS`, which answers no for every kind. There is no default, so no caller can skip the grammar's view by leaving it out.

### `packages/common/src/node-data.ts::detachCoordinates`

Drops the pre-edit spelling and the coordinate that would slice it from every node that holds storage, in place, for data that reached a render by a path other than `toNodeData`. A coordinate that survives, on a text leaf or a node past the read's depth, names that node in its tree, so the bytes around it are the node's own layout: the root's edge flanks are read from them as from any read coordinate.

The result holds no tree: the hold is removed from every node and trivia entry, while a surviving coordinate keeps its `$treeHandle` and `$span`. `toNodeData` refuses a coordinate that holds no tree, so a caller that still renders the detached data gives it the tree again with `holdTree`, and the data then renders for as long as it is held.

### `packages/common/src/utils.ts::describeValue`

A value as the text of a refusal message: a string as itself, anything else as JSON (a bigint as `<n>n`), a part of a draft or a construction by its text or kind (`DraftSession::describe`), any other node as `String` writes it, a leaf its text, falling back to `String` when it cannot be serialised, and to the object's tag when that throws, as a built node with no engine does, so a refusal message never throws itself. Generated pattern guards use it so a node or object that reached a text slot prints as what it was, not `[object Object]`.

### `packages/common/src/native-binding.ts::ENGINE_REFUSAL`

How every message semmetree itself writes about a native library begins, in the engine and in a compiled executable's loader. The load-failure report tells them from the dynamic loader's by it.

### `packages/common/src/native-binding.ts::BinaryHome`

Where a host's binary was found: its directory, and how a message names it.

### `packages/common/src/native-binding.ts::nativeBinaryHome`

The one lookup of a host's binary, shared by the load-failure report and by `semmetree compile`, so the command embeds the file the package's loader would have opened.

### `packages/common/src/native-binding.ts::nativeLoadFailure`

A grammar package holds one binary per platform and napi's loader picks the host's. When that fails the loader's own error is a list of every candidate it tried, which says nothing a consumer can act on, so the generated `backend.ts` asks here instead. Where neither the binding directory nor an installed package holds the binary, an error semmetree wrote itself (`ENGINE_REFUSAL`) is reported as it is: a compiled executable has no binary to find, and its loader has already said what went wrong. Otherwise two cases are told apart by reading the binding directory, not the error text: the host's binary is absent (the package was not built for this platform — the message names the file and lists the platforms that are there), or it is present and the dynamic loader refused it (the message carries that reason, taken from the first error in the cause chain that names the file). Directory contents decide the case because the loader reports both the same way. Before either, the loader's environment is checked where the package has its binding directory, and so its loader, which a compiled executable has not: with `NAPI_RS_NATIVE_LIBRARY_PATH` or `NAPI_RS_FORCE_WASI` set the generated loader never tries the packaged binary, so the message names the override and carries the loader's innermost error instead of describing a lookup that did not happen.

### `packages/common/src/native-binding.ts::platformSuffix`

The one spelling of a platform in a binary's file name. It must agree with what `napi build --platform` writes; `targetSuffix` maps a Rust target triple onto the same spelling, so the release pack check and the load-failure message name files identically.

### `packages/common/src/span.ts::sourceSpans`

The wire unit of a position is tree-sitter's: UTF-8 bytes. Converting every span to string indices at the boundary would need a table per tree, so the conversion happens only where text is wanted, and in one place. A consumer that holds a span and wants text calls `slice`; one that must meet a parser node's `startIndex` / `endIndex` (string indices, in the node binding the validators use) converts with `toIndices` or `toSpan`. It reads the source's well-formed form (`toWellFormed()`), which is what its UTF-8 holds, so a lone surrogate slices as U+FFFD, and converts through the source's `ByteIndexTable`, built once: an ASCII source has none and takes the identity path, and any other converts each offset or index by a binary search over its multibyte code points, so a loop over n positions is n log k. `byteLength` is the string's length plus the table's last delta, with no encoding. `packages/tools/tests/span-unit-census.test.ts` fails when a hand-written source slices by a span's fields or compares them with a node index directly; it reads names, so a span copied into a differently named variable escapes it.

### `packages/common/src/span.ts::ByteIndexTable`

A well-formed source's byte offsets related to its string indices, sparsely: one entry per code point that takes more than one UTF-8 byte, holding the byte offset just past it (`ends`) and how many more UTF-8 bytes than UTF-16 code units the source has used up to there (`deltas`). An ASCII source has no table. It is the only byte-to-index conversion: `sourceSpans` and the arena's leaf text both read through it. Its arrays are plain number arrays, two small integers per entry.

### `packages/common/src/span.ts::byteIndexTable`

The `ByteIndexTable` of `text`, in one pass over its code units, or `null` when every unit is ASCII. `text` must be well-formed (`toWellFormed()`): a lone surrogate would count as the three-byte U+FFFD that UTF-8 holds in its place, while slicing the string would still return the surrogate.

### `packages/common/src/span.ts::indexAt`

The string index of the byte offset `byte`, by a binary search over the table's `ends`: the offset less the delta of the last multibyte code point ending at or before it. `byte` must fall on a code point boundary; the arena's spans come from reads, which always do.

### `packages/common/src/span.ts::byteAt`

The byte offset of the string index `index`, the inverse of `indexAt`, by the same binary search over each multibyte code point's end index (its `ends` entry less its delta).

### `packages/common/src/utils.ts::restItems`

The items a list builder, coercer or setter was called with. Its arguments are the items, unless there is exactly one and it is an array, in which case that array is the item list. A node is never read as the array: nodes, list nodes included, are not arrays in either storage. Every call costs a `length === 1` check; only a single argument also pays `Array.isArray`. A setter runs it and the builder it calls runs it again on the items, which are then no longer a lone array unless the list's one item is itself an array, which no list item is.

### `packages/common/src/engine-scope.ts::renderText`

The text a node renders to in the engine it was built or read in. It takes the engine handle the node captured when it was built, so a node built with no engine in scope refuses with `node has no engine`, and a node whose engine was disposed refuses with its own message.

### `packages/common/src/utils.ts::queryOf`

What a parsed node's `$query` runs: the query facet its engine makes for it. It takes the engine handle the node captured when it was wrapped, and refuses once that engine is disposed, since the tree's reads go through the engine that parsed it.

### `packages/common/src/utils.ts::rebuilt`

What every `$with` setter and every draft runs its edit through. It runs the edit inside the node's own engine (or plainly, when the node has none), and gives the node the edit made what it keeps of the node it came from: the comments and layout beside it, beside the tokens and leaves in its slots, and beside a new list or wrapper that took the place of one it held. The copy the edit starts from brings the comments and layout (`Arena::copy` and `Arena::view`, `ObjectStorage::setSlots`).

They are copied as the edit is made, and the new node names the one it came from nowhere: a render looks nothing up there, and the source of a file is free once no parsed node of it is left. So a comment written later on that node does not appear on the new one, and a side the caller cleared stays clear through the next edit.

An edit whose result has content is refused while a comment or an `ERROR` is inside the node, and the call names the kind, in two cases. The node was empty: nothing says on which side of its first child it belongs. Or its kind has no inner side (`TriviaFacts.innerRegions`), as where the parser made up the only child: nothing would print it. Inner layout alone (whitespace and depth members, which cross as bare kinds) spelled the inside of the empty node, so a node that gains a child takes an empty inner side in its place: `{\n}` takes its first statement as `{}` does. A node that has content already, of a kind with an inner side, keeps that side: an `ERROR` that stands between two words of a parsed node lies there. The edited node returns through the handle's `settle`, so a `'runtime'` engine checks its structure, whether it was read or built.

The whole call is one scope of the storage (`editing`), so an edit that is refused leaves nothing behind.

### `packages/common/src/utils.ts::listSeparatorOf`

The separator a list writes between its items, as its `separator()` answers it: the one its builder or a setter chose, else its source's (`slotSeparatorOf`), else, for a list that holds no parsed tree, `fallback`, the default its generated member names. Without a `fallback` it tells a chosen or source separator from none. A parsed list always answers its source's.

### `packages/common/src/node-data.ts::hasLeading`

Whether a value is a node with leading trivia, read or written, in either storage (`sideEntries`). A generated placement function asks it where a node alone may stand on the line, as its kind there writes nothing before it, or in a list that opens on a new line: a comment ends its line, so a node behind one goes into the list.

### `packages/common/src/node-data.ts::holdParsedTree`

`holdTree` for the objects a read returned: every object it visits holds the tree, which is also what tells an untouched parsed node from a built one (`treeTokenOf`).

### `packages/common/src/node-data.ts::toDetachedNodeData`

The native node for data leaving the tree it was read from, such as a render fixture's input. It is the same walk as `toNodeData`: each entry's changed edges and the bearer a rebuilt wrapper's edges pass to are judged the same way, so a detached render lays out what a live render of the same data does. The difference is that no node crosses as its coordinate: a coordinate that a slot, a side or a unit holds is read into its node (`hydrateStored`), every node crosses as the slots its reader gives (`storedSlotValues`), and its sides and units cross through the same walk, so a node detaches to the same data in either storage and nothing in the result names its tree.

### `packages/common/src/node-data.ts::toNodeValue`

The walk behind `toNodeData` and `toDetachedNodeData`. A parsed node of a live tree, and a coordinate a slot stores raw, crosses as its coordinate (`plainCoordinate`) with the edges whose neighbour changed; the render frames it with the sides its tree's table gives it. Detached, a coordinate is read into its node and walked like any other, every node crosses as the slots its reader gives (`storedSlotValues`), and its trivia entries and units are walked the same way, so no coordinate crosses. A built node crosses as its storage with the trivia it holds, and names its changed edges (`$_layout.changed`) when it has sides for them to touch. It names no node it was made from. Every other key a node's `$_layout` holds crosses as it is (`DECIDED_LAYOUT_KEYS` names the ones the walk decides), so a fact the native read writes, such as a snapshot's `span` and `flanks`, crosses back without the walk naming it; a fold crosses the `slots` it already holds: data a tool detached from its tree keeps the layout facts the tree would have given. A node crosses with the changed edges its holder judged only when it bears them (the entry itself, or the node a rebuilt wrapper holds, `evidenceOf`); a list node's edges are its holder's like any other node's.

### `packages/common/src/node-data.ts::evidenceOf`

The node that bears a list entry's changed edges. A rebuild constructs some wrappers afresh around the one node they hold (an alias envelope, or a kind enrich mints, such as rust's `_attributed_parameter` around each parameter), so the entry itself has no sides; the node it holds does. Two conditions, one per fact:

- the entry's kind is one the view says a rebuild mints around one node (`KindView.isWrapper`), a classification stamped per grammar, never guessed from slot names;
- the entry holds exactly one present node in its slots. Slots it leaves empty do not count, so a group whose optional slot is unfilled is still looked through; one holding two nodes is not. Its unslotted children (`$other`) never count.

An entry with a coordinate bears its own.

### `packages/common/src/node-data.ts::refuseErrorEntry`

Refuses an `ERROR` that stands in no place of its own: a view of one read as a side entry. It is asked before its sides are written (`writeTrivia`) and before an update looks for its route (`heldTree`), so both answer with the reason (`ENTRY_HOLDS_NO_SIDES`) and not with a missing route. An `ERROR` that is a whole parse takes sides as any root does: it has a coordinate, or, once updated, the start of its own route.

### `packages/common/src/node-data.ts::ENTRY_HOLDS_NO_SIDES`

The text of the refusal of sides for an `ERROR` that is a side entry, shared by `refuseErrorEntry` and a draft's `DraftEdit::setSides`, whose part of that kind has no node to ask about.

### `packages/common/src/node-data.ts::CopyTokens`

The tokens the copies one edit makes hold, one for each parsed tree they are of. The children of a node an edit changed are copies of one another's siblings: they share a token, and the native render finds each at the place it had beside the others (`in_frame_of`). So do the parts a draft leaves alone, which spares a token for each item a callback only read. Two placements of one node are two copies with a token each, so a comment written on one isn't on the other.

### `packages/common/src/node-data.ts::CopyTokens::of`

The token for copies of nodes that hold `token`: the same one at each call. Nearly every edit meets one tree, so the first is kept apart from the map of the others.

### `packages/common/src/node-data.ts::copiedPosition`

A copy of a parsed node as object storage keeps it in a slot. It is the node's coordinate under a token of its own (`copyTreeToken`), and it reads on from the parsed tree, so a copy costs the same whatever lies below the node. It carries what was already read there (`DATA_READ`), so only the rest is read again. A leaf brings the text it read along. A node with no coordinate has nothing to be told apart by and is answered as it is, and so is a node of arena storage: an engine's own builders copy its record, and a builder outside any engine goes on naming it.

### `packages/common/src/utils.ts::NodeAddress`

How a query names a parsed node to the native side: by the handle its coordinate names it by. The native `query::Address` accepts this shape.

### `packages/common/src/utils.ts::nodeAddressOf`

The address a query names a node by: its coordinate's (`coordinateAddress`), refused first as `indexOf` refuses once a view's holder is released or its chunk freed (`refuseReleasedCoordinate`). `undefined` for a node without one: a built node, an edited one, and any node of a tree an edit changed (`treeStandsAsRead`).

### `packages/common/src/utils.ts::triviaInner`

`node.$trivia.inner()`: reads the inner side of a kind that has one (`TriviaFacts.innerKinds`), as `$trivia.leading()` reads its own, and refuses a kind with no inner side.

### `packages/common/src/utils.ts::listItems`

The items of a list view: the list's elements as they are, or, for a list with a wrapper, each wrapper that carries only its content read as that content. A wrapper with a decoration (an attribute on an argument) stays a node. The array goes to `holdReadItems`, which puts each item on the node, so no caller of a node ever holds the array itself.

### `packages/common/src/utils.ts::LIST_METHODS`

The `ReadonlyArray` methods of a list node, written once. Each reads the items the node holds under `LIST_ITEMS`, so a node takes the whole set by spreading this object into its literal.

### `packages/common/src/utils.ts::listIterator`

The `Symbol.iterator` member of a list node: the iterator of the items it holds under `LIST_ITEMS`.

### `packages/common/src/utils.ts::listSlotWith`

A list slot's `$with` setter. With no arguments it clears an optional slot or builds the empty list. An empty array does the same, except at an optional slot whose list has an empty form (`empty`), where it builds that. One argument that is the list itself, a node of a kind the slot admits, a number that is the id of a stored kind the slot admits (`units`; such a kind has no node to hold, so its id is the value, while the id of a kind that needs a node is no complete value), or `undefined` is set as it is. A lone node or kind id that the slot's builder puts into another of the slot's kinds is put there (`place`, which is told the list's kind id and gives back a node that is to be an item of that list, so that no list is built only to be read off its kind). An array whose only item is the list it would build is that list (`alone`). Anything else is the list's items. The list the slot holds takes them through its own setter (`items` names it), so its comments, its delimiter and its unchanged items' wrappers stay, as they do in a draft; where the slot holds none, or another kind, the items build a list, each element built as `toElement` builds it.

At a slot whose setter takes one value (`arrays`), only an array is the list's items, and any other argument is set as it is. A list can hold one of its own kind: a block's only statement may be a block. Where the grammar admits that (`nests`, which the generator works out), one node of the list's kind is an item when the list the slot holds gives it (`nodeIdentity`) and the whole list otherwise.

### `packages/common/src/utils.ts::elementsWith`

An elements slot's `$with` setter. Its elements are its arguments, or the one array in their place (`restItems`). An array among the elements is refused with a message naming both forms, since no element is an array. In a list whose items are a wrapper, an element the list gave goes back in the wrapper it came out of (`inOwnWrappers`), so the comments beside it stay. Each other element is built as `toElement` builds it (a config group into its element, and bare content into a new wrapper) before the slot is set.

### `packages/common/src/utils.ts::seatWith`

A seated key's `$with` setter. Through a present group it writes the group's own field; with no value it leaves the group absent; with a value it builds an absent group from that field alone when no other field is required, and otherwise throws naming the required fields (`missing`, which the generated setter states, since it is the same at every call). The group's builder takes the value as `given` makes it from the arguments, where it doesn't take the argument itself. A key that spells the seat's slot also takes the whole group.

### `packages/common/src/node-data.ts::isSlotKey`

Whether a key names one of a node's slots (`_<name>`). Slots are a subset of storage (`isStorageKey`), which also includes the node's unslotted children (`$other`): the anonymous tokens a read keeps, such as a list's separators. A question about the nodes a node holds in its slots counts slots only, so these tokens never count as held nodes. That covers a list node's items (`listItemsOf`) and the one node a rebuilt wrapper stands for (`evidenceOf`). `holdsSlots` and `isStorageKey` are built on it.

### `packages/common/src/node-data.ts::isDataKey`

Whether a key carries node data across the native boundary: a storage key (`_<slot>`, `$other`) or a `$` metadata key that is not a member (`$with`, `$withEdits`, `$update`, `$trivia`, `$engine`, `$render`). A reader, a list index, `length` and a list option are members and so are not data. The boundary projection and every walker that visits a node's keys select by this, and read only the keys it selects, so a member that throws when read is never read.

### `packages/common/src/runtime.ts::listStorage`

A builder's storage for a list slot: a new array of the input's items, each stored through `item` (the slot's coercion, or as given); a value that is not an array is stored through `item` alone. An absent item (one `item` stores as `undefined`) is dropped, except in a list whose element admits a hole (`holes`, the model's `hasOptionalElements` stamp, passed by the emitter): there an `undefined` or `null` item is kept as a hole at its position, so `[a, , b]` builds three positions. The builder owns the array it stores, so a caller mutating its own array after the build changes neither the node nor its render, and a `'runtime'` engine's check of the node holds for its life.

### `packages/common/src/runtime.ts::kindIdStorage`

A strict builder's storage for one kind-enum or mixed value: absent stays absent and a kind id stays itself (a list slot maps its items through it with `listStorage`). It reads no text: a string passes through unchanged and the slot's refusal (`rejectBareText`, naming a kind id or the built node the slot holds) rejects it. An option that takes a text goes through its function in `option-slots.ts` instead.

### `packages/common/src/runtime.ts::memberStorage`

A loose builder's storage for a slot that holds only enum members: `kindIdStorage`, after refusing a string and a node. The refusal names the slot (`where`, the owner and property) and quotes the spelling or the node's text, so a caller who wrote `fragment: 'expr'` is told the member is given by its kind id; the check runs before any build, so the object and arena storages refuse alike. A part of a draft that stands for a kind id (its slot holds nodes too, so it reads as an object) is let through: it is placed as that kind id. A list slot maps its items through it with `listStorage`.

### `packages/common/src/utils.ts::storedElements`

The elements a list stores: its array, or the one element it holds, or none. The reader stores a lone element as a single node, which counts as one.

### `packages/common/src/utils.ts::ownerView`

What the record view of a list owner knows of the list it holds, read once when the view is made: the list itself, and its stored elements. Its one question is whether `list` holds its data already. It does when it stores its items under `count`, when it is a view the wrap made over an arena record (`isArenaNode`), or when it is no record position: each is used as it is. Otherwise it is a stub that carries no count, a coordinate past the depth the tree was read to or a bare record position no wrap made a view of, and the view's `hydrate` reads it, by the path its accessors take, with its children in the model's slots; `count` names a model slot whatever key the parser gave the items. An object owner reads its list's data instead (`ownedList`, `listLength`).

### `packages/common/src/utils.ts::handleSnapshot`

`$snapshot()`. It refuses a node whose tree is not as its read left it (`treeStandsAsRead`): a root keeps its parse's methods after an `$update` changed it, and has no parsed tree left to measure.

### `packages/common/src/utils.ts::ownerElements`

The elements a list reads through its own reader, none for an absent list. An owner's items are these elements, collapsed through `listItems`.

### `packages/common/src/utils.ts::listOption`

A list option an owner reads from its list's stored `_<option>`, or the option's default. The value is read when the owner is built.

### `packages/common/src/node-data.ts::slotSeparatorOf`

The separator a list writes between its items, as a grammar id: its live tree's for a parsed list (its slot's stored separator where its source's gaps differ from what the read-time options render, else the one those options render, which also answers a list with no gap to measure), else the one its own slot stores, which an edit carries. An edited list whose source writes the default stores none, and answers `undefined`, as a list whose builder chose none; `listSeparatorOf` gives such a list its kind's default. Rebuilding a list with this separator reproduces its source's separators, since the stored separator is the majority of its gaps.

### `packages/common/src/node-data.ts::spanOf`

The byte range of a parsed node in the source its tree was read from, or `undefined` for a node that was built and for one of a tree an edit changed (`treeStandsAsRead`). Internal: a node's position is not part of the public node type (`ParsedOf` declares no `$span`), and the range belongs to the version of the tree the node was read from, so after an edit it says nothing about any node of the tree. A node's source text, its `$text` or else its span's text by the tree's native text call, is `sourceTextOf`. Tools that slice a source they hold or report a line read it here; the bindings reader slices a pattern's source text by this range, so a definition keeps the exact bytes of its leading comments, and also reports the line from it.

### `packages/common/src/utils.ts::groupField`

The value a seated key reads: the group's own reader of that field, or `undefined` while the group is absent.

### `packages/common/src/reparse.ts::hostTemplateFor`

The host template that reparses a rendered kind: its own, its target kind's, or the best-priority reachable supertype's, with the gated hosts applying only to adopted variants. `applyHost` splices the text into `$r` and reports the offset.

### `packages/common/src/reparse.ts::applyHost`

Splices rendered text into a host template's `$r` hole and reports the hole's offset. When only whitespace precedes the hole on its line, every continuation line of the rendered text is indented to the hole's column, so a multi-line render stays a block of the same indentation in indentation-sensitive grammars. Given a parser for the host language, lines `lineStartsInsideTokens` finds on the unindented text are left where they are. The result also carries `at`, a non-enumerable map from an offset in the rendered text to its offset in the hosted text, which counts the indentation added to the lines before it.

### `packages/common/src/reparse.ts::lineStartsInsideTokens`

The offsets of the lines that begin inside a token spanning lines (a multi-line string or comment), or right after a token that ends in a line break with the next token starting at that very offset (a string's content continuing past an interpolation). Shifting such a line changes the token's content, so hosts leave it alone. One function serves both sides of a host: `applyHost` for rendered text and the derivation's render-form samples for source text.

### `packages/common/src/delimited-check.ts::checkDelimited`

Refuses a delimited composite whose content would not read back inside its own delimiters. Content free of the spec's excluded characters passes on its own. A delimiter pair a parse has not confirmed is confirmed by parsing the empty composite through the engine in scope, memoized per kind and pair. Anything else is rendered through the engine, so content holding an option's fixed token (Java's text block line terminator) is written as the render writes it, and parsed back in its host. The comments before and after the composite are left out of what is parsed (`textWithoutComments`), since they stand outside its delimiters. It must parse with no error, show a node of the kind starting where it was rendered and ending where the text ends, and show the same node arms among its children. Extras are found among the root's inner trivia. With no engine in scope, a varying pair that has not been confirmed, or content that needs the parse, is refused ("needs an engine").

### `packages/common/src/delimited-check.ts::textWithoutComments`

A node's text without the comments and layout before and after it: a comment before a text block would otherwise be what is found where the block was rendered. A node with neither renders as it is. In arena storage a copy of the record is given empty sides, rendered and released; in object storage a copy of the node's data without them is rendered.

### `packages/common/src/query.ts::portablePathArgument`

The vocabulary path an `ofType` argument names: a portable kind's `$path`, or a portable namespace's `$namespace`, as the language's portable kinds carry them; `undefined` for any other value, which `ofTypeSteps` refuses. The path itself is not checked here; one the language does not read yields nothing (`ofTypeSteps`).

### `packages/common/src/query.ts::NamedLeaf`

How the native query names a leaf it found whose holder's cell names a read's `TextRef`: its holder and site, as any name past a call (`$node`, `$site`), and the address of that `TextRef` (`$textRef`) in place of a span and a kind. The `TextRef` gives the leaf's kind and text (`Arena.textRefFields`), so neither its query entry (`entriesOf`) nor its text looks up its holder; only the position of a leaf inside a comment is found through its holder's read (`Arena.leafSpan`). A sited unit, which names no `TextRef`, still crosses as a coordinate.

### `packages/common/src/query.ts::NamedRecord`

How the native query names a node it found that has a record of its own: the record's address (`$node`) and the kind the node is stamped with (`$type`), which a filter by kind reads before the node is made. Its span stays out: the handle reads it from the record, and a batch with two numbers for each node takes a third less text to cross and to read than one with four.

### `packages/common/src/language.ts::kindOf`

A value's kind, as the kind test and a query's slot entries read it: a node's numeric `$type`, or a bare kind id itself, since a keyword leaf reads as its kind id and the guards read it that way; anything else has none. A walk yields a node its read stores as a unit as that bare id, as a slot read stores it (`batches`), so its entry's kind is the id on every route; a coordinate's `$type` stays the shared stamp.

### `packages/common/src/runtime.ts::coerceBooleanKeywordStorage`

A keyword-presence slot's loose input as what the slot stores: `true` for any present value (a non-empty array included) and `false` for absent, `false` or an empty array: a presence flag is always a boolean, never `undefined`. The factories call it for every keyword marker slot.

### `packages/common/src/sides.ts::hydrateTriviaEntry`

A trivia entry as a reader of trivia gets it. A coordinate is read and wrapped through the tree it holds (`hydrateStored`, which refuses a coordinate that lost its tree). Data with no methods, an `ERROR` region or a comment written as detached data, is wrapped as its kind's node through the tree whose table holds it, or, on a node an edit made, the tree the data itself names. A node and a layout member's kind id are returned as they are.

### `packages/common/src/read.ts::INDEX_RANGE`

The size of the index field a packed handle holds (`2 ** 32`): the native `encode_handle` multiplies the tree id by it and adds the descendant index, inside a double's exact integer range.

### `packages/common/src/utils.ts::taggedContent`

Gives a plain object the kind it is a config of. The coercer calls it for the content of a kind whose content slot holds one kind only: an object without a `$type`, given by itself or under the slot's key, becomes a config of that kind. A node, an array, a text and an object that states its `$type` come back as they are.

### `packages/common/src/node-data.ts::indexOf`

The number a read node or a coordinate names itself by to its tree (`coordinateIndex`): the one its tree's per-node reads take (trivia sides, unit sides, slot layouts, separators, emptiness) and an arena render of a coordinate. A view that carries its holder chunk's words is refused first once that holder is released or its chunk freed (`refuseReleasedCoordinate`). `undefined` for a node with no coordinate (a built node, a draft).

### `packages/common/src/node-data.ts::refuseReleasedCoordinate`

Refuses a view a coordinate names, a parsed leaf or a parsed record view, whose holder record (the coordinate's `$node`) is released or whose chunk was freed, tested by the allocation identity the node carries while the arena's engine lives (`Arena::refuseReleasedView`). A record view passes its slot cache as the memo, and a parsed leaf its coordinate, which keeps the release count its text or a resolver last passed at (`parsedLeaf`), so either is tested only once a release has happened since it last passed; a record view with no slot cache yet passes none and is tested on every call. Both of the coordinate's resolvers ask it, `indexOf` for the tree's reads and a render and `nodeAddressOf` for a query, so a parsed leaf kept past its holder reads nothing a reused address names. With no arena (object storage) it returns before it reads the node; a node with no words view or no `$node` (a bare coordinate) is not tested.

### `packages/common/src/sides.ts::writeTrivia`

Writes sides on a node a builder made. No reader reaches it: the public surface changes a node through a draft, and a draft's publication (`setSides`), a rebuild that empties a node (`rebuilt`) and the check of a delimited list call it on the node they have just made. Each side `trivia` holds replaces the one the node held, and the sides it leaves out stay.

An inner side that holds entries is refused on a node that is not empty (`isEmptyNode`), before anything is written and in either storage: every inner write passes here, so this is the one place the rule is asked. An `ERROR` read as a side entry is refused (`refuseErrorEntry`).

A placed arena leaf's sides go to the row of the one site its view names (`Arena::writeLeafSide`), once its view shows its holder live (`refuseReleasedLeaf`). A built record's go to its arena at its address (`Arena::writeSide`), a built node's of object storage into its data (`ObjectStorage::writeSides`), and a raw object's into its own (`$_layout.trivia`). A side of an arena gets each entry as a wire of that arena (`wireSides`): the record of a comment that lies there, and data for one of any other origin, so it outlives the tree the entry was read from.

### `packages/common/src/sides.ts::sidesRead`

Every side of a node that holds entries, each as `sideRead` gives it. `undefined` for a node with none.

### `packages/common/src/sides.ts::unitSideRead`

The entries on one side of a unit, as views whose route goes through the unit's place. A unit is stored as its kind id and has no `$trivia` of its own.

### `packages/common/src/sides.ts::leafWireSides`

The sides a built leaf holds as its own data (`writtenSides`), as wires of `arena`: what a render of that leaf in that arena is given beside its text. `undefined` for a leaf with none.

### `packages/common/src/sides.ts::writeUnitSides`

Gives the units of a node a builder made the sides `units` lists, all of them at once: a built record's in its arena (`Arena::writeUnitSides`), any other's in its data (`ObjectStorage::writeUnitSides`, or a raw object's `$_layout`). A draft calls it on the node it has just made, with the sides that stood and the ones it was given.

### `packages/common/src/sides.ts::entriesBeside`

The entries for the sides given to a leaf, refused (`refuseUnreadableComments`) where the text beside that kind would not be read as a comment. A build calls it before it records a comment that has to move, so that moving can't make an accepted input of a refused one.

### `packages/common/src/sides.ts::writePlacedSides`

Writes the comment sides of a leaf at the place a build first put it, after `refuseUnreadableComments`: in object storage on the leaf's own data (`ObjectStorage::writePlacedSides`), in an arena as the unit's rows on the holder's record (`Arena::writePlacedSides`). Only a build calls it, on nodes nothing else has read yet.

### `packages/common/src/trivia-entry.ts::refuseUnreadableComments`

Refuses a comment beside a kind where its text would not be read as a comment, as beside a piece of a string (`refused`, the grammar's `refusedComments` answer for the kind and side). A draft, a node a build writes sides on and a leaf a build places all ask it, so each gives the same error.

### `packages/common/src/trivia.ts::isTriviaSide`

Whether a name is that of a side (`TRIVIA_SIDES`).

### `packages/common/src/trivia-entry.ts::refuseInnerSide`

Refuses inner entries for a kind with no inner site. A node's `$trivia` and a draft's both ask it, so both give the same error.

### `packages/common/src/trivia-entry.ts::triviaEntryOf`

What a caller gives as a comment, as the entry a side stores: a trivia node, a parsed ERROR node or a whitespace kind id as it is, and a string by `textEntryOf`, built by the handle's `trivia` facts so that it is made in the scope of the call. A node of another language or storage is refused, and so is anything else.

### `packages/common/src/trivia-entry.ts::refuseNoExtra`

Refuses a kind that is no extra of the grammar, an `ERROR` excepted. A draft asks it alone for a comment of its own, which has no engine to compare yet.

### `packages/common/src/trivia-entry.ts::textEntryOf`

A string as an entry. Whitespace names the whitespace kind spelled exactly so. Any other text is a comment's: where the grammar has several comment kinds told apart by how they open, text spelled in full is the kind it opens as, and other text is the content of the default kind.

### `packages/common/src/utils.ts::isEmptyNode`

Whether a node can hold inner trivia: nothing in it owns sides, since a comment beside any child has that child to lead or trail. Emptiness is about side ownership, not about what renders, and every node answers by one rule, whatever made it: what it stores (`storesNothingIn`) over its kind's inner region (`TriviaFacts.innerRegions`) with the named units (`TriviaFacts.namedUnits`), read through the node's engine (`engineOf`).

- A slot outside the gap does not count. A typescript block whose only stored value is its automatic-semicolon terminator after `}` is empty, though the terminator still renders, and so is scm's `(MISSING) @missing`, whose capture stands after `)`.
- A stored token of an anonymous kind (rust's `$` in `a!($)`) does not count either, while a named one (an empty statement's `;`) does.
- A node with no engine, or of a kind with no inner region, is judged over every `_`-keyed slot, every unit counting.

No native code is asked. A parsed node's slots are read as any node's: from its data in object storage, and through its slot readers in arena storage, where the first question makes the views of the children it holds, which the view caches for later reads. Each slot is read once a question. `inner-region-parity.test.ts` holds the rule to every corpus in both storages: a node of an inner kind that is empty by its slots takes an inner comment and prints it, every other refuses one, and the engine's guard gives the same answer. `writeTrivia` asks it before it writes an inner side that holds entries, `rebuilt` asks it of the node it replaces and of the result, and `engine.isEmptyNode` asks it once the kind has an inner side.

### `packages/common/src/utils.ts::storesNothingIn`

Whether a node stores nothing that owns sides in the slots `region` names, or in every `_`-keyed slot when it names none. A slot owns sides when it holds a node, a coordinate, text or a presence (any value other than `null`/`undefined`), or a unit whose kind id is in `namedUnits`. Every unit counts when no `namedUnits` is given. A list owns sides when any item does. An opaque token is never empty: its text stands for what its slots would hold. It is `isEmptyNode`'s rule, exported so the corpus test classifies each node by its slots apart from the guard it holds to that rule.

### `packages/common/src/node-data.ts::sideOf`

The entries of one side of a node, the one source of a node's sides for the `$trivia` surface, the crossing and the tools: the entries of `sideEntries`, which decides per side where it lives. A parsed node's side is its live tree's trivia table's at its own index (`tableAt`): the entries the table assigns it. A built record's side is its record's in the arena (`tableAt`), an object node's the one it stores. A node an edit made has its own (`rebuilt`), so no side is looked up on the node it came from.

### `packages/common/src/node-data.ts::sidesOf`

Every non-empty side of a node (`sideOf`), as a `NodeTrivia`; `undefined` when it has none. A detached crossing carries these as data, and the tools read a node's sides through it.

### `packages/common/src/node-data.ts::tableAt`

The trivia table that answers for a node: a parsed node's live tree's, at its own index, and a built record's arena's (`ArenaRecords`), at its record's address; `undefined` for an object node, a copy of a built node, and a node whose tree is gone. `tableOf` is the check a parsed node and a built node's source lookup share: a tree that reads and writes sides, and an index. A built record is found through the leaf module that names built nodes (`arenaRefOf`), so this module never imports the arena.

### `packages/common/src/node-data.ts::rootEdges`

The edges a render root crosses with. It renders with no neighbour, so both its edges changed and its sides drop their edge runs, unless it is the root its tree was parsed as, whose edges are the document's and whose stored layout is the document's own. An edited root is one of its own, also when it was made from a file's.

### `packages/common/src/node-data.ts::PLAIN_KINDS`

The `KindView` of data with no wrapper or list kinds: no for every kind.

### `packages/common/src/node-data.ts::DECIDED_LAYOUT_KEYS`

The `$_layout` keys `toNodeValue` decides for itself: `at`, which a crossing never carries (an untouched node crosses as its coordinate, an edited one without it); `trivia`, `units` and `slots`, which it derives from the node; `sides`, which no node crosses with; and `changed`, which its holder judges. Every other key crosses as the node holds it, so the walk names no copy of `NodeLayout`'s shape and a key the native side adds crosses without a change here. Pinned by a test that walks a snapshot through `toNodeData` and refuses any `$_layout` key it drops.

### `packages/common/src/node-data.ts::sourceTextOf`

A node's source text, the one path every reader takes to it: the node's own `$text` when it holds one (`nodeText`), and otherwise the text its coordinate spans (`spanOf`), read through its tree's native text call (`TreeHandle.text`). `$text` is slot content only, and a structural node's source is its coordinate, so a parsed compound answers by its span. A parsed tree's source stays native and never crosses to JavaScript: the span is read as one string of the node's characters. `tree` defaults to the node's own; a caller that already holds the tree passes it. A node with neither has no source text and answers `undefined`: a built compound has no coordinate, and an edit drops its node's coordinate (`markEdited`). It never renders to fill the gap, because rendered text is not source text. The portable classifier's text tests and the validators' `readNodeText` read through it.

### `packages/common/src/node-data.ts::nodeText`

The text a leaf holds, from either form a value takes: a node's `$text()` method, which makes the string when called, or the `$text` string native node data carries across the boundary. `undefined` for a value with neither. Code that may hold either form, such as the crossing (`toNodeValue`), builder input checks (`rejectKeywordText`, `rejectReservedText`), the delimited check, the portable classifier and the validators, reads text here and nowhere else. Typed code holds nodes only and calls `$text()`.

### `packages/common/src/node-data.ts::slotOf`

What a child holds under an accessor's name: what a node's method returns, or the property itself on a part of a draft. A builder that looks into a child it is given reads it here, so it takes either.

### `packages/common/src/node-data.ts::hasNodeText`

Whether a value has a text member in either form, a node's `$text()` method or native data's `$text` string, decided by the member's type alone. It never calls the method: a node's text is made strictly on access, and a method backed by the tree's native `text(span)` would otherwise cost a native call and a string on every check. `isNode`, which every coercer runs, tests text presence here; code that needs the text itself reads it through `nodeText`.

### `packages/common/src/node-data.ts::writtenSides`

The sides a node holds itself: a placed arena leaf's from its site's rows, refused as `sideEntries` refuses them; a built record's from its arena's table, and any other node's from its data. A side the node says nothing about is left out, and a parsed object-storage node, whose sides its tree keeps, answers only what its data holds. `sidesOf` answers for those too.

### `packages/common/src/node-data.ts::storedLayoutOf`

What a node made from this one in object storage is given: a parsed node's or a built record's comments and layout (`layoutOf`), and any other node's as the object it holds, a side it states to be empty among them.

### `packages/common/src/node-data.ts::sideEntries`

One side of a node and the tree whose trivia table holds it, decided per side, the one source `sideOf` and the `$trivia` reader share. A placed arena leaf's is its site's row (`Arena::leafSide`), refused first once its holder is released or its chunk freed (`refuseReleasedLeaf`). Any other node's is its live table at its own index (a parsed node's, or a built record's), else the side the node holds as its own data (no tree). A side neither answers for is empty.

### `packages/common/src/node-data.ts::setUnitSides`

Gives a built node its unit children's sides as held layout (`$_layout.units`), the record `unitSidesOf` reads first. The node reviver uses it to put back a unit's comments, which a unit (a bare kind id) cannot hold itself.

### `packages/common/src/node-data.ts::realignedUnits`

Unit-side records moved from the node they were recorded on (`before`) to the node an edit made from it, by the items the edit was given for its slots (`given`); the units of any other slot stay as they are. A unit variant is stored as its bare kind and has no identity, so each slot's units are found between the two by what stands around them (`unitPlaces`): a unit's sides follow it to the item it moved to, and the sides of a unit the edit removed, or replaced with a node, go with it. A flag set on both (`true`) is found as a unit is (`isUnitItem`), so its keyword's sides follow it, and a flag the edit turned off takes them away. With `known`, the items whose place the caller knows are not looked for. Object storage's rule; arena storage moves a record's rows by its cells, with the same function (`Arena::view`).

### `packages/common/src/node-data.ts::unitPlaces`

The new place of each unit a slot keeps, by its place in the slot before the edit: `originsOf`'s answer for one slot, the other way round and for the units alone. A node keeps its own sides, so its place is left out.

### `packages/common/src/node-data.ts::joinedUnits`

Unit-side records joined into one per slot and item, a later record's sides over an earlier one's. So a side the caller gave a unit stands over the one the unit inherits, and its other side is kept.

### `packages/common/src/node-data.ts::isUnitItem`

Whether a slot's item is a unit, stored as its kind id, or a flag that is set (`true`). Both are tokens with no node of their own, so their holder keeps the comments beside them.

### `packages/common/src/node-data.ts::HeldItems`

A list as it was before an edit, for `itemRuns`: how many items it has, what stood at each (`at`), whether an item given is the one at a place (`isAt`), and how the two are named (`ItemNames`). Arena storage reads its cells, object storage its data.

### `packages/common/src/node-data.ts::itemRuns`

Where the items of an edited list came from, as runs in its order. A `ListChange` brings the runs it kept, and `known` says it for the items of any other draft. For a list given to a setter, the items at both ends are compared first, one with one, so putting one item into a long list names no item twice. What is left in the middle on both sides is told by name, as the comments beside units are (`originsOf`), changed items too. An item given as the very one that stood there is `untouched`, whoever gives it, so an edit asks nothing about the items it leaves alone.

### `packages/common/src/node-data.ts::KnownOrigins`

For each item given for a slot, the place it had there before the edit, as far as the caller knows it: its index; `null` for an item that stood somewhere else, whose sides the caller brings itself; `undefined` for one that is still to be found. A draft gives them, since each of its items remembers where it was read, so two equal units that swap places each keep their own comment, and no copy it makes has to be known again.

### `packages/common/src/interior.ts::interiorPattern`

The compiled whole-token regex of a token interior, built once per interior object (flags `su`) and cached. `projectInterior` splits text with it, and the coercer's leaf registry row for a lexed kind holds it as its pattern, so the interior's `regex` string is compiled in one place on the client.

### `packages/common/src/language.ts::inLanguage`

The language check of a language's kind test (`kindTestOf`), which its guards and its engines' `ofType` read, and of `assembleEngine`'s node guards: a value whose engine is of `language`, or for a part of a draft the edit it belongs to (`ownerOf`), compared by the language object itself, or a kind-id leaf. A kind-id leaf is a bare number the typed reader stores for a keyword, token or enum member; it carries no stamp, so it is read in the language asking. Keyed by the language rather than an engine, so a descriptor builds its guards before any engine exists.

### `packages/common/src/language.ts::languageGuards`

A language's guard table: the grammar's `guardsWith` called with the language's kind test (`kindTestOf`), so every guard holds only for a value of `language`, with the extra arguments of a guard such as `kind` passed through. A node of another grammar whose kind id the guard would accept is rejected, a value with no stamp is rejected, and a node of a disposed engine is accepted, since only the stamped language is read. The guards call the test themselves, so a supertype guard's variant guards (`is.suite.block`) check the language as the supertype guard does, with nothing wrapped around them. The generated descriptor builds its table at import, against the descriptor module itself, so `rust.is` needs no engine and is the object every engine of that descriptor exposes. `shared` builds members added beside the guards as they are. It is called with `language`, so a bound grammar's descriptor passes `(language) => ({ portable: portableGuards(language) })`, the generated portable guards, which check nodes, kind ids and texts themselves. It records each table with the builder, the language and the `shared` builder it was built from, which `guardsOf` reads. The module reaches no native addon and does not load the draft editor, so the descriptor stays light.

### `packages/common/src/language.ts::guardsOf`

The guards an engine of `language` exposes: `language.is` itself when it was built for `language`, as a generated descriptor's is. Otherwise the same builder called with `language`'s kind test: a descriptor copied from another (`{ ...rust }`) carries guards checking the original, while its engine stamps nodes with the copy, so reusing them would reject the engine's own nodes and pass the original's, disagreeing with `isNode`. The shared members are rebuilt for the copy through the builder recorded with the original, so an engine of the copy exposes portable guards of its own, which take the copy's nodes. A hand-built table that no `languageGuards` call recorded has no builder to call, so it is exposed as it is. The result is kept per language, so every engine of one descriptor exposes one object.

### `packages/common/src/language.ts::KindTest`

The test a guard and a query's `ofType` make of a value: whether its kind is one `holds` accepts. Taking a function rather than a kind lets one test serve a guard over a kind, a supertype with no kind id, and a portable path's ids.

### `packages/common/src/language.ts::holdsKinds`

The kind test with no language check: whether the value has a kind (`kindOf`) and `holds` accepts it. A number that is not whole is no kind id and never reaches `holds`, whose comparisons with a range of ids would take it; the one check here also lets the engine compare plain integers from there on. A grammar's package-level `is` is built with it, so it answers for storage data and for a node of any language alike, and a hand-built query context with no language uses it.

### `packages/common/src/language.ts::slotHolds`

Whether a slot holds what the guard of a form asks for (`holds`), for a guard that tells a form by what a slot holds (`is.expressionStatement.withSemi`). It asks `holds` of what the accessor `slot` gives, and where that accessor goes on through a wrapper, of the slot's own value under the key `stored` too (`storedSlotRead`). An opaque token's slots hold nothing it could ask for. The generated `_at` calls it once the guard of the holder's kind has held.

A part of a draft has a property where a node has an accessor, so its answer follows what the callback has changed so far; the slot's own value comes from the edit (`PartEdit`).

### `packages/common/src/language.ts::kindTestOf`

A language's kind test: the language check (`inLanguage`), then membership (`holdsKinds`). It is the one test the language's guards are built with (`languageGuards`) and an engine's `ofType` runs over elements after an opaque step (the `kindTest` query hook), so a node of another language whose kind id matches passes neither, and a bare kind id passes both, since it carries no language. Kept per language object, so the guards and every engine of the language hold the same function.

### `packages/common/src/record-cell.ts::cellFormatOf`

The layout a record's words are read with, taken from the constants the addon exports (`CELL_BLANK_UNIT`, `TEXT_REF_*`, `ARENA_CHUNK_SHIFT` and `SIDE_FIELD_*`, napi consts over the native codec's own constants). The Rust codec is the one source of each value. JavaScript reads them from the binary it talks to and names none itself, so a value the codec renumbers can't drift on the JavaScript side. What it does state itself is the version of the words those constants describe, since a word whose meaning changed may keep its number: an addon of another version, or of none, is refused before a word is read, and so is one that lacks a constant. Every change of what a word means raises the version on both sides (`arena::CODEC_VERSION`). An addon built without the `arena` feature exports none of them, and the answer is `undefined`: that is how the engine learns the addon has no record codec. Object storage reads no arena word and doesn't ask. The decoder's logic is pinned against the codec by the shared fixture `rust/crates/semmetree-core/src/arena/cell-forms.json`, which a Rust test encodes and decodes and a TypeScript test decodes.

### `packages/common/src/record-cell.ts::RecordCodecConstants`

The required numeric codec exports supplied by each native addon. JavaScript validates this complete surface before decoding; inline tag/header constants and side-field sizes therefore come from the native representation rather than a second table.

### `packages/common/src/record-cell.ts::CellFormat`

The checked JavaScript decoder format derived from native codec exports. A cell is one word, an address above two edge bits, and what the address names is told by the kind of chunk it lies in, so the format holds no cell tags. It carries the chunk-0 offset a built blank arm's cell names (`blankUnit`), a `TextRef`'s head (`textRef`: the bits of its length field, the reserved length `whole` of a `TextRef` naming its pool entry's whole text, and the reserved length `extended` of one whose length takes a word of its own), the inline-record header size, packed chunk addressing, ordered side fields, the mask bit of the one that holds a parsed record's span (`sideAt`, a `TextRef` whose head gives its words, `SideSpanField`), the fields after a list's settings up to the site of the cell that names the record's own node (`sideBeforeSlots`, the fields before the slots' own settings in the side record's order, `sideBeforeDelimiter` and then the list settings and flanks, so the order is written once; `sideSlots`, the entries' bit, the words of one after their count word and the word that holds its separator; `sideDepth`; `sideAtSite`), the fields of a side record of rows (`sideRows`, `SideRowFields`), the side codes key words hold (`sideCodes`, `SideCodes`), the source side record's `source` field (`sideSource`), the mask bit of the word a document's two flanks share (`sideFlanks`, `flanksBeside`), the two mask bits of a list's own trailing choice, which take no words (`sideTrailingChoice`: `bit`, whether the record holds a choice, and `value`, set only beside it, whether that is for a separator), the way to a read's positions (`sidePositions`: the field of a read's own side record that names the side record holding them, their mask bit there and the words of one, `decodePosition`), the mask bit of the replacement table a changed record names (`sideTable`) with the words of a table's entry, of one of its rows and the bits a row's key gives its part (`table`, `tableRowWords`), the head of a pool entry (`sourceEntry`: its bytes, one word holding the entry's length), the header's layout codes (`layout`, `HeaderLayoutFormat`), and the header bit a released record holds (`released`, the native `RECORD_RELEASED`: the top bit, above the kind, flag and layout codes, which every header reader masks out). A slot's word remains a literal argument from generated accessors rather than a runtime format lookup.

### `packages/common/src/record-cell.ts::RecordCell`

The decoded cell forms consumed by record views. A leaf holds its kind and the address of its `TextRef`, which names its text: a read's slice of its source, or a built leaf's whole pool entry. Captured text holds a `TextRef` of the blank kind, and a unit its kind alone. A child cell names its record by address, a built record or one a read left. A leaf and a child carry the edges their holder changed.

### `packages/common/src/record-cell.ts::decodeSideDelimiter`

Reads an optional delimiter setting from a side record. Its offset is the mask-selected sum of the preceding native-stamped side fields. It returns undefined when the field is absent and rejects truncated records.

### `packages/common/src/record-cell.ts::CellSite`

A cell's site in its record: the slot's word and the item in that slot, 0 for a slot holding one value. With its holder's address it names a node that has no record of its own, as the native `NodeId` does.

### `packages/common/src/record-cell.ts::NodeIdFormat`

Read from the record codec's constants (`cellFormatOf`), so the JavaScript side packs and splits a node's key with the native side's widths, never with its own.

### `packages/common/src/record-cell.ts::wordMaskOf`

The mask that keeps the word within its chunk of a packed address (`wordOf`): the low `chunkShift` bits of the format. The arena keeps it from its format when it is made, so the release check's header load masks with no shift computed per read.

### `packages/common/src/record-cell.ts::headerOf`

Splits a record header word into its kind and its flags. `headerKind` refuses flags; `decodeCell` reads a header through this to refuse one holding a flag, which no writer sets.

### `packages/common/src/record-cell.ts::leafItemPastNames`

The one refusal for a leaf at an item a node's name cannot hold, shared by the arena's list write and `packedSite`, so both refuse it alike and name object storage as the storage that holds such a list.

### `packages/common/src/record-cell.ts::SideRowFields`

The mask bits of a side record of rows' fields (NEXT, LEADING, TRAILING, INNER and SITES), the words one site takes in its table, and the bits a site's key gives its side (`siteSideBits`, the addon's `SIDE_SITE_SIDE_BITS`). They are read from the addon's `SIDE_FIELD_*` and `SIDE_WORDS_SITE` exports, napi consts over `arena::side::field`, so the native side is their one source. A side record of rows sits over a record's own side record. Word 1 of a record whose sides were written names it, and its NEXT names the side record under it. JavaScript reads these bits for two jobs: to step past the rows (`sideUnderRows`), and to copy them when it rebuilds a record in place. It never writes rows into a read record's side record.

### `packages/common/src/record-cell.ts::sideUnderRows`

The side record under `side`'s rows. It answers:
- `side` itself, when its mask sets no row field (`SideRowFields`);
- the record named by NEXT, when `side` is a side record of rows;
- 0, for a side record of rows with no NEXT (a record whose own side record is empty), and for 0.

Two groups read a record's word 1 through it, so the rows a native side write leaves stay invisible to them:
- the readers that want a record's span, edges, sides or delimiter, or its source (`sideOf`, `Arena::recordSpan`, `Arena::sourceOf`);
- a copy that shares only the record's own side record.

It reads through `sideRowsHead`: one read of the mask, plus the row fields when rows are there, and none of the sites.

### `packages/common/src/record-cell.ts::HeaderLayoutFormat`

The layout codes a record header holds above its flags, as the addon's `LAYOUT_*` exports give them: the bits each code takes, how many codes the leading side and the trailing side hold, and each code's gap kind id. `gapKinds` is indexed by code. Code 0 is no gap, and codes 1 to 6 name the gaps narrowest first (tight, space, tab, newline, blank line, double blank line), as native's `LayoutKinds::code` numbers them. A gap the grammar has no member for holds `none`, the addon's `LAYOUT_GAP_NONE`. Each grammar's addon exports its own kind ids, from its `EngineGrammar::WHITESPACE`, so the codes have one source.

### `packages/common/src/record-cell.ts::headerGapKinds`

The gap kind ids a record header keeps as the whole of a side, read from its layout codes (`HeaderLayoutFormat`) up to the first empty one. The leading side holds up to three codes and the trailing side one; an inner side holds none. A code that names no gap of the grammar is refused, as native's `HeaderLayout::of` refuses it. A side with a row is that row alone, so these are asked for only where the side has none, as native's `TriviaStore::kept_side` does.

### `packages/common/src/record-cell.ts::headerGapCodes`

The header bits that keep a side whole, given each entry's gap kind, `undefined` for an entry that is no gap: the inverse of `headerGapKinds`. `undefined` for a side the header cannot keep whole: an empty one, one with an entry that is no gap the grammar has a code for, or one with more entries than the side has codes. An inner side has no codes. Such a side is a row, and native's `TriviaStore` makes the same choice (`uncoded_row`).

### `packages/common/src/record-cell.ts::headerSideBits`

The bits of a record header that hold a side's layout codes, none for an inner side. The arena clears them where it writes the side anew, and copies them where a record takes the side of another.

### `packages/common/src/record-cell.ts::SideRows`

What a side record of rows holds, each row as its list cell: the side record it was written over (`next`, 0 for none), the record's own leading, trailing and inner rows (`undefined` for a side no write gave), and its sites' rows as `[key, cell]` pairs in key order. An empty written side is the cell 0, the empty list, which is not `undefined`.

### `packages/common/src/record-cell.ts::decodeSideRows`

The rows of the side record at an address (`SideRows`), `undefined` for address 0 and for a side record that holds no rows. It reads the fields in the order native writes them (`RowFields::read_after`): NEXT, LEADING, TRAILING, INNER, then SITES' count and its pairs, through `sideRowsHead`, which `sideSiteRow` and `sideUnderRows` read through too, and makes the sites a list (`sideRowsOf`). A reader of one site's row or of NEXT builds no list of the sites. The order of the fields is read in one place, `sideRowsIn`.

### `packages/common/src/record-cell.ts::SideCodes`

The code a key word holds each side as, from the addon's `SIDE_LEADING`, `SIDE_TRAILING` and `SIDE_INNER` (native's `TriviaSide::code`): 0, 1 and 2. A site's key (`siteKey`) holds a side by these codes. A site has no inner side.

### `packages/common/src/record-cell.ts::siteKey`

The key of one side of a unit or leaf site in its holder's side record of rows (`SideRows.sites`): `((word << itemBits) | item) << siteSideBits | side`, the slot's stamped word, the item and the side's code (`SideCodes`), as native's `RowFields::site_key` makes it. An inner side has no key, so it answers `undefined`: a site's inner side holds nothing, as native's `TriviaStore::keeps` has it.

### `packages/common/src/record-cell.ts::siteOfKey`

`siteKey` read back: the slot's stamped word, the item and the side a site's key holds, as native's `RowFields::site_of` reads it. Sites sort by key, so a holder's sites come grouped by word, then item, then side.

### `packages/common/src/record-cell.ts::decodeSideSource`

Reads the address of the source entry a read's own side record names: the string chunk entry that holds the read's text. Native writes `source` right after `span`, so its offset is the mask-selected sum of the words of the fields before it (`at`, `edges`, `span`), the span's (`at`) from its `TextRef`'s head, with no walk past the slots or the node facts, whose widths vary. It returns undefined when the field is absent, as in a record's own side record and every built record, and rejects a truncated record.

### `packages/common/src/record-cell.ts::decodePosition`

The bytes a value with a text of its own took in the source of a read, `undefined` for one the read keeps no position of. The read's own side record names a second side record (`sidePositions`), which the read writes at its end, and that one's first field is a table of three words a row: the address of a comment's record, of a record inside one, of an opaque token's or of the `TextRef` of a leaf in a comment, and the bytes it starts and ends at. The rows stand in the order of their addresses, so a row is found by halves. Rust reads the same table for `record_span` and `leaf_span`, and refuses rows out of order where it reads them all (`SideRecord::positions_at`); a lookup trusts it.

### `packages/common/src/record-cell.ts::BuiltSide`

What a side record says of a record a copy of it must keep, as words: the delimiters its list chose (`delimiter`), its separator, its list's own trailing choice (`trailingChoice`: `true` for a separator after its last item, `false` against one), a root's flanks, the blank space at the two ends of its file as its read stamped it (`flanks`, `flanksBeside`), and its list slots' stored layout with its count first (`slots`). A read's side record holds more, its source, its run and its place in the read, which stay with the read's record. `undefined` for a field the record does not have.

`text` is what a directive or an opaque token keeps beside its slots, a whole entry of the pool, which stands in the span's place (`HeldSpan.kept`), and `opaqueToken` says that it is such a token's (`HeldSpan.opaqueToken`). `decodeBuiltSide` leaves both out, so a copy whose slots are about to change has neither, and any other copy adds them (`Arena::copy`).

The trailing choice is the list's own fact, apart from its delimiters setting: a read stamps it from the delimiters it finds in the source, a setting set and taken back leaves it, and it decides the last separator wherever no setting does. It takes no words, two bits of the mask, so every way a record is copied (`Arena::copy`, a copy into another tree, a list setting written, a root's flanks settled) carries it by keeping the `BuiltSide` it decoded. A list a builder makes has none, and a list put in the place of another keeps its own and takes nothing from the one that goes.

### `packages/common/src/record-cell.ts::storedSeparatorIn`

The separator a record's own list slots store, as a grammar id: the first slot entry that has one. `undefined` for a list that writes the default, whose entry stores none.

### `packages/common/src/record-cell.ts::decodeBuiltSide`

Reads a side record's `BuiltSide` fields, a read's or a builder's, stepping over each other field in the order native writes them. A mask that holds a trailing choice's value without the choice is refused: no writer writes one, and reading it as either value would answer what the record does not say.

`base` is a changed record's base slice (`BaseSlice`). It takes the span's place too, so a record has it or a text, never both.

### `packages/common/src/record-cell.ts::BaseSlice`

The base slice of a changed record as its side record holds it: the bytes the record it was made from had, in the span's place, and the address of the table with the ranges of them that edits replaced (`ReplacementTable`). Native code tells it from a parsed record's span by the table beside it.

### `packages/common/src/record-cell.ts::tableRowWords`

The four words of one replaced range in the arena: the record it belongs to, its start, its end, and a key of the value's word and item and the part that fills it. Rows lie sorted by record and then by key, so native code finds a record's with one search.

### `packages/common/src/record-cell.ts::sideFieldOffset`

Where the field a mask bit names stands in a side record, counted from its first word. The fields before it differ in width, so their widths are added up.

### `packages/common/src/record-cell.ts::builtSideWords`

The words of a side record that holds these fields and no others, in the order native reads them; one zero word when there are none.

### `packages/common/src/record-cell.ts::SideSpan`

A parsed record's span, or a changed record's base slice (`BaseSlice`), as its side record holds it (`decodeSideSpan`): the pool entry of its read's source (`entry`), which holds the text, and the bytes it covers there (`span`).

### `packages/common/src/error-view.ts::viewingErrors`

The `wrap` an arena shows its records with, for a language whose own is `wrap`: an `ERROR` record gets the view made here, any other record goes on to `wrap`. An `ERROR` belongs to no grammar, so no wrap module has a view of its kind. Its view is a record handle like any other's, with `$text` in place of slots and only the two outer sides, so an edit, a release and a render treat it as they treat every record.

### `packages/common/src/record-view.ts::opaqueTextOf`

The `$verbatim` of a record's view: the spelling of an opaque token (`Arena::opaqueText`), `undefined` for one its slots make up. `required` is the word of a text the kind requires, when it has one. A token its slots make up holds an address there and an opaque one 0, so a view of the first reads that word alone and leaves the side record be.

### `packages/common/src/record-cell.ts::HeldSpan`

A side record's span with whether it is the text its record keeps (`kept`, native's `SideRecord::keeps_text`): then `entry` is a pool entry of its own, which `span` covers whole, and says nothing of where the record stood. A comment's `entry` is the comment's own text too, and every record inside the comment has a slice of that same entry. An `ERROR` that an edit carries on keeps its text too, as its slice of the source it was read in. `opaqueToken` says that the record is an opaque token (native's `SideRecord::opaque_token`), whose kept text is all that is known of it: none of its slots is available.

### `packages/common/src/record-cell.ts::decodeSideSpan`

The span the side record at `at` in `words` holds (`HeldSpan`), `undefined` when its mask names none, as for a builder's record. For a comment's record it is the whole of the comment's own text, and for one inside a comment its part of that; where they stood in the source its read's positions say (`decodePosition`). For a directive and an opaque token it is the text the record keeps, which a bit of the mask says. It steps past the fields before it in `sideBeforeDelimiter` order and reads the field as a `TextRef` (`decodeTextRef`). Native writes it as a slice of the blank kind, 3 words or 4 once its length takes a word of its own; the record's kind is its header's. A whole `TextRef` there is refused: a record's span names the part of its entry it covers.

### `packages/common/src/record-cell.ts::decodeCell`

Decodes one cell, a builder's or a read's, the JavaScript twin of the native `Cell::decode`, pinned to it by the shared fixture `arena/cell-forms.json`. A cell is one word, an address above two edge bits (leading 1, trailing 2), and it takes no slot shape: what the address names is told by the kind of chunk it lies in. Word 0 is absent. A chunk-0 address is a unit (`builtUnitCell`). An address in a `TextRef` chunk (`RecordWords.textRefs`) is a leaf of the `TextRef`'s kind, or captured text when that kind is the blank kind. Any other address names a record, a child, whose kind it reads from the record's header. It refuses edges on a unit or on captured text, a record of the blank kind, and a header holding a flag, which no writer sets.

### `packages/common/src/record-cell.ts::decodeSideAtSite`

The site of the cell of a read's record that names the record's own node, or `undefined` when no cell does: the side record's own-node site field, which native writes after the depth. Its offset sums the words of each field the mask names before it: the fields before the slots (`CellFormat.sideBeforeSlots`, the span's words from its `TextRef`'s head), the slot entries and the depth. A cell that names its holder's own node is no child of it, and this field is how a reader tells it from one that is (`Arena.namesOwnNode`).

### `packages/common/src/record-cell.ts::SideSpanField`

The side record field that holds a parsed record's span, as `cellFormatOf` lists it among `sideBeforeDelimiter` and `sideBeforeSlots`: its mask bit, with `span` where a fixed field has its width. The span is a `TextRef`, so its head gives its words (`textRefWords`), and every reader that steps past it reads that head. A builder writes none, and a changed record's is its base slice, with a replacement table beside it (`BaseSlice`).

### `packages/common/src/record-cell.ts::builtUnitCell`

The unit a cell naming a chunk-0 address holds: the address's word is the unit's kind, and the reserved offset `blankUnit` is the blank arm. A unit's cell is the same word in a builder's record and a read's, and `decodeCell` decodes it here.

### `packages/common/src/record-view.ts::engineSlotsOf`

The slot functions (`LanguageSlots`) of the language of the engine that parsed a node; none for a node with no tree.

### `packages/common/src/record-view.ts::recordSlot`

Reads a one-cell slot at its emitted literal word, the same word in a parsed and a built record. The cell's word goes to the shared decoder; no runtime layout descriptor is read. The resulting coordinate, leaf, unit or child is mapped to the same read data as the object path. A child or leaf carries the holder's link (`holderLink`); a caller that only copies the cell passes `null` for it, so the copy makes no link.

### `packages/common/src/record-view.ts::recordSlots`

Reads a slot's items at its emitted word: with `run`, the list the cell names, each item's one-word cell decoded in turn; without, the one-cell slot as zero or one item. The shared cell decoder preserves coordinate, leaf and child semantics.

### `packages/common/src/record-view.ts::recordLength`

Reads a slot's item count at its emitted word without hydrating items: with `run`, the length of the list its cell names; without, zero for an absent cell and one otherwise.

### `packages/common/src/record-view.ts::recordFlag`

Reads the emitted presence word and bit directly after checking the word slice. Kind-specific placement is resolved at generation rather than looked up through a runtime table.

### `packages/common/src/record-view.ts::parsedLeaf`

A node a read left with no record of its own, as read data. It carries the allocation identity of its holder's chunk (`$allocation`), which its caller passes: a record view's own (`positionAllocation`), or `Arena.liveRead` for an address. Its text comes from the arena, and it keeps its first answer for every later ask, as no write changes a read record's source or a parsed leaf's text. That answer holds none of its source (`spanText`), so a leaf held past its root's release or its chunk's free keeps only its own text. Every ask, the first and each later one, first refuses through `Arena.refuseReleasedRead` (a freed chunk, whose number names another allocation or none, or the released bit in the holder's header) when the arena's release count (`Arena::releaseCount`) differs from the one the leaf last passed at, and a pass keeps the current count. The leaf keeps that count on its coordinate (`RELEASE_COUNT`), where the coordinate's resolvers (`refuseReleasedCoordinate`) read and stamp it too, so a text ask and a resolver share one memo. It starts at the count its caller passes: a record view's cell read passes the count it found its holder live at (`liveWords`), and a read with no such check passes `undefined`, which the coordinate keeps as −1, a count the arena never reaches, so its first ask checks. The first ask then takes the text of the leaf's own `TextRef` (`textOfFields`) by `text`, the fields a record view's leaf cell and a query's leaf name (`Arena.named`) pass, or else the text its span covers in its holder's source (`readText`), as a leaf read from a coordinate does; every later ask that passes the check answers the kept text, with no lookup and no new string. Its coordinate names it by holder and site, so a write to it finds it again, and `nodeEquals` compares its `$words` beside the coordinate, so a leaf kept past its holder chunk's free never equals the leaf a reused chunk number holds at that site. The content that shares its record's span has no site, and its coordinate takes the record's kind, its header's.

### `packages/common/src/record-view.ts::positionAllocation`

The allocation identity a record position's view keeps (`$allocation`): the one the position already carries, or its record's chunk's as the arena has it now (`Arena::allocationOf`). The generated view of a record takes it from its position.

### `packages/common/src/record-view.ts::parsedPosition`

The position a view of a read record starts from: its coordinate names it by its address alone, with the bytes it took in the source of the read its caller supplies (`Arena.recordSpan`) and the kind its header holds. It holds the route its caller passes. The built arena's views of read records are made from it.

### `packages/common/src/built-arena.ts::Arena`

The records one engine holds, those its builders write and those a parse writes, in chunks of words and of UTF-8 bytes that native memory owns and lends to JavaScript as views (`arenaWords`, `arenaBytes`, and `readWords` for a parse's chunks). Its native counterpart is `ArenaChunks`, with the engine's arena state; the Rust `Arena` is another thing, an owned arena native tests write. Each chunk is freed by native once the counts its records hold reach zero: `release`, `drop` and `dropCell` drop a record's count, and the native side reports each chunk it frees back, which the arena then forgets. `chunks()` gives each chunk cut to what is written, for one synchronous call. A build and a `$with` write new records. An `$update` writes over the live records of the tree it changes, once everything it can refuse has passed (`updating`), so what it leaves alone keeps its address and its count. What a builder placed has one holder: a root's first place takes the record itself, each later place a copy (`Arena::place`), and the record a `$with` writes gets its own copy of each built child it keeps (`Arena::copy`). A child a parse wrote is counted once more by each record that names it.

Allocation follows the native arena's chunk policy. The first shared chunk is small and each later one doubles, up to the words a packed address can name within a chunk (`2 ** chunkShift`); an allocation larger than that gets a chunk of its own, and the arena refuses once it holds as many chunks as an address can name. Word 0 of the first chunk is never allocated, so address 0 means no record, as it does natively.

Text is interned: equal strings share one reference, and the string a builder was given is kept beside its bytes, so reading a built leaf's text back returns that string without decoding. Empty text takes no bytes; its reference is offset 0 with length 0, it is never entered in the by-offset table, and reading any length-0 reference returns `''`, so it cannot collide with the first string written at byte 0.

The arena also owns the nodes that view its records. A compound record's node is a view from the language's view table, the same accessors a parsed record's view has, over the handle `tree`, whose `arena` is this arena and whose trivia table reads and writes the sides the arena keeps in its chunks (`Arena::readSide`, `Arena::writeSide`); the handle is bound to the engine, so a view made outside a builder call still finds its engine. The first read of a child cell makes the child's view, and the holder's handle keeps it (`childSlot`), so a holder answers the same node each time.

Closes the commits opened above a build's mark, then the mark itself, keeping every record of the mark when keepAll is set.

### `packages/common/src/built-arena.ts::BuiltDraft`

A record a builder or a `$with` is writing, with what its writers need to know until `Arena::view` makes its node. `copyOf` is the record a copy was made from. `live` is the address of the live record a copy stands for when an `$update` will write it over that record (`Arena::copy`), and `undefined` for every other draft: the cells it shares with that record are borrowed, not held, and its setters leave a replaced cell to the commit (`patchCell`). `placedSides` are the sides of the leaves it was given, each with its site's key, its entries' cells and the row they were read from, so a copy that stands for a live record moves that record's row rather than copying it.

### `packages/common/src/built-arena.ts::ArenaCensus`

What `Arena::census` counts: the live entries of the builder's word chunks and the counts they hold, the live `TextRef`s of the builder's `TextRef` chunks, the live entries of the builder's string chunks and the holds they keep. A `TextRef` native writes in a chunk of its own, for a copy it makes, is not among them.

### `packages/common/src/built-arena.ts::Arena::census`

The arena's `ArenaCensus`, read after the releases waiting have crossed to native. Two trees built alike count alike, and a tree released leaves its builder's chunks at zero, so a test compares it with the same tree made afresh and checks that releasing frees all of it.

### `packages/common/src/built-arena.ts::ArenaRecords::reserve`

Makes room in the engine's release queue for `releases` more releases, so the releases an `$update`'s commit queues need no room taken after it begins (`Arena::updating`).

### `packages/common/src/built-arena.ts::Arena::placeKept`

The address the cell at `word` and `item` of the drafted `record` gets for an item a draft only read: what it was, or the same with no edit. An item of the tree an `$update` in arena storage changes keeps its record and takes no count; when it goes to another cell than the one it stood at, the cell it leaves is noted, and the commit clears that cell, so the item ends with one holder. A note is the holder, the word, the first item and how many: a run of items `placeRuns` moves is one note. An item of a holder the update writes over in place costs nothing more. Any other item, a parsed one or one of another tree, is held once more, as a cell a copy keeps is.

### `packages/common/src/built-arena.ts::Arena::view`

The node of the compound record its builder just wrote: a view of the record, which also records the record's length, a fact the builder knows as it allocates and `storeInline` needs to copy the record into a parent.

It first gives the record the comments and layout it holds, in one side record of rows. A copy takes those of the record it came from: the layout codes in the header, the rows of its own sides, and the rows beside the units and leaves in its slots. A row at a slot the copy left alone stays where it is. At a list slot it changed, each unit's row moves with its unit (`alignedItems`, on the cells of the two lists), and a row beside a unit that is gone is left out. A leaf brings its own (below), so its row is not moved.

Then each side of a leaf the record was given (`placedSides`, from `leafTextRef` and `placeLeafSides`) is written at that leaf's site. Each row is written anew and each comment in it copied, as a side write copies one (`Arena::writeSide`), since the record or leaf it came from keeps its own. Writing them here, after every slot and the list settings are stored, keeps a settings write from replacing the side word the rows hang from.

A copy that stands for a live record an `$update` writes over (`BuiltDraft.live`) copies none of this. It names the live record's rows as they are: the live record's side word whole when its sites did not move, no leaf side was placed and its list settings are the same; otherwise a side record of rows of its own over the live rows it keeps, in which a leaf side placed from one of the live record's rows takes that row itself, once. The commit leaves those rows where they are (`Arena::updating`).

A copy then gets its own of each built child and list its edit left in place, copied with everything below it (`Arena::copy`).

Given a word, the handle's cache starts holding `child` as the slot at that word, stamped with the arena's release count as `cacheOf` stamps a cache. It does so only when the slot holds `child` itself, not a copy of it (`Arena::place`). A list owner's builders pass the list they stored in the slot the owner's view reads when it is created (`ownerListParts`), so the view holds that list's items as its own rather than making a second view of the list and filling its items again. The cache is the object the slot's first read would make, so it costs nothing more.

### `packages/common/src/built-arena.ts::Arena::flanksAt`

The flanks the side record of the root at `at` holds, as the word native packs, whether a read or a builder wrote it; `undefined` for a record that has none. A read root whose inner side a write replaced has none, since they were the gaps beside entries that no longer stand there.

### `packages/common/src/built-arena.ts::Arena::setFlanks`

Gives the built root at `at` these flanks, or none. Its rows move to the side record that holds them, and the old one goes back. Flanks that stay as they are write nothing.

### `packages/common/src/built-arena.ts::isCellPlace`

Whether a kind's place is a slot's word: a cell, or the cell of its run where the slot is repeated. The other places are a flag's bit, a count and the layout stored beside a slot.

### `packages/common/src/built-arena.ts::Arena::copy`

A new record of the same kind holding what a record of this arena holds, whether a read or a builder wrote it: each cell its kind's builders write, held once more (`placesOf`), its list's settings and its slots' stored layout, a root's flanks (`BuiltSide`), and the name of the parsed node it stands for. A copy prints from its own words, so without the flanks a file would lose the blank space at its start and end in a line break of the grammar's. A `$with` setter or a draft then changes some of its cells and `view` gives it the comments, copied. The text a record keeps beside its cells, a directive's or an opaque token's, goes with the copy, held once more, unless `changed` says that a slot is about to change. What only a read's record has, its run and its place in the read, is not copied. It refuses a node of another engine and a record of another kind.

`view` then gives the copy its own of each child and list it still holds, parsed or built, all in one native call (`ArenaRecords::copy`), so the two records share nothing. Three copies keep what their source holds instead. One made with `holds` is read once and thrown away. One of a root a draft puts a changed copy in the place of (`rewriting`) shares the root's built children until the call ends. The root is released by then, or it stands somewhere, and a child that two records still hold is copied.

The third is the copy of a built node an `$update` rewrites at the one place it stands at, in the tree the update changes. It stands for that node's live record (`BuiltDraft.live`): its cells are the live record's, taken as they are, with no count and no new `TextRef`, and its side word starts as the live record's list settings and stored layout, borrowed. A placement puts the live address in the holder's cell (`Arena::place`). When the update commits, the copy's words and the live record's are exchanged (`Arena::updating`), so the live address holds the new content and the copy, released, holds what the update gave up. A parsed node is copied as before.

A copy keeps the base slice of its source, a parsed node's own bytes or those a changed one has, with ranges of its own in the table of the open edit; `view` notes those the changes replaced (`BaseRows.noteValue`). The copy an `$update` makes of a live record has a layer over that record's ranges instead (`BaseRows.staged`), which goes into them when the update commits.

### `packages/common/src/built-arena.ts::Arena::keepSides`

Notes that a leaf given another text at its own place still has the comments that stood on the sides named, so printing leaves those bytes as they are (`BaseRows.keepSides`).

### `packages/common/src/built-arena.ts::Arena::writeReplacements`

Writes the rows of every replacement table that an edit changed since they were last written. The ranges live in JavaScript, where edits change them many times before anything is printed, and the arena gets them once, right before a render of a node a builder placed. So 6,400 edits of one tree write 6,400 rows, and a render of a parsed node writes nothing.

A table's rows go into the entry they had when their number is the same, else into a new one, and the old one, its count set to 0, is given up. An edit that fails has marked its table as unwritten and nothing more, so the words of the arena stay as they were.

### `packages/common/src/built-arena.ts::Arena::memberAt`

What the slot whose cell is at `word` of a record of `kind` reads a text as: the member the text is a spelling of, else the text itself (`memberOf`). A setter given the member its slot already reads leaves the slot as it is spelled (`patchCell`): `B"a"` given the prefix `b` stays `B"a"`.

### `packages/common/src/built-arena.ts::Arena::setListOptions`

Gives a list's record the delimiters setting and the separator its builder or its setter chose, beside what its side record says already. Nothing is written when they are what the record has. The side record it replaces is given back, unless the record borrows it from the live record it stands for (`BuiltDraft.live`).

### `packages/common/src/built-arena.ts::patchCell`

Writes `value` to the one-value slot whose cell is at `word` of a copy of a record (`Arena::copy`). A slot that reads as `value` already is left as it is spelled. What stood in the slot is dropped, and the comments beside it and inside it with it: `value` brings its own. A copy that stands for a live record (`BuiltDraft.live`) does not own what stood there: the commit leaves it in the copy, whose release drops it.

### `packages/common/src/built-arena.ts::Arena::placeLeafSides`

Notes the comments of a built leaf placed in the record being written, from the row at the site it is placed from, for `view` to write at its new site. The leaf keeps its own, so a leaf placed twice brings them to both places. A copy that stands for a live record takes the row itself when the leaf comes from that record, once (`Arena::view`).

### `packages/common/src/built-arena.ts::storeCell`

Writes one slot's cell into a fresh record at the literal word offset a generated builder passes: nothing for no value (a fresh record is zeroed, which is an absent cell), a unit for a kind id, a captured string for text, a built leaf for a leaf literal or a placed leaf's view, its text interned once, with a `TextRef` of its own for each placement, and a child for a compound node, each naming the record of a node this arena's builders made. Which cell a value takes is a fact of the value, not of the layout, so it is decided here; the layout's offsets stay literal in the builder. A node from another arena or engine, or one no builder made, is refused.

### `packages/common/src/built-arena.ts::storeList`

Writes a list slot's cell: a run of the items' cells, each `stride` words, and the run's address and length. An empty list writes nothing, the absent list cell. A leaf at an item a node's name cannot hold, whether a literal, a placed leaf's view or a read's node a `TextRef` would name there (`placesLeaf`), is refused before the list is written (`leafItemPastNames`). The records it copies are copied together (`Arena::copyingAhead`).

### `packages/common/src/built-arena.ts::storeListOptions`

What a list's builders write its delimiters setting and separator with, a fresh record's and a copy's (`Arena::setListOptions`). A list with neither keeps no side record for them.

### `packages/common/src/built-arena.ts::isArenaNode`

Whether a value is a node whose tree reads through an arena, parsed or built (`handleArenaOf`). The storage-key verifier leaves such a node alone, since a handle is not walked by its keys; a refusal of a record in an object node's side, and a list's owner view, ask it too.

### `packages/common/src/built-arena.ts::builtRecordOf`

The address of the record a node is the node of, in one arena.

### `packages/common/src/read.ts::RecordWords`

What every record view reads its words through, a parsed tree's records and a built arena alike: the cell format, the words of a chunk, and the words of a `TextRef` chunk (`textRefs`).

### `packages/common/src/read.ts::RecordWords::textRefs`

The words of the `TextRef` chunk an address lies in, a read's or a builder's, and `undefined` for a chunk of any other kind. `decodeCell` asks it first: an address it answers for names a leaf's or captured text's `TextRef`, and any other names a record.

### `packages/common/src/read.ts::ReadIdentity`

A read's identity as JavaScript carries it: `[at, allocation]`, the address of the read's directory (its own side record) and the allocation identity `ArenaChunks::number` minted for the chunk that holds it (`ParsedRecords.allocation`). `Arena::parse` makes one per parse, its root's `RouteRoot` holds it, and a view reaches it through its route (`Arena::readOfView`). A native node-key entry given one refuses it once its allocation identity is no longer current or its directory was released, and refuses a name it did not write. A name never derives it.

### `packages/common/src/read.ts::NodeLayoutWire`

What `TreeHandle.nodeLayout` answers for a parsed node: its sides, its units' sides, its list slots' stored layouts, a list's own trailing choice (`trailing`, whether the delimiters its read stamps on it hold a separator after its last item; absent for a node that is no list with an optional flank), the text of a directive whose slots don't spell all of it (`text`), the bytes its template writes where they are more than its own (`written`), the bytes of the node with its sides where an `ERROR` ends one of them (`withSides`), the stretches of a side that a token of its holder divides (`stretches`) and, for a file's root, its flanks (`flanksBeside`), each part and each side present only when it holds something. The first three are what `triviaSide`, `unitSides` and `slotLayouts` give one by one. An edit in object storage copies all of them onto the edited node, and one crossing for them costs less than one each. An arena tree has no such call: its sides and its lists' choices are words JavaScript reads itself.

### `packages/common/src/read.ts::TreeHandle::copied`

The handle of a tree for the copies of its nodes that hold `token`. It reads the same nodes of the same native tree, sides included, and gives each node it reads that token.

### `packages/common/src/engine.ts::nativeArenaRecords`

What the built arena of a language engine that reads trees as records is made with (`ArenaRecords`), kept beside the engine rather than on its public interface, which a types-only package declares. `createEngine` reads it when it gives the engine its record builders (`useRecordConstruction`).

### `packages/common/src/engine.ts::arenaRecordsOf`

The `ArenaRecords` of a native engine that reads trees as records: its cell format, its chunks and counts, the reads of a read's nodes that stay native, and an entry's text, which native decodes (`readEntryText`). The writable view of a builder's string chunk, which `nativeEngineOf` binds privately when it makes the engine, goes to the arena alone (`grantBuilderBytes`), and so does the function that makes room in the engine's release queue (`ArenaRecords::reserve`), bound the same way. Every side is read by the arena itself, in its chunks, and a built record's written there (`Arena.writeSide`). An addon without the record codec has none of these, and is refused.

### `packages/common/src/engine.ts::saverOf`

The save function a render an engine returned carries, which `save` and a cached-text write both go through. It throws for a render no engine returned.

### `packages/common/src/engine.ts::NativeEngineLike::parseRecords`

Bound as `ArenaRecords.parse`, which `Arena.parse` calls; the native hydration profile times it directly. It answers JSON because the error regions travel with the two addresses.

### `packages/common/src/engine.ts::NativeEngineLike::readWords`

Bound as `ArenaRecords.read`, and typed as the `ParsedChunk` it answers. Its views, a chunk's words (for a TextRef chunk, its TextRefs' words) and its meta, are over native memory, so the arena holds one set per chunk and never copies a read's words or counts. A chunk of a read's sources lends its meta alone: JavaScript never holds a source's bytes, and reads an entry's text through `readEntryText`. Why one view stays good for the chunk's life, later writes included, is stated on the addon's `read_words`. The addon holds the meta's buffer weakly, as it holds a builder's chunk's, so freeing the chunk detaches it.

### `packages/common/src/engine.ts::NativeEngineLike::arenaRenderAt`

Renders a read node with no tree and no built parent. Only the native hydration profile calls it; the engine renders read records through `arenaRender`, which also renders them inside a built parent.

### `packages/common/src/engine.ts::NativeEngineLike::arenaSnapshotLayouts`

Bound as `ArenaRecords.snapshotLayouts`, so a snapshot of a read node finds its stored layouts with no tree.

### `packages/common/src/engine.ts::NativeEngineLike::arenaSlotLayouts`

Bound as `ArenaRecords.slotLayouts`: a read node's stored slot layouts, with no tree.

### `packages/common/src/engine.ts::NativeEngineLike::arenaSlotSeparator`

Bound as `ArenaRecords.slotSeparator`, null mapped to `undefined`: the separator a read list's source spelled.

### `packages/common/src/engine.ts::NativeEngineLike::arenaBump`

Adds `more` counts to the native overflow of the built entry at `address`, whose count byte has saturated. Native refuses an address no entry starts at and a count that has not saturated. JavaScript does not call it once per hold: `holdSaturated` gathers the holds of each address and one call tells native their sum.

### `packages/common/src/engine.ts::NativeEngineLike::arenaTextRefs`

The `TextRef` chunk of the engine's built arena that builders append their leaves' whole `TextRef`s to, with at least `least` words past those written: the open one while it has the room, else a new one, which seals the one it replaces. Its meta holds its count, then the words written, where the next `TextRef` goes. The arena opens it through `ArenaRecords.textRefs`, as it opens string chunks through `arenaBytes`. Present when the addon carries the record codec.

### `packages/common/src/engine.ts::NativeEngineLike::holdSaturated`

Notes one more hold of the built entry at `address`, whose count byte has saturated, without crossing to native. The holds wait in JavaScript, summed by address, and every engine function tells native all of them through `arenaBump` before it runs, so native never reads a count that is short. Disposing the engine drops holds not yet told. Present only when the addon carries `arenaBump`.

### `packages/common/src/engine.ts::NativeEngineLike::arenaRelease`

Queues one release of the built entry at `address` in form `held`, without crossing to native. `held` carries the format's `dropped` tag when the arena already dropped the entry's count to zero in its count view: native then releases what the entry holds without dropping its count again. Any other entry gives back one count natively. The queued releases cross in one addon call, a `Float64Array` of address and form pairs, after the holds `holdSaturated` gathered. They cross before the next engine function runs, at the end of the microtask, or when `crossReleases` asks, whichever comes first. The queue has room for 2,048 releases and grows for a turn that queues more; the crossing at the end of the microtask gives the extra room back. No other crossing does, since an `$update` reserves room before its commit (`ArenaRecords::reserve`). The addon call answers the chunks native freed since JavaScript was last told, a read's or a builder's, and the crossing hands them to the function `onFreed` named, so the arena forgets each one whatever freed it; a refused batch answers none and leaves them to the next crossing or the next built chunk. A refusal the native release meets is thrown by the engine function that crossed it; one met at the end of the microtask is kept and thrown by the next engine function. Disposing the engine crosses the releases still waiting before it disposes, and throws a refusal that crossing met or that one at the end of the microtask kept; holds told by `holdSaturated` with no release behind them go with the engine. Present only when the addon carries `arenaRelease`.

### `packages/common/src/engine.ts::NativeEngineLike::crossReleases`

Crosses the releases waiting in JavaScript to native now, after the holds that wait, as the next engine function would, and throws a refusal one of them met, or one kept from a crossing at the end of the microtask. Holds alone stay where they are: they can't leave a record unheld, and the next engine function tells native of them before it runs. The built arena calls it through `ArenaRecords.cross` before it raises or checks a count while a release it handed over may still wait, so a record that release leaves unheld is refused at once, as it was when every release crossed by itself.

### `packages/common/src/engine.ts::NativeEngineLike::onFreed`

Names the function each crossing of releases hands the chunks it freed to. The built arena names its sweep through `ArenaRecords.onFreed` when it is made, one per engine. A crossing that frees nothing calls nothing, and a release that waits calls nothing until it crosses, so a read pays nothing for it. Present only when the addon carries `arenaRelease`.

### `packages/common/src/engine.ts::NativeEngineLike::drainLater`

Asks for one cleanup turn of the event loop, after the call that asked has left the engine: the turn enters the engine once (`NativeModuleLike.arenaDrain`) and gives up freed chunk memory no chunk took, under one budget a turn. A turn names the freed chunks the arena was not told of, which it sweeps, and carries back how many it was told of, which lets native code reuse their memory. A turn that leaves work asks for the next. A turn the engine refuses, such as one in which a buffer would not detach, asks for the next too, eight times in a row at most, so what failed is tried again with no further call; past that it waits for the next freed chunk, the next call that settles the engine, or disposal. One turn waits at a time, it does not keep the process alive, and it holds the engine's handle weakly, so a collected or disposed engine has none. Absent when the addon has no `arenaDrain` and where the runtime has no `setImmediate`.

### `packages/common/src/engine.ts::NativeEngineLike::readEntryText`

Bound as `ArenaRecords.entryText`. The addon copies the requested UTF-8 byte span into a JavaScript string. An optional limit extends the result up to the last UTF-8 boundary within the limit. Without bounds it returns the complete entry. An invalid address, missing bound, reversed range, out-of-range byte or split character is refused.

### `packages/common/src/engine.ts::NativeEngineLike::readSource`

Opens the regular file at a path, or copies the bytes it is given, validates UTF-8 and returns an opaque handle. The copy is what makes bytes in shared memory safe to parse, and costs far less than the parse. Both native parsers accept the handle in place of a string. The first parse consumes it unless an interceptor can still ask for the original source.

### `packages/common/src/engine.ts::NativeEngineLike::sourceText`

Makes a JavaScript string from the snapshot retained for an interceptor. The first call to `call.source()` asks for the string. Later calls and arena slices reuse it.

### `packages/common/src/engine.ts::parseResult`

Decodes a native parse result for either storage mode. If the caller requested `errors: 'throw'`, a result with errors releases its tree or record before `ParseErrors` reaches the caller.

### `packages/common/src/engine.ts::NativeEngineLike::crossKeepingFailure`

Crosses the releases and holds waiting in JavaScript to native now, keeping a refusal one of them met for the next engine function to throw instead of throwing it: the crossing the end of the microtask runs, for a caller that must not throw (`Arena::holdsView`). Present when the addon carries the record codec.

### `packages/common/src/engine.ts::NativeEngineLike::arenaDescendants`

An arena's descendant walk. Its batch also answers the route from the walk's start to each node (`BatchRoutes`). The walk reads the records of the read it is given and refuses one no longer live, or a start that read did not leave. A walk that resumes lists the holders on its resume path again, so its routes come from the cells it reads there, not from the path.

### `packages/common/src/engine.ts::NativeEngineLike::arenaPlanHolds`

Whether each node addressed satisfies a `where` plan, all of them nodes of the one read given. A plan answers booleans, so nothing it finds inside a node carries a route.

### `packages/common/src/engine.ts::NativeEngineLike::nodeLayout`

Bound as `TreeHandle.nodeLayout` of a tree in object storage, which gives each entry it answers the tree it is read through (`readOwnEntries`, `readOwnUnits`). Native only puts together what `triviaSide`, `unitSides` and `slotLayouts` answer, through one set of lookups, so the four can't differ.

### `packages/common/src/engine.ts::NativeEngineLike::arenaStanding`

Bound as `ArenaRecords.standing`. The answer is a flat list of numbers, since a list of objects would cost the arena a wrapper for each of them.

### `packages/common/src/engine.ts::NativeEngineLike::arenaCopy`

Bound as `ArenaRecords.copy`. Where to write, what to copy and the copies all travel in one typed array, so the arena can keep that array and pass it again. The addon borrows it for the call: an array it took by value would cost a reference to it, several times the rest of a small call.

### `packages/common/src/built-arena.ts::Arena::node`

The view of the record at `at` that a child cell names, minted on each call: under a route that names a read through its parsed position, under any other with its chunk's words view, as every built view is minted, so the views a slot read returns are the one record-view shape `Arena::liveAt` tests. It carries the route it was reached by (the holder's link, the cell word and the item its caller passes), none for a caller with no holder. It is not the handle the record's builder returned; the two are `$equals`, though their routes differ.

### `packages/common/src/built-arena.ts::Arena::entryNode`

The node of a side's entry that has a record, reached by the step and index of its side. Most entries are viewed as `node` views them. An extra whose kind has no slots, typescript's HTML comment or python's line continuation, has a record that native wrote and no builder writes. In a tree with no read it is shown as a builder's is, by its text, so that code that reads comments meets one form there.

### `packages/common/src/built-arena.ts::Arena::hold`

Takes one more count of the entry at `at` for a holder that only names it, a built entry or a parsed one alike: a side record naming the node an edit was rebuilt from, a cell a copy keeps. A count the handle naming the entry holds (`OWNED`) stays with that handle, so the caller's tree or built node keeps answering after the holder is released. A node a caller gives for a cell goes through `place` instead. Parsed records are counted in their chunk's meta (`ParsedChunk`), as a builder's are in theirs, so a parsed record a built one still names outlives its root's release. No view holds a count: a view is a borrow, and a parsed node named only by views stops answering when its root is released.

### `packages/common/src/built-arena.ts::storeFlag`

Sets presence bits in a fresh record's flag word, so a builder's literal offset and mask are its only facts and the generated code needs no indexed read-modify-write.

### `packages/common/src/built-arena.ts::ArenaRecords`

What an arena is made with, from the engine that owns it: the cell format its records are written in, the chunks it writes in, the counts, copies and releases that native makes, the changed records the last copy met, each with its copy (`copiedChanged`), since a copy needs ranges of its own, and the room a commit reserves for its releases, the reads of a parse's chunks and texts, and a parsed record's layout as its tree handle answers it (`snapshotLayouts`, `slotLayouts`, `slotSeparator`). A record's sides are not among them: the arena keeps them in its chunks. The writable view of a builder's string chunk is no member of it: the engine grants it beside them (`grantBuilderBytes`), and only the arena made with them reads the grant.

### `packages/common/src/built-arena.ts::Arena::attempt`

Runs a build callback as a commit scope of its own, which closes when the callback ends: what it made and doesn't return is released. A callback started while a builder runs is refused.

What it returns is a root that belongs to nobody but the caller, `render` or `create`. A whole root the callback made is that root: the scope lets go of it, and a new handle holds it. The handle the callback had is refused from then on (`RETURNED_ROOT`), since the caller releases the root when it is done with it. Anything else is copied: a node of a tree the callback made or parsed, whose tree goes with the scope, and any node that was there before, which stays its owner's.

### `packages/common/src/commit-scope.ts::OpenScope`

A commit scope while it is open: its number, which its refusals name, and whether it has closed. Each storage keeps what was made in the scope beside it (`Arena::commit`, `ObjectStorage::commit`).

### `packages/common/src/commit-scope.ts::closes`

Whether closing `scope` now is to release what was made in it. Both storages ask it, so they refuse in the same words.

A scope closes after every scope opened inside it, and never while a builder runs: what the builder is making stands in the scope. Once the engine is disposed every scope counts as closed, and nothing is left to release.

### `packages/common/src/commit-scope.ts::runWithin`

Runs a build callback inside `scope` and closes the scope when it ends, by a return or by a throw. A scope the callback opened and left open is closed first, the innermost one before the others, so a forgotten `using` in the callback can't keep the caller from closing a scope of its own.

### `packages/common/src/built-arena.ts::Arena::errorsOf`

A read's `$errors` from the arena, since no tree is kept in arena storage to hold them. `parse` keeps the regions of a source that has any by the address of the read's own side record, and they go with it. The caller supplies the read its node's route names, so a view whose file was released never answers the errors of a later one at the same address, and a node of a tree a builder or an edit made answers none. A root an edit changed keeps the list it was given. Every node of one read answers the same frozen list. `parseErrorsOf` is its caller.

### `packages/common/src/built-arena.ts::Arena::isRoot`

Whether a record is the root `parse` recorded for its source, or a copy of one given out as a document of its own. `rootEdges` asks it of a render root in arena storage, as it asks a tree for index 0: only a source's own root renders with the document's edges.

### `packages/common/src/built-arena.ts::Arena::named`

Turns a node's name back into the node: with no site, a record's view (`node`); with a site, the node a cell of the record names, made as read data (`parsedLeaf`). A name that carries the leaf's `TextRef` (`NamedLeaf`, as a query names a leaf) gives its kind and its text through `textRefFields` and its span through `leafSpan`, so the leaf never looks up its holder's source; a name with a span and a kind gives those, and the leaf finds its source through its route's read (`sourceOf`). The node carries the link its caller passes, a query's receiver's, or else the one a coordinate itself carries; with neither, no route reaches it. Names come back this way from a coordinate (`readNode`) and from a query (`entryOfLeaf`).

### `packages/common/src/built-arena.ts::Arena::parse`

Arena storage's parse. The native side writes the source's records into the built arena and keeps no tree (`ArenaRecords.parse`); the arena records the root for `isRoot`, stamps the root's view with the start link that holds its read's identity (`RouteRoot`), and keeps the error regions by that identity for `errorsOf`, and the source's `SourceText` by its source entry. The view it answers names the root by its record address, and no call after it reads a tree.

### `packages/common/src/built-arena.ts::Arena::readText`

A read node's text, from the entry of its read's source (`sourceOf`), the read its caller supplies from the node's route, through the source's `SourceText` (`sourceText`) and `spanText`, with the record's chunk checked live (`liveWords`) and no native call. A text cell and an `ERROR` placed on a side read their text through it each time they are asked; a node with no record of its own (`parsedLeaf`) keeps its first answer, and asks here only when nobody gave it its `TextRef`. The text is the source's one string, sliced through its `ByteIndexTable` when it is not ASCII. Its span lies on character boundaries, as every span a parse's records give does: a span that splits a character is not refused and reads a wrong slice. A span past the source's end or reversed is refused, and so is a read whose record's chunk or source's chunk is freed.

### `packages/common/src/built-arena.ts::Arena::standingText`

The text of the record at `at` as its read left it (`standsAsRead`); `undefined` for one an edit or a builder wrote, whose text is only known once it is printed.

### `packages/common/src/built-arena.ts::Arena::standsAsRead`

Whether a record stands as its read left it, itself or in a copy native made: its side record names the bytes it was read from and no table of ranges replaced in them, and those bytes are not a text the record keeps in place of its slots. It is Rust's `stands_as_read`, read from the mask of the side record alone. No edit writes over such a record: it is changed in a copy, a side is never written on it, and where its comments and values stand is asked of native (`ArenaRecords::standing`), while a changed record keeps ranges of its own. A record that keeps its text, a directive's or an opaque token's, is not told apart by its mask, so what decides whether an `$update` may write over a record in place asks its route too: under a route that names a read, no record is.

### `packages/common/src/built-arena.ts::ArenaRecords::parse`

The native parse that leaves a source's records in the built arena and keeps no tree (`NativeEngineLike.parseRecords`), its JSON answer decoded as `ParsedRecords`. `Arena.parse` is its caller.

### `packages/common/src/built-arena.ts::ArenaRecords::read`

A chunk a read wrote, its words and its count table, or a sources chunk's meta alone (`ParsedChunk`), as views over native memory (`NativeEngineLike.readWords`). `undefined` for a chunk no read wrote, which tells the arena the chunk is its builders', and for a read's chunk since freed, whose views the arena keeps, detached, so its records answer as released.

### `packages/common/src/built-arena.ts::ArenaRecords::textRefs`

Opens a `TextRef` chunk for the arena's builders to write whole `TextRef`s into (`NativeEngineLike.arenaTextRefs`), with at least `least` words of room. The arena writes a built leaf's `TextRef` there (`Arena.textRef`), and reads every `TextRef` chunk, a read's, native's or its own, through `Arena.textRefs`.

### `packages/common/src/built-arena.ts::ParsedRecords`

What a records parse answers: the address of the root's record, null when the root's reader writes none (which `Arena.parse` refuses), the address of the source's entry, which the arena keeps the source's text by (`SourceText`), the bytes its text takes (`length`), which every span of it is checked against, the address of the read's own side record, which it keeps the root and the error regions by, the allocation identity of the chunk that holds that side record, which with its address names the read to the calls that take one, and the source's error regions.

### `packages/common/src/built-arena.ts::ParsedChunk`

A chunk of a parsed source's records or TextRefs, as the addon answers it (`NativeEngineLike.readWords`): `data`, the words of a chunk of its records, or a TextRef chunk's `refs` (`TextRefChunk`), and `meta`, its count table, or for a `TextRef` chunk its live count and start bitmap, and for a chunk of its sources its live entries and one count slot for each 8 bytes, both views over native memory with no copy, as `arenaWords` answers a builder's chunk; and `allocation`, the chunk's allocation identity, which the arena keeps by chunk number for the links it makes (`Arena::linkOf`). A chunk of its sources answers its `meta` alone: JavaScript never holds a source's bytes, and reads an entry's text through `ArenaRecords.entryText`; the meta's view tells it whether the chunk is still held. The arena counts parsed records through `meta` as it counts a builder's: a cell that names a parsed record and a side record that does each take one more count of it (`Arena.hold`), and drop it when released. Freeing the chunk, once its last live entry is released, detaches both views, so a view over one of its records answers as released.

### `packages/common/src/built-arena.ts::Arena::place`

The address the cell at `word` and `item` of the drafted `record` gets for `node`, a record's handle.

- A root a builder or an edit made moves there at its first placement. The cell names its own record, the count its handle holds (`OWNED`) becomes the cell's, and the handle, with every view read from it before, becomes a view of that place (`RouteRoot`).
- A copy that stands for a live record an `$update` writes over (`BuiltDraft.live`) puts that live address in the cell, and its view is linked under the holder.
- A built node of the tree an `$update` is changing goes where it stood at no cost when the cell is the one it stands at. Put anywhere else, it is copied, and the place is noted: when the update ends, the first of its places in the order below takes the node itself, unless the node stays where it stood or another place took it, and the copy there is dropped (`placeKept` handles the items a draft only read). A node under which the draft put something in another place is not taken as it stands, since it would lose what went there: each of its places keeps a copy, its own place too, and the node goes with the old tree.
- Anything else is copied with everything below it (`placeCopy`): a parsed node, a node that stands somewhere already, a root a commit scope keeps or one made outside the open scope, and the node a `$with` starts from.

A root that would move is refused while the callback of its `$update` still runs, since the update would put another record in its place. One that is copied anyway is not: the node a `$with` starts from, and the root an `$update` puts under itself.

One call can place a root several times. The first place is the root's: the first in the order of the slots of the node the call returns, a node's comments after what its slots hold, and not the first written. While the call runs, the root's record goes where the root is first used as it was given, and each other use gets a copy of the root as it was given. When the call ends, the record and the copy at the first place are exchanged. So the handle, and every view read from the root before, stand at the first place. The items the finished node shows are read again then, since it took them before the exchange.

The records stay where they are when a draft changed the root at its first place, since the record there is another one (`rewriting`). Then only the handle goes to the first place, and what was read from the root before is out of date.

A build that throws has moved nothing: each root it took stands alone again. When the call ends without an error the moves are final, and the draft whose callback is running learns of them (`noteChange`).

### `packages/common/src/built-arena.ts::Arena::noteLeaf`

Notes the cell a leaf literal of this engine is written to as the leaf's first place, under the start of the drafted record (`#startIn`). The storage keeps the leaves noted since a build began, so a build that fails takes their notes back and one that is published lets them go.

### `packages/common/src/built-arena.ts::Arena::placeCopy`

The address of a copy of the record at `at`, parsed or built, made with everything below it, for a cell or a root that is to own it: the next of those `copyingAhead` made, if it is that record's and nothing was released since, else one made now.

### `packages/common/src/built-arena.ts::Arena::copyingAhead`

Runs `place`, which puts `items` in a record one after another, with the copies it needs made already, in one native call. Each crossing to native code costs about as much as copying a small record, and an edit that adds one item to a parsed list copies all the others.

The copies are of the records `place` is sure to copy: none that moves (a root at its first placement), none of the tree an `$update` changes, and no leaf. It is done for a list of 16 items or more whose first or last item is such a record, so a list of new nodes pays for two questions, and not at all for a list with a value that is no node of this arena and no primitive, since reading such a value can run a caller's code, which could edit or release what was copied. What `place` did not take, because it threw, is given back.

### `packages/common/src/built-arena.ts::recordWordsOf`

The reader of an arena's words, its `RecordWords`: the words of the chunk an address lies in, checked against what the chunk holds, and the words of a `TextRef` chunk. The arena has no member that answers a view of native memory, so nothing a node reaches can hand one out; the modules that decode records (`record-view.ts`, `record-cell.ts`, `side-next.ts`) and the tests take the reader through this function, which only code that imports the module can call. The arena's own reads go through the same reader.

### `packages/common/src/built-arena.ts::standingWordsOf`

The words of the chunk the record at `at` lies in, a read's or a builder's, with no check: for a record view whose slot cache holds the arena's current release count, which a check already passed since the last release (`liveWords`). Any other caller takes `recordWordsOf`.

### `packages/common/src/built-arena.ts::writtenChunksOf`

Every words chunk the arena's builders wrote, each cut to what is written of it. For tests that compare an arena's words before and after a write.

### `packages/common/src/built-arena.ts::Arena::builderChunks`

The words chunks the arena's builders hold, each by its number and its allocation identity, as the pairs the native memory diagnostic counts live entries over (`arenaMemory`). The native arena keeps no mark of which chunks a read wrote, so the count of what builders hold is taken over the chunks JavaScript says are theirs.

### `packages/common/src/built-arena.ts::Arena::allocationOf`

The allocation identity of the chunk the record at `at` lies in, refusing an address in no live chunk. A view keeps it from when it was made (`$allocation`), and a link keeps its record's: a chunk number handed out again takes a new identity, so the two differ once the chunk a view was made in is freed. It is a number, never a view of the chunk.

### `packages/common/src/built-arena.ts::Arena::allocationAt`

The number of the allocation that the chunk of the record at `at` has now, 0 once it is freed. An address together with this number names one record for good; the address alone doesn't, since a freed chunk's number is given out again.

### `packages/common/src/built-arena.ts::ArenaRecords::release`

Hands the engine one release of the entry at `at` in form `held` (`NativeEngineLike.arenaRelease`), which waits to cross with the others. The arena hands over only what its count view cannot settle: a count it dropped to zero itself, tagged `dropped`, whose holdings native releases; a count at zero or saturated, which native drops; and a string or `TextRef` chunk's last count. A count above one drops in the view and crosses nothing. Because the arena drops a record's last count in its view at once, a released handle is refused at once, before its release crosses.

### `packages/common/src/built-arena.ts::ArenaRecords::cross`

Crosses the releases the engine holds waiting (`NativeEngineLike.crossReleases`). The arena calls it before it holds, takes or checks a count, and before it reuses a leaf's `TextRef` (`textRef`, `placeTextRef`), while a release it handed over may still wait, and only then. So a record that release leaves unheld, a child of a released root among them, is refused at once, and a `TextRef` is not reused from a chunk that release frees, nor a pool entry from a string chunk it empties: the chunk is freed when the release crosses, so a leaf built after it writes them anew.

### `packages/common/src/built-arena.ts::Arena::textOf`

The text a TextRef names, its pool entry's whole text or its slice of it, read from the arena's views: the one path TypeScript resolves a leaf's, a captured text's and a composite's text by, as Rust's `ArenaRead::resolve_text` does. An entry's whole text is kept once it is read. A builder's entry of up to 32 ASCII bytes is decoded here, from the builder's own view of its chunk, since a call into native code costs more than that decoding; any other text crosses once (`ArenaRecords.entryText`). It trusts its address to start a TextRef: only the engine's writer hands one out, and Rust's resolver refuses an address inside a TextRef under `read-debug-checks`. The entry's text comes through its `SourceText`, one per pool entry, and a slice through `spanText`, which refuses a slice past the entry's end; like `readText`, it does not refuse a slice that splits a character, which Rust's resolver does. Its views of a TextRef chunk are kept apart from a read's record chunks (`TextRefChunk`), and a freed chunk's view refuses as released. The two resolvers read one shared fixture, `text-resolution.json`, which a Rust test writes and resolves.

### `packages/common/src/built-arena.ts::Arena::textOfFields`

The text a decoded `TextRef` names (`textOf`): for a caller that has its fields already, as a parsed leaf does (`parsedLeaf`). The address given beside them is only for a refusal's message.

### `packages/common/src/built-arena.ts::Arena::textRefFields`

What a `TextRef` holds (`TextRefFields`): its kind, its pool entry, and its slice of that entry or none, for a `TextRef` that names the whole of it. A freed `TextRef` chunk is refused as released, and an address in any other chunk is refused. A record view's leaf cell and a query's leaf name (`Arena.named`) hand the fields to their leaf (`parsedLeaf`), so its first text looks up nothing of its holder (`textOfFields`); a query takes the leaf's kind from here too (`entryOfLeaf`).

### `packages/common/src/built-arena.ts::Arena::leafSpan`

The bytes a leaf took in the source of the read that left it, which its caller supplies, as Rust's `leaf_span` answers them. A leaf's `TextRef` is a slice of the source, and the slice says it. A leaf inside a comment is a slice of the comment's own text, so that the comment keeps none of its source: its `TextRef` names another entry than the source's, and its read's positions say where it stood (`decodePosition`), by the address of its `TextRef`. A leaf the positions don't name is refused.

### `packages/common/src/built-arena.ts::Arena::entry`

The live pool entry of a text in a string chunk builders append to, interned by its text alone, so built leaves of every kind with one text name one entry: the text's length in bytes as one word, then its UTF-8 bytes, padded to a word and to two words at least, so at most one entry starts in each 8 bytes of a chunk, at the first or the second word of the count slot its byte over 8 names. It is written at the open string chunk's written mark, in place when the text fits the room left: a text of at most 32 units, each ASCII, unit by unit (`LONGEST_TEXT_ENCODED_BY_UNIT`), since `TextEncoder.encodeInto` costs about a thousand instructions a call before its first byte and the loop about thirty a unit; any other through `encodeInto`, which writes over what the loop wrote when the loop stops at a unit past ASCII. The entry is placed live and held by none: its slot says which of its two words the entry starts at and counts its holds plus one, and the chunk's live entries go up by one. Each `TextRef` naming it then holds it once (`holdText`). A text whose pool entry retired, its slot cleared by its last hold's drop, or whose chunk was freed, is written anew; the pool's key for it is checked against the slot before it is answered and swept with its chunk. Writing it anew overwrites the key's address and never deletes the key first: a `Map` keeps a deleted key in its hash chain until it next grows, so a short text made and released over and over, such as one comment on each of many functions, would walk a longer chain each time.

### `packages/common/src/built-arena.ts::Arena::textRef`

A new whole `TextRef` of a kind naming the pool entry of a text (`entry`), for the one cell that is to name it: one per placement, never shared, so the cell that names it owns it and frees it when it names it no more (`dropCell`). It answers the `TextRef`'s address. The arena writes it as two words into a `TextRef` chunk it opened (`ArenaRecords.textRefs`): the head, its kind above the reserved length `whole`, then the entry's address; it holds the entry once, then sets the `TextRef`'s start bit and the chunk's live count. It takes the `TextRef`'s room before it finds or places the entry, so a refused `TextRef` chunk leaves no entry placed and held by none, and the entry is found after any release that opening the chunk crossed. A kind past what the head's kind bits hold is refused before either.

### `packages/common/src/built-arena.ts::Arena::dropCell`

Gives up what a cell held: a record's or run's count (the native release frees one left unheld), or the `TextRef` it owns, freed: forgotten by address first, its start bit cleared and its chunk's live count lowered, then its entry's hold given back, in place below a full slot, where the last hold retires the entry, and through the release batch at a full slot, where native code takes it from the overflow map first. Native code finishes each in the order given (`held.text` with `held.dropped`): it frees a sealed chunk left with none live and forgets the pool key of an entry its own pool held.

### `packages/common/src/built-arena.ts::Arena::holdText`

Takes one more hold of the live pool entry at an address, a builder's or a parsed source's, for a `TextRef` that names it; refused for an address no live entry starts at. The holds are counted in the entry's `u16` slot in the string chunk's meta, which native code shares: one bit for an entry that starts at the slot's second word and the holds plus one in the other 15, full at 32,766 holds; at a full slot each further hold goes to native code's overflow map (`bump`, crossed with the counts past a record's count byte), so no count sticks at its limit.

### `packages/common/src/built-arena.ts::Arena::holdCell`

Takes what a second holder of a cell holds, and answers the cell that holder keeps: a record or run held once more, by the same cell; for a leaf's or captured text's `TextRef`, a copy of its own holding the entry once more, the cell naming the copy with the same edges. A unit and an absent slot hold nothing.

### `packages/common/src/built-arena.ts::Arena::withLeafTextRef`

Calls a function with a `TextRef` of a kind over a built leaf's text, for the length of the call: the one the leaf's holder names while that one is live and of that kind, else a new one (`placeTextRef`), freed once the function returns or throws. An engine's render of a built leaf alone takes its `TextRef` through it, so a render leaves no `TextRef` and no hold behind. It crosses the releases waiting first (`ArenaRecords.cross`), so a `TextRef` whose holder's release is waiting is not lent.

### `packages/common/src/built-arena.ts::Arena::namesOwnNode`

Whether the cell at a word and item of a read's record names the record's own node: the site its side record keeps for it (`decodeSideAtSite`). A leaf that is its holder's own node is named by its holder alone rather than by its site (`cellData`).

### `packages/common/src/built-arena.ts::TextRefChunk`

A TextRef chunk as the addon answers it (`NativeEngineLike.readWords`): `refs`, its words, and `meta`, its count and the words written, both views over native memory with no copy. Every read and build writes into the engine's TextRef chunks, so no chunk is one read's; `Arena.textOf` reads its TextRefs, and freeing the chunk detaches both views.

### `packages/common/src/built-arena.ts::Arena::sourceOf`

The address of the source entry of a read, which the read's own side record names (`decodeSideSource`). The entry names the text and not the read: two reads of one text share it.

### `packages/common/src/built-arena.ts::Arena::recordSpan`

The bytes a record took in the source of the read that left it, as Rust's `record_span` answers them: the span its side record holds (`decodeSideSpan`), or its position (`decodePosition`) where that span is of another entry than the source's. A comment has a text of its own, which its record and everything inside it are slices of, so a comment that an edit keeps or that is placed elsewhere holds nothing of its input. An opaque token has one as well. A record of a kind with no cells, an `ERROR` and a record of one token still have a span there, since that is where their text is. The caller supplies the read, its route's.

### `packages/common/src/handle.ts::readOfLink`

The read a route's records were left by (`Link.read`), `undefined` where the holder is a builder's (`BUILT_OWNER`) or there is no route. It decides whether a node has a parsed tree: only then has it a place in a source, a query, a snapshot of that tree and errors. No record names its read, and none is looked up from an address.

### `packages/common/src/built-arena.ts::Arena::readSide`

One side of the node a key names, as wire entries, read from the arena's views with no native call: what `TreeHandle.triviaSide` answers for the key, whichever of a read or a builder wrote the record. What a record holds is the row its side record of rows holds for the side, else, for a side of its own, the gap kinds its header keeps. A record that stands as its read left it (`standsAsRead`) answers an empty list when it holds neither, any other `undefined`. An entry with a record is named by its kind and that record, `{ $type, $record }`, and `entryNode` makes its node. A site has no inner side.

### `packages/common/src/built-arena.ts::Arena::readUnitSides`

The sides of the units a record holds, by slot and item, as wire entries, read from the arena's views: what `TreeHandle.unitSides` answers for the key, whichever of a read or a builder wrote the record. Its sites are the record's site rows. A site is kept where the record's cell at it is a unit's, decoded as the record's origin writes its cells, in key order. The entries keep their written form. A key that names a site, rather than a record, holds no units.

### `packages/common/src/built-arena.ts::byteWord`

The little-endian `u32` at a byte offset of a string chunk's view: a source entry's length, which native writes as a word into a bytes chunk.

### `packages/common/src/built-arena.ts::Arena::writeSide`

Replaces one side of a built record with entries, written into the arena's chunks: an edit gives a node a record of its own before it writes a side, so a record a read left is refused, and its side stays what the parse placed. An inner side of a unit or a leaf takes no entries. Whether a node's inner side may take entries is asked before the write reaches the arena (`writeTrivia`).

An entry is kept as a cell, the same way a cell slot keeps a value: a layout member as its unit, a kind with text as a leaf entry, with a `TextRef` of its own that holds its entry once more, and a comment's record as one that is the side's own. A comment the row being replaced holds stays that record and moves to the new row with its count. So putting a comment before those there leaves them what they were, their place in the source included. A comment a builder made, placed for the first time, moves to the side as a node moves to a cell (`Arena::place`), and its handle becomes a view of the entry there. Any other, a read's or one already placed, is copied as every record is (`ArenaRecords::copy`), with all under it. So a comment put in several places is a record of its own at each, and none of them keeps the source it came from, since a comment has a text of its own. A C# directive is several tokens, and what stands between them, blanks and a comment of its own, is in none of its slots (`triviaWithoutFullForm`). Its side record keeps its whole text, an entry of the pool, and its copy's holds that once more, so the copy prints as the directive does until one of its slots changes. Any other entry, or a node named by a site, is refused before anything is written.

A leading or trailing side of gap members alone, no more than the header keeps codes for, goes into the header's layout codes and has no row. Any other side, an inner or an empty one among them, is a row that holds the whole side, and the header keeps no codes for it. The row is written over the old one when the new one is no longer; otherwise it is placed anew and the old one released, the entries that moved out of it first. The record's side record of rows is written in place when its fields stay the same. Otherwise it is written anew over the side record it names, and the old one is given back with nothing in it that the new one names. A copy that stands for a live record (`BuiltDraft.live`) writes over and gives back only what is its own: whatever it borrows of the live record's side, the side record, its rows and their entries, stays as it is until the commit.

Writing a root's inner side drops its flanks: nothing here tells the comments given from those that stood, so the two ends print as the grammar's own. A draft, which can tell, settles them afterwards (`flanksBeside`).

Native applies the same rules to the records it writes itself and to the sides a parse places. The shared fixture `rust/crates/semmetree-core/src/arena/side-writes.json` pins both implementations to the same words.

### `packages/common/src/built-arena.ts::Arena::writeLeafSide`

Replaces a side of the placed leaf at one site: the cell at `word` and `item` of the holder at `holder`. The site gets its own row in its holder's side record of rows, keyed by the site, and the entries are kept as `writeSide` keeps them. A site keeps no header codes. A leaf has no inside, so an inner side with entries is refused and an empty one is ignored. A holder of address 0 is refused, with the wording the native writer used. A holder a read left is refused, as `writeSide` refuses its record.

### `packages/common/src/built-arena.ts::Arena::writePlacedSides`

Writes the rows of one unit, the place a build first put a leaf, named by the record's cell word and item. The place is first refused as `leafRoute` refuses it, since a build can release the holder before its comments are written. The record's other unit rows stay, unlike `writeUnitSides`, so two commented leaves of one record each keep theirs.

### `packages/common/src/built-arena.ts::Arena::writeUnitSides`

Gives the units a built record holds the sides that `units` lists, each found by its slot's storage key (the kind's place row gives the stamped word) and its item. A slot the kind has no cell for is refused.

The write replaces every unit side the record had. A unit site it doesn't list loses its row, and the record's own sides and its leaf sites stay. A unit has no inside, so a unit given an inner side with entries is refused before any side is written. Each new row is written over the old row at the same site unless the record borrows it, and the side record of rows is written over as `writeSide` writes it.

A record a read left is refused, as `writeSide` refuses it.

### `packages/common/src/built-arena.ts::Arena::withKeptSides`

The sides of a lone built leaf rendered as a root, which has no holder and so no site to keep them at, kept for the one render that reads them. Each entry is kept as `writeSide` keeps it (`#keptEntries`): a layout member as its unit and a text entry as a leaf entry with a `TextRef` of its own holding its entry. Unlike a side write, a record is held once more as it is, neither copied nor given its handle's count, because the sides last only for the render. Every count the cells hold is given back once the callback returns, even when it throws. The engine passes the cells to `renderBuiltLeaf`, so native reads the entries in chunks JavaScript opened and never writes one itself.

### `packages/common/src/built-arena.ts::refuseOtherEngine`

The one check that a node belongs to the engine at hand: `value` is refused when the arena that holds it — the arena a builder wrote it into (`arenaRefOf`), else the arena its parsed tree was read into (`treeOf`) — is owned by an engine other than `owner`. The refusal names the holder (`holder`) and the node's kind and says what to do, in one text for every caller: "… holds only nodes its own engine built or parsed, and the node of kind N belongs to another engine: build or parse it with this one". A value no arena holds (an object-storage node, a string, a plain object) passes; what such a value may be is the caller's to decide.

Two callers share it, so a tree never mixes arena engines whichever way it was built: the record writer (`cellOf`), for a child a builder in an engine's scope writes into a built record, and the crossing to native (`toNodeData`), for a child of a node a factory outside any engine built, which no admission saw. A whole node another live engine read or built still renders through `render`, which names its owning engine; only a child is refused.

### `packages/common/src/built-arena.ts::storeCount`

Writes a count into its word of a fresh record, at the builder's literal offset. The value has already passed `countStorage`; the write keeps it unsigned.

### `packages/common/src/built-arena.ts::patchCount`

Writes a count into its word of a built record that an edit is patching. A count is no cell, so nothing is released or carried: the word is overwritten, as `patchFlag` overwrites a bit.

### `packages/common/src/built-arena.ts::SourceText`

The arena keeps one of these per source entry, with its byte length. For a file, `native` holds the read count, at most one small window and a cache shared with the parse hook. The cache starts empty and holds no file handle. A parse of a JavaScript string keeps the caller’s string in `raw`. Its first text read normalizes unpaired surrogates as the UTF-8 conversion did. An ASCII string needs no byte index table. Other strings get a table when first sliced. Freeing the source chunk clears the cache.

### `packages/common/src/built-arena.ts::Arena::liveRead`

The allocation identity of the chunk holding the read's record at `node`, refusing a record whose chunk was freed. A leaf made from an address takes it when it is made and keeps it (`parsedLeaf`): a chunk number that comes back is handed out under a new identity, so a later read learns from the difference that its holder is gone (`refuseReleasedRead`).

### `packages/common/src/built-arena.ts::Arena::sourceText`

The `SourceText` of the source entry `source`, the one a parse recorded or a new one for a source read with no string; refuses, naming `node`, when the chunk holding the entry was freed.

### `packages/common/src/built-arena.ts::Arena::spanText`

Returns the UTF-8 byte span a leaf requested. It first uses an available string, including one requested by a parse hook. Otherwise the first three reads from a file request exact spans. Subsequent reads share a window of at most 4 KiB or a quarter of the file, whichever is smaller. For caller-supplied strings it slices the cached well-formed string, using a byte index table for non-ASCII text. The slice is copied (`detached`), so a kept text holds neither its source nor the window it was cut from. Both `readText` and `parsedLeaf` check that their holder is live before requesting the span.

### `packages/common/src/built-arena.ts::detached`

A slice's own copy. A JavaScript engine keeps a long enough slice as a reference into its parent string, so a kept slice would hold the whole source; a shorter one it copies itself. V8 (Node) references its parent from 13 characters and JavaScriptCore (Bun) from 2, unless both are ASCII, so the threshold is the host's. The copy is cut from a new string that starts with a space. V8 writes that string out when it is cut. JavaScriptCore keeps the concatenation unwritten, and a slice of it still refers to the source, until something reads one of its characters. So the first one is read, and because the answer is where the cut starts, an optimizing compiler can't drop the read. A search for the space does not do: in a longer string JavaScriptCore searches the parts without writing them out.

### `packages/common/src/built-arena.ts::ArenaRecords::onFreed`

Names the arena's sweep as the function the engine hands each chunk a crossing of releases freed (`NativeEngineLike.onFreed`). A new built chunk hands its own freed chunks to the same sweep, so the arena forgets a chunk once, whichever call told it. The sweep drops the chunk's count table, its built views and leaf entries, and its sources' texts (each `SourceText` marked dead), and leaves a read chunk's slot holding an empty view of its kind, as `Chunks.forget` does for a built one: a record of a freed read still reads as a read's and refuses as released, and no view over the freed memory stays.

### `packages/common/src/built-arena.ts::ArenaRecords::drainLater`

Asks the engine for a cleanup turn (`NativeEngineLike.drainLater`). The arena's sweep calls it whenever a crossing freed a chunk, since that chunk's memory may wait for a chunk of its length that never comes.

### `packages/common/src/built-arena.ts::Arena::refuseOtherLanguage`

Refuses a leaf literal another language's engine built, before a cell interns its text: kind ids are per language. A literal built outside any engine, or by another engine of this language whatever its storage, is taken as its text.

### `packages/common/src/built-arena.ts::Arena::liveAt`

The address of the record a record view names, once the allocation identity the view carries passes `refuseReleasedView`, with the view's slot cache as its memo, a root handle having caught up with its owner first (`resolveRoot`): not in a chunk since freed, and, while the arena's engine lives, not released. Every record view carries its chunk's allocation identity (the generated view takes it from its position, `positionAllocation`, and `Arena::node` mints a built record's position with it), and a chunk number handed out again takes a new identity, so this one test refuses a freed chunk, an address a later chunk reuses, and a released record. Every member that resolves a record view to its record through `arenaRefOf` (its trivia and unit sides, its render, a rebuild or an admission naming it) refuses through it.

### `packages/common/src/built-arena.ts::Arena::refuseReleasedView`

The check the resolvers of a view make (`Arena::liveAt`, `refuseReleasedCoordinate`), with the view's memo `passed`: a record view's slot cache or a parsed leaf's coordinate, each keeping the release count it last passed at (`RELEASE_COUNT`). While the arena's release count equals the memo's, nothing a view names was released since, and it returns. Otherwise it asks whether the arena's engine lives, and while it does it refuses a view whose tree an `$update` changed (`refuseExpiredLink`), before any word is read, since the address may name another record by then; then it is `refuseReleasedRead`'s check, and a pass stamps the memo. Once the engine is disposed (which detaches every chunk's view and moves the count), a view of its arena is left to the refusal that names the cause: a render through another engine reaches the native refusal of a released arena by name, and a read of its words refuses in the chunk lookup.

### `packages/common/src/built-arena.ts::Arena::refuseReleasedRead`

The check every arena read through a view makes before it reads: a record view's slot reads (`liveWords`), a leaf's text, side read and side write (`refuseReleasedLeaf`), and, while the arena's engine lives (`refuseReleasedView`), every member that resolves a record view to its record (`Arena::liveAt`) and a coordinate view's tree reads, render and query (`refuseReleasedCoordinate`). `allocation` is the allocation identity of the chunk the record at `at` lay in when the reading view was made (a record view's `$allocation`, a leaf's holder's). The releases this job queued cross to native first (`#crossReleases`, the engine's `settled`, which crosses only when a release or a hold is pending and throws a crossing failure it stored), so a release that frees the chunk in the same job is seen before the test. A chunk whose identity is no longer the view's (the chunk was freed) refuses with the freed message. Otherwise the record's header word is tested for the released bit (`CellFormat.released`), which the native release writes when the record's count reaches zero; a set bit refuses with the released message. On a live record it costs one flag test, one header load, a mask and a branch. A view that passed it keeps the arena's release count it passed at (`RELEASE_COUNT`; a parsed leaf keeps it on its coordinate), and while the count is unchanged its reads skip the check: a leaf's text (`leafText`) and side reads (`refuseReleasedLeaf`), a parsed leaf's text (`parsedLeaf`), a record view's slot reads (`liveWords`), and a record view's and a parsed leaf's resolvers (`refuseReleasedView`). `refuseReleased` asks the record's count instead, for callers that hold an address and no view.

### `packages/common/src/built-arena.ts::Arena::releaseCount`

How many releases the arena has queued (`#release`) that can free what a view names, plus one for its engine's dispose (`engineDisposed`); it only grows. A release counts when it is queued, before it crosses to native, so the next read runs the full check, which crosses it first. The release of a side record of rows that `#writeOver` writes anew while only its record holds it is not counted: its rows and the side record under it move to the new one, and its own words are blanked first, so its release frees only those words, whatever drops cross to native before it. A view that passed the release check keeps the count it passed at (`RELEASE_COUNT`) and skips the check while the count is unchanged.

### `packages/common/src/built-arena.ts::Arena::engineDisposed`

Counts the engine's dispose as a release (`releaseCount`). The engine's `dispose` calls it before it drops the native engine (`assembleEngine`), so every view that skips the release check by its kept count checks again on its next read, and refuses once the dispose has detached its chunk's view.

### `packages/common/src/built-arena.ts::Arena::drop`

Drops one count of the entry at `at`, which `held` names the form of (`#dropCount`). The release it queues moves the release count (`releaseCount`) unless `movesCount` is false. Only `#writeOver` passes false, for a side record it blanked, whose release can free nothing a view names.

### `packages/common/src/built-arena.ts::Arena::placeTextRef`

A new `TextRef` of a kind for a placement of the built leaf whose text is given: a copy of the `TextRef` its holder names while that one is live, its words copied and its head's kind replaced, holding its entry once more; else a new whole `TextRef` over its text (`textRef`). Each placement of a leaf owns the `TextRef` it gets. A placed leaf whose holder was released never reaches it: its caller, a built record's placement (`cellOf`), refuses it first (`refuseReleasedLeaf`), and writes the leaf's sides at its site before the `TextRef`, so a refused side leaves no `TextRef` behind.

### `packages/common/src/built-arena.ts::Arena::textRefAt`

The built text of the live `TextRef` at an address, a builder's or native's: its address, its text and the words of its `TextRef` chunk; an address no live `TextRef` starts at is refused. The text is read here, from the fields of the one decode of the `TextRef` that also gives its kind and entry (`#textOfFields`, which `textOf` shares), so acquiring a placed leaf (`leafAt`) reads its text and its first `$text` finds it carried. It is kept by address until the `TextRef` is freed (`dropCell`), which forgets it before the address could name another.

### `packages/common/src/built-arena.ts::Arena::textOfBuilt`

The text of a built text, which carries it from where it is made: `textRef` from its caller, `textRefAt` read once from its `TextRef`.

### `packages/common/src/built-arena.ts::CellPlace`

The place row of a slot held in a cell, `[word, run, storageKey]`: the cell's word, whether it names a list's run, and the slot's storage key. It shares its length with the side row (`['side', delimiter, separator]`) and the flag row (`[word, bit, storageKey]`), so a reader tells the three apart by their members' types (`isCellPlace`, `isFlagPlace`), never by length.

### `packages/common/src/built-arena.ts::isCellPlace`

Whether a place row is a cell's (`CellPlace`): three long, with a numeric word and a boolean run. The finders that look a slot up by word or storage key take cell rows through it.

### `packages/common/src/built-arena.ts::isFlagPlace`

Whether a place row (`BuiltPlaceRow`) is a flag's: its word, its bit and its slot's storage key. A side row and a cell row have three members too, so a flag row is told apart by its numeric bit, never by its length. A flag's sides are kept at the site its word and bit name, the bit standing where a unit's item does, so the arena's one lookup between a slot's key and its site (`Arena::#slotSite`, and `Arena::#sitePlace` the other way) serves units and flags alike; `setSlot` and a copy's carry (`Arena::#carryPlace`) set the bit through it.

### `packages/common/src/built-arena.ts::Arena::errorText`

The text of the `ERROR` that `error` is the view of: its record's span of the source it was read in, or the slice of that source it keeps once an edit carried it on. A view that is no longer live is refused first.

### `packages/common/src/built-arena.ts::Arena::holdsMissing`

Whether the parser added a word to a record to repair broken code. The record's side record says so by a bit its parse set (`SideRecord::holds_missing`), so it is known without the tree's errors, in a changed tree and in a copy too. A record an edit wrote has none.

### `packages/common/src/built-arena.ts::Arena::opaqueText`

The spelling of an opaque token, a token its kind's slots don't make up, by its record's address; `undefined` for any other record. It reads the record's side record: the mark in its mask and the text it keeps (`HeldSpan`).

### `packages/common/src/built-arena.ts::grantBuilderBytes`

Gives `records` the writable view of a builder's string chunk (`arenaBytes`), kept in a map private to this module and keyed by the records object itself, and answers `records`. Only the `Arena` constructor reads the grant, so the arena made with those records holds the only writable view of a builder's text, and its encoder (`TextEncoder.encodeInto`) is the only writer: a builder's entry is UTF-8 by construction, and neither side checks it. Native still reads any byte it holds without undefined behaviour, a sequence that is not UTF-8 read as U+FFFD (`readEntryText`). `arenaRecordsOf` grants the view it bound privately when the engine was made; the view is on no public member of the engine, of `ArenaRecords` or of the arena (`Arena.chunks` answers words alone). The raw addon's `arenaBytes` stays callable by anything holding the addon, which tests that write bytes directly use.

### `packages/common/src/built-arena.ts::ArenaRecords::entryText`

Asks the addon for the complete entry or a specified UTF-8 byte span. For a file-backed leaf, both bounds are required and an optional limit allows read-ahead. A whole built text requests the whole entry.

### `packages/common/src/built-arena.ts::holdsTextRefs`

Whether a chunk a read wrote is a TextRef chunk, as a type guard. A chunk of a read's sources answers its meta alone, a type every other form of `ParsedChunk` extends, so a union of them reduces to it wherever TypeScript reduces a union (a conditional's result, for one), and an `in` test on the reduced type cannot narrow to `TextRefChunk`; the guard narrows either way.

### `packages/common/src/built-arena.ts::ArenaRecords::words`

Opens a words chunk of `length` words for the arena's builders (`NativeEngineLike.arenaWords`). A shared chunk, `own` unset, replaces the open one, which native seals, so the arena takes its new count views from the answer's `sealed`. A chunk with `own` set is one entry's whole: a run of `longRunWords` words or more, or an entry past a shared chunk's words. It seals nothing and leaves the open chunk open, so the arena goes on writing there. Native refuses a shared chunk past `CHUNK_WORDS` words, since a record there would start past the words an address names.

### `packages/common/src/built-arena.ts::Chunks::alloc`

Claims `size` units for one entry. A shared entry goes in the open chunk while it has the room. Otherwise it goes in a new one, double the last from the first chunk's size (`CellFormat.firstChunkWords` for words) up to the chunk limit, and never smaller than `size`. With `own`, or past the limit, the entry gets a chunk sized exactly to it, at its start, and the open chunk stays open. A chunk is freed only when nothing in it is live, so an entry that is superseded whole while its neighbours live on (a long run) is given a chunk of its own, which it frees alone. `room` picks the chunk the same way without claiming anything in it, for a native copy (`ArenaRecords::copy`), which writes as many entries as fit and tells `wrote` where it stopped. `take` claims room in a chunk `room` picked and answers its word alone: a `TextRef`, of which a build writes one for each leaf, then needs no object for its place.

### `packages/common/src/built-arena.ts::Arena::run`

Places a list's run: its length word, then one cell per item, held by the one list cell that names it. A run of `CellFormat.longRunWords` words or more takes a chunk of its own (`Chunks.alloc` with `own`). Rebuilding a list writes a whole new run while the items it names live on, so a long run sharing a chunk with them would keep that chunk, and every superseded run in it, until each of them was rebuilt. Native's writer applies the same rule to the runs it builds (`BuiltWriter::run`). A read's runs stay in its read chunks.

### `packages/common/src/built-arena.ts::Arena::placingLeaves`

Runs `place`, and while it runs, `leafTextRef` keeps what it read of the last holder it placed a leaf from: its side-rows head, own site, kind, the place and list run of the cell it read, and the index of the site row it last found. A leaf of the same holder reads them from there, and a leaf of another holder replaces them. `storeList` places a list's items inside it. The arena's own steps there write no read's record. But reading an item (its `$type` and its coordinate, in `parsedCell`) can run a caller's code between two placements. So two things drop what it keeps: any release (`#release`) and the engine's dispose (`engineDisposed`). The next leaf then reads afresh, so an address a release frees and a read reuses is never answered with another record's facts. A call to `leafTextRef` outside it reads everything afresh. Nested calls keep the facts until the outermost returns, or until one of those two drops them.

### `packages/common/src/built-arena.ts::Arena::leafTextRef`

A new `TextRef` of a kind over the text of a parsed node placed in a built record, for the cell that is to name it: a copy of the `TextRef` its holder's cell names, at the node's site, or, for a record named with no site at a kind not its own, at the site its side record gives the record's own node (`#ownSiteUnder`), its head's kind replaced. The copy holds the source's entry once more, so it lives on past the parsed tree's release. Each side the node holds is kept on the drafted record for its site before the copy is made.

### `packages/common/src/built-arena.ts::placedCoordinateOf`

The holder (`$node`), site (`$site`) and coordinate kind (`$type`) of the node a read left that a value is, as a coordinate, or holds the coordinate of (`coordinateOf`); `undefined` for a value naming none. It answers the coordinate itself, so a placement allocates nothing for it. `parsedCell` places through it, and `placesLeaf` asks it before a list is written.

`parsedCell` first reads the value's kind, and then refuses the node when its read is released (`refuseReleasedCoordinate`). That is the check a node's own reads make, so a node whose read is released can be neither read nor placed. This holds even while a record built before the release still holds the read's chunk. The check compares the coordinate's release stamp with the arena's count of releases, so with no release since the stamp it costs one compare. After a release it crosses to native once per node, and the stamp is set anew. It comes after the kind is read, so a release a caller's code makes while that read runs is refused too.

### `packages/common/src/built-arena.ts::placesReadRecord`

Whether a read's node, placed as a value of some kind, is placed as its record: named with no site, at its record's own kind or with no kind of its own. Every other placement of a read's node is named by a `TextRef` (`Arena::leafTextRef`). It is the one test `parsedCell` places by and `placesLeaf` refuses by, so the two agree on which values are leaves.

### `packages/common/src/built-arena.ts::placesLeaf`

Whether a value placed in a built record is named there by a `TextRef`: a leaf literal, a built leaf, or a read's node of the same arena that is not placed as its record (`placesReadRecord`). `storeList` asks it of each item a node's name cannot hold, so a leaf there is refused before the list is written; a node of another engine is left to `parsedCell`'s refusal, which names the engine.

### `packages/common/src/built-arena.ts::Arena::holdsView`

Whether the record at `at`, in the chunk the allocation identity `allocation` names, is still held: false once the engine is disposed, the chunk freed or the record released. It crosses the releases waiting in JavaScript first, keeping a refusal for the next read to throw (`ArenaRecords::crossKeepingFailure`), so it never throws. Equality asks it (`liveView`, `leafIsLive`), so an arena view of an ended owner equals only itself; reads ask `refuseReleasedRead`.

### `packages/common/src/built-arena.ts::ArenaRecords::crossKeepingFailure`

`cross` that never throws: a refusal a release or hold meets is kept for the next engine function to throw, as the crossing at the end of the microtask keeps it (`NativeEngineLike::crossKeepingFailure`).

### `packages/common/src/built-arena.ts::Arena::linkOf`

Makes the link the record view `holder` gives its children: its own last step, its address, the allocation identity of the chunk it lies in, and what its route is read under and starts at. A root gives its own start (`RouteRoot`). `null` for a holder no route reached, whose children no route reaches either. `holderLink` keeps what it answers.

The built roots of one commit scope share a frozen start. A root gets its own when a record is placed in it, a child of it is first read, or when a leaf literal notes its first place in it (`noteLeaf`), so the start of a node that holds only strings and leaves used before costs nothing.

### `packages/common/src/built-arena.ts::Arena::linkTo`

The link of the record at `at` as a holder, reached under `link` by the cell word and item naming it: with `link`'s read and root, and the allocation identity of the chunk the record lies in. That identity crosses with the chunk's words, so naming a record of a chunk no view has read yet reads the chunk first, and naming a released record is refused; no link holds an identity the arena does not know. `linkOf` makes a record view's own, and a query makes one for each record on its hits' routes (`routeLinks`), where no view of the record exists.

### `packages/common/src/built-arena.ts::Arena::readOfView`

The read a view is read under, which the native node-key entries take: its link's (`Link.read`), or its coordinate's link's for a parsed leaf. `undefined` for a built owner's (`BUILT_OWNER`). Refuses a view read before an `$update` changed its tree, and one no route reached, rather than let native find a read from its address.

### `packages/common/src/built-arena.ts::SideRoute`

How the entries of one side are reached: the link of the side's holder, and the side as an entry's `$cellWord` encodes it (`Routed`); each entry's index is its item.

### `packages/common/src/built-arena.ts::Arena::refuseStaleRoute`

Checks the route a view of this arena was reached by, and refuses a view an edit could not place. An edit runs it before any code of its caller, and then takes the locations the view saved as they are, with no second walk from the root.

It reads from the view up to its owner. The view's record is live and of the kind the view gives. Each holder on the way is live under the allocation identity its link keeps, so an address handed out again to another record is refused, and the cell its link names still names the record below it: a child cell's address, or a side's entry at its index. A leaf is checked in its holder's cell by its kind and its text, a parsed one by its span and a built one by its TextRef. A parsed leaf whose coordinate names no site is either the holder's own node, whose cell the holder's side record gives (`#ownSite`), or a record whose kind has no view. The last record is the root its route starts at, or the one its owner holds since an `$update`.

It refuses a view read before an edit changed its tree, a view no route reached, a route whose step to a holder was not recorded, and every view of a disposed engine. It reads one cell of each holder, whatever the length of its list, and all entries of a side.

### `packages/common/src/built-arena.ts::Arena::routeTo`

The route an edit follows down to a view from the root its owner holds. It makes the checks `refuseStaleRoute` describes on its way up from the view, and records the step at each holder, so every step it returns was found to name what it says. A unit's side is two steps: the unit's slot and item, then the entry.

### `packages/common/src/built-arena.ts::Arena::leafRoute`

The route an edit follows down to the place a leaf literal noted (`LeafPlace`), with the checks `routeTo` makes on its way up. The cell itself isn't compared: every edit of the tree replaces its start, so a start that still stands holds what the builder wrote.

### `packages/common/src/built-arena.ts::OwnerRoute`

What `Arena::routeTo` returns: the root of the view's tree, found by going up through every holder the view's own root was placed in, and the steps down from it.

### `packages/common/src/built-arena.ts::Arena::rootOfView`

The root of the tree a view belongs to (`heldRootOf`), which every view of one tree shares; `undefined` for a view no route reached. A built root that still holds the start it shares with others (`linkOf`) gets one of its own here.

### `packages/common/src/built-arena.ts::Arena::rootOf`

A view of the root a route starts at.

### `packages/common/src/built-arena.ts::Arena::replaceRoot`

Makes `made`, the root an edit rebuilt, what its owner holds: the owner takes its address and start, and the old root is released. A root that is an `ERROR` holds no record: the update wrote its sides where they are held, so only the change is noted. Every view of the old tree is thereby out of date, and the release count moves so that each finds out at its next read; no list of views is kept. A scope that would have released the old root releases the new one. What the new tree took from the old one is then its own (`updating`).

When `made` stands for the live root (`BuiltDraft.live`), nothing is released yet: the start gets an owner if it has none, the placements still open settle, the cells the items left are found, the words the commit writes in the live side records are noted, and the release queue is reserved for every record the update writes over (`ArenaRecords::reserve`). The commit follows when the update's scope ends (`updating`).

### `packages/common/src/built-arena.ts::Arena::refreshRoot`

Gives `root`, the handle an update was called on, the members its record has once the update is committed: its cache is dropped and each member is read again from the record at its address. It runs after `updating` returns, because until then the record the draft built is a temporary one: a list that is its own root holds its items as members by index, and items taken from the temporary record would name a record the commit releases.

### `packages/common/src/built-arena.ts::Arena::refuseUpdateInBuild`

Refuses an `$update` while a build runs: a builder, or a `render` or `create` callback. When one fails, everything made since it began is released, and an update made inside it could not be undone with the rest.

### `packages/common/src/create-engine.ts::storedVerifierOf`

The writer check a record builder runs before it writes (`EngineHandle.verifyStored`): the stored values checked against the kind's structure row, as `verifyStructure` checks an object node's, with the table, where a fold stored at a narrowed slot finds the fold's row (`checkRow`). Only an engine in `verifyStructure: 'runtime'` mode has one. A built record's node is checked here, as it is written, so the walk after a build leaves it alone (`isArenaNode`).

### `packages/common/src/create-engine.ts::textCheckOf`

The text check of a callback's builders on an engine with the strict builders (`TextCheck`): the kind's row of the language's structure table, read by `checkTexts`. The refusal therefore names the slot and what it takes in the words `verifyStructure: 'runtime'` uses, whatever the engine's setting.

### `packages/common/src/create-engine.ts::attempting`

Runs a callback of `render` or `create` through the `attempt` of the engine's storage, so a callback that throws leaves nothing behind, one that returns leaves the node it returned alone, and one started while a builder runs is refused.

### `packages/common/src/create-engine.ts::releasing`

A render handle whose text and save are the wrapped render's, written through `writeText`. It calls `release` once the text was made, because the text is kept and answers `toString`, `print` and `save` from then on. A handle that is disposed first disposes the wrapped render, then calls `release`, also when that first step throws. One that was only saved holds on to the node: each save is written from it anew.

### `packages/common/src/create-engine.ts::textAdmitterOf`

The handle's `admitText`, chosen once at assembly: `undefined` in the default mode, and in `'runtime'` mode a check that throws when the text a builder's parts make is not the text of its kind.

### `packages/common/src/create-engine.ts::groupAdmitterOf`

The handle's `admitGroup`, chosen once at assembly: `undefined` in the default mode, and in `'runtime'` mode a check that throws when a part of an optional group is given without one the group needs, naming both.

### `packages/common/src/verify-structure.ts::checkRow`

One kind's structure row checked against one node's stored values: its required slots, its single-valued and non-empty lists, its `final` list rule (`checkFinal`), the texts in slots that take none (`checkTexts`), its node-only slots (`rejectNonNode` and `rejectForeignKind`), its boolean, kind id and text slots (`requireScalar`, which holds each item of a list to the slot and names the index of one that fails; every single-valued one, a registered option such as a terminator included, has a `single` row too, so a list there is refused as a list), each node of a fold it stores at a narrowed position (`placementMisfit`, against the fold's own row in `table`, thrown after the slot's label), and its choice of arms (`checkArms`). `verifyStructure` runs it on each object node it walks; a record builder runs it on the values it is about to write (`storedVerifierOf`).

### `packages/common/src/verify-structure.ts::checkTexts`

The part of `checkRow` that asks only whether a text stands where a slot takes a node, a boolean or a kind id (`rejectBareText`). It is the one check a value needs that a strict builder is given and nothing resolves, so a callback's builders run it alone (`textCheckOf`).

### `packages/common/src/engine-scope.ts::dispatched`

A builder that calls, on each call, the builder `pick` returns, with the same `this` and arguments. A language's `raw.ts` exports one per builder, picking the backend of the engine in scope, so every module that imports builders reaches the right one without knowing there are two.

### `packages/common/src/engine-scope.ts::engineBuilders`

The builder module of the engine in scope (`EngineHandle.builders`): its storage's, or a draft session's. With no engine in scope it throws, naming `engine.build` as the way to build: a builder has no storage of its own, so a node it made outside an engine could be neither rendered, edited nor given comments. The cast to the caller's module type is the one place a storage's type is asserted: every builder module is generated from the same signatures.

### `packages/common/src/engine-scope.ts::engineArenaOf`

The arena a record builder writes into: the built arena of the engine in scope. A record builder called outside such an engine is refused, since its records would have no arena to live in.

### `packages/common/src/engine-scope.ts::stampEngineStorage`

Records how an engine stores its nodes, for the live engine and its identity alike, since a node names its engine through either (`engineOf`) and a disposed engine's handle holds its identity. `createEngine` stamps every engine it makes; admission compares the stamps.

### `packages/common/src/built-ref.ts::arenaRefOf`

What a built node names: its arena, its record's address, and a leaf's interned text; `undefined` for any other value, a copy of a built node included.

### `packages/common/src/built-ref.ts::sameLeafSite`

Whether two leaf sites name one place: the same holder, word and item, whether each is packed into a number (`packSite`) or kept as a triple because a part was too large to pack.

### `packages/common/src/built-ref.ts::refuseReleasedLeaf`

Refuses a placed arena leaf whose holder record is released, or whose holder's chunk was freed: the holder is the record its site names, tested by the allocation identity the leaf keeps (`Arena::refuseReleasedRead`), and before that whether an `$update` changed its tree (`refuseExpiredLink`). A placed leaf's side read (`sideEntries`, `writtenSides`) and its side write (`writeTrivia`) each ask it first, a built leaf's text read (`leafText`) asks it once its own count test misses, and placing a placed leaf under a built record (`cellOf`) or rendering it alone asks it before its `TextRef` is placed (`Arena::placeTextRef`), so a leaf kept past its holder never reads, writes or places what a reused address names. A leaf that names no site or no allocation is not tested. It tests only when the arena's release count (`Arena::releaseCount`) differs from the leaf's (`RELEASE_COUNT`), which its maker stamps with the count its holder was read live at (`Arena::leafAt`) and each pass restamps: with no release since, the holder it last found live still is.

### `packages/common/src/built-ref.ts::leafIsLive`

Whether a placed arena leaf's holder record is still held (`Arena::holdsView`): the holder is the record its site names, tested in the chunk `allocation` names. The never-throwing twin of `refuseReleasedLeaf`, for equality.

### `packages/common/src/node-data.ts::SideEntries`

One side of a node (its leading, trailing or inner comments) and the tree whose trivia table holds it. `tree` is `undefined` when the node holds the side as its own data. `sideEntries` returns it, so each side is read from the place it lives rather than from one choice made per node.

### `packages/common/src/utils.ts::OwnerView`

A view of a node's owner.

### `packages/common/src/utils.ts::preferredFacet`

The token with the facet its preference names, set through `withOptions`, or the token unchanged when no preference is given or it already has that one.

### `packages/common/src/utils.ts::withOptions`

A node with options set through its `$with` setters, one after the other. In a callback's builder the session sets them instead (`DraftSession.withOptions`): a setter of an ordinary node would build an ordinary node, which a draft must not make while it stages.

### `packages/common/src/utils.ts::handleSave`

The `$save` of a built or parsed node: the pending write of the node to `path` through the engine that holds it. It throws when the node has no engine, or when the engine is disposed.

### `packages/common/src/utils.ts::coordinateAddress`

The address a native call takes for a coordinate: a parsed tree's handle, or a read node's name (`$node`, with `$site` for a node a cell names). Query results carry it.

### `packages/common/src/node-data.ts::mapSideEntries`

Maps each entry of a side table, returning the table in the same shape.

### `packages/common/src/node-data.ts::mapUnitSides`

Maps each entry of a unit side list.

### `packages/common/src/node-data.ts::nodeKey`

The key of a node in arena storage: its record's address, or, for a node a cell of its holder names, minus the holder's address times the site space plus the packed site (`packedSite`), so it never equals an address. `keyName` splits it again. Refuses a holder past the addresses a key has room for.

### `packages/common/src/node-data.ts::coordinateIndex`

The one number a node's coordinate gives the native side: a parsed tree's descendant index from its handle, or in arena storage its key (`nodeKey`). Snapshot, identity and trivia reads pass it to the native calls.

### `packages/common/src/node-data.ts::keyName`

Splits a key `nodeKey` made back into its holder's address and packed site, site 0 for a record's own address.

### `packages/common/src/record-cell.ts::packedSite`

A cell site packed as the native side packs it, the item above the word in `NodeIdFormat`'s bits. Word 0 holds no cell, so 0 means no site. It refuses a word that is not a whole number from 1 to the last word those bits hold, an item that is not a whole number, and a whole item past them with `leafItemPastNames`. Each test masks the value with its bits and compares it to itself, which checks whole and in range in one compare, and the site is packed by shift and or, so it is a small integer, as the item and word `unpackedSite` gives back are. Multiplying, dividing and `Math.floor` would give floats, and a parsed leaf's `$site` an array of doubles, which slows each acquire of one.

### `packages/common/src/node-data.ts::parseErrorsOf`

The portable reader's `$errors` for a node: its tree's regions, or, when its parse kept no tree, the arena's for that parse (`Arena.errorsOf`). For a part of a tree an edit changed, arena storage has none, and object storage still answers with the regions of its parse: they say whether there were any, and the part has no span by which one could be its own (`spanOf`).

### `packages/common/src/node-data.ts::namedReads`

The reads node data names records of, as native `render` and `renderToFile` take them: for each read, its identity then the addresses of the records the data names of it, so native refuses a read no longer live and a record its read did not leave (`refuse_other_reads`). `nodes` are the arena nodes the crossing named (`toNodeData`'s `named`): a record view by its own record, a parsed leaf by the record that holds it. `undefined` when none starts at a read.

Native crosses the data when the render handle is first asked for text, which can be after the nodes' owner was released and its addresses handed out again, so this runs at that call and refuses each released node by its own view first. That check is what covers a node of a built owner's route (`BUILT_OWNER`).

### `packages/common/src/node-data.ts::nodeIdentity`

What says that two values are the same item of one holder, whichever view each came through: a unit's kind id (or `true` for a flag), and for a node its place. In object storage that is the handle a read node names, which holds the number of its tree, and with a copy also the number of the copy's token (`nodeNameOf`), so a node and its copy are two items; in arena storage it is the address of the record or of the leaf's cell, and only in `arena`, since two engines' arenas give out the same addresses. A node of another arena, a node a builder just returned and a raw node are each only themselves. An edited node is not the node it came from, though it keeps the name of that one (`nameEdit`). `undefined` stands for a value that is no item, such as text.

### `packages/common/src/node-data.ts::cellNameOf`

What names a node in arena storage: the record it is, or the record that holds it with the word and item of its cell, for a leaf. A view, a coordinate, a leaf's handle and a cell of a record that stand for one node give one name.

### `packages/common/src/node-data.ts::inOwnWrappers`

The items a list is given, with each one the list gave put back in the wrapper it came out of. A list whose items stand in wrappers (`argument`, `type`, `decorator`) reads as their contents, while the comments and blank lines beside an item are on its wrapper, so a list built from the bare contents would lose them. `contents` is what the list reads as and `wrappers` what it holds, item by item; `read` gives both and is called only where one of the given items could be the list's own (`couldHold`).

An item is the list's own when it is the same node (`nodeIdentity`), so one that only reads the same is new, and so is an edited one, which gets a new wrapper. Which item came from where, keywords included, is `originsOf`'s rule. An item given twice takes its wrapper once. A wrapper given whole keeps its place, and its content given beside it is new.

Most edits change, add or drop one item, so the two lists are first compared from both ends, view by view, each item with the content and with the wrapper at its place, since a caller may hand back either. Only a list put in another order, or items read through another view, has its identities worked out. Both ways give the same answer; where a unit was dropped the second way decides, since the first cannot tell which of two equal units went.

### `packages/common/src/node-data.ts::couldHold`

Whether `item` could be one of those `holder` gives, told without reading anything `holder` holds. A read node gives only nodes of its own span, so an item of a span outside it, or of none, is not one of its own. A built holder can give any node that is somewhere in a tree: one that was read, or one whose view has a holder. A node a builder just returned is in no tree. A unit always could be, and so could a node that says neither (a raw one, which knows no engine). A setter asks this first, so new items and a body taken from another function cost no read of what they replace.

### `packages/common/src/node-data.ts::WrappedItems`

A list as `inOwnWrappers` compares it: the wrappers it holds and, position by position, the content each reads as. An item the list holds bare is its own wrapper.

### `packages/common/src/node-data.ts::arenaOf`

The arena a node is in, built or read: a record's or a held leaf's from its own tree handle, a read leaf's from the tree its token names. `undefined` for a node in object storage and for one no arena holds.

### `packages/common/src/node-data.ts::isSameItem`

Whether two values are one item of a holder in `arena`, through whichever views they came (`nodeIdentity`). Two equal units are one item, since nothing tells them apart; two texts, and two values that are no item, are not.

### `packages/common/src/flanks.ts::flanksBeside`

What stays of a root's flanks when what stands in its file changes from `stood` to `stands`. `flanks` is the word native packs (`Flanks::word`): the gap kind before what stands first in the low byte, the one after what stands last in the next. The gap at an end stays while the same item stands at that end (`isSameItem`), and goes with it otherwise, so the end prints as the grammar's own. What stands in a file is an item with its comments, a comment where there is no item, or text that did not parse; a separator and a token the root's own form writes are neither. Two equal units are one item. In object storage so are two equal texts that did not parse, since an edit's copy of one has its text and nothing that names it; in arena storage each is a record. Where nothing stood and nothing stands, both stay. `undefined` for none left.

A root holds items or inner comments, never both, so a caller gives it one of the two.

### `packages/common/src/flanks.ts::flanksLeft`

`flanksBeside` for a write to a root's slots, whose ends it finds itself. The slots come in the order the root prints them (`LanguageSlots.visitSlots`), so the first item of the first slot that holds any stands first in the file, and what stands last is found from the other end. It reads the two items that stood there and the two that take their places, so its cost does not grow with the file. A draft says which original stands at each end of a slot (`SlotChange.ends`), and an original that stays where it was is not read at all, whether or not the draft changed it.

### `packages/common/src/flanks.ts::lostFlanks`

Which ends of a file lost their flank, before the first item and after the last, when a root's flanks went from `stood` to `stands`. An end without a flank prints as the grammar's own, so the blank space the source has there goes out of the root's base slice (`withoutEnds`).

### `packages/common/src/flanks.ts::flanksOf`

The flanks a built root carries, in either storage; `undefined` for a node that has none.

### `packages/common/src/flanks.ts::setFlanks`

Gives a built root these flanks, or none, in either storage. The root is one its caller has just made: a view read before has nothing that would go stale.

### `packages/common/src/node-data.ts::NodeDataLayout`

A node's layout as it crosses to native code as `$_layout`: the trivia that crosses with it, its list slots' stored layout, a snapshot node's span, a root's flanks, a list's own trailing choice (`trailing`), the text of a directive whose slots don't spell all of it (`text`) the edges whose neighbour changed (`changed`) and a changed node's base slice (`base`). Native code reads it into `NodeLayout`. The base slice crosses only to the engine that holds the node's tree: a snapshot, or a copy of a node as plain data, leaves it out. `trailing` is what a list in object storage carries in place of a record's two mask bits: an edit takes it from the list it changes, with the rest of that list's layout (`CarriedLayout`), so a parsed list's own last separator stays through any number of rebuilds and after its file is released, without native code looking the list up in its tree at render. Absent when the node has none of these.

### `packages/common/src/node-data.ts::CrossingLayout`

`NodeDataLayout` as native code takes it: a changed node's base slice crosses as its coordinate and its rows as one flat list (`NodeBaseWire`), where the node holds the table they stand in (`NodeBase`).

### `packages/common/src/node-data.ts::sideOwnersOf`

The byte spans, as `[start, end, …]` ordered by start, of the nodes of the source `node` was parsed from that hold a comment or `ERROR` on a side: empty for a source that holds none, so a reader looks for comments only where the list says. `undefined` where the list does not describe the node, and every node has to be asked: a built node, a node an edit has changed or that stands under an edited root, and a read given back. An arena read asks once and keeps the list with the read, and a tree in object storage keeps it with its handle, since a parsed source does not change.

### `packages/common/src/record-cell.ts::unpackedSite`

The slot word and item a packed site holds, by mask and shift: the inverse of `packedSite`, for a site `keyName` splits off a key or a side record gives its record's own node (`decodeSideAtSite`).

### `packages/common/src/runtime.ts::SplicedEnvelope`

A spliced envelope: a kind id, the content text and the name.

### `packages/common/src/runtime.ts::admitSplicedEnvelope`

Admits a value against a spliced envelope, refusing with a message that names the site when it does not fit. Only the content is stored, so an envelope with comments of its own is refused rather than stored without them; a callback's session says which ones a part of its draft holds (`DraftSession::sidesOf`).

### `packages/common/src/runtime.ts::delegate`

Wraps a shared builder that also carries members, so the result keeps the builder's type.

The result is a new function, so it takes over the builder's count (`countedLike`).

### `packages/common/src/engine-scope.ts::BuilderCount`

What a mark on a builder says: the number of arguments it takes, and, where it is that kind's own builder, the kind it is named by.

### `packages/common/src/engine-scope.ts::counted`

Marks a builder with its `BuilderCount` and returns it. Generated modules call it as they load, so the count sits with the builder and no table is looked up by name. The mark is a property under a symbol of this module, and a second for the kind, which no key listing of a builder namespace shows. A route is given no kind: its name is the path it is reached by.

### `packages/common/src/engine-scope.ts::builderCountOf`

What a builder takes: its own mark, or, for one that forwards (`countedLike`), the mark of the builder it forwards to, followed when asked. `undefined` for one that takes any number.

### `packages/common/src/engine-scope.ts::countedLike`

Records that `wrapper` passes every argument on to `builder` and so takes what it takes, at least `least`. It records the builder and not the count, because the wrapper is made when a namespace is built, which may be before `factories/counts.ts` has marked the builder.

### `packages/common/src/engine-scope.ts::FORWARDS_TO`

The builder a forwarding wrapper passes its arguments to.

### `packages/common/src/engine-scope.ts::TAKES_AT_LEAST`

The fewest a forwarding wrapper takes, where it has places of its own beside the builder's.

### `packages/common/src/engine-scope.ts::rootKinds`

The kind each namespace of a builder module stands for. A `WeakMap` and not a property, since a namespace is frozen when it is made.

### `packages/common/src/engine-scope.ts::namedRoot`

Records that `root`, a member of a builder table, is the builder of `kind`, and returns it. A refusal at a route under it names `kind` first.

### `packages/common/src/engine-scope.ts::rootKindOf`

The kind `namedRoot` recorded for `root`, or `undefined`.

### `packages/common/src/create-engine.ts::kindNamerOf`

How an engine under `verifyStructure: 'runtime'` names a kind in a refusal, and `undefined` in the default mode, which is how the rest of the engine knows whether to count arguments at all. It is chosen once at assembly and closes over the static structure and trivia tables only.

### `packages/common/src/create-engine.ts::SetterCounts`

The setters module's `setterTakes`: how many values the `$with` setter of a kind takes, or `undefined` where it takes any number.

### `packages/common/src/create-engine.ts::KindNamer`

The name of a kind given by id or already by name.

### `packages/common/src/create-engine.ts::excessOf`

The number of arguments `args` gives a builder that takes `takes`, when that is more, and `undefined` otherwise. Arguments are counted up to the last one that isn't `undefined`, so a caller that forwards an optional it didn't get, or names one the types accept, is not refused.

### `packages/common/src/create-engine.ts::extraArguments`

The refusal of extra arguments: the builder's name and both counts (`parameters: takes 1 argument, not 2`).

### `packages/common/src/create-engine.ts::NameRoot`

Where a refusal's name for a builder starts. It is taken when the builder's wrapper is made, only under `perPath`, so a refusal reads nothing from the table: a member replaced or computed by an accessor after that cannot rename the wrapper or raise its own error in place of the refusal. `from` is the table itself (`at` 0) where the table is a family, which `namedRoot` marked, and otherwise the member of the table the path goes through (`at` 1).

### `packages/common/src/create-engine.ts::builderName`

The name a refusal gives the builder at `path`: the kind of `NameRoot::from`, then the rest of the path as the caller took it (`global_statement.return`; `attribute_list.targeted` when the family alone is scoped). The kind is the one `namedRoot` recorded, else its mark's; a member of neither, such as a portable namespace, keeps its key. It runs only when a call is refused.

### `packages/common/src/create-engine.ts::countingTrivia`

The engine's `trivia` with its builders refusing a second argument, each type declaring one text. Under the default mode it is `trivia` itself. The names are the paths a caller takes (`trivia.comment`, `trivia.spelled`).

### `packages/common/src/create-engine.ts::countingCall`

The call an engine makes a handed-out builder with: under `'runtime'` it checks the builder's mark first and names it by `builderName`, and otherwise it is `call` itself, so the check adds nothing when off.

### `packages/common/src/create-engine.ts::countingSetters`

`withNode`, through which every `$with` setter is called: under `'runtime'` it asks the setters module's `setterTakes` and checks first, and otherwise it is the module's own function.

### `packages/common/src/runtime.ts::choiceBuilder`

The builder a choice goes by, over its default form's. On the loose side a builder gives back a node of its own kind, and a node of any of a choice's forms is the choice's own: python's `build.float` takes the node of a scientific float, though it builds a plain one. The default form's own builder (`build.floatPoint`) still refuses it, which is why the choice needs a function of its own. `isOtherForm` is generated code, one `switch` on the kind id that holds for the other forms, so no list of kinds is kept and an argument that is none of them costs one test. On the strict side it is `delegate`.

Either way the result takes over the default form's builder's count (`countedLike`).

### `packages/common/src/runtime.ts::withEmptyForm`

Wraps a builder with its empty form, typed `EmptyForm<Empty, F>`.

### `packages/common/src/runtime.ts::countStorage`

Stores a count slot's input as the whole number its record word holds. Absent (`undefined` or `null`) is 0. Anything that isn't a whole number from `least` to 2³²−1 is refused with an error naming the slot. `least` is 1 for a keyword the grammar repeats at least once (`repeat1`), else 0. Builders, a record's `$set` and an object node's `$with` all store through it, because the slot's type, `number`, admits values the word can't hold.

### `packages/common/src/portable/structures.ts::respelled`

The input a build reads once the flags that spell a slot's text are applied, in the one reading every generated build shares. For each flag with a template (python's `privateName`, `__${string}` on the name): where the structure sets it, the slot is spelled from the template's holes, which are dropped, and the spelled text must match the template's `match`; where it does not set it, a slot text that already matches is refused, since it would read back with the flag. It returns a copy and leaves the structure alone.

### `packages/common/src/portable/structures.ts::spelledFrom`

The input of a build whose path spells a slot by a template: the slot's text written from the parts the structure states, which are left out in its place. Python's `declaration.member.method.private_name` states the name `a`, and the method is built with `__a`. A text the template doesn't spell is refused.

### `packages/common/src/portable/structures.ts::noFormBuildsError`

The refusal of a structure that no form of a path builds, in the one wording every generated build raises: `portable build: no <language> form of <path> builds this structure (<what it states>)`, then `; it needs <slots>`. What it states is its `$value`, its slot keys (`no slots` when it states neither) and its `$modifiers`. A text, which a generated build's text path takes at its root, states it as the value. The needed slots come from the presence tests passed in: for each test whose absent slots the structure leaves out, the required slots it leaves out too, so rust's construction pattern given neither list needs `fields, or arguments`. The build passes each arm's presence test. The generated root raise passes every arm's, each arm with other tests only when they hold. Both leave out the slots that read empty when absent (`readsEmptyWhenAbsent`). A generated arm that builds one of several forms raises it with no presence tests, where no one form holds every slot stated.

### `packages/common/src/portable/structures.ts::refuseUnheld`

Refuses a structure that states something its builder doesn't place: a slot, a modifier in `$modifiers`, or a fact in `$at`. A key that holds a `null` is refused too, a list's and a `$` key's alike (`unbuilt`). What this check doesn't look at, a list's items and a slot left out, the slot functions refuse: each asks for `null` and `undefined` once a value is neither text, number nor node. A generated build calls it first, with the three lists of what the function it stands in places, so a misspelled name is an error that names it and not a detail missing from the output. The lists are the function's and not the path's: a holder that writes a modifier itself (python's class, for `override`) takes it off the structure before it calls the function for what it holds. Every other key counts as a slot, `$value` and a misspelled `$modifers` too; only `$path` is left to the caller. A key whose value is `undefined` is not stated. `$modifiers` given as one text, which only untyped code can do, is read as a list of one. A text or a number has nothing to refuse.

`$trivia` is left to `commentedBuild`, except on a comment's path, which holds no comments and refuses it here, since no `commentedBuild` wraps its build.

`lacked` answers for a key the form doesn't hold, and is asked for no other: `undefined` where the key is no list the path lacks, else why a list with items is refused there, or `null` where there is nothing to name. Such a list, empty, states nothing and passes. The generated build writes one per path, a `switch` on the slot, for the lists a surrounding node holds and the lists the language's build lacks.

### `packages/common/src/portable/structures.ts::refuseOtherPath`

Refuses a `null` in place of the structure, and a structure given to the build function of `path` whose `$path` names another path, or the same one by its short name: a build at the root has no slot that could tell what a short name means. Leaving `$path` out is fine. A bare value in place of the structure is refused by name too: a text unless `texts` holds it (`true` where the path takes any text), and a number, a boolean, a list or nothing always. A nested structure doesn't come here, since the slot that holds it chooses the function by its `$path`.

### `packages/common/src/portable/structures.ts::refuseOtherValue`

Refuses a `$value` other than the path's own at a path made of one fixed text or value: `literal.boolean.false` takes no `$value` but `false`, and rust's `identifier.receiver` none but `'self'`. Such a path is built from its kind alone, so another value would be dropped and the wrong code written. A structure that leaves `$value` out builds, and so does one that states the value its read gives. A generated build calls it for an arm with a literal (`PortableBuildArm::literal`) that no pick test tells apart, and for one with a fixed text (`PortableBuildArm::fixedText`).

### `packages/common/src/portable/structures.ts::unrouted`

Raises that a path has no such slot: `<path> has no slot <slot>`.

### `packages/common/src/portable/structures.ts::unset`

Raises that `$at` places a fact the structure doesn't set, or one its path doesn't have.

### `packages/common/src/portable/structures.ts::holdsNone`

Whether a list a build takes is empty, told by the item at one of its ends, which the generated build has already taken off it. An `undefined` at that end of a list with items is refused (`unbuilt`): read as empty, it would drop the items beside it.

### `packages/common/src/portable/steps.ts::steps`

Gives a build function its modifier steps: a getter for each name, which makes the build behind the step when it is first read and keeps it. The functions of a chain are so made once. Reading a step costs what reading any member of the builds does, and a step kept in a variable is called like the path's own function. A path that stands beneath the function already keeps its place, so `method.static` is the function the path has anyway. The getters are not among the function's keys: what lists a language's builds finds each path once, and not once for every order.

### `packages/common/src/portable/steps.ts::listing`

The build of a path that adds the names of listed modifiers to what it is given. It takes as many arguments as the path's own build. A name that came twice is taken once, here and not in each call. A value with no build of its own gives an empty object, for the steps beneath it. A name that the path doesn't list, though the kind does on other paths (`unlisted`), is refused when the step is read. So typescript's `property.static.definite` says that a definite accessor has no `static`, as the path itself would when it is called.

### `packages/common/src/portable/steps.ts::Unlisted`

A path with the names it doesn't list, though another path of its kind does.

### `packages/common/src/portable/steps.ts::withModifiers`

A build's input with the modifiers of steps: added to those the structure states, each once. The names of the steps are given each once (`listing`), so they are compared only with names the structure states. Anything but a structure stays what it is, a bare value too, so the path's own build refuses it in its own words. What the structure has from its prototype, a class's getter for example, is still read from there, since the path's own build reads it too.

### `packages/common/src/portable/steps.ts::unstepped`

Refuses the values a chain has chosen where no path holds them all, by their names: two values of one fact, a narrower value without its wider one, or values that no form has together. Where the values exist in another order, it names that order, and a narrower value is named with every value it can follow. The types refuse each of these, so it is reached from untyped code. The bits of `values` stand in the order of `facts`.

### `packages/common/src/portable/steps.ts::PathBuild`

What stands at a path of the portable builds: its function, or an object where only longer paths build.

### `packages/common/src/portable/structures.ts::unbuilt`

Raises that a slot, or a path's own build function, doesn't take what it is given: a structure, named by its `$path`, something that is no structure, named by its type, or `undefined`. A `null` gets a message of its own, since callers mean the null literal by it, or a value their JSON lacks: a null is a hole in a list that has holes, and the literal is `{ $path: 'literal.null' }`.

### `packages/common/src/portable/structures.ts::SeatAgain`

A seat, typed so that the seat which hands itself to `commentedAround` doesn't need its own inferred type to check the call.

### `packages/common/src/portable/structures.ts::standsBeside`

Whether a structure states a comment on a side that lies outside its node, `leading` or `trailing`. It takes the structure rather than its `$trivia`, so an emitted seat doesn't make the type checker resolve that property on its input type.

### `packages/common/src/portable/structures.ts::commentedAround`

Builds a structure through a seat that can wrap it in a node with its own terminator, such as an expression statement's `;`, with the structure's `leading` and `trailing` on the node the seat returns, so a trailing comment comes after the terminator. Where the seat wraps nothing, that node is the structure's own. It runs the seat again on the structure without those two sides and writes them on what the seat returns. An `inner` comment that no node took is already on that node's leading side, so the structure's `leading` goes in front of it; a leaf takes all three sides together, since the later write replaces the earlier. It returns `never` so that the seat's inferred type is the node its own cases return.

### `packages/common/src/portable/structures.ts::joiningRuns`

Marks the comment builder of a language without line doc comments with a test of the paths it lowers to a doc block (`joinsAt`, which each generated build writes), so `commentedBuild` joins each run of one such path on one side into one comment before building it. A line joins only where the block builder (`block`) takes its text: one it refuses is lowered alone and ends the run, as the lowerings spec counts the doc form as lacking for that comment only. Such a language takes only the last block before a declaration as its documentation, so one block for each line would lose the others.

### `packages/common/src/portable/structures.ts::commentedBuild`

Writes the comments a structure carries in `$trivia` onto the node a build arm made from it, and returns that node. A side the node already holds is kept inside the new one: an arm that takes a nested structure apart into the node, as a Java call takes its callee, writes that structure's comments first, and the outer structure's then stand outside them. A comment structure is checked first: its path is a comment's, its `$value`, where it has one, is text, and it states nothing else, so no form fallback accepts what its own form would refuse. A missing `$value` is the empty text. `comment` builds each comment in the node's language, which may take several comments for one, or one for a run of them (`joiningRuns`). `leading` and `trailing` go on the node itself. `inner` goes on the node itself where it has an inner site, so a file that holds statements refuses it as the direct API does. Else it goes on the shallowest node under it that has nothing under it, an inner site and no inner comment yet, the last of that depth, so a body's comments come back into the body a function's structure holds. The search never passes a node with an inner site, nor enters a node another structure could have built (`isStructure`, which each generated build writes as a `switch` over the kinds its arms make), so it writes into no call or block the caller gave; where no node takes it, it is written before the node. A structure without `$trivia` costs one property read. In an edit callback the node is a draft node, so the built comments are kept on its record as its sides (`DraftData`) instead, and the search for an inner comment's holder walks the draft node's own children. The draft's item takes those sides as `draft.$trivia` would assign them, so the callback reads them, appends after them or replaces them, and the edit writes them as any others. A built leaf holds no comments until it is placed, so a leaf's are written after the outermost build of its engine returns (`commentOncePlaced`), or after the edit that made it ends, which is where a leaf the callback built is queued, `inner` before the leaf as `leading`; a commented leaf that no build places is refused then, as the direct API refuses it. A build that returns a bare kind id, a word the holder writes, has no node to hold a comment, so a comment on it is refused by its path; `path` is given where the input may state none. A build that returns a plain object, a part the node holding it builds (a type argument, an attributed parameter), has no node either and is refused the same way, as is text a node writes inside itself, such as the escape in a character literal.

An `inner` comment on a node that takes none goes to the first node under it that takes one and holds nothing, asked of the same test the write applies (`isEmptyNode`), and otherwise goes `leading`.

A node can refuse a comment before it because the text there would not be read as one, as before the `{` of an interpolation, which is still inside the string. An `inner` comment with no holder under such a node goes after the node's first part, its opening token. A `leading` one is refused, as the direct API refuses it.

Where the language moves carried comments, each comment written beside the node that ends a line leaves that move (`placingAbove`) for the build to make once it stands (`placeOnceBuilt`). Whether it ends a line is read from what was written, not from the input's path, since a builder may give a comment another form: a line comment kind, or a comment holding any line terminator ECMAScript counts (line feed, carriage return, U+2028, U+2029). A comment a placement moved does not join a run (`startsApart`).

### `packages/common/src/portable/structures.ts::commentLines`

The lines of a comment's text, split at every line end a language knows (LF, CR LF, CR, U+2028 and U+2029) so that no line comment made of one holds another, each as it stands: a line doc comment lowered to line comments keeps its text.

### `packages/common/src/portable/structures.ts::blockLines`

The lines of a block comment's text, for a language that has only line comments to write it as: one comment a line. Blank lines at the start and the end go, and so do spaces at a line's end. The column of `*` goes where every line after the first has it at one place, by the rule of rustc's `beautify_doc_string`: blank lines before the column are passed over while looking for it, the indent up to the column goes, and the `*` goes with it only where it stands alone, before a space, or before another `*`. A text with nothing left is one empty line.

### `packages/common/src/portable/structures.ts::docBlock`

The content of a doc block that says what a line doc comment says, for a language without line doc comments. One line is that line with a space before the closing mark; several are written as a column of `*`. Spaces at a line's end go.

### `packages/common/src/portable/structures.ts::unmarkedHtml`

The text of an HTML comment without its `<!--` or `-->`: the path `comment.html` stands for both, so its text holds the mark, which a line comment doesn't take.

### `packages/common/src/portable/structures.ts::spacedWhere`

A plain comment's text with a space before it where the target's bindings would read it as a doc comment (`readsAsDoc`, which each generated build writes from its grammar's doc claims), as `/*! jquery */` in Rust. It applies to a comment a structure gives and to one a lowering writes.

### `packages/common/src/portable/structures.ts::firstWritten`

The nodes of the first form whose builder takes the text. A comment form a target has can still refuse one comment's text, as a `*/` inside a block comment; for that comment the form counts as lacking and the next one applies. The builder's own check decides. Where every form refuses, the first refusal is thrown, the target's own form's.

### `packages/common/src/portable/structures.ts::marked`

The content a doc comment's builder takes for a stated text: the doc mark before it. A value that is no text is left for the builder to refuse.

### `packages/common/src/portable/facts.ts::literalValueIs`

Whether a structure's `$value` is the value a literal arm declares (`PortableBuildArm.literal.value`): the same boolean, number or text, or a bigint equal to an integer literal, since an integer read can give a bigint. The generated build picks a literal arm with it, and refuses another value at a path of one value with it (`refuseOtherValue`).

### `packages/common/src/portable/facts.ts::tooFewError`

The error the build raises for a list with fewer items than its slot takes: the slot, then `requires at least one element` or `requires at least two elements`.

### `packages/common/src/portable/facts.ts::atLeast`

A list, typed by the minimum it was checked against (`NonEmptyArray` for one, `TwoOrMoreArray` for two), or `tooFewError` where it holds fewer items. The generated build passes a slot's items through it where the slot's route has a `minimum`, so the low-level builder it calls takes them as they are. 

### `packages/common/src/portable/facts.ts::spelledValueIs`

Whether a structure states a member as an arm's `spelled` test spells it: the word itself, or, for a test stamped `list`, a list holding that word and nothing else. The build picks a spelled arm with it, so `labels: ['default']` builds typescript's `default:` while `'default'`, `[]` and `['default', 'default']` take no spelled arm.

### `packages/common/src/portable/facts.ts::textIsOneOf`

Whether the text a slot's value states is one of `texts`. The value is a string, a structure stating `$value`, or a built node stating `$text`, so a name given in any of the three forms picks the same arm. The generated build and read call it.

### `packages/common/src/portable/facts.ts::textMatches`

Whether the text a slot's value states matches a pattern; for a list, whether one item's does, as a `#match?` over a repeated capture holds. A generated build calls it where a claim on the slot's text decides the path the built node reads as.

### `packages/common/src/portable/facts.ts::admittedWord`

The text a portable build may give a leaf builder at a slot that refuses some words, or an error naming the slot, the word and the reason, worded as the loose builder words it. The portable builds turn text into a leaf themselves, through the bare builder, which does not know the slot, so they ask here first. The words and reasons are the ones the loose builder's resolver is given, carried on the build table as `slotWords`, one list per slot through `wordSites`. A keyword the slot takes as its own kind is listed there with that kind id, and each build places the id instead of building a leaf, as the loose builder does with the text. A leaf already built is not asked, as the loose builder does not ask it.

### `packages/common/src/portable/facts.ts::admittedStructure`

`admittedWord` for a word stated as a structure: the structure's text is asked against the slot's refused words and the structure is returned, so the generated build asks inside the branch that places it. A branch asks only for the seat it places into, because one slot can have a seat that refuses a word beside one that takes it.

### `packages/common/src/portable/facts.ts::statesOnly`

Whether a structure states `text` as its `$value` and nothing else a build would route. A build takes a keyword's kind in place of a structure only then; a structure that holds more goes to its arm, which refuses what it cannot route.

### `packages/common/src/portable/slot-values.ts::PresentKeyword`

A keyword slot's value as the generated reader sees it: the keyword's text and kind. It stands for one time the slot holds the keyword, so a slot that reads a count has as many (`keywordItems`).

### `packages/common/src/portable/slot-values.ts::PresentKeyword::constructor`

Takes the keyword's text and its kind, `undefined` when the keyword has no kind of its own.

### `packages/common/src/portable/project-values.ts::accessedValues`

A slot's values read through its public accessor, without nulls. The generated reader reads keyword, blank and spelled slots this way.

### `packages/common/src/portable/project-values.ts::storedValues`

A slot's values read from its storage key the way a stored-slot read hydrates them, without nulls. The generated reader reads every other slot this way, so it sees a list slot's wrapper records that the public accessor reads past.

### `packages/common/src/portable/slot-values.ts::valueText`

A value's text: a keyword's text, a string, a kind's fixed text, or a node's source text, else its rendered text when the node was built and its engine is live.

### `packages/common/src/portable/slot-values.ts::valueKind`

The kind a value is: a keyword's kind, a kind id, a node's `$type`, or the `$type` of the element a container sets modifiers on (`Carrying`); -1 for a value of no kind, such as a text, so a comparison with a kind id fails.

### `packages/common/src/portable/slot-values.ts::hasKind`

Whether a value is an object with a numeric `$type`, the shape of a node. The portable guards test a number and a text before it.

### `packages/common/src/portable/guards.ts::PathTest`

Whether a kind reads at or under one path, given the kind and, for a node, the node itself. A generated guards module (`portable/is.ts`) has one per path. A path the kind decides ignores the node; the others ask the kind's path function about it, and answer for a bare kind id by what the id alone reads as.

### `packages/common/src/portable/guards.ts::StructureTest`

Whether a structure with this `$path` reads as a path. The generator writes each from the `$path`s the guard holds for (`structurePathsAt`): a path and what lies under it by `liesUnder`, and the rest by equality.

### `packages/common/src/portable/guards.ts::TextTest`

Whether a text reads at or under one path though no kind is fixed to it: the whole text of a node with slots that a claim reads there (python's `str` in an annotation is `type.primitive.string`). Only a path with such a text has one.

### `packages/common/src/portable/guards.ts::PathTree`

A language's vocabulary paths nested by segment, as a function of what makes the entry of a kind's path and of a namespace's, and of what adds a kind's modifiers to its entry (`guardSteps`; the kinds have none, since a path names one kind for a query). The kinds and the guards are built from one such function, so they have the same paths at the same places, and the paths are written once.

### `packages/common/src/portable/guards.ts::pathKind`

The entry of a kind's path in a tree of kinds: its `$path`, over the entries beneath it. `pathKinds` and the generated structures module make every such entry with it.

### `packages/common/src/portable/guards.ts::namespaceKind`

The entry of a namespace's path in a tree of kinds: its `$namespace`, over the entries beneath it.

### `packages/common/src/portable/guards.ts::pathKinds`

A language's portable kinds: at each path an object with its `$path`, or its `$namespace` for a namespace, holding the paths under it. The descriptor exposes it as `kinds.portable`.

### `packages/common/src/portable/guards.ts::liesUnder`

Whether a `$path` is a path or lies under it, by whole segments: `statement.returns` does not lie under `statement.return`.

### `packages/common/src/portable/guards.ts::pathsUnder`

The test of a `$path` that is one path or lies under it, which is what most guards of a portable surface hold for. One call each, since a surface has a guard at every path of the contract's tree.

### `packages/common/src/portable/guards.ts::frozenGuards`

Freezes a finished tree of guards. The guards aren't frozen one by one as they are made, because a kind's steps are added to guards that stand beneath it already.

### `packages/common/src/portable/guards.ts::KeptValues`

The values a kind's paths keep, as the generator writes them for `guardSteps`: one entry per fact, with each value that stands directly beneath the kind and the names of its narrower ones.

### `packages/common/src/portable/guards.ts::guardSteps`

Adds a kind's modifiers to its guard as steps. A step's guard asks the guard before it and then the modifier's own, so no order of the steps needs code of its own. The steps stand on objects that the kind's guard and the guards of its values have as their prototype, one for each set of facts a chain has chosen: a grammar package makes all its guards when it is imported, and c# alone has 3,800 pairs of a guard and a step. A step is made when it is first read, and kept.

What a name means can depend on the steps before it. In c#, `protected` is an access level, and behind `private` the narrower `private.protected`. Each guard therefore remembers the narrower values its chain has opened (`chosen`), and has those as members of its own, which come before the shared ones.

### `packages/common/src/portable/guards.ts::listedGuards`

The guards of a kind's listed modifiers on a portable surface, for `guardSteps`. The language's own step is read when a node first asks for it, so loading the surface makes none of them.

### `packages/common/src/portable/guards.ts::structureGuard`

One guard of a portable surface: the language's guard, then, where that refuses, the test of a structure's `$path`. A node is answered by the language's guard alone, so it costs no more on the surface. The child guards are own properties of the result, as `pathGuards` makes them.

### `packages/common/src/portable/guards.ts::unreadGuard`

The guard of a contract path whose facts a language reads nowhere: no node, kind id or text answers it, and a structure answers by its `$path`, as on every language. The contract's `is` has a guard at every path of the tree, so a surface has to have one too; calling an absent one would throw.

### `packages/common/src/portable/guards.ts::pathGuards`

A language's portable guards: at each path a function of one value, holding the guards under it. A kind id is tested by its kind, a text by each kind it spells and by the path's own test of texts where it has one (`TextTest`), and a node by its kind and itself, once it carries a kind and an engine of `language` stamped it (`inLanguage`). A value with no kind and a `$path` is a structure, tested by the path's `StructureTest`; a structure carries no language, so it is not checked for one. Any other value, and a node of another language, is refused. The guard's child paths are defined as own properties, so a segment such as `call` or `constructor` names its guard and not a member of `Function.prototype`. The descriptor calls it with itself, and `guardsOf` calls it again for a copied descriptor.

### `packages/common/src/portable/slot-values.ts::module`

The slot and value reads a generated path function makes. They stand apart from the reader's other helpers (`project-values.ts`) because a descriptor loads them, with its guards, before any engine exists: this module reaches the node data and the slot storage and nothing else.

### `packages/common/src/portable/guards.ts::module`

What a grammar's generated guards and path modules import, at `@semmetree/common/portable/guards`: the builders of the kinds and guards, and the slot reads the path functions make. It is kept apart from `portable/utils`, which the generated builders and reader import, so that naming a language does not load what only an engine needs.

### `packages/common/src/portable/slot-values.ts::delimitersOf`

The delimiter a list item is stamped with, as a one-item list, else none.

### `packages/common/src/blank-arm.ts::blankArmStored`

Stores a value in a slot whose blank arm is `null`. A `null` becomes the `BLANK_KIND_ID` marker, so a stored slot value is never `null`.

### `packages/common/src/blank-arm.ts::blankArmRead`

Reads a stored slot value back. The `BLANK_KIND_ID` marker becomes `null`, and any other value is returned unchanged. It is the inverse of `blankArmStored`.

### `packages/common/src/spelled.ts::spelledMember`

The text in its spelled form: the spelling the text is declared under, or the text itself when no spelling is declared or a `readStored` read is running.

### `packages/common/src/language-slots.ts::slotStoredAs`

The number of the slot of `kind` stored under a key, found by visiting the kind's slots. Generated code has no function of its own for it: it would write every kind's keys a second time, and only a write to a slot asks, once for each slot it changes.

### `packages/common/src/language-slots.ts::accessorStoredAs`

The accessor of the slot of `kind` stored under a key, found as `slotStoredAs` finds its number. A draft asks when it goes down a route, whose steps name the keys a holder stores its slots under, and when it checks what a builder stored.

### `packages/common/src/spelled.ts::memberOf`

What a slot of `kind`, by its number, reads a text as: the member the text is a spelling of (`LanguageSlots::slotMember`), and the text itself under `readStored`. Both storages ask it before they store a text (`Arena.memberAt`, `ObjectStorage.setSlots`), so a slot given the member it reads already keeps the source's spelling.

### `packages/common/src/spelled.ts::readStored`

Runs a synchronous read with spelling off, and restores the outer state afterwards, also when the read throws. Inside it, `spelledMember` returns a slot's text as the slot stores it, so a reader of either storage gives the source's spelling (`UR`) rather than the member it spells (`ur`), and a record's reader (`childSlot`) reads past its cache without filling it, leaving the cached spelled value as it was. Detached data reads its slots this way (`toDetachedNodeData`, the validator's `materializeDetached`): it carries what a slot stores, and the spelled view is for reading.

### `packages/common/src/spelled.ts::readingStored`

Whether a `readStored` read is running: a record's reader checks it to read a spelled slot past its cache.

### `packages/common/src/pending.ts::FileCommit`

The open write of one file: `diff` describes the change, and `commit` applies it. It is disposable, and its scope ends with it.

### `packages/common/src/pending.ts::currentText`

The current text of a file, read as UTF-8, or `undefined` when no file exists at the path. It refuses a path that is not a regular file, and opens the file without blocking.

### `packages/common/src/pending.ts::pendingFile`

Creates the `Pending` of a file write: `open` makes its commit, `diff` describes its change, and `hooks` intercept the write in order. The write runs once, when the result is awaited or disposed. A hook's `next` and `diff` are valid only while its write is in flight.

The thenable method of a pending write: it starts the write once and settles when the write is done, so awaiting a Pending performs it.

### `packages/common/src/number.ts::DecimalSpelling`

The decimal parts `decimalSpelling` writes, typed from the parts object and whether the spelling is scientific. The integer and fraction are always present when the parts name them; the exponent and its marker are always present in a scientific spelling and optional otherwise. The marker is typed `'e'` and the sign `'-'`, the only texts the function writes.

### `packages/common/src/number.ts::decimalSpelling`

Spells a number in a builder's decimal parts, scientific or not, or returns `undefined` when the parts can't spell it; each caller throws its own message. No part spells a sign, so negative zero is one it can't spell: its digits would write it as `0` and lose the sign. The generated build spells a float through it.

### `packages/common/src/number.ts::NumberBase`

How `numberText` writes a value: a base of an integer literal, `float` for a decimal float and `hex-float` for a hexadecimal one.

### `packages/common/src/number.ts::IntegerBase`

The bases an integer literal is written in: the `NumberBase` values that are no float's.

### `packages/common/src/number.ts::hexFloatSpelling`

Spells a finite number of zero or more as the digits of a hexadecimal float, without its prefix: the double's own leading bit, its fraction in base sixteen with no trailing zeros, and its power of two. It reads back as the same number (`hexFloatValue`).

### `packages/common/src/number.ts::hexFloatValue`

The number a hexadecimal float's text reads as (`0x1.8p3` is 12), rounded once to the nearest double with a tie to even, as a compiler rounds the literal. It is `undefined` when the text is not one or its value lies past the largest double; a value too small for a double reads as zero. The significand is taken as one integer, so digits past a double's precision still count toward the rounding. Its caller takes the digit separators out first.

### `packages/common/src/number.ts::holdsHexFloat`

Whether a double holds a hexadecimal float exactly: its significand, without trailing zero bits, fits 53 bits, and its last bit lies at or above the smallest subnormal. The caller has the value already, so a text past the largest double never comes here.

### `packages/common/src/number.ts::holdsDecimal`

Whether a decimal text and the number read from it are one value. Both are compared as their digits without leading and trailing zeros and the power of ten of the last digit. The number is taken as the shortest text that reads as it, which is what a build writes.

### `packages/common/src/stored-slot.ts::storedSlotRead`

The slot `accessor` of a node whose own slot is stored under `storage`, as the tree stores it and not as a hoisted accessor returns it: the native read when the node's tree registered one, the record view's accessor for a record position (only hoisted slots have a native read), else the view of what an object node stores under `storage` (`objectSlot`, `objectSlots`), and `undefined` when it stores none, as an opaque token does. `many` picks the list read; it defaults to whether the stored value is an array. `view` shows the stored data: the caller's module gives it, else the node's engine does, and a node with neither is refused (`NO_ENGINE`). The portable reader and the classifier read claimed wrappers through it.

### `packages/common/src/stored-slot.ts::opaqueText`

The exact text of an opaque token (`$verbatim`), and `undefined` for any other node. A token is opaque when the scanner accepts a text that no form of its kind spells, such as Python's `bf"`: what it says is known, its slots are not. Whoever lists, counts or tests a node's slots passes it over.

### `packages/common/src/stored-slot.ts::readInterior`

The value a required slot of a token interior holds, as the generated accessor found it. On an opaque token an absent or empty value is refused, naming the kind, the slot and the token's text: the slot's type admits no `undefined`, and an empty text would be made up. Only an absent or empty value asks for the text, so a token with slots pays for two comparisons. The generated views call it for the required slots of kinds with a token interior; an optional slot of an opaque token answers `undefined`.

### `packages/common/src/stored-slot.ts::slotTablesOf`

The engine handle whose tables describe a node's slots: the one an object view carries, or the one of the tree a record lies in.

### `packages/common/src/stored-slot.ts::refusePartOfOpaque`

Refuses a change of some of an opaque token's slots before anything is copied. The other slots aren't known, so the result would lose what the text holds of them. A change that gives every slot of the kind passes, and replaces the text. `given` says which storage keys the change gives. Each way to change a node asks it: `setSlots`, a draft before it stages the slots of an item, and `builtInputs`, through which a verifying engine's setter builds the node again.

### `packages/common/src/hoist-read.ts::HoistedReader`

The rest of a hoisted read as one function: called on a wrapper, it gives what the slot shows of it.

### `packages/common/src/hoist-read.ts::hoistThrough`

Reads one wrapper through `read`. A list gives each of its items read that way, an empty list the one shared empty list, and an absent value stays absent. A read through two wrappers calls it again inside the first one's reader.

### `packages/common/src/hoist-read.ts::hoistElements`

The end of a hoisted read at a list view: a frozen copy of the list's stored elements, raw, so items keep the wrappers they were built with.

### `packages/common/src/hoist-read.ts::hoistRead`

The value of a hoisted slot: `first`, the stored wrapper, read by `through` (`hoistThrough`). The generated reader calls the nodes it goes through directly. A chain that reads as a list (`list`) reads as the empty list where it holds nothing, whether a wrapper on it is empty or the first one is absent. The result is cached by the stored wrapper, so repeated reads return one value.

### `packages/common/src/record-view.ts::nativeSlotReader`

The read of a node's slot as the tree stores it, for a slot whose accessor goes on through a wrapper: the reader the node's storage gives for the kind and accessor (`nativeSlot`), from the engine the node's tree is bound to for a record and from the node's own engine otherwise. The reader is called on the node. `undefined` for a slot whose accessor returns what is stored.

### `packages/common/src/record-view.ts::slotReader`

A node's slot by accessor: the native read when the tree registered one, else the node's own member (an accessor function or a stored value).

### `packages/common/src/record-view.ts::slotItems`

The items a node's slot holds, read through its accessor: the accessor's value, called when it is a method, as an array (a single item wrapped, an absent one and any slot of an opaque token empty). It takes the slot as the tree stores it where a native reader does (`slotReader`), so a wrapper the getter reads through is one item. The portable reads of a slot whose accessor decides its value go through it (`accessedValues`).

### `packages/common/src/record-view.ts::getterItems`

The items a node's slot gives through its getter, as an array like `slotItems`: where the getter reads through a wrapper, the items inside it. The query facet's slot views read slots through it.

### `packages/common/src/record-view.ts::itemsRead`

A slot's value as an array, from its reader or its stored value: a single item wrapped, an absent one empty, and nothing for a slot of an opaque token.

### `packages/common/src/record-view.ts::recordCount`

How many times a count slot's keyword occurs: the word at the generated offset of the record, read after checking the word slice, as `recordFlag` reads a presence bit.

### `packages/common/src/create-engine.ts::NodeStorageModule`

What an engine loads of its node storage, beyond builders: `view` shows data as a node, `viewRead` shows what a read of the engine's tree gives, and `nativeSlot` gives the reader of a hoisted slot. `records/read.ts` and `objects/read.ts` each export the three, and an engine loads one of them.

### `packages/common/src/engine-scope.ts::admitEngines`

The engine check of one slot's value. A child of another language's engine, or of an engine of the same language that stores its nodes the other way, is refused (`admitChild`). A list's items are each checked. `kind` names the node being written: a kind name from a record builder (`admitChildren`) or a setter that copies the node (`utils.ts::setSlot`), or a kind id from a draft. The refusal message shows the id as its name (`kindLabel`). Under no engine it checks nothing. It is the whole check on a setter's copy, because that copy is taken only when the build-input check is off (`utils.ts::patchesByCopy`).

### `packages/common/src/engine-scope.ts::kindLabel`

The kind a refusal message names: a name as given, or an id resolved through the engine's kind names (its digits when the engine has no name for it).

### `packages/common/src/engine-scope.ts::pendingLeaves`

The built leaves that carry comments and aren't placed yet, each with the storage of the engine that built it. It is one list and not one for each engine, so that a build that fails can cut off everything added while it ran, also what another engine's build inside it added to this engine.

### `packages/common/src/engine-scope.ts::commentOncePlaced`

Holds a built leaf's comments until the leaf is placed (`pendingLeaves`); the engine places them when its storage's outermost build ends (`engineCall`).

### `packages/common/src/engine-scope.ts::takePendingLeaves`

Takes one storage's leaves off `pendingLeaves` and leaves the others', so another engine's build, also one a getter starts meanwhile, neither places nor drops them.

### `packages/common/src/engine-scope.ts::Placing`

The arguments of a build with the comments in `ends` moved to where they can stand: the same array where nothing moves. `kind` is what the first build made, which a draft's session answers, since the draft's own `$type` is read from the session in scope.

### `packages/common/src/engine-scope.ts::PendingPlacing`

The move left for the running build, and the comments it is to move: those the build wrote that end a line.

### `packages/common/src/engine-scope.ts::placeOnceBuilt`

Leaves the move the running build is to make once it has built, and adds the comments it is to move. A build that writes a comment ending a line calls it; the comments of every such build add up, and only the outermost build takes them.

### `packages/common/src/engine-scope.ts::placingBuilds`

Marks a portable build table whose builders may set a placing, which each generated build does where its language moves carried line comments. An engine chooses the builder call when it scopes a table (`isPlacingBuilds`), so the portable engine, a test's `portableOn` and the validators all place comments alike, and no other builder call pays for it.

### `packages/common/src/engine-scope.ts::isPlacingBuilds`

Whether a table was marked by `placingBuilds`.

### `packages/common/src/engine-scope.ts::takePlacing`

Takes the move left for the running build and clears it, so that one build's move never reaches the next.

### `packages/common/src/engine-scope.ts::restorePlacing`

Puts back the move an enclosing build had left, once an inner one has taken its own.

### `packages/common/src/utils.ts::hoistedWith`

The `$with` setter of a hoisted slot. A whole wrapper (a node of a kind `whole` holds for) replaces what the slot holds through `place`. The content the existing wrapper has (`isSameItem`) puts that wrapper back as it is, with its comments and its text. Any other value sets through the existing wrapper's own slot, so the wrapper's facts stay, and builds the chain only when the holder has none. A slot that holds a list of wrappers is given their contents, and each one it gave goes back in its own wrapper (`inOwnWrappers`). `args` are the slot's items, or for a slot that holds many (`multiple`) one array of them. An array whose only item is a node of a kind `alone` holds for stands for that node: it is the list the array would build. An empty array for a list that needs an item, in a wrapper that can do without one, empties the wrapper; where the holder has no wrapper yet, `list.empty` builds one with nothing in it. An optional slot whose list has no `empty` is cleared. So a setter takes what its getter returns, a list without items too. The structure table admits each value first, and a refusal rethrows naming the three things the setter takes: the slot's items, its list node, or a wrapper on its chain.

A wrapper can hold one of its own kind: java's `if ((x))` has parentheses in parentheses, and a block's only statement may be a block. For the few slots where that can be (`nests`, which the generator works out), a node of the wrapper's kind is an item when the existing wrapper gives it, and a whole wrapper otherwise. A node outside the span of the slot's holder is not one of its items, so a body taken from another function is placed without a look at the old one (`couldHold`).

A list the wrapper holds in a slot that takes other kinds as well (`list.forms`) is set through that list, because the wrapper's own setter takes only a whole value there.

The wrapper or list it builds around the values is a part of the edit of `node` (`Arena::editing`). So a value that holds `node` itself is copied into it, and an edit that is refused has taken none of the values.

### `packages/common/src/utils.ts::wrapHoisted`

`wrap(value)` for a hoisted slot's value, `undefined` when the slot was left out, and the value itself when it already is a node of the wrapper kind.

### `packages/common/src/utils.ts::wholeOr`

A list setter's arguments, or the one argument itself where it is a node of a kind `whole` holds for: the list the items go in, or a wrapper between it and the slot. The chain's wrap (`chainWrapExpr`) then takes that node as it is instead of making it an item.

### `packages/common/src/utils.ts::wrapHoistedEach`

`wrapHoisted` over each item of a list slot's value; one item is a one-item list.

### `packages/common/src/utils.ts::toElement`

The element a list item builds. A config object of the element's group (`isGroupConfig` over `keys`) is built with `make`. In a list whose items are a wrapper (`wrapper`: its kind id and the key of its content), an item that is not a node of the wrapper kind is the wrapper's content, put into the kind the content slot holds (`place`) and built into a wrapper with `make`; a wrapper node stays as it is. A list's factory and its `$with` setters all build their items through it, so a setter takes the bare content its item type admits as the factory does, in both storages.

### `packages/common/src/utils.ts::takenAlone`

A setter's arguments, where one array whose only item is a node of one of `kinds` stands for that node: the node is the list the array would build.

### `packages/common/src/utils.ts::hasSlot`

The runtime of a node's `$has(name)`: whether the slot `name` holds a value, answered by calling the node's own getter and testing the result against `undefined`. An opaque token holds none. It reads no stored property, so a node held as an object and a view over an arena chunk answer alike. The guard is exact only for a name the type declares as deciding the shape (a branch's required slot, a flattened group's seat or its one required key); for any other name it is a plain presence test. It is a node member, not data (`MEMBER_KEYS`), so a copy of a node's data never carries it.

### `packages/common/src/utils.ts::objectRender`

`$render` of every object node: the node rendered through the engine handle it holds (`renderText`).

### `packages/common/src/utils.ts::objectEngine`

`$engine` of every object node that holds an engine handle: the handle's current engine.

### `packages/common/src/utils.ts::objectQuery`

`$query` of a parsed object node (`showPosition`): a query over the node through its handle (`queryOf`). A node with no handle is refused (`NO_ENGINE`).

### `packages/common/src/utils.ts::objectText`

`$text` of an object leaf: the text of the data its view shows (`textOf`).

### `packages/common/src/utils.ts::showPosition`

Gives a parsed node's view what only such a node has: its position (`$_layout.at`) and, with an engine, `$query` and `$snapshot`. A part of a tree a builder or an edit made gets none of them (`treeStandsAsRead`). They are added after the view's literal, so a built node carries none of them.

### `packages/common/src/utils.ts::leafView`

The view of a leaf: one function for every leaf kind, since they differ in kind and text alone. It serves parsed and built leaves, and the leaves a parse gives an arena node.

### `packages/common/src/utils.ts::interiorLeafView`

`leafView` for a kind that stands only inside a token. No comment can stand there, so it has no `$trivia` member at all.

### `packages/common/src/utils.ts::errorView`

The view of an `ERROR` node: a leaf's, with the members of a parsed node (`showPosition`) and the regions its parse reports (`$errors`), since a parse wholly in error returns one as its root.

### `packages/common/src/stored-slot.ts::objectSlot`

Slot `key` of an object node as its kind's shared accessor reads it: a plain value as it is stored, a node as the view of it at its place (`childView`). The view is made at the first read and kept in the node's `$cache`, so every read returns the same object and the data is never written. It is the one place an object node's slot is read, the stored read included. The module that holds the accessors passes its view function, so this one imports nothing of a grammar.

### `packages/common/src/stored-slot.ts::objectSlots`

`objectSlot` for a slot that holds a list: a frozen array of the items' views, kept in the same way. An item the node shows under an index already is taken from there (`itemView`), so `list[0]` and what the accessor returns are one object.

### `packages/common/src/stored-slot.ts::objectList`

`objectSlot` for the slot an owner keeps its list in. The owner shows the list's items as its own, so the list is made over the views the owner has already, and `owner[0]` and `owner.elements()[0]` are one object. Nothing is spent on it until the list itself is asked for.

### `packages/common/src/stored-slot.ts::viewsOf`

`childView` for each of `entries`, the items of `key` below `holder`.

### `packages/common/src/stored-slot.ts::standsAt`

Whether `node` is a view at item `item` of `key` directly below `link`. A list takes a view it was given as its member only then.

### `packages/common/src/utils.ts::holdBuiltItems`

Fills the index slots of a list a builder or an edit makes, so `list[i]`, iteration and the accessor hand back the same objects. An item the caller gave stays the member when its view stands at its place in the list now, which spares a view for each new item; any other gets a view of what the list stores. With a wrapper, an index slot shows a wrapper that carries only its content as that content, and `contents` are the contents the wrappers were just made from, taken in the same way.

`given` can be another view of the list: the owner it was read through, whose members are the list's already, or a list stored again at a new place, whose members are shown again at their places below it.

### `packages/common/src/utils.ts::holdOwnedItems`

Fills the index slots of an owner, which shows the items of the list it holds as its own. When the owner is made from a view of its list, the view's items are the owner's: a list that moved stands at its place already, and one stored as it was read is shown again there. Else the items are read at the first use of an index slot, each at its place in the list. `key` is where the owner stores the list and `count` where the list stores its items; `read` is the reader of a list that is reached through wrappers, or the wrapper whose content the list shows.

### `packages/common/src/utils.ts::ownedList`

The data of the list an owner stores, read from its tree when the owner stores a coordinate; `undefined` when there is none.

### `packages/common/src/utils.ts::listLength`

How many items a list has, counted in its data under `count`, or asked of its view for a list of an arena.

### `packages/common/src/utils.ts::refuseSeparator`

`refuseSetting` for a separator, whose wrong value it also gives the kind's name, where the engine at work knows one.

### `packages/common/src/utils.ts::refuseSetting`

Throws the refusal of a separator or delimiter a list can't have, and names those it takes. Generated builders, setters and drafts call it behind their own test, in every engine mode, so a list that passes pays for no call.

### `packages/common/src/utils.ts::refuseLoneDelimiter`

Throws the refusal of a `Delimiter.None` on a list of one item that always spells its separator, as python's `x,`, rust's `(x,)` and typescript's `| A` do: without the separator the text is another kind. Generated builders and setters call it behind their own test, so a list that passes pays for no call.

### `packages/common/src/verify-structure.ts::checkHoisted`

Checks the values given to a hoisted slot against the kinds its structure row names for that property, refusing a node of another kind with the strict factory's message.

### `packages/common/src/verify-structure.ts::checkFinal`

Checks a list whose last element has a fixed kind. A `final` row entry gives the kinds the last element must be (`last`) and the kinds the elements before it may be (`rest`). It throws when the list is absent or empty, when the last element is a node of a kind outside `last`, and when an earlier element is a node of a kind outside `rest`. An item without a numeric `$type` is skipped.

### `packages/common/src/verify-structure.ts::rejectNonNode`

Refuses a value in a node-only slot that is not a node. A list is walked item by item, and an item that is itself an array throws, because a list holds nodes. A function, boolean or symbol throws the strict factory's message, which names the expected form and points to the default engine's builder for loose input. Any other value is returned unchanged.

### `packages/common/src/verify-structure.ts::requireScalar`

Checks a scalar slot (a boolean, a kind id or a text) when it is set. A value that is neither absent nor `null` must satisfy `holds`, or it throws `<label>: takes <expected>, not <the value>`. Absent and `null` values pass, since the required check already covers them.

### `packages/common/src/verify-structure.ts::rejectForeignKind`

The kind check for a node-only slot. Each object value, a node or a coordinate, which carries its node's kind, must be a member of one of the slot's kinds, as decided by the kind membership table; an array is walked item by item. A coordinate is checked because object storage stores a parsed node a builder was given as one; the parser itself never puts a kind into a slot its row doesn't list, so the children an edit leaves alone pass. A node of another kind throws `<label>: a strict factory takes <expected>, not a node of kind <n> (<name>); the slot admits <name> / <name> / …`, the names the engine's `kindName` gives (a membership with no `nameOf` leaves the parenthesis out and lists ids). `<expected>` is the row's text, shared with the bare-text refusal; the admitted kinds are the slot's own, so a slot of leaves lists them all, not only its default leaf's builder.

### `packages/common/src/verify-structure.ts::describeValue`

How a scalar slot's value is named in a `requireScalar` message: a number as `kind id <n>`, a string as its quoted text, and anything else by its `typeof`.

### `packages/common/src/verify-structure.ts::verifyNode`

Checks one object node: its row (`checkRow`) when its `$type` has one, then each slot value whose key does not start with `$`, through `verifyBuilt`. The node joins `seen` last, after everything under it has passed.

### `packages/common/src/verify-structure.ts::verifyBuilt`

Walks one slot value. An array is walked item by item. A node is verified only when it holds no parsed tree (`treeTokenOf`); an untouched parsed node, a coordinate or an object already in `seen` is skipped, and a non-object passes.

### `packages/common/src/verify-structure.ts::slotInput`

The values a builder's arguments give one slot: the config key for a slot that arrives by key, else the list items as the generated builder finds them (`listInput`). The hoisted-kind check and the fold placement check read a slot's values through it.

### `packages/common/src/verify-structure.ts::placementMisfit`

The run-time half of a fold position: why a node of the fold `[fold, held]` names, stored at a slot or held by a narrowed read, does not fit one of the grammar kinds `held` names, read through the fold row's `narrowings`, or `undefined` when it fits. Anything else placed there (another kind, text) is not its concern; a coordinate, which object storage stores for a parsed node, is read first (`NamedMembership.view`). The reason names the grammar kinds, the fold and the first read that does not fit; `checkRow` throws it after the slot's label (`field_declaration.type: holds scoped_type_identifier, which this qualified_identifier is not: its name holds super`), and `readMisfit` gives it under the read that holds the node, so a nested misfit names each step. It runs on what a builder or a setter stores, so a positional argument and a `$with` value are checked as a config key is, and only in the `'runtime'` mode; the types refuse the same placement at compile time.

### `packages/common/src/verify-structure.ts::readMisfit`

Why one read of a placed fold node does not fit a narrowing, or `undefined` when it does. The read goes through the node's accessor, so it is the same in object and arena storage; an absent read fits unless the grammar kind requires it, an empty list is refused where it does, a list of more items than the read's fifth element gives is refused, and each item of a list read, a node or a kind id, must be a member of one of the admitted kinds. A read that names folds of its own (its fourth element, a list of `[fold, held]`) also places each node of them it holds (`placementMisfit`), so a narrowing whose slot holds another narrowing of a fold is checked at every depth.

### `packages/common/src/arm-check.ts::checkArms`

A structure row's `arms` checked against one node's stored values: every slot the node fills (`fillsSlot`) is held by one arm, and that arm's needed slots are among them. Otherwise it throws, naming the kind, the slots filled (or, when none is, every slot the arms hold) and each arm's held and needed slots. It is the runtime side of the `ArmRows` build types: a build that fills two arms of a choice, or no arm of a choice whose every arm needs a slot, is refused as a missing required slot is. A `$with` setter's rebuilt node is checked the same way, so an edit that leaves a node in no arm is refused under run-time verification, and is written as given otherwise. `checkRow` runs it last.

### `packages/common/src/arm-check.ts::fillsSlot`

Whether a value fills its slot: any value but undefined, null, `false`, a count of 0 and an empty list. A builder stores an absent list as `[]`, and a flag that is off and a count of 0 hold no token, so none of them puts the node in an arm. `checkArms` reads it on stored values. A generated setter reads it on the value it is given: only a value that fills the slot clears the slots of the other arms.

### `packages/common/src/verify-structure.ts::NarrowingRead`

One read of a fold's narrowing as the structure table holds it, `[accessor, kinds, required, fold?]`, taken from `@semmetree/types`' `StructureRow['narrowings']`: what `readMisfit` checks.

### `packages/common/src/equals.ts::nodeEquals`

Every node literal names it as `$equals`, the one test of whether two views are one node: each route makes a new view, and only a holder's cache keeps one. A copy of a node (a spread, `Object.assign`) still names the original (`originalOf`), so it equals nothing but itself, and a node does not equal it. Two views of one stored object are equal, which decides for built nodes of object storage. Else it compares what each view already carries: the tree (the token every read object holds, `treeTokenOf`, which for arena storage is the engine's arena token; else a built arena node's `$tree`), the kind, and the chunk words view an arena view carries (`$words`: a record view's own chunk, a leaf's holder's; absent off an arena) first, then the address: a record view's `$at`; a placed arena leaf's site (`$site`, `sameLeafSite`; a leaf builder's literal has no address); a read node's coordinate (`$node`, with `$site` for a node a cell names, or the tree handle for an object read). An alias envelope and its content differ by kind, so they are never equal. A node with no tree (a built object node) or no address equals only the views of its own data, and no node equals a value of another engine, or a value that is not a node (one whose `$equals` is not this function), an object carrying a node's address fields included. In arena storage a matched address must also still be held (`liveView`, `leafIsLive`, `Arena::holdsView`), so a view of a released record, a freed chunk or a disposed engine equals only itself; it never throws. A view read before an `$update` changed its tree equals only itself there as well. Object-storage equality ignores expiry: two views of one released site still agree, and so do two views of a node an update left as it was. A chunk number comes back once its chunk is freed, and a freed chunk's words view is never a later chunk's, so a view kept past the free never equals the node a later chunk holds at its address.

### `packages/common/src/equals.ts::originalOf`

The node a view was made as: itself for a view, the original for a copy of one. A view's `$trivia` holds it as the receiver of its members, which a copy shares, and a view with no `$trivia`, a comment's, holds it under `SELF`. So a node with trivia stores nothing of its own for equality.

### `packages/common/src/equals.ts::liveView`

Whether an addressed view `nodeEquals` matched is still live in arena storage: the record at `at` in the chunk `allocation` names, asked of the view's arena (`Arena::holdsView`), found through its tree or, for a parsed leaf that keeps its place on a coordinate, through its tree token. A view with no arena, an object-storage view, is live: object-storage equality ignores expiry.

### `packages/common/src/leaf-literal.ts::leafLiteral`

What a leaf builder returns in either storage: a literal (`LeafLiteral`) of the leaf's kind and text. It keeps the engine handle it was built under (the current build scope's unless one is given; an arena reading a side entry gives its own). It holds no trivia and has no address, but it notes the first place a builder of its own engine puts it in (`notePlace`), which its `$update` writes into. Its `$text` is a placed leaf's (`leafText`), which answers a literal's own text (`LEAF_TEXT`) before any arena read, so a read site that meets literals and views calls one function. A builder places it as it places the leaf's text: arena storage interns the text into the holder's cell, object storage stores data of the leaf's kind and text (`placeSlot`), and what is read back is a view of that place. Trivia is written through the leaf read back from its holder, at that place only.

### `packages/common/src/leaf-literal.ts::leafText`

The `$text` of a built leaf, a literal (`leafLiteral`) and a placed leaf's view in arena storage alike. A literal answers its own text (`LEAF_TEXT`). A view answers the text of its TextRef (`Arena::textOfBuilt`). When the arena's release count (`Arena::releaseCount`) differs from the view's (`RELEASE_COUNT`), it first asks `refuseReleasedLeaf`, which finds its holder live and restamps the count. The read makes that count test itself, so a read with no release since makes no call before its text. The miss reads the text on its own branch rather than rejoining the read after the call. `refuseReleasedLeaf` is an imported function, so V8 compiles the call even when no miss has run yet. A read that rejoined after it would have to check the leaf's, the arena's and the built text's shapes again on every read with no release since. Literals and views share the one function so that a read site meeting both calls one `$text`.

### `packages/common/src/leaf-literal.ts::LeafLiteral`

A leaf literal (`leafLiteral`): the public members (`@semmetree/types`' `LeafLiteral`), with its text and engine handle under symbols. `$type` and `$text` are its own members, since node data is read from own keys and `$text` among them marks a leaf; `$render`, `toString`, `$engine` and `$update` stand on the prototype, which makes a leaf smaller and faster to build than own members would, and a leaf is built for every name and literal a builder places.

The place it notes is in three private fields rather than one object, so noting it allocates nothing, and private rather than under symbols, so two leaves of one text are as equal for a comparison of members whether or not they were placed. The functions that read and write them (`placeOf`, `isPlaced`, `notePlace`) are assigned in the class's static block, the one place that can reach the fields. The leaf isn't frozen: freezing cost more instructions than the note does.

### `packages/common/src/leaf-literal.ts::LeafLiteral::constructor`

Writes every field a literal has, in one order, so all literals share one shape. The place starts empty.

### `packages/common/src/leaf-literal.ts::LeafLiteral::$render`

The leaf's text as the engine it was built under renders it. A literal built with no engine throws, as a node with none does.

### `packages/common/src/leaf-literal.ts::LeafLiteral::toString`

What `$render` gives, so a string that takes the literal takes its text. A placed leaf's `toString` does the same.

### `packages/common/src/leaf-literal.ts::LeafLiteral::$engine`

The engine the literal was built under, or `undefined` when it was built with none.

### `packages/common/src/leaf-literal.ts::LeafLiteral::$update`

`leaf.$update(callback)`: hands the leaf to the editors of the engine it was built under (`editorsOf`), whose `draftUpdate` tells it from a node of a tree (`updateLeaf`). Reads never ask for the place, so `$text` and `$render` answer from the leaf's own text whatever happened to a tree it was put in.

### `packages/common/src/leaf-literal.ts::LeafPlace`

The first place a leaf literal was put in. `holder` is where the route to it goes on upwards: the start of the record that holds it (`RouteRoot`) in arena storage, and the holder's link (`ObjectLink`) in object storage. `at` and `item` name the slot there, a cell's word or a storage key, as a link does. After an `$update` of the leaf itself `holder` is the start of the changed tree and `at` the whole way down from it, so the next `$update` needs no other lookup.

Neither holder reaches what the tree stores: a start holds its root's data weakly (`ObjectStorage::keep`), so a leaf that is kept keeps no tree.

### `packages/common/src/leaf-literal.ts::placeOf`

The place a leaf literal has noted, or `undefined` for a leaf that was never placed. The place it names may be gone since: the storage's `leafRoute` finds out.

### `packages/common/src/leaf-literal.ts::isPlaced`

Whether a leaf literal has noted a place. Both storages ask at each placement of a leaf, so only the first one is noted, also once its place is gone.

### `packages/common/src/leaf-literal.ts::notePlace`

Notes a place in a leaf literal, or with no holder takes the note back, as a build that fails does (`#settleNotedLeaves`).

### `packages/common/src/handle.ts::isLeafLiteral`

Whether a value is a leaf literal, a leaf builder's result (`leafLiteral`): it carries `LEAF_TEXT`. A view of a placed leaf is not one. It sits with the handle guards so that engine admission (`admitChildren`), which takes a literal from any engine of its language, imports it without a cycle.

### `packages/common/src/handle.ts::LEAF_TEXT`

The symbol a leaf literal keeps its text under; the mark `isLeafLiteral` tests.

### `packages/common/src/handle.ts::RELEASE_COUNT`

The arena's release count (`Arena::releaseCount`) a view last passed the release check at (`Arena::refuseReleasedRead`): a leaf's, which its maker (`LeafMaker`) stamps with the count its holder was read live at; a parsed leaf's coordinate's, which `parsedLeaf` stamps with the count its caller passes; and a record view's slot cache's (`$cache`), which `cacheOf` stamps when it makes the cache. While the arena's count equals it, no release that can free what a view names was queued and no engine disposed since, so a placed leaf's text (`leafText`), `refuseReleasedLeaf`, a parsed leaf's text (`parsedLeaf`), `liveWords` and `Arena::refuseReleasedView` skip the check; when it differs they check, and a pass stamps the current count.

### `packages/common/src/handle.ts::WithMembers`

A `$with` object as a shared setter function receives it: the node it belongs to (`Received`).

### `packages/common/src/handle.ts::setterOf`

The language's setters, as an engine's handle carries them (`withNode` of `factories/setters.ts`). A node with no engine has none and is refused (`NOT_EDITABLE`). Reaching them through the handle keeps the modules that hold the nodes from importing the setters, which import those modules.

### `packages/common/src/handle.ts::calledOn`

The node a member was called on, or a refusal that names the member when it was called without one: `const update = node.$update; update(…)` is refused as `$update was called without its node; call it on its node: node.$update(…)`. Every member that needs its node says it in these words: `receiverOf` for the members of `$with` and `$trivia`, which find the node under `RECEIVER`, and `$update` and `$withEdits`, whose node is `this`. The node is brought up to the root it now stands in first (`resolveRoot`).

### `packages/common/src/handle.ts::receiverOf`

The node a member of `$with` or `$trivia` belongs to: the one held under `RECEIVER`, refused as `calledOn` refuses when the member was called without it.

### `packages/common/src/handle.ts::NOT_EDITABLE`

The refusal of a `$with` on a node that has no engine, such as one a raw builder made outside any.

### `packages/common/src/utils.ts::callSetter`

Runs one setter of a `$with` object: its receiving node (`receiverOf`, which refuses a setter called off its object), the setter's name and its arguments, passed to the language's setters, which the node's engine carries (`setterOf`). Every node of either storage names the same setter functions, so what an edit does is written once.

### `packages/common/src/utils.ts::handleUpdate`

`node.$update(callback)` on every node of both storages, a placed or parsed leaf included: the node it was called on (`calledOn`), handed to its engine's `updateDraft` (`editorOf`). It returns nothing. A leaf built on its own has a member of its own (`LeafLiteral::$update`), since it carries its engine itself.

### `packages/common/src/utils.ts::handleWithEdits`

`node.$withEdits(callback)` on every view and record handle that has a `$with`: the node it was called on (`calledOn`), handed to its engine's `withDraft` (`editorOf`), which returns a changed copy of its own, or the node itself when the callback wrote nothing. One function shared by every view, as `$update` is, so `$with` stays the plain object of setters it was and two views of one node stay deep-equal. A leaf has no such member, nor a `$with`: it has `$update` only.

### `packages/common/src/utils.ts::triviaWith`

`node.$trivia.with(sides)` on every node with slots: a `withDraft` whose callback hands `sides` to the edit (`DraftEdit::setSides`), so a side that is absent or `undefined` writes nothing, `$trivia.with({})` returns the node itself, and an empty array clears a side as an edit. A leaf has no such member: a copy of a leaf holds no comment, so its sides change through `$update`. It copies its receiver, so code that builds a tree and then comments it uses `$update`, or comments the small node before it is placed.

### `packages/common/src/utils.ts::withSidesOf`

`built` with the comments of `from`, for a slot that turns a node into another kind: java's `scoped_identifier` at a type slot becomes a `scoped_type_identifier`, and a comment on the name stays. Without comments it returns `built` itself. The comments of the parts need nothing, since the parts are placed as they are. In a callback `built` is a construction, which keeps the comments until it is placed (`DraftSession::withSidesOf`).

### `packages/common/src/name-parts.ts::shownName`

An argument as the refusal of `nameOfParts` shows it.

### `packages/common/src/name-parts.ts::nameOfParts`

Builds a qualified name from two names or more, the left end first, for `build.identifier('A', 'B', 'C')` in the portable API and in the direct one. `joined` is the language's builder of a qualified name. Each name is a text or a node of one of `kinds`; any other argument is refused by its position, so the index that `names.map(build.identifier)` passes is never read as a name. `most` is the number of names that fit.

### `packages/common/src/handle.ts::LeafMaker`

A grammar's maker of one kind's leaf views, which codegen emits per kind (`leafMakerLines`). Given the tree handle, the built text of the leaf's `TextRef`, the leaf's site in its holder, its holder's chunk's allocation identity, the arena's release count and its holder's link, it makes the view, whose `$textRef` is that built text. The arena calls it for a leaf a cell names (`Arena::leafAt`).

### `packages/common/src/handle.ts::SELF`

The member under which a view with no `$trivia` holds itself, set right after its literal is built (`node[SELF] = node`). A view with trivia needs none, because its `$trivia` names it (`RECEIVER`): a second store would give each view a property array outside its literal, 170 to 240 bytes an item of a list. `nodeEquals` tells a node from its copy by either (`originalOf`).

### `packages/common/src/handle.ts::LINK`

The member under which a parsed leaf's coordinate holds the last link of its route: the link of the record its `$node` names (`RoutedCoordinate`). Every other view holds its link as `$link` (`Routed`). A symbol here because the coordinate is node data, whose plain keys cross to native and into copies.

### `packages/common/src/handle.ts::Link`

One holder on the routes of the children it hydrates: the holder's own last step (`link`, `word`, `item`), its address with its chunk's allocation identity, what its children are read under (`read`: the identity of a read, or `BUILT_OWNER`), and the route's root. A holder makes one at its first child hydration and all its children share it (`holderLink`), so a cached accessor read makes none; a root's is its own start (`RouteRoot`). It holds addresses, never a view, so a child kept past its parent keeps no parent view alive.

### `packages/common/src/handle.ts::RouteRoot`

What a route starts at: the link of a root's own record. `root` names itself while the root stands alone. `read` is the read's identity for a parse's root, stamped when `Arena::parse` makes the view, so an old root view never takes the identity of a later read at its address; a built root names `BUILT_OWNER` instead. `scope` is the commit scope the root was made in, 0 outside any.

Placing the root in a holder writes the place into this same object: `link`, `word` and `item` become the step from the holder, and `root` becomes the holder's root. The root's handle and every view read from it before hang on this object, so their routes lead on into the holder's tree, and nothing walks the subtree to say so. An `$update` that writes a staged record over a live one moves the staged record's start to the live address (`at`, and the `allocation` of its chunk) at the commit.

`owner` names what the root's tree is now, once an `$update` replaced what the root held or its handle went to a copy of it (`TreeOwner`). `layout` is the parsed root view's layout: the update clears its coordinate, so a root handle stops answering for source its tree no longer is.

### `packages/common/src/handle.ts::Routed`

The members a view's route occupies.

- `$link`: the link its holder made (`Link`), or a root's own start (`RouteRoot`), which it keeps when it is placed. A built root that no record was placed in and no child was read from holds a frozen start (`at` -1) the roots of its commit scope share. `null` marks a view no route reached, which `Arena::readOfView` refuses. A parsed leaf holds its link in its coordinate instead (`RoutedCoordinate`).
- `$cellWord`: the word of the cell its holder names it by. `OWN_LINK` says that `$link` is the node's own start, and `NO_STEP` that nothing says which cell it is. An entry of a side holds the side instead, as `-2` less the side's key (`siteKey`, or the side's code for the holder's own side), so no side reads as a cell.
- `$item`: its item index in its holder's slot, 0 for a one-cell slot, or its index among a side's entries; `-1` for a root.

An object-storage node keeps a link of another kind under `$link` (`LinkedObject`).

They are string keys, declared beside `$at` in every view literal, because V8 defines each member of a literal after its first computed key one at a time: symbol keys made a deep read 15 to 27% slower. `HANDLE_FIELDS` keeps them out of a node's data. An arena view holds `null` or `-1` in one with nothing to say, never `undefined`, so views reached alike have equal members.

A record view's slot cache holds, also as `$link`, the link the view makes for its own children (`holderLink`).

### `packages/common/src/handle.ts::RoutedCoordinate`

A parsed leaf's coordinate as the holder of its route: a parsed leaf is node data with no handle fields, so its link lies in the coordinate its record view stamped (`parsedLeaf`), under `LINK`. Its cell word and item are the coordinate's `$site`.

### `packages/common/src/handle.ts::BUILT_OWNER`

What a link says in place of a read's identity (`Link.read`) when its holder is a builder's record or one an edit made: nothing under it belongs to a read, also a record that stands as its read left it. Such a record has its bytes and its content and no place in a source, so what asks for one, a query, a position or a snapshot of a parsed tree, is refused under this route as it is for a built node. Every other route names its read, a side's among them: a read's side holds only what its own parse placed there.

### `packages/common/src/handle.ts::RouteStep`

One step down a route: item `item` of the slot a kind stores under `key` (-1 for a slot of one value), or entry `item` of a `side`. Both storages name a step this way, so a draft follows a route without knowing how its tree is stored.

### `packages/common/src/handle.ts::TreeOwner`

What stands for one tree while its root is replaced: `start`, the start of the routes into what it holds now, and `follow`. A root gets its owner at its first `$update`, or when its handle goes to a copy of it (`Arena::place`); any other tree has none. A view is of an earlier state of its tree when its route's root is not the owner's current one (`isReplaced`). An owner holds no root handle, so a view never keeps one alive.

An owner with a `refusal` stands for no tree any more: the root was released, or belongs to what a callback returned. The refusal is the text a use of the root is refused with.

### `packages/common/src/handle.ts::TreeOwner::follow`

Makes a root handle a view of what its owner holds now, in place, so the reference a caller has stays the root of the tree.

### `packages/common/src/handle.ts::endRoot`

Makes every view of a tree out of date for good: the owner `ended` stands for its root from now on, and a use is refused with `ended.refusal`. `last` is the start its latest root has. A tree that was updated has an owner already, which views of earlier states name as well, so that one is changed in place. `follow` is what a root handle still does when it is next used, for a storage in which it reads on.

All roots that end the same way share one owner, so a release makes no object.

### `packages/common/src/handle.ts::RELEASED_ROOT`

The refusal of a root that was released, by its caller or with the commit scope it was made in, in object storage. In arena storage its memory is gone, and every read of it is refused as well (`Arena::refuseReleased`).

### `packages/common/src/handle.ts::RETURNED_ROOT`

The refusal of the handle a callback of `render` or `create` had of the root it returned (`Arena::attempt`), in either storage.

### `packages/common/src/handle.ts::giveOwner`

Gives the start of a root that was replaced its owner, and counts it. While the count is 0 this process has replaced no root: no view can be out of date and no handle has anything to catch up with, so `isExpired`, `refuseExpiredLink` and `resolveRoot` answer without looking at a link. That is why every owner a start is not the current one of has to be given here.

### `packages/common/src/handle.ts::replaceStart`

Puts the start `next` in the place of the start `start`. Both have one owner from then on, which names `next`, so the views of either lead to it. `follow` goes into an owner made here (`TreeOwner::follow`). Both storages replace a root this way.

### `packages/common/src/handle.ts::ObjectRoot`

What a route starts at in object storage, one object for each root. `link`, `key`, `item` and `root` say where the root stands: nowhere (`null`, and `root` names itself) or at a step below its holder. Placing the root writes the place into this object, so its handle and every view read from it before lead on into the holder's tree, and nothing walks its parts to say so.

`held` is the root's data: strongly for the rest of the run that made or read the root, then through a `WeakRef` (`ObjectStorage::keep`). `heldAt` is the root's place in the storage's list of what to let go of then. `owner` names what stands for the root once an `$update` replaced what it held or its handle went to a copy of it (`TreeOwner`). `born` is when it was made, which says whether it belongs to the commit scope that is open; -1 marks one that belongs to no scope any more, as a released root. `read` says that the root is what a parse returned, unchanged: an edit puts a new start in the place of this one (`replaceStart`), so nothing has to change it (`treeStandsAsRead`).

It names no view, so a child kept past its root keeps nothing else that was read of the tree.

### `packages/common/src/handle.ts::ObjectLink`

The route of one object-storage view: its last step (`RouteStep`), its holder's link (`link`, `null` for a start) and the root it starts at. A view gets its link when it is made, and keeps it.

### `packages/common/src/handle.ts::LinkedObject`

The member an object-storage node keeps its route in, under the key an arena view keeps its link (`Routed`): its link, a root's own start, or `null` when no route reaches the node. It is a string key written before the first symbol key of every node literal, for the reason `Routed` gives.

### `packages/common/src/handle.ts::isObjectNode`

Whether a value is a node of object storage: a view with data behind it (`[INPUT]`). Stored data, a coordinate, a leaf literal and an arena view are none.

### `packages/common/src/handle.ts::dataOf`

The data an object-storage view shows, or the value itself when it is no such view. What is known about a node beyond its slots (the tree it holds, that a read produced it, its place in its source) is kept on this object or by it, so every view of a node agrees on it.

### `packages/common/src/handle.ts::isReplaced`

Whether something else has since taken the place of what a route's root held: what an `$update` made of it, or the copy its handle went to.

### `packages/common/src/handle.ts::heldRootOf`

The root of the tree a link belongs to: up from the link's own root through every holder that root was placed in since.

### `packages/common/src/handle.ts::isExpired`

Whether the view a link reached was read before an edit changed its tree, or the tree of a holder its root was placed in since. It looks at no link while no root was replaced (`giveOwner`).

### `packages/common/src/handle.ts::refuseEditedLink`

Refuses a route of object storage once an edit replaced the root it leads to, and lets one through whose tree was only released: such a tree's nodes still hold their data, so a query over it goes on (`query.ts::refuseEnded`). The start of a released tree is marked by `born`, and one an edit replaced keeps the count it was made at.

### `packages/common/src/handle.ts::refuseExpiredLink`

Refuses a view reached by `link` once its tree changed, or ended, in the words its owner has for that (`TreeOwner`). An arena read asks it where it already checks for a release, and only when the release count moved, which an update makes it do, so a read with nothing released since costs nothing more. An object-storage read never asks it: such a view reads on from the data it holds, and only an edit refuses it.

### `packages/common/src/handle.ts::rootChanges`

How many roots an edit has replaced and how many have ended since the process started, over all trees. It never falls. A walk that saw no change of it since its last check knows that its own tree has not been edited, so a hit costs one comparison (`query.ts::hydrated`).

### `packages/common/src/handle.ts::refuseExpired`

`refuseExpiredLink` for a view in hand. A root handle catches up with its owner first (`resolveRoot`), so it is never refused.

### `packages/common/src/handle.ts::isExpiredView`

`isExpired` for a view in hand. A root handle catches up with its owner first (`resolveRoot`).

### `packages/common/src/handle.ts::resolveRoot`

Lets a root handle catch up with its owner. A tree can be updated through any of its views, and the update holds no handle it could write to, so the root learns of it when it is next used: everything that takes a node from a caller asks this first. It does nothing for any other view.

### `packages/common/src/record-cell.ts::TextRefFormat`

A TextRef head's split and its two reserved length values, as `cellFormatOf` reads them from the addon's `TEXT_REF_LENGTH_BITS`, `TEXT_REF_WHOLE` and `TEXT_REF_EXTENDED` (napi consts over `arena::text_ref`): the head is `kind | length`, the length field `lengthBits` wide; a whole string's length field is `whole`, and an extended slice's is `extended`.

### `packages/common/src/record-cell.ts::sideFieldWords`

The words one field of a side record takes at `at`: a fixed field its format's count, and a span field the words of the TextRef that starts there (`textRefWords`), a whole TextRef or a slice, read from its head word. `sideFieldOffset`, and `sideListSettingOffset` in `side-next.ts`, sum it over the fields ahead of the one they find. Refuses a span field whose head lies past `words`.

### `packages/common/src/record-cell.ts::sideSiteRow`

The row the side record at an address holds for one site, found by the site's key (`siteKey`); `undefined` for none. It binary-searches the sites over the record's words, since native keeps them in key order (`RowFields::set_site_row`), and decodes no other site. A placement that copies the sides of many leaves of one wide read's record so reads each leaf's row in logarithmic time, where decoding every site per leaf (`decodeSideRows`) made it quadratic. `Arena`'s `#placedRow` reads a site's row through it.

### `packages/common/src/record-cell.ts::sideRowsHead`

The fields of a side record of rows before its sites (`next`, the record under the rows, and its own node's leading, trailing and inner rows) and where its sites start and how many it keeps; `undefined` for no side record, or one that holds no rows. Decoding the head reads only those words, so a caller that needs several of a record's facts (the record under its rows, a site's row) decodes it once and reads each from the head.

### `packages/common/src/record-cell.ts::siteIndexIn`

The index of the site whose key is `key` among a decoded head's sites, which it keeps in key order; −1 for none. Given `near`, an index found before, it first tries that site and the sites on either side of it, then binary-searches. A run of leaves placed from one holder in order, forwards or backwards, finds each leaf's rows next to the last one's, so `Arena.leafTextRef` passes the index it last found during `placingLeaves`.

### `packages/common/src/record-cell.ts::siteRowIn`

The row for the site whose key is `key` among the sites of a decoded head (`sideRowsHead`), found by `siteIndexIn`; `undefined` for none. `sideSiteRow` is the same search over the head it decodes.

### `packages/common/src/record-cell.ts::SideRowsHead`

A decoded side-rows head: the rows' fields as `SideRows` has them without the sites, the `count` of sites, and the words `table` holding them from word `at`.

### `packages/common/src/text-ref.ts::TextRefFields`

A TextRef as JavaScript reads it: its kind, its pool entry's address, the offset of its first byte in the entry (0 for a whole string), and its length, `undefined` for a whole string, whose length is the entry's.

### `packages/common/src/text-ref.ts::textRefWords`

The words a TextRef takes, from its head: 2 for a whole string, 4 for an extended slice, 3 for any other slice.

### `packages/common/src/text-ref.ts::decodeTextRef`

The TextRef at word `at` of `words`, by the head split and reserved lengths the addon exports (`TextRefFormat`). It reads what the Rust codec (`arena::text_ref::TextRef::write`) writes; the two read the same shared fixture, `text-ref-forms.json`. A `length` of `undefined` means a whole string, so a TextRef cut off before its length must not answer one. A missing word, an entry at address 0 and an extended length that the head itself would hold are refused, as native's `TextRef::read` refuses them. The reason is put into words elsewhere (`malformedTextRef`): this function runs for every leaf and every span, and stays small enough for the optimizer to take it in where it is called.

### `packages/common/src/portable/slot-values.ts::asList`

A slot value as a list: the list itself, one item, or nothing.

### `packages/common/src/portable/project-values.ts::presentValue`

A slot value, or `undefined` for a null or an empty list, which a read leaves out.

### `packages/common/src/portable/project-values.ts::spelledToken`

A token of the given kind, as a kind id or a node, as its text; anything else unchanged.

### `packages/common/src/portable/slot-values.ts::presentItems`

A slot value as its items, without nulls.

### `packages/common/src/portable/slot-values.ts::keywordsRead`

How often a keyword slot holds its keyword, from the value its accessor returns: once for a flag that is set, never for one that is not, and a count itself, so python's `..` in `from ..a import b` is two dots. Both JavaScript readers of a plan's values expand a keyword slot by it, as the native walk meets each token.

### `packages/common/src/portable/slot-values.ts::keywordItems`

A keyword slot's values: a `PresentKeyword` for each time the slot holds its keyword (`keywordsRead`).

### `packages/common/src/portable/project-values.ts::unfit`

What an opener returns for a value its seats take neither as it is nor through a container.

### `packages/common/src/portable/project-values.ts::listed`

What an accessor of a container read, as a read of the container gives it: nothing is an empty list where a seat takes many items, and `undefined` otherwise.

### `packages/common/src/portable/project-values.ts::openedIn`

What a container holds, opened further: each item of a list through `openedOr`, a lone value by the opener alone, so a container whose one value fits no seat is `unfit` itself.

### `packages/common/src/portable/project-values.ts::openedOr`

An item opened, or the item itself where the opener finds it `unfit`. The slot then holds the item raw, which its reader keeps as a kind no path claims.

### `packages/common/src/portable/project-values.ts::unreadIn`

The first slot an unread check names among the nodes of a value, or `undefined`. Texts, kind ids and keywords are no nodes and are passed over.

### `packages/common/src/portable/project-values.ts::tokenIn`

Whether a slot holds a keyword of the given kinds. The read asks it of the keywords no claim accounts for, in a slot that holds other content too (`PortableBuildArm::unreadTokens`).

### `packages/common/src/portable/project-values.ts::severalIn`

Whether a slot holds more than one item of the kinds a one-value route takes, so that the read would keep the first and drop the rest.

### `packages/common/src/portable/project-values.ts::leafText`

A node of one of the leaf kinds as its text; anything else unchanged.

### `packages/common/src/portable/project-values.ts::factAt`

A held fact as the structure records it: the index of the container item that spells it, with its spelling when exactly one text spells it. `undefined` when no item does.

### `packages/common/src/record-view.ts::treeOfNode`

The tree a node was read from or built into, `undefined` for a node with neither.

### `packages/common/src/record-view.ts::holderLink`

The link `holder`'s children are reached through, made at the first child hydration (`Arena::linkOf`) and kept in the holder's slot cache, so it goes when a release drops the cache.

### `packages/common/src/record-view.ts::linkUnder`

The link what lies under `node` is reached through, its sides' entries and a query's hits: a record view's link as a holder (`holderLink`), or the link a leaf holds, since a leaf has no record to make one from.

### `packages/common/src/record-view.ts::recordOf`

The address of the record a view names, for a root handle the one its owner holds now; `undefined` for a value that is no record view. To ask only that, `isRecordPosition` does.

### `packages/common/src/record-view.ts::carryRoute`

Gives `to` the route `from` holds, and returns it: for a tool that copies read data by its string keys and still renders the copy, as the validator's materialization does. A node that is no record view leaves `to` as it is.

### `packages/common/src/record-view.ts::routeReadOf`

`Arena::readOfView` for a caller that has a node and not its arena; `undefined` for a node no arena holds.

### `packages/common/src/stored-slot.ts::WrapNode`

How a hydrate turns a native node into its kind's node: the storage's `viewNode`.

### `packages/common/src/stored-slot.ts::isTypedNode`

Whether a node is typed: it carries the methods `withMethods` attaches, so a wrap or a builder produced it.

### `packages/common/src/stored-slot.ts::hydrateWith`

One stored value as an accessor returns it: a coordinate read `depth` levels down (one when absent) and hydrated as the node it reads as, a native node wrapped, and anything else (a wrapped node, a kind id such as a unit variant's, a boolean, text) as it is.

### `packages/common/src/portable/project-values.ts::erred`

Whether a parsed node is an error or holds one: its own kind is the error kind, a side of its trivia holds an error node, or the parse recorded a missing node at its span. A part of a tree an edit changed has no span, so a word the parser added to it is not seen; an error node is, since it stands in a side.

### `packages/common/src/portable/project-values.ts::kept`

A node a read leaves as the node, with the reason it did, told to the carried callback when the caller gave one.

### `packages/common/src/portable/project-values.ts::keptWhole`

Reads a node held by a container. Where the container holds something beside the node, such as python's decorators, typescript's labels or rust's attributes, and the node comes back carried, the container is carried in its place with the same reason: the carried node alone would render without what surrounds it. The container is also kept, as unread at the slot that holds it, when something it holds does not reach the structure: the element reads as plain text, or as a path that states no such slot. A list with no items is nothing held.

### `packages/common/src/portable/project-values.ts::unclaimed`

The read of a node no arm claims: its text when the position spells text and the node has some, else the node itself, kept as unclaimed.

### `packages/common/src/portable/project-values.ts::spelledText`

A node whose text spells its value: the text where the position takes text, the path with that value where the arm builds from text, else the node kept as text.

### `packages/common/src/portable/project-values.ts::floatFrom`

The number a float's text reads as, decimal or hexadecimal, digit separators left out, or `undefined` when the text is not one or its value lies past the largest double.

### `packages/common/src/portable/project-values.ts::integerFrom`

The integer a digit string reads as in `base` after `affix`, a bigint when `big`, or `undefined` when the text is not one.

### `packages/common/src/portable/project-values.ts::decimalFrom`

The number a decimal's integer, fraction and exponent parts read as; a missing integer or fraction reads as zero.

### `packages/common/src/portable/project-values.ts::exactFloatFrom`

`floatFrom` for a language whose constants are exact (go): the number only where that number, written out, is the value the text spells, and `undefined` otherwise, so `0.1` reads as a number and `1e-400` or forty digits of pi stay the node.

### `packages/common/src/portable/project-values.ts::exactDecimalFrom`

`decimalFrom` under the rule of `exactFloatFrom`.

### `packages/common/src/portable/project-values.ts::joinedText`

The texts joined, or `undefined` when any is missing.

### `packages/common/src/portable/project-values.ts::slotValue`

A route's value as the slot holds it: each item seated by the route's seat function, the results flattened, then one value or a list by whether the slot lists, whether the seats flatten and whether a seat holds many.

### `packages/common/src/portable/project-values.ts::mapped`

A seated value spelled item by item. An erred node is left as it is, so the read of it keeps it as an error rather than spelling it. An element a container sets modifiers on (`Carrying`) is spelled inside it and keeps them.

### `packages/common/src/portable/project-values.ts::templated`

A structure with the holes of a modifier's template filled from the text a slot holds, matched against the template's pattern; text that spells no such modifier throws.

### `packages/common/src/portable/project-values.ts::withRead`

Runs one `project` call with its own record of handed-on nodes, and restores the caller's after, so a `project` made from a carry callback leaves the outer read's record as it was. `project` answers for the node it is given as an owner would: a node erred by itself is kept, a wrapper too, and otherwise the result is `settled`.

### `packages/common/src/portable/project-values.ts::handed`

Records a node handed to a reader, and returns it: the reader that takes it answers for its parse errors. The view itself is the key, since a holder gives the same view of a child each time it is asked; a kind and a span would name no node of a built or a changed tree. `kept` records the node it keeps. A wrapper kind (one with no arm of its own) is never recorded, since its owner opens it, so its owner looks through it.

### `packages/common/src/portable/project-values.ts::settled`

The result of reading a node, or the node itself, kept with reason `error`, when its parse has errors and it used one up: walking its stored slots, stopping at the nodes `handed` recorded, finds an erred node. This is the one place the reader looks for an error in what a node consumed without keeping: a list node replaced by its items, a wrapper, a modifier list, a decorator's holder, the trivia on any of them. `readThrough` is the generated reader's test for the slots an arm reads inside (a preset's or a modifier's child step), by kind and accessor, and is left out where a grammar has none; such a slot holding one value is checked even when that value was also handed on, since its contents went into `$modifiers` or the path, and keeping the value alone would build them twice. A parse with no errors is not walked.

### `packages/common/src/portable/project-values.ts::heldItems`

The items of a list a container holds for its element, each read, with the positions a placed fact took left out; `[]` where the container holds none or there is no container. The generated reader writes it into the structure itself, so a list costs no copy of the structure.

### `packages/common/src/portable/project-values.ts::withHeld`

A structure with the slots a container holds for its element added, for the paths with a held slot that is no list, such as typescript's `label` of a loop: a missing one adds nothing. Each value keeps the shape it was held in.

### `packages/common/src/portable/project-values.ts::itemsUnstated`

A slot's items without the ones that state the node's path or a modifier (`PortableFact`), by their places. A value that is no list, such as a slot left out, stays as it is.

### `packages/common/src/portable/slot-values.ts::textsOf`

The texts of the values that have one.

### `packages/common/src/portable/project-values.ts::blockedBy`

Why a node cannot be read at all: it, or a token it holds, carries verbatim text that was never parsed (`opaque`), or a held token spells a facet the build cannot write (`readOnly`). The generated reader passes the test for the second, a `switch` over the token kinds that have such a facet, and leaves it out where a grammar has none.

### `packages/common/src/portable/project-values.ts::closerTexts`

The texts of the content tokens among a node's items, in order: `closer` is the generated function that gives a token's content text by its kind. A token of another kind, and an empty text, are left out.

### `packages/common/src/portable/project-values.ts::lostIn`

Whether the items of a slot an arm did not read hold meaning the read would drop: a node whose meaningful text is not empty, or, where the path's other claims test the slot (`numbered`), a kind id or the `true` of a slot that holds one optional token. `meaning` is the generated function that gives the text of a kind's meaning facets; a kind it answers `undefined` for, and every kind where it is left out, counts by the node's own text.

### `packages/common/src/portable/slot-values.ts::Carrying`

An element that a container sets modifiers on, with those modifiers. A read of it reads the element and adds the modifiers.

### `packages/common/src/portable/project-values.ts::carry`

The nodes among `found` wrapped as `Carrying` with the modifiers `setsOf` gives for the container `item` and the element; anything else is left as it is.

### `packages/common/src/portable/project-values.ts::contentText`

A node of a lexed kind that only a modifier builds, read as the text its content slot holds (`content`, which the caller read); the node itself when that slot holds no text.

### `packages/common/src/portable/project-values.ts::facetText`

The text of the first value a token's facet slot holds, or an empty text when it holds none.

### `packages/common/src/portable/project-values.ts::commented`

Gives the structure a node read as the comments the direct API holds for it, in `$trivia` with the sides `leading`, `trailing` and `inner`, and returns it. Entries of the grammar's comment kinds only: a side's layout runs are not carried. Each entry is read as any node is, so a comment reads as its `comment.*` structure. A node kept whole, or one that reads as no structure, is left as it is.

Each comment is read once. A node under this one that is read later than the walk took its comments, as the type arguments a Java call reads through its callee are, takes them back (`takeBack`) before it reads them as its own.

It also takes the comments of the nodes under it that neither read as a structure of their own nor were kept whole (`takeConsumed`): a wrapper with no path, a body whose statements the holder holds, a node read as a list or as bare text. What such a node leads goes to the structure its first item reads as, and what it trails to its last item's (`edgeShown`). Where that item is bare text, the comment goes to the neighbouring item on the comment's side and never past the bare one, and to the holder's own `leading` or `trailing` where no neighbour reads as a structure. Trailing comments with no structure or neighbour to take them go to the holder's `trailing` only where they stand in the holder's last part, as in the body of an `if` with no `else`; in an earlier part, as a body an `else` follows, they go to `leading`, so they pass no later part; its `inner` goes to the holder's `inner`. A comment beside a bare token goes to the holder's side of the same name.

A kind the build writes as a plain object, part of the node that holds it, is not read with `commented`: its comments are taken by the structure holding it, as a node read as bare text is. A comment node whose own text the parser read verbatim is kept as the node, not refused.

Where a node refuses a comment before it (`refusedComments`), what its parts would put on its `leading` side stands inside it, and is read as `inner`.

A wrapper a reader opens to one node lends that node its comments (`openedOr`), so a commented name reads in its long form and keeps them. A wrapper opened by its parent and a wrapper read as itself (`project` on a statement) lend the same way; one that has lent then gives only its `inner`, so nothing is taken twice. A wrapper around a mark, such as `=>`, lends both its sides as `leading` to the next node in the same list. A lender's comments are taken once: by the node that read them, else by the walk above.

### `packages/common/src/side-owners.ts::owners`

The nodes that own comments, as the running projection was told them (`readOwned`); `undefined` where it was told none. It stands apart from the portable reader, so an engine that only hands the list in loads nothing else of the portable API.

### `packages/common/src/side-owners.ts::readOwned`

Runs a projection told which nodes own comments (`sideOwnersOf`). With a list, a node's sides are asked for only where the list holds its span, and the walk over consumed nodes skips any node with no listed start inside it, so the work follows the number of comments rather than of nodes; an empty list asks nothing. Without one, every node is asked.

### `packages/common/src/portable/project-values.ts::itemsBySlot`

What a node holds, one list per slot, in the slots' order. A slot that an accessor spells otherwise than it is stored (a keyword's presence, a blank arm) is read through its accessor, and every other one from storage. The reader walks it for the comments of nodes a structure leaves out, and the builder for the children of what it built.

### `packages/common/src/portable/project-values.ts::betweenMarks`

A comment's text as it stands between its marks: without the doc mark its kind's content begins with, and, for a kind that ends at a line break, without that break.

### `packages/common/src/portable/slot-values.ts::ReadNode`

A node as a generated reader sees it: its kind id and any accessor, each typed `any` because the accessors are the kind's own and the reader reaches them by a name its table fixed.

### `packages/common/src/portable/slot-values.ts::isNode`

Whether a value is a node, narrowing it to `ReadNode`, so that a generated reader calls a node's accessors after it. It is `hasKind` itself, at run time one function.

### `packages/common/src/draft.ts::DraftNode`

What a callback's builder returns: a construction of a kind that is no node yet. It is empty and frozen. Its kind, text and slots are in the session that made it, so one kept after the callback reaches nothing. Builders and coercers read a child they are given: its kind, its text, a slot by its accessor and whether it was built. The members on the prototype answer those reads from the session whose builder is running. With no engine in scope they answer `undefined`. In the scope of an engine's own handle, or of another session, they throw, which is what refuses the value to an ordinary builder, setter, render or query. `$engine` always throws, since those ask it whose node this is.

### `packages/common/src/draft.ts::DraftNode::$type`

The kind of the construction, read from the session whose builder is running.

### `packages/common/src/draft.ts::DraftNode::$text`

The checked text of a leaf; `undefined` for a compound or a list.

### `packages/common/src/draft.ts::DraftNode::$engine`

Always throws: whatever asks a node for its engine is about to use it as a node.

### `packages/common/src/draft.ts::DraftData`

What a session keeps for one draft node, told apart by `form`: a leaf (`DraftLeafData`), a compound or list with its slots (`DraftSlotsData`), or an ordinary node with options set over it (`DraftOptionsData`). Each may hold `sides`: the comments a builder given `$trivia` put on the node, which its item takes when it is made.

### `packages/common/src/draft.ts::DraftLeafData`

A leaf's kind and its checked text.

### `packages/common/src/draft.ts::DraftSlotsData`

A compound's or list's kind and its stored slots, under the storage keys a node of the kind has. `given` says when the builder took them (`changeCount`), so that a node among them that is changed afterwards is refused. `sides` are the comments of the name that a slot turned into this kind, which the draft writes on the node it makes.

### `packages/common/src/draft.ts::DraftOptionsData`

A node a builder was given and set options on: an ordinary one, or a part of the draft. The node is kept, not its slots, so its comments and layout are read from it when the value is made into a node. `calls` names, for each option, the builder call that set it (`build.string`), because the option's value is refused only then, after that call has returned. `given` says when the node was given (`changeCount`); an option set later does not renew it.

### `packages/common/src/draft.ts::TextCheck`

Refuses a text in a slot of a new construction that takes none, by the kind's structure row (`textCheckOf`). An engine with the strict builders passes one to each session. Those builders do not turn a text into a node, and the values of a construction are not looked at again before it is made into one, so a text would be refused only then, far from the call. The default builders resolve texts themselves; their sessions have no check and make no call.

### `packages/common/src/draft.ts::draftInScope`

The session whose builder is running, or `undefined`: what a helper that ordinary and draft builds share asks before it would make a node (`withOptions` in `utils.ts`).

### `packages/common/src/draft.ts::GIVEN_ELSEWHERE`

The refusal of a part of a draft that reaches anything but the builders of its own callback.

### `packages/common/src/draft.ts::DraftSession`

The constructions of one callback. It keeps each draft node's data in a `WeakMap`, made on the first construction, and the handle its builders run under. The handle is the callback's own: its `records` are the language's draft builders, so the dispatch of `factories/raw.ts` sends every nested build to them, and it carries none of the engine's middleware or `settle`, which take finished nodes, nor its `admit`, since a draft checks what it is given when it stages a node. It does carry the engine's `admitText` and `admitGroup`: the parts of an optional group are only complete in the builder that derives them, so a draft's builders check them as any other builder does. It reads the engine through the engine's own handle, so disposal reaches it.

It also knows the parts of the draft the callback has been shown, and the item behind each (`show`, `partOf`). Its builders take such a part as a node.

### `packages/common/src/draft.ts::DraftSession::constructor`

Opens a session on an engine's handle with its language's draft builders, for an engine with the strict builders the check of the texts they are given (`TextCheck`), and for one with the default builders the function that makes a slot's value from what its config takes (`resolved`). It allocates nothing for constructions.

### `packages/common/src/draft.ts::DraftSession::build`

Runs one builder call with the session's handle in scope and restores the previous one when it returns or throws. Nothing stays in scope between two calls, and a call the caller's own code makes to `engine.build` meanwhile, from a getter or an iterator, runs under that engine's handle and makes an ordinary node. `call` is the builder's path as the callback wrote it; a builder called from another keeps the outer one's.

### `packages/common/src/draft.ts::DraftSession::building`

Whether a builder of this callback is running, which is when a part of its draft counts as a node. With no engine in scope it is `false`. In the scope of any other handle it throws: an engine's own builder or setter, or a builder of another callback, was given the part.

### `packages/common/src/draft.ts::DraftSession::show`

Records the item behind a view the callback is shown, so that a builder given the view places that item.

### `packages/common/src/draft.ts::DraftSession::partOf`

The item behind a value that is a part of this callback's draft. `undefined` for anything else, a view of another draft included.

### `packages/common/src/draft.ts::DraftSession::describe`

How a refusal message names a part of the draft or a construction: by its text, or by its kind when it has none. `undefined` for any other node, which writes its own text.

### `packages/common/src/draft.ts::DraftSession::sidesOf`

The sides a value given to a builder holds, for a builder that keeps only its content and must refuse to lose them: a part's as the callback left them, those of the node under a value with options set, and `sidesOf` for an ordinary node. A construction holds the ones its config gave it and the ones it took from a name (`withSidesOf`), and no others until it is placed.

### `packages/common/src/draft.ts::DraftSession::withSidesOf`

A construction with the comments of `from`: of an ordinary node, of another construction, or of a part of the draft as the callback left it. A side that `from` holds nothing on keeps what the construction already had. The placed construction shows them as its own sides, so the callback can change them there.

### `packages/common/src/draft.ts::DraftSession::leaf`

Keeps a leaf and returns the draft node that stands for it.

### `packages/common/src/draft.ts::DraftSession::node`

Keeps a compound's or list's construction and returns the draft node that stands for it. The slots and each list in them are copied and frozen, so a caller who changes the array it passed changes nothing here. On an engine with the strict builders, a text where the slot takes a node is refused first (`TextCheck`). A draft node given as a child is checked to be this session's, and an ordinary one to be of an engine whose nodes the draft can hold (`admitEngines`), named by its slot's accessor as an ordinary build names it. A part of the draft is kept as it is, and a list of the draft as one child, so an edit made to it afterwards still counts.

### `packages/common/src/draft.ts::DraftSession::literal`

The leaf literal of a staged leaf, for the handle of the engine it is made for.

### `packages/common/src/draft.ts::DraftSession::kinds`

The language's answers about the kinds a draft edits (`DraftFunctions`): the generated draft module itself.

### `packages/common/src/draft.ts::DraftSession::resolved`

What the default builder's config makes of `value` for one slot of a kind. The conversion runs as a builder of the callback does, so what it makes are draft nodes of this session. An engine with the strict builders has no such function, and the value comes back as it was given.

### `packages/common/src/draft.ts::DraftSession::leafText`

The text a leaf of `kind` gets, checked as the kind's builder checks it. The grammar's draft module answers with a generated `switch` on the kind id (`DraftKindTable::addLeaf`) that calls the builder's own check, so a draft's `text` and `build.identifier(…)` refuse the same texts in the same words. A leaf no builder makes keeps the text it has.

### `packages/common/src/draft.ts::DraftSession::withOptions`

`value` with options set. A value this session made is built again with them, through its kind's builder (`fromSlots`). For an ordinary node or a part of the draft the node and the options are kept together (`DraftOptionsData`): a node's own setter would make a node, and a part's would change the part where it stands. An option the value has no setter for is refused at once, and the option's own value when the node is made.

### `packages/common/src/draft.ts::DraftSession::dataOf`

The data of a draft node this session made. It throws for one of another session, and for any once the session has ended.

### `packages/common/src/draft.ts::DraftSession::memberOf`

The accessor `name` of a draft node, if the kind has a slot of that name, or `undefined` when the kind has no such slot. For a node with options set, the option, else what the node itself holds under that name (`slotOf`). A coercer that reads a child's slot reads a draft node's stored one through it. The function it returns looks the member up again when it is called, so one taken out of the callback is refused after it, and holds none of the construction's values.

### `packages/common/src/draft.ts::DraftSession::end`

Drops the engine, every draft node's data and the parts it was shown. A builder kept past it throws, and a draft node kept past it reaches nothing.

### `packages/common/src/handle.ts::optionSetter`

The setter of a node's `$with` that sets one option, bound to the node. It throws, naming the option, for a value with no such setter.

### `packages/common/src/handle.ts::OWN_LINK`

The `$cellWord` of a handle whose `$link` is the node's own start (`RouteRoot`) and not its holder's link. A root's handle keeps it when the root is placed: the start then names the place.

### `packages/common/src/handle.ts::NO_STEP`

The `$cellWord` of a view whose holder is known and whose cell there is not: the word of a record's header, which no slot and no side has. An edit refuses such a view (`Arena::routeTo`).

### `packages/common/src/handle.ts::hasHolder`

Whether a view stands in a holder. A node a builder or an edit just returned does not, until it is placed.

### `packages/common/src/handle.ts::whileEditing`

Runs a draft's `callback` and then its commit, `publish`, with the tree of `root` marked as being edited: by an `$update` when `updates` is true, else by a `$with`. Both storages mark a tree here, each by its own root (`isBeingEdited`, `isBeingUpdated`).

The two are apart because only the callback runs the caller's code. A root changed while a callback runs may be one an open draft was given before, so it is noted (`noteChange`). The notes are dropped when the last edit ends.

### `packages/common/src/handle.ts::isBeingEdited`

Whether a draft of the tree of `root` is open, by either editor. `$update` refuses the tree then (`updateDraft`).

### `packages/common/src/handle.ts::isBeingUpdated`

Whether an `$update` of the tree of `root` is running. Its root can't be placed until the callback has ended (`Arena::place`, `ObjectStorage::place`). A `$with` replaces nothing, so it is not asked about: the node it starts from can be placed while it runs, as a copy.

### `packages/common/src/handle.ts::PLACED_WHILE_UPDATED`

The refusal of a root placed while an `$update` of its tree runs (`isBeingUpdated`), in either storage.

### `packages/common/src/handle.ts::UPDATE_IN_BUILD`

The refusal of an `$update` while a builder or a build callback runs, in either storage.

### `packages/common/src/handle.ts::CALLBACK_IN_BUILD`

The refusal of a build callback started while a builder runs, in either storage.

### `packages/common/src/handle.ts::SCOPE_IN_BUILD`

The refusal of a commit scope opened while a builder runs, in either storage.

### `packages/common/src/handle.ts::isInCallback`

Whether the callback of some draft is running. While an edit inside it commits, it still is; while the outermost edit commits, it no longer is.

### `packages/common/src/handle.ts::ownStartOf`

What names the root `view` is a handle of, for a note about it (`noteChange`): the start its handles share, and the handle itself when there is none. A root nothing was read from has only the start all such roots of its scope share, and its first change gives it one of its own or makes it a view inside a tree. A view inside a tree answers with itself.

### `packages/common/src/handle.ts::currentStartOf`

The start that stands for a tree now: the one an edit replaced `start` with (`replaceStart`), or `start` itself when none did.

### `packages/common/src/handle.ts::noteChange`

Notes that the root `start` names (`ownStartOf`) was placed or updated, with the number of the change, if a draft's callback is running. An open draft may have been given the root before, and refuses it then (`isChangedSince`). Outside a callback there is no such draft and nothing is noted.

It is called where a change is final: when a build has ended (`ObjectStorage::call`), and by the commit of an update. A build or an edit that throws leaves the root as it was and notes nothing.

### `packages/common/src/handle.ts::changeCount`

How many changes were noted so far (`noteChange`). A draft keeps the number with each construction, written value and side it takes in, so that giving it many nodes costs what giving it one does. `isChangedSince` compares it when the result is made.

### `packages/common/src/handle.ts::isChangedSince`

Whether the root `view` is a handle of was placed or updated after the first `count` changes, which is after a draft was given it (`changeCount`). The number belongs to the use and not to the node: a node given twice with a change in between is out of date in the first use alone.

A view inside a tree never is: whether its tree changed is told by its own route (`refuseExpired`). Nor is a root the commit itself has just placed, since that is noted when the commit has ended, so a root given twice passes both times.

### `packages/common/src/draft.ts::stageNode`

The ending of a draft builder of a compound or list: stages the kind and its stored slots in the session whose builder is running.

### `packages/common/src/draft.ts::stageLeaf`

The ending of a draft builder of a leaf: stages the kind and its checked text.

### `packages/common/src/draft-kinds.ts::DraftStep`

One wrapper a stored slot goes through: the wrapper's kind and the slot in it that leads on.

### `packages/common/src/draft-kinds.ts::DraftFunctions`

What a grammar's draft module (`draft/build.ts`) answers about its kinds. Each function is generated as a `switch` on the kind id (`DraftKindTable`), and a kind it has no case for gets the answer of a kind without that fact. A slot goes by its accessor's name.

### `packages/common/src/draft-kinds.ts::DraftFunctions::fromSlots`

Builds a node of a kind from its stored slots, and from options for a kind that takes them, through the kind's own builder. `undefined` for a kind that isn't built.

### `packages/common/src/draft-kinds.ts::DraftFunctions::hasDraft`

Whether a kind is built from slots, so that a node of it can be edited.

### `packages/common/src/draft-kinds.ts::DraftFunctions::isRepeated`

Whether a slot holds a list of items.

### `packages/common/src/draft-kinds.ts::DraftFunctions::holdsUnits`

Whether a slot holds nodes and stores one that has no slots of its own as its kind id.

### `packages/common/src/draft-kinds.ts::DraftFunctions::holdsText`

Whether a slot stores a text rather than a node.

### `packages/common/src/draft-kinds.ts::DraftFunctions::restaged`

Calls `again` with each slot that goes to the builder with every edit, since the builder refuses it absent: one that stores a text and a count of at least one.

### `packages/common/src/draft-kinds.ts::DraftFunctions::wrapperAt`

The kind around the content of a slot, or of each item of a repeated one, and for a key of a seated group the group's kind. The content is in the wrapper's `contentSlot`, which can have a wrapper itself.

### `packages/common/src/draft-kinds.ts::DraftFunctions::contentSlot`

The slot a wrapper kind holds its content in, or a list kind that isn't read as an array its items.

### `packages/common/src/draft-kinds.ts::DraftFunctions::groupAt`

The slot whose group shows a key on its parent.

### `packages/common/src/draft-kinds.ts::DraftFunctions::listAt`

The list kind an array assigned to a slot builds, for a slot without a wrapper.

### `packages/common/src/draft-kinds.ts::DraftFunctions::readsAsList`

Whether a slot whose value stands inside a wrapper reads as a list. Such a slot reads as an empty list where the wrapper is left out, on a node and on its draft alike.

### `packages/common/src/draft-kinds.ts::DraftFunctions::clearCrossed`

Calls `clear` with the slots of the other arms, which go when a slot is filled.

### `packages/common/src/draft-kinds.ts::DraftFunctions::clearBranch`

Calls `clear` with the slots of an optional branch when `slot` is one the branch can't be without.

### `packages/common/src/draft-kinds.ts::DraftFunctions::branchSlots`

The slots of a kind's optional branch, which the builder takes together.

### `packages/common/src/draft-kinds.ts::DraftFunctions::settingKey`

The storage key of a list's option, or `undefined` for a slot.

### `packages/common/src/draft-kinds.ts::DraftFunctions::checkSetting`

Refuses a value a list's option can't have (`utils.ts::refuseSetting`). A draft calls it when it writes a changed option straight to the stored list; a draft that builds the list anew goes through the builder's own test.

### `packages/common/src/draft-kinds.ts::DraftFunctions::itemsSlot`

The slot that holds the items of a kind read as an array.

### `packages/common/src/draft-kinds.ts::DraftFunctions::itemWrapper`

The wrapper of such a kind's items that its view doesn't show, with what makes one worth showing.

### `packages/common/src/draft-kinds.ts::DraftFunctions::loneDelimiter`

For a list whose one item alone always spells a separator, as the comma of `(x,)` or the bar of `| X`, the slot of its items and the side the separator stands on. Such a list can't be without a delimiter when it has one item. `undefined` for any other kind.

### `packages/common/src/draft-kinds.ts::DraftFunctions::shownNames`

The names a part shows beside its slots: the keys of a seated group and the options of a list.

### `packages/common/src/draft-kinds.ts::DraftFunctions::checkDraft`

Runs on a finished node the check that a staged one can't run: that a delimited text holds none of its own ends.

### `packages/common/src/draft-kinds.ts::DraftFunctions::leafText`

The text a leaf of a kind gets, checked as its builder checks it. `undefined` for a kind no builder makes a leaf of.

### `packages/common/src/draft-kinds.ts::DraftFunctions::triviaInterior`

Whether a kind holds no comments: a comment, or a node it is made of. It comes from the same model fact that leaves those kinds' views without `$trivia`.

### `packages/common/src/draft-kinds.ts::DraftFunctions::refusedComments`

The kind ids of the comments that cannot stand before or after a kind, empty for nearly every kind. It comes from the trials of the build (`JoinFacts.commentSides`).

### `packages/common/src/with-draft.ts::withDraft`

The editor's copy entry for code inside common and for tests: the engine's `withDraft` (`editorOf`), which `node.$withEdits(callback)` reaches the same way. It edits a copy of `node` in a callback and returns the copy, or `node` itself when the callback wrote nothing. The callback gets a draft of the node and the builders of its language, whose constructions stay in the callback. It must be synchronous, and what it returns is ignored. When it throws, or when the result is refused, nothing is made. A node released in the callback is refused in both storages, even when nothing was written. In arena storage a node released before it is refused too, while object storage reads on from a released root as its reads and setters do. While the callback runs, `$update` refuses the node's tree.

The copy is made at the end, in one pass: only slots the callback changed go through the kind's own builder, so they are stored as the direct setter stores them, and everything else is carried from the node as a direct setter carries it.

### `packages/common/src/with-draft.ts::draftCopy`

The copying editor itself, on a draft opened by the engine (`DraftEditors.open`): the callback runs on a draft of the node, and the copy is made once it returns, or the node comes back when it wrote nothing. After the callback the receiver is checked again: refused when released, in arena storage by its record and in object storage by its route, unless it was already out of date when the callback began, which object storage lets a copy read from.

### `packages/common/src/with-draft.ts::updateDraft`

The editor's update entry for code inside common and for tests: it hands `node` to its engine's `updateDraft` (`editorOf`), as `node.$update(callback)` does.

It edits the tree `node` belongs to, at the place `node` stands in it, and returns nothing. The draft opens on the whole tree and goes down the view's route to the item the callback gets, so publishing rebuilds each holder above it as an edit of the root would. The result replaces what the tree's owner holds (`replaceRoot`, of `Arena` or `ObjectStorage`). Every view of the tree is then out of date: the next edit refuses it, and in arena storage the next read does. A caller reads again from the root, whose handle catches up by itself.

A caller who edits through a child keeps the root as well, above all across an `await`. In object storage a child does not keep the tree it was read from: a run that reads the child from its root can edit through it until the run ends, and after that only while something else keeps the root. In arena storage the tree stays until it is released.

Refused before the callback runs:

- a view read before an earlier change, and a node no route reaches;
- a child whose tree was collected since, in object storage;
- a tree a callback is editing already, by either editor: the inner commit would take the tree away from under the outer draft;
- an item of a list that stands alone. The list holds its items as plain properties, so after the commit `list[0]` would still be the old item, and a link from the items to the list would keep everything read of it alive. Updating the list itself does the same job.

A callback that throws, writes nothing or leaves something that cannot be made changes nothing: the tree, its views and its read stay as they were.

### `packages/common/src/with-draft.ts::draftUpdate`

The updating editor itself, on a draft opened by the engine: what the entry of `updateDraft` describes from the route on. Every update runs in one function (`updateTree`), which gets a way to the tree and to what publishes.

A leaf built on its own is told apart first (`updateLeaf`). When it was placed, the way starts at the place it noted (the storage's `leafRoute`), and a place that is gone is refused with the text of `PLACE_GONE` before the callback, whatever the storage's own reason, which stays as the error's cause. Once the tree is published the new text is written into the leaf too, and the leaf notes the same place under the changed tree's start, so it can be updated again where a view of that place would have expired. A leaf that was never placed is its own tree: the callback edits a draft of it, a comment is refused as on any leaf without a holder (`DraftEdit::published`), and a leaf that a call inside the callback placed is refused, as a root is. Whether it was placed or not, the leaf is noted as changed (`noteChange`), so a draft that was given it before refuses it.

### `packages/common/src/with-draft.ts::DraftEdit`

One callback's edit of one node: the one it is opened on, or the one its steps lead to from there, for an edit of a whole tree through one of its views. Everything the callback can reach is a view over an item, and an item is a kind, what it started from (a stored node or a construction) and the slots written or read since. Views reach the edit through one token, which the end of the callback empties, so a view kept past it is refused and holds neither the edit nor the engine.

Reads are lazy: an item reads a stored slot the first time it is asked for, without making a view of the stored child. A view, once shown, is the same object for as long as the item lives, wherever it is placed, so an edit through one place shows in every other. An item displaced from a list or a slot stays usable, and counts again if it is placed again. When the result is made, a node the draft was given and still holds is refused if it was changed after it was given: the tree it was read from was updated (`refuseExpired`), or, for a node that stood alone, it was updated or placed elsewhere (`isChangedSince`). What was done to it stays done. A node given again after such a change is taken as it is then.

A kind id in a slot that can hold a node is shown as an object with `$type` and `$trivia`, whether or not a comment stands beside it. The holder keeps such a comment, so the item remembers the place it was read from (`UnitSite`) and takes the comment along when it moves. An item made from an assigned kind id has no such place, and takes the comment of an equal one it replaces. A slot that holds only keywords, operators or terminators is shown as its accessor gives it. A kind of fixed tokens alone has neither slots nor a text, and its view has no `text`.

A part given to the callback's own `build` is placed as that part. Its comments, its layout and every edit come along, those made after the call too, and it can stand in several places. While one of those builders runs, the view answers as a node (`isGiven`), so the builder checks, coerces and wraps it as it does an ordinary one, and the construction is made from the item. A part given with an option set stays that part as well: its item points at the part under the option, reads through it, and is put together with it only when the result is made. A guard asks a view only whose language it is, and gets an answer: it holds for a part as it holds for a node of the part's kind. Anything else that asks a view for its engine is refused (`refuse`).

A list of a draft is an array and may be a node as well. Builders and assignments take it whole where that kind of list goes, with its comments and list options, and as its items everywhere else. A list that must hold an item and holds none is no node, so it counts as an empty array. A list keeps its trailing choice when its items change. Where one item always spells its trailing separator, a list left with one drops a choice against it, which its text could not show, and refuses that choice when the callback made it, as a builder does.

### `packages/common/src/with-draft.ts::DraftEdit::constructor`

Opens an edit of `root`, and goes down `steps` to the node the callback gets. It reads one slot or item at each step and nothing else. With `copies` the result is a tree beside the old one, as `withDraft` makes it, so what the callback left alone is copied into it; the parts it read and left alone share one set of tokens (`CopyTokens`). Without it the result takes the old tree's place (`updateDraft`), and what was left alone stays where it is.

A `root` that is out of date or released when the edit opens can still be read in object storage, and so can its parts. The copy takes them as they read, at any depth. A node given to the draft is checked as in any other edit (`refuseChanged`).

### `packages/common/src/with-draft.ts::DraftEdit::draft`

The view of the node being edited, which the callback gets.

### `packages/common/src/with-draft.ts::DraftEdit::writes`

How many writes were made. An edit with none publishes nothing.

### `packages/common/src/with-draft.ts::DraftEdit::expired`

Whether the receiver of a copying edit was already out of date when the edit began (`isExpiredView`): such a receiver may be copied in object storage, and is not checked again after the callback.

### `packages/common/src/with-draft.ts::DraftEdit::holdsItems`

Whether the node the edit was opened on holds its items by index, which decides what `updateDraft` refuses.

### `packages/common/src/with-draft.ts::DraftEdit::owns`

Whether a value a callback returned is part of a draft: a view, a node a draft builder made or a list shown as an array (`isDraftArray`). A slot of such a part may be named `then`, so no property of it is read to look for a promise. An array of the caller's own is no part of a draft, nor is the one `splice` returns.

### `packages/common/src/with-draft.ts::DraftEdit::itemOf`

The item behind a view of this edit, which the session keeps for its builders as well.

### `packages/common/src/with-draft.ts::DraftEdit::isGiven`

Whether a view counts as a node just now: while a builder of its own callback runs, unless it is a list that must hold an item and holds none.

### `packages/common/src/with-draft.ts::DraftEdit::language`

The language of the engine whose node is edited, by which a guard knows a part for one of its own language.

### `packages/common/src/with-draft.ts::DraftEdit::refuse`

Refuses a part something asks for its engine, which an ordinary builder, setter, render or query does with the nodes it is given, and the callback's own builders and the guards do not.

### `packages/common/src/with-draft.ts::DraftEdit::held`

What a slot of a part itself holds, where the part's property goes on through a wrapper: the counterpart of `storedSlotRead` for a guard that asks a part (`slotHolds`). A list that stands empty, opened only to be shown, is no value there.

### `packages/common/src/with-draft.ts::DraftEdit::textOf`

The text of a leaf's view: the text this draft wrote (`DraftEdit::setText`), else the one the draft leaf was built with, else the stored node's.

### `packages/common/src/with-draft.ts::DraftEdit::setText`

Writes the text of a leaf's view, checked as the kind's builder checks it (`DraftSession::leafText`). The text the leaf has already counts as no write. The leaf is made anew at its place when the draft is published, and comments the place holds are written beside it again unless the draft changed them (`#placeLeafSides`).

### `packages/common/src/with-draft.ts::DraftEdit::writtenText`

The text the draft wrote to the part its callback got, when that part is a leaf and its text was written; `updateLeaf` takes it for the leaf itself.

### `packages/common/src/with-draft.ts::DraftEdit::get`

Reads a public name: through its wrappers to the content, as the ordinary accessor shows it. A list that is absent but could be there reads as `undefined`; one whose wrapper is there reads as an empty list that can be filled.

### `packages/common/src/with-draft.ts::DraftEdit::set`

Assigns a public name. The value is checked for its engine and shape at once. Wrappers the slot needs and does not have are made, and filling a slot clears the arms it excludes. An array sets the items of a list, in place of whatever other form the slot held. A list of the draft does the same, unless the slot takes that kind of list, which it then holds whole. Items the list gave go back in the wrappers they came out of, by the rule of the setters (`inOwnWrappers`), and a wrapper assigned the content it has stays as it is, its text included, while the node around it still counts as changed. A node of the tree given back to the slot or the index it stands at stays the item it is, as long as nothing in it was changed: an update then leaves it at its place, where a node from anywhere else is copied. A slot that never reads as a list refuses an array. `undefined` clears the outermost wrapper that may be absent, and is refused when none may.

### `packages/common/src/with-draft.ts::DraftEdit::side`

One side of a view, as an array of the draft (`draftArray`) over the entries it holds: what the callback put there, else the stored ones. A comment read from it is a part of the draft, as an item of a slot's list is, and a layout entry stays its kind id, since nothing can stand beside it. A part with options set on another shows that part's side until it is given one of its own, as it shows its slots. An inner side is refused for a kind that has none, with the error a node's own `$trivia` gives, so `push` says what is wrong and not that `undefined` has no such method.

### `packages/common/src/with-draft.ts::DraftEdit::setSide`

Replaces one side and leaves the others; an empty array clears it. Each entry is checked and made as it is put in, here and by the array's own methods (`#entryTaken`): a text becomes the comment the callback's `build` makes of it, a node must be a comment, an `ERROR` or a layout entry of the same language, and a comment of the draft is placed there too, so one put in twice becomes two. A refused entry leaves the side as it was. A comment that would not be read as one beside the part is refused by name (`DraftFunctions::refusedComments`): beside a piece of a string it would become part of the string's value. A part of a kind that holds no comments, a comment and the nodes it is made of (`DraftFunctions::triviaInterior`), refuses every entry and every array it is given: put on the text of a doc comment, a comment would become part of that text. So does an `ERROR` below the node being edited (`ENTRY_HOLDS_NO_SIDES`). In arena storage the new node carries a copy of each comment of the old one. An old comment given back on an inner side stands for that copy (`#carriedInner`), so a document of comments alone keeps the blank beside it; given twice, it is a new comment the second time. On the other sides nothing depends on which comment it was, and it is copied as any comment put there is.

### `packages/common/src/with-draft.ts::DraftEdit::setSides`

Replaces the sides a node's own `$trivia.with` is given and leaves the others. A side that is absent or `undefined` is not given, and a call that gives none writes nothing. A name that is no side is refused here, since a draft has no such call. No callback reads the sides of such an edit, so a side of texts and finished nodes is kept as it was given (`#wholeSide`), without the list a draft's side has: that list is most of what a comment costs beyond the edit itself. Its texts become comments when the node is made. A side goes through the list, entry by entry (`#entryTaken`), when an entry is a piece of an open draft, or when the node's kind refuses some comment there, which has to know what a text becomes.

### `packages/common/src/with-draft.ts::SideEntry`

A comment or `ERROR` in a side's list that is no part of the draft yet: a node, stored or given, a text or a construction. It is written as it is unless the callback read it, which makes it a part (`part`), so a comment nobody looks at costs no part. `staged` is the construction a text was checked by, which becomes its part. `given` marks when a node was put in, as for a slot (`refuseChanged`).

### `packages/common/src/with-draft.ts::DraftEdit::published`

Makes the edited node, the whole tree's root when the edit was opened on one. Where the callback placed a part of the draft, the parts that stand in more than one place are found first, since each place needs a node of its own; that search goes through what each list touched (`DraftList::parts`), since an item nothing read can stand in no second place. An edited comment is an entry of its holder's side, which counts as changed with it. A leaf that is itself the node being edited can hold no comments, since a leaf's comments are kept at its place in the node that holds it.

A list an `$update` changed in a stored node goes to storage as a `ListChange` where it holds at least `KEPT_RUNS_FROM` items and nothing asks for each: not in a copy, nor where an item is given or placed twice, nor under `verifyStructure: 'runtime'`, which reads the whole node, nor where comments stand beside the units of that list. The holder's builder is then given only the values put in, and its other slots as before; the lengths it checks are the final ones. A builder that refuses those values alone, or makes a different number of them, is run again on the whole list, so a refusal and its message are the ones the whole list gets. Where a delimiter or separator is given with the list, the builder gets the whole list, since its refusal of one element reads the length beside the delimiter.

### `packages/common/src/with-draft.ts::DraftEdit::end`

Ends every view, list and builder of the callback, on success and on failure, and leaves nothing it handed out holding the engine.

### `packages/common/src/with-draft.ts::UnitSite`

Where a kind id was read: the item that holds it, the slot and its position there. The comments beside it are kept there, so they are found by it when the kind id is read or moved.

### `packages/common/src/with-draft.ts::DraftItem`

One thing in a draft: its kind, what it started from (a stored node, a construction, a part of the draft with options set on it, or a kind id in a slot of nodes), the slots read and written since, and the sides read or written, each a `DraftList` as a repeated slot is. A side counts as changed when its list or an entry read from it is. `envelope` is the wrapper a list shows it without. `opened` is the place it was made for, when the callback filled something under a slot that was absent. `hopped` marks an item the callback reaches only through another's name, which goes away when it is left without content.

### `packages/common/src/with-draft.ts::DraftItem::constructor`

An item of a kind over what it started from. Nothing of it is read yet.

### `packages/common/src/with-draft.ts::commentPlacedLeaves`

Writes each leaf's comments at the place the build first put it (`writePlacedSides`). It is part of placing the leaf, not an edit: no tree's root is replaced, so a node the caller gave the build stays editable. A leaf nothing placed is updated on its own, which refuses.

### `packages/common/src/draft-list.ts::UNREAD`

The value of a place whose original item nothing has read, so publishing can carry it without reading it.

### `packages/common/src/draft-list.ts::KeptRun`

Original positions a changed list keeps in their order, the first and how many: in a `ListChange`, the piece that stands for them where they land. A run says nothing of where it lands; the pieces before it do.

### `packages/common/src/draft-list.ts::ListPiece`

One piece of a `ListChange`: a `KeptRun`, or the values put in at that point, in order.

### `packages/common/src/draft-list.ts::isKeptRun`

Whether a piece of a `ListChange`, or a part `DraftList::parts` yields, is a `KeptRun` rather than values or a place.

### `packages/common/src/draft-list.ts::ListChange`

What an `$update` writes for a list slot it changed: the list's final length and its pieces in order, the runs of original items it keeps and the values put in between them, made as each goes into the list. An item the callback read and left as it was counts as kept, so a point edit in a list of 6,400 items is two runs and one value. Storage writes it without making the items it keeps: arena storage copies their cells (`Arena::placeRuns`), object storage slices them from the list it held (`assembled`). Where a storage has to hand each item on, `items` makes every one, a kept one as the draft makes an item it never read. `runs` says which items came from where, changed ones too (`ItemRun`).

### `packages/common/src/draft-list.ts::ListChange::valuesAt`

The values put in at `items`, places of the final list in rising order; `undefined` at one that a kept item has.

### `packages/common/src/draft-list.ts::ListChange::values`

The values put in, in order: what the builder of the list's holder is given in place of the list.

### `packages/common/src/draft-list.ts::ListChange::withValues`

The same runs with the values put in replaced, in order, by `values`: what the builder made of them.

### `packages/common/src/draft-list.ts::ListChange::item`

The original item at `original`, as the draft makes an item it never read.

### `packages/common/src/draft-list.ts::ListChange::items`

The whole list: each kept item made (`item`), each value as it is.

### `packages/common/src/draft-list.ts::ListChange::assembled`

The whole list from `original`, the items the slot held: each kept item taken from it as it is, each value put in given to `place` with its index in the list.

### `packages/common/src/draft-list.ts::DraftItems`

Where a list's original items come from: how many there are, how one is read, and what to tell when the list changes.

### `packages/common/src/draft-list.ts::DraftArrayFace`

How a list is shown as an array: `expose` turns an item into what the caller sees, `admit` turns what the caller assigns into an item, told the index of the item it replaces when it replaces one, and `members` adds the named properties of a list that is itself a node.

### `packages/common/src/draft-list.ts::DraftPlace`

One position of the final list: the original item kept there, or the value placed there.

### `packages/common/src/draft-list.ts::DraftOrder`

The order of a changed list as pieces: ranges of original positions, added entries, and holes. Moving or inserting among 6,400 items touches a few pieces and no item. `at` remembers the piece it last found, so a walk forward is linear.

### `packages/common/src/draft-list.ts::DraftOrder::constructor`

The order of `length` original items, in place.

### `packages/common/src/draft-list.ts::DraftOrder::ofValues`

The order of a list that was given all its items at once: one piece, made as it stands and not spliced into an empty order.

### `packages/common/src/draft-list.ts::DraftOrder::length`

How many positions the list has.

### `packages/common/src/draft-list.ts::DraftOrder::pieces`

How many pieces hold the order, which tests bound.

### `packages/common/src/draft-list.ts::DraftOrder::at`

The entry at a position: an original position, an added entry, or `undefined` for a hole or past the end.

### `packages/common/src/draft-list.ts::DraftOrder::entries`

Every entry in order.

### `packages/common/src/draft-list.ts::DraftOrder::values`

What `valueOf` answers for each entry, in order. It goes through the pieces once, where asking for each index would look its piece up again.

### `packages/common/src/draft-list.ts::DraftOrder::splice`

Replaces `count` entries at `start`, and joins ranges that meet again.

### `packages/common/src/draft-list.ts::DraftOrder::resize`

Cuts the order at `length`, or adds holes up to it.

### `packages/common/src/draft-list.ts::DraftOrder::spans`

The pieces of the order as they stand: a run of original positions, holes among them, or the entries added there.

### `packages/common/src/draft-list.ts::DraftList`

A list under edit. It reads an original item only when it is asked for, keeps replacements by original position, and has no order of its own until something moves, so replacing items one for one costs nothing for the rest.

### `packages/common/src/draft-list.ts::DraftList::constructor`

A list of the given original items, none of them read.

### `packages/common/src/draft-list.ts::DraftList::length`

The current length, holes included.

### `packages/common/src/draft-list.ts::DraftList::changed`

Whether a call has changed the list. A call that changes nothing, as `splice(1, 0)`, does not count.

### `packages/common/src/draft-list.ts::DraftList::has`

Whether a position holds an item, not a hole.

### `packages/common/src/draft-list.ts::DraftList::at`

The item at a position, read if it was not.

### `packages/common/src/draft-list.ts::DraftList::set`

Puts an item at a position, adding holes before it when it is past the end, as an array does.

### `packages/common/src/draft-list.ts::DraftList::delete`

Leaves a hole at a position.

### `packages/common/src/draft-list.ts::DraftList::resize`

Sets the length.

### `packages/common/src/draft-list.ts::DraftList::splice`

An array's `splice` over checked positions: returns the removed items, with a hole where there was one.

### `packages/common/src/draft-list.ts::DraftList::items`

Every item in order, read where it wasn't yet; a hole gives `undefined`.

### `packages/common/src/draft-list.ts::DraftList::assign`

Replaces the whole list. It never asks how long the list was, so a side that is replaced isn't read first.

### `packages/common/src/draft-list.ts::DraftList::reverse`

Reverses the list, reading nothing.

### `packages/common/src/draft-list.ts::DraftList::sort`

Sorts as an array does: holes last, by text without a comparison. The comparison gets items as the caller sees them.

### `packages/common/src/draft-list.ts::DraftList::touched`

The items that were read or placed: the ones an edit could be in. It walks what was read, what was replaced and the pieces of added entries, never the positions in between.

### `packages/common/src/draft-list.ts::DraftList::places`

The final positions in order, `undefined` for a hole. An original item nothing read is `UNREAD`.

### `packages/common/src/draft-list.ts::DraftList::place`

The place at a final position: the number an original had, or the value put there. `undefined` past the list's end. Its cost is that of finding one position, whatever the list's length.

### `packages/common/src/draft-list.ts::DraftList::parts`

The final list in order as runs of original positions and places: a place for each item put in, each original replaced and each original read that `stays` does not keep, `undefined` for a hole, and a `KeptRun` for every stretch of originals in between, read or not. Its work grows with the pieces of the order and with what was read, not with the list's length.

### `packages/common/src/draft-list.ts::isDraftArray`

Whether `value` is an array a draft shows one of its lists as, before the draft ends.

### `packages/common/src/draft-list.ts::draftArray`

A list as an array the caller can use, and the function that ends it. It is a proxy over an empty array, so `Array.isArray` holds and every array method works. The methods that move items are answered from the list, so they read only the items they return. They are one set for every list and act on what they are called on, as an array's do: taken from a draft they work on a plain array, need a list to be called on, and hold none. A property that is no index, length or member is refused, and so is defining or freezing one.

### `packages/common/src/stored-node.ts::StoredNode`

A stored node read slot by slot without making views of its children, which an edit of a long list depends on. A slot is named by its accessor, and each storage finds its own place for it through the language's slot functions: the key of an object's data, the cell of a record or the accessor of a view.

### `packages/common/src/stored-node.ts::StoredNode::kept`

What an edit stores for the node when it leaves it as it is. Without `copies` the node goes on at its place: arena storage gives its bare position, whose record the writer counts once more, and object storage what its holder stores, built data under a view without a route (`ObjectStorage::unrouted`). With `copies`, the tokens the edit's copies hold, the result must share nothing with the tree it came from: arena storage gives the node's view, which the writer copies as it copies any placed node, and object storage a copy.

### `packages/common/src/stored-node.ts::StoredNode::keptItem`

`kept` for one item of a slot. In object storage a parsed item stays unread.

### `packages/common/src/stored-node.ts::StoredNode::slot`

The value of a single-valued slot: a child as a `StoredNode`, or the kind id, text, count or flag stored.

### `packages/common/src/stored-node.ts::StoredNode::opaqueText`

The exact text of an opaque token, asked for without making a view of a record: the arena answers it by the record's address (`Arena::opaqueText`).

### `packages/common/src/stored-node.ts::StoredNode::length`

How many items a slot holds.

### `packages/common/src/stored-node.ts::StoredNode::lengthAt`

How many items a slot holds, for a caller that walks the slots (`LanguageSlots.visitSlots`) and has the slot's accessor, key and number already. Each kind of stored node finds the slot by another of the three.

### `packages/common/src/stored-node.ts::StoredNode::item`

One item of a repeated slot, reading no other.

### `packages/common/src/stored-node.ts::ObjectNode`

A node of object storage as an edit reads it: its data, its place in the tree and what its holder stores for it, which an edit that leaves the node alone hands on (`StoredNode::kept`). A view of it is made only when something asks for one.

### `packages/common/src/stored-node.ts::ObjectNode::constructor`

Over `data`, shown at `link`. `node` is the node's view when there is one already, and `stored` what the holder stores: for a parsed child its coordinate, whose data was read to get here.

### `packages/common/src/stored-node.ts::ObjectNode::kind`

The node's kind.

### `packages/common/src/stored-node.ts::ObjectNode::node`

The view of the node, made when it is first asked for.

### `packages/common/src/stored-node.ts::ObjectNode::slot`

See `StoredNode::slot`.

### `packages/common/src/stored-node.ts::ObjectNode::lengthAt`

See `StoredNode::lengthAt`.

### `packages/common/src/stored-node.ts::ObjectNode::item`

See `StoredNode::item`.

### `packages/common/src/stored-node.ts::ObjectNode::kept`

See `StoredNode::kept`.

### `packages/common/src/stored-node.ts::ObjectNode::keptItem`

See `StoredNode::keptItem`.

### `packages/common/src/stored-node.ts::RecordNode`

A record of the arena at a position, read cell by cell through its kind's place rows.

### `packages/common/src/stored-node.ts::RecordNode::constructor`

Over a position, with the place rows of its kind and the view of it when there is one.

### `packages/common/src/stored-node.ts::RecordNode::kind`

The record's kind.

### `packages/common/src/stored-node.ts::RecordNode::node`

The view of the record, made on first use with the position's route.

### `packages/common/src/stored-node.ts::RecordNode::slot`

See `StoredNode::slot`. A count and a flag are read from their words.

### `packages/common/src/stored-node.ts::RecordNode::lengthAt`

See `StoredNode::lengthAt`. A slot that holds one value counts it.

### `packages/common/src/stored-node.ts::RecordNode::item`

See `StoredNode::item`.

### `packages/common/src/stored-node.ts::RecordNode::kept`

See `StoredNode::kept`.

### `packages/common/src/stored-node.ts::AccessorNode`

A record whose kind no builder writes slot by slot, so nothing says where its cells are: read through its view's accessors.

### `packages/common/src/stored-node.ts::AccessorNode::constructor`

Over the view.

### `packages/common/src/stored-node.ts::AccessorNode::kind`

The view's kind.

### `packages/common/src/stored-node.ts::AccessorNode::slot`

See `StoredNode::slot`.

### `packages/common/src/stored-node.ts::AccessorNode::lengthAt`

See `StoredNode::lengthAt`.

### `packages/common/src/stored-node.ts::AccessorNode::item`

See `StoredNode::item`.

### `packages/common/src/stored-node.ts::AccessorNode::kept`

See `StoredNode::kept`. A node read from a view alone has no position to give and is copied.

### `packages/common/src/stored-node.ts::storedNodeOf`

The `StoredNode` of a node, by where it is stored. `handle` is the engine's, for stored data that no view shows. A record's bare position, which an edit stores for a node it leaves alone (`kept`), gets a view when one is asked for. A root handle catches up with its owner first (`resolveRoot`).

### `packages/common/src/list-fills.ts::HoldsSlot`

Whether a node holds something in one of its slots, named by its accessor, its storage key and whether it repeats. A list view answers it from the stored node, and a draft from its own items.

### `packages/common/src/list-fills.ts::ListViewWrapper`

The wrapper of a list's items that the list view hides when it wraps the content and nothing else: its kind, the slot of the content, and `decorated`, the generated test of whether it holds anything in a slot beside its content (`HoldsSlot`), which makes it show.

### `packages/common/src/list-fills.ts::holdsDecoration`

Whether a wrapper's decoration is there: anything but absent, `false` or an empty list. List views and drafts share it, so both hide the same wrappers.

### `packages/common/src/record-view.ts::recordItem`

One item of a list in the arena as read data, reading only its cell.

### `packages/common/src/record-view.ts::childPosition`

The position of a record a cell names, with its route from the holder, without making a view of it. `undefined` when the cell names no record.

### `packages/common/src/built-arena.ts::Arena::writtenPlaces`

The place rows of a kind builders write slot by slot, or `undefined` for one they do not; `placesOf` throws for that one.

### `packages/common/src/built-arena.ts::Arena::updating`

Runs `build`, which makes and publishes what an `$update` puts in the place of the tree at `start`, as one scope, with the releases waiting crossed to native before its first write and the update's own crossed before it returns. When the scope ends, a record the callback put in two places is copied for each place but one.

An update in arena storage then commits, after the last thing that can refuse it, with no user code and nothing to allocate: it clears each cell an item left; for each live record it writes over, it clears in the live record each cell and each item of a list that the copy standing for it still has, writes in the live side structure that the copy keeps none of it any more, exchanges every word of the two records, and exchanges back the cells of two runs of the same length, so a run stays where it is and only its items change. The start then names the live address, every view taken before the update is out of date (its start is replaced, as `replaceRoot` replaces it), and the copies, which now hold what the update gave up, are released.

When the build throws, nothing was written over: in each copy made since the scope began, the cells, list items and side structure it shares with its live record, and the cells of the items it moved, are cleared, and the copies are then released with the rest of the scope. So every word and count of the live tree is what it was.

### `packages/common/src/built-arena.ts::Arena::call`

See `ObjectStorage::call`. The records a finished inner call made stay with the roots that hold them when the outer call throws, and the open commit scope still releases them when it closes.

### `packages/common/src/built-arena.ts::Arena::editing`

Runs `build`, in which a `$with` makes a changed copy of `receiver`, as one call (`call`). A `$with` leaves its receiver as it was, so the root the receiver belongs to does not move into the result: placed there, it is copied.

### `packages/common/src/built-arena.ts::Arena::rewriting`

Runs `build`, in which a draft puts a changed copy of `node` in the place it was given. If `node` is a root that could move there (`place`), the copy holds the root's children with it until the call ends. If the root was used nowhere as it was given, its handle then goes to the first changed copy, which keeps the children, and the root is released. So a node placed in a draft and changed there is, afterwards, the changed one. If the root does stand somewhere, the copy gets children of its own. No other copy made while `build` runs is treated so.

A node of the tree an `$update` is changing goes on at its place with the children the edit leaves alone. With `repeated`, which says that the node stands in several places of the edited tree, each place gets a copy that shares nothing.

### `packages/common/src/built-arena.ts::Arena::placeRuns`

Writes a list cell of the drafted `record` from a `ListChange`, answering whether it could: a run of its final length, each value put in placed as `storeList` places an item, each kept run's cells copied. A record the update writes over in place keeps the live record's run where the list keeps its length, each kept run its indexes and each value the cell the live run holds there, as an item rewritten in place does: nothing is written, and the commit leaves the cell as it is. It writes the run after all when one of the values is a node of the tree itself, put back where it stood (`#placeSurvivor`): its copy may be written through the record's run later, and in the live run that copy would push out the original, which nothing would release. For a record the update writes over in place, the cells are copied as they are, borrowed as `placeKept` borrows them; a run that lands at other indexes than it stood at is noted once, for its whole length, and the commit clears those cells of the live record. For a copy of a parsed record each record a kept cell names is held once more, and each leaf is placed as `placeKept` would place it. It writes nothing and answers false for any other copy, for a list past the items a node's name can hold, and where the record's sides hold a row beside an item of that list, which goes item by item.

### `packages/common/src/built-arena.ts::patchList`

Writes the list cell at `word` of a drafted record: from a `ListChange` by its runs where the arena can (`Arena::placeRuns`), else from every item. A list equal to what the record's handle kept is left as it is. The cell it replaces is dropped unless the record stands for a live one, whose commit settles it.

### `packages/common/src/built-arena.ts::ArenaRecords::copy`

Copies records and runs with everything under them (`NativeEngineLike.arenaCopy`), whichever of a read or a builder wrote them, into the chunk the arena's builders append to. A copy that needs more room than the chunk has stops there and says how much; the arena then opens the next chunk and calls again. So only the arena opens chunks of built words, and each copied run of `longRunWords` or more gets a chunk of its own as a built one does. A copy of a record as its read left it names the same bytes, and neither the read nor a place in its source. When a call refuses, the arena drops the copies it had placed. The arena passes one array it keeps for all but the largest batches, because a new small typed array costs more than the crossing.

### `packages/common/src/built-arena.ts::ArenaRecords::standing`

Where the comments a record's sides hold stand in the bytes the record was read with, and the bytes its template writes (`NativeEngineLike.arenaStanding`). A comment has a text of its own and its record says nothing of the place, so native code finds it by its text, going out from the value the comment belongs to. The arena asks once in an edit for each record the edit changes, when it makes the changed record's base slice. With `values` it asks again, for the place of a value that has a text of its own itself.

One case is found wrong. A comment inside a token that is held as its kind alone, as in `(/*x*/) /*x*/`, is held nowhere, so a comment of the same spelling right after that token is found at the one inside it.

### `packages/common/src/built-arena.ts::ArenaRecords::copiedChanged`

The changed records the last `copy` copied, each one's address and then its copy's. A changed record's replaced ranges stand in a table under its address, so the arena gives each copy rows of its own from these pairs. `copy` says how many there are, and this is only asked when there are any.

### `packages/common/src/built-arena.ts::Arena::sideOwnersOf`

`node-data.ts::sideOwnersOf` for the read `read`: asked of the engine on first use, from the read's root, and kept until the read is given back. A parse that placed no extra keeps an empty list and never asks. `undefined` once the read's chunk allocation no longer holds it.

### `packages/common/src/built-arena.ts::SideOwners`

The byte spans, as `[start, end, …]` in pre-order, of a tree's nodes that hold a comment or `ERROR` on a side. The addon answers it (`sideOwners`, `arenaSideOwners`) so that a projection asks only those nodes for their sides.

### `packages/common/src/object-storage.ts::SlotChange`

A new value for one slot, named both by its number among its kind's places (`Arena::placesOf`) and by its storage key, so a setter names the slot without knowing how its node is stored. A draft gives `ends` with it: the places at the two ends of what the slot will hold, an original by its number and anything else as the node it was before the draft changed it, which the value no longer tells (`flanksLeft`). Only a write to a file's root calls it. A draft also gives `known`, where each item of a list stood before (`KnownOrigins`), for the lines the list keeps (`itemRuns`).

### `packages/common/src/object-storage.ts::NodeData`

A node as object storage keeps it: its kind, its slots under their storage keys, its layout (its sides, its units' sides and, for a read node, its position) and, on an untouched parsed node alone, the tree it was read from (`[TREE]`). Data without one was written by a builder or an edit. It has no methods; `viewNode` shows it.

A slot or a side holds data, a coordinate or a plain value, never a view. What a tree keeps in memory is then what it is made of, whichever of its nodes callers have views of.

### `packages/common/src/object-storage.ts::ListOptions`

The delimiter and the separator an edit of a list states; `undefined` leaves the one the list has.

### `packages/common/src/object-storage.ts::ObjectRoute`

A view's route from the root its owner holds now: the root's start, the steps down to the view, and the root's data.

### `packages/common/src/object-storage.ts::ObjectStorage`

What one engine does with the nodes it keeps as JavaScript objects: where a built node is placed, what an edit copies, what an `$update` replaces and how long a root's data is held. It is the counterpart of `Arena` and answers to the same names, so builders, setters and drafts call either one alike.

A node is data (`NodeData`) and the views that show it. A view names its place by its link (`ObjectLink`), and every route starts at an object of the root's (`ObjectRoot`).

### `packages/common/src/object-storage.ts::ObjectStorage::constructor`

For the engine behind `handle`, or with none for nodes no engine made (`objectsOf`).

### `packages/common/src/object-storage.ts::ObjectStorage::call`

Runs one builder, setter or edit that a caller called. What it places is final when it returns. A call that throws has placed nothing: each root it took stands alone again, and the views of a holder it made are refused.

When it returns, the uses of a root that was given more than once are settled (`#settleClaims`): the root stands at the first place in the order of the finished node, as `Arena::place` describes, and the other places have copies.

A call can run inside another, where a getter of a builder's input builds more of that input. It is as final as one made on the line before: a root it placed stays where it put it, whatever the outer call does with that root, and also when the outer call throws. So nothing the getter's code read from the result goes out of date when the outer call ends.

### `packages/common/src/object-storage.ts::ObjectStorage::scope`

Runs a part of a call (`call`), or a call of its own when none is running. What a part places can still be taken back, and is settled with the call. `standing` is the root a side is written below, which was there before: a write that is refused leaves it as it was, where a holder the call made is refused from then on.

### `packages/common/src/object-storage.ts::ObjectStorage::refuseUpdateInBuild`

See `Arena::refuseUpdateInBuild`.

### `packages/common/src/object-storage.ts::ObjectStorage::attempt`

See `Arena::attempt`. Nothing here is freed by hand, so releasing what the callback made means that its nodes can be read and no longer updated or placed (`ObjectStorage::release`).

### `packages/common/src/object-storage.ts::ObjectStorage::commit`

Opens a commit scope: a root made before it stays its caller's, and is copied where it is placed inside. When the scope closes, every root made in it that stands alone is released (`ObjectStorage::release`). A root that was placed belongs to its holder.

While a scope is open, the start of each root is noted, a parsed one's as well. The notes hold no data, so a node the caller dropped can still be collected. The list forgets the roots that were placed or released since whenever it has doubled, so a scope around a long build keeps one note for each root that stands alone. A root that was updated is judged by the start it has now, not by the one it was noted with.

### `packages/common/src/object-storage.ts::ObjectStorage::parsedRoot`

The root view of a parsed file's data, which belongs to the innermost open commit scope like a root a builder made.

### `packages/common/src/object-storage.ts::ObjectStorage::keep`

Keeps a root's data for the rest of the run: strongly until the next microtask, which turns the hold into a `WeakRef`. `$update` through a child then finds the tree for as long as the run that read the child lasts, and a child a caller keeps for longer does not keep the tree. Data held weakly already is only looked at, which keeps it until the run ends as well.

It holds the root's own data and nothing that was read through it: a run that reads many parsed files keeps little of each.

### `packages/common/src/object-storage.ts::ObjectStorage::release`

What `engine.release`, `[Symbol.dispose]` and the end of a commit scope do to a root in object storage. They let go of its data, so its memory can go before the run ends, and give the root an owner that stands for nothing (`endRoot`): the root and the views read from it read on, and an `$update`, a placement or a side written through one of them is refused with the reason. For a child it does nothing.

The root of a tree that was updated is found through its owner first, so a handle that still shows the state before ends the tree as it is now.

### `packages/common/src/object-storage.ts::ObjectStorage::place`

What a holder's slot or side gets for `node`, a view.

- A root a builder or an edit of this engine made moves there at its first placement: its own data is stored, and its handle, with every view read from it before, becomes a view of that place (`ObjectRoot`).
- A parsed node is stored as a copy of its position with a token of its own (`copiedPosition`): it reads on from its tree, and what is written on it, or on the node it was made from, stays there.
- Any other built node is copied with everything built below it (`copyOf`): a node that stands somewhere already, a root of another engine, one made outside the open commit scope, the node a `$with` starts from, and the root an `$update` puts under itself.

A root that would move is refused while the callback of its `$update` runs. A view read before an edit changed its tree is refused, and so is one of a tree that was released. Only the `$with` of a released node takes that node's own parts: a changed copy of it can still be made, and its children belong to the copy.

### `packages/common/src/object-storage.ts::ObjectStorage::noteLeaf`

Notes the slot a leaf literal of this engine is put in as the leaf's first place. A build that noted one keeps its root's data as one that moved a node does (`keep`), since the leaf reaches it through the root's start alone. The leaves noted since a build began are kept with it, as in arena storage (`Arena::noteLeaf`).

### `packages/common/src/object-storage.ts::ObjectStorage::copyOf`

A copy of built data and of everything below it and on its sides, and of a parsed node as `place` copies it. The parsed nodes among them hold the tokens of `tokens`, one for each tree they are of. It keeps its own list of what is still to copy, so a deep tree cannot overflow the stack.

### `packages/common/src/object-storage.ts::ObjectStorage::unrouted`

`data` as an edit gives it to the builder that writes its holder anew. A builder takes nodes and configurations, and built data alone is neither (`isNode`), so it goes under a view with no route. `place` takes the data out of such a view as it is, since it stands at no place yet, where it moves or copies what a routed view shows. A parsed node's data is known by the tree it holds and needs none.

### `packages/common/src/object-storage.ts::ObjectStorage::givenData`

What a slot stores for data that no view shows. The coordinate of a parsed node is copied, as `place` copies a view of it. The data a draft hands back unread stands at its place already and is stored as it is: a copy's coordinate, and anything an `$update` leaves alone.

### `packages/common/src/object-storage.ts::ObjectStorage::editing`

See `Arena::editing`. The result of a `$with` that runs while another one reads its input is noted for the open commit scope as well. Some are steps of the outer edit, which places them at once. One that the caller makes in an accessor or a proxy may be kept.

### `packages/common/src/object-storage.ts::ObjectStorage::rewriting`

See `Arena::rewriting`. `repeated` says that the part stands in several places, and each then gets a copy.

### `packages/common/src/object-storage.ts::ObjectStorage::updating`

Runs `publish`, which makes what an `$update` puts in the place of the tree of `route`, as one scope. What it leaves as it was stays the tree's own data. What it makes belongs to the commit scope the tree was made in.

### `packages/common/src/object-storage.ts::ObjectStorage::setSlots`

`utils.ts::setSlots` in object storage: new data with the changed slots placed and the rest carried from `source`. A `$with` copies what it carries, parsed or built, so the two nodes share nothing; an `$update`, and a draft that changes a node it was given, keep it. An opaque token's text is carried as long as no slot changes. A node made from a file's root takes over its flanks where the item that stood at that end stands there still (`flanksLeft`).

A value that is what the slot holds already counts as unchanged, and so does the member its text reads as (`memberOf`): a prefix spelled `UR` given `ur` stays `UR`. What is put into a slot brings its own comments and layout, and none of those of the node that stood there. A list whose items alone change stays the same list, so it keeps what stands beside it and between its brackets, its last separator too. The sides beside a list's units move with the items they stand next to.

### `packages/common/src/object-storage.ts::ObjectStorage::keepSides`

See `Arena::keepSides`.

### `packages/common/src/object-storage.ts::ObjectStorage::writeSides`

Writes the sides `trivia` holds on a built node and leaves the others. A comment the side holds already stays the one it is. Any other becomes the side's own: a built one that stood alone moves there, and one from elsewhere is copied. A copy of a parsed comment names nothing of the source it was read from, so no comment keeps a tree in memory and none brings the blank lines around it along. A directive's copy has its text with its layout (`NodeDataLayout.text`). Text that did not parse, which no builder makes, stays a position in its tree.

Writing the inner side of a node made from a file's root drops its flanks, as `Arena::writeSide` does.

A view read before an edit is refused, the node's or an entry's, and a write that is refused writes nothing.

### `packages/common/src/object-storage.ts::ObjectStorage::writePlacedSides`

`writeSides` on the leaf a build placed, reached by the route from the built root to its place.

### `packages/common/src/object-storage.ts::ObjectStorage::writeUnitSides`

`writeSides` for the sides beside a node's units, all of them at once. A comment beside any unit of the node stays the one it is when it moves to another.

### `packages/common/src/object-storage.ts::ObjectStorage::rootOfView`

See `Arena::rootOfView`.

### `packages/common/src/object-storage.ts::ObjectStorage::routeTo`

The route an edit follows down to a view, checked against what the tree holds now. Refused: a node no route reaches, a view read before an edit changed its tree, a view whose data no longer stands at its place, and a child whose tree was collected, whose refusal says to keep the root.

### `packages/common/src/object-storage.ts::ObjectStorage::leafRoute`

The route an edit follows down to the place a leaf literal noted (`LeafPlace`): the steps its holder's link names, then its own slot. Refused as `routeTo` refuses: a tree another edit changed or a release ended, and a tree that was collected.

### `packages/common/src/object-storage.ts::ObjectStorage::refuseStaleRoute`

Refuses what `routeTo` refuses.

### `packages/common/src/object-storage.ts::ObjectStorage::rootOf`

The root of a route, as an edit reads it.

### `packages/common/src/object-storage.ts::ObjectStorage::refreshRoot`

Gives `root`, the handle an update was called on, the members a fresh view of its data has, so a list that is its own root reads its new items by index. The arena's `refreshRoot` does the same from its record.

### `packages/common/src/object-storage.ts::ObjectStorage::replaceRoot`

Makes `made`, the root an edit rebuilt, what its owner holds. The new content is written into the root's own data object, so a holder the root stands in has it at once. The root's handle catches up when it is next used (`TreeOwner`), and every other view of the old tree is out of date.

### `packages/common/src/object-storage.ts::objectsOf`

The object storage behind a handle, or for none the one nodes without an engine share. That one opens no scope, so a raw builder's placements are final at once.

### `packages/common/src/object-storage.ts::startOf`

A start for a root that is about to be made (`ObjectRoot`). Builders, setters and `parse` make it before the view, because placing a child writes it into the child's route.

### `packages/common/src/object-storage.ts::placeSlot`

What a builder or a setter stores in a slot: a node as `ObjectStorage::place` gives it, a leaf literal as data of its kind and text, its first place noted (`ObjectStorage::noteLeaf`), and any other value as it is. A list becomes an array of its own, so a caller's array is never kept. A node that is not this engine's is checked first (`admitChild`). Generated builders call it only for slots that can hold nodes.

### `packages/common/src/object-storage.ts::objectDispose`

`[Symbol.dispose]` of an object-storage node (`ObjectStorage::release`).

### `packages/common/src/utils.ts::setSlot`

A record with one slot replaced: the writer of the direct setters in arena storage. It checks the value's engine and goes through `setSlots`.

### `packages/common/src/utils.ts::setSlots`

Replaces some slots of a node, given in the order of their places, and returns the new node, with the comments, layout and other slots of the one it came from: the one writer of a setter's and a draft's changes. In arena storage it is a copy of the record (`Arena::copy`), which has its cells already, so only the changed places are visited; in object storage `ObjectStorage::setSlots`. An opaque token keeps its text as long as no slot changes; a change has to give all its slots (`refusePartOfOpaque`), and the text goes. List options are written after the slots when given, else kept. For a list owner, `shown` is the change of the slot it keeps its list in, whose items its view shows as its own.

### `packages/common/src/utils.ts::setListOptions`

A copy of a list's record with its delimiter and separator set.

### `packages/common/src/sides.ts::setSides`

Writes the sides a draft was given on the node it made and leaves the others. Each item becomes an entry under the engine (`triviaEntryOf`), and a kind with no inner side refuses one (`refuseInnerSide`). An empty array clears its side.

### `packages/common/src/sides.ts::sideRead`

The entries of one side of a node (`sideEntries`), as its `$trivia` method and a draft read them: each a view of the tree the side lies in. A node with no engine is refused, and so is the inner side of a kind that has none.

### `packages/common/src/sides.ts::sideHeld`

The entries of one side of a node as the node holds them, whatever its kind: `sideRead` without the refusal of an `inner` side. The portable read takes comments through it, since a parser can leave a comment inside a node whose kind has no inner site, such as `return /* c */;`, and a read never refuses code that parses. A node with no engine is still refused.

### `packages/common/src/verify-structure.ts::checkFilled`

The part of `checkRow` that asks only whether slots are filled: required ones present, non-empty lists not empty. A draft runs it over the slots it wrote (`written`), at every setting of `verifyStructure`, because an array operation can empty a list a setter's types would not let through.

### `packages/common/src/portable/facts.ts::statedTextOf`

The text a slot's value states, however it is given: a string as it is, a structure by its `$value`, a built node by its `$text()`. Every check that reads a slot's text goes through it, so a name given as a node is picked, spelled and refused as the same name given as text.

### `packages/common/src/base-slice.ts::module`

What a changed node keeps of the source, for both storages. A changed node has a base slice: the bytes the node it was made from has in its source, from the first thing the kind's template writes to the last, so with the comments that the items at its edges hold. Beside it stand the ranges of these bytes that edits replaced, each with the slot, the item and the part of the value that takes its place (`BaseRows`). Printing copies every byte outside the ranges and writes into them what the template gives for those values (`rust/crates/semmetree-core/src/spacing/splice.rs`).

A range belongs to the node whose value was replaced. A changed node that stands where it stood has none in its holder: its own base slice is a part of its holder's, and printing goes on inside it. So an edit writes one range however deep it lies, and a node that is moved takes its ranges along without a word being changed.

A list whose items change in number or in place keeps its bytes too: its ranges also say where items were put in and what was left out (`BaseRows.noteItems`).

Some changes no range can show: a list that was empty or becomes empty, a flag, an entry inside a node, a comment beside a unit, a value outside a list that came from another place of the same slice, another value in the place of one whose trailing comments a token of the node divides, a list that loses its first item with leading comments that one divides. They have that one node laid out anew by its template (`BaseRows.layAnew`), while its holder still copies the bytes around it.

### `packages/common/src/base-slice.ts::REPLACED_PARTS`

What fills a replaced range, by the code native code reads it by (`layout::ReplacedPart`): all of a value with its comments, its leading comments, the value alone, its trailing comments, or all of a value of another kind than the one that stood there. The last is told apart since in some kinds the kind of a value decides whether a token beside it is written (`slotsPickingTokens`). `moved` is an item of a list that stood at another place of the same slice: a blank line after the place it now takes belonged to the item that left it, so the writer doesn't copy that. Two more stand for no value: `added`, at the first item put in at one place of a list, over the item before it, or an empty range where the list starts, and `kept`, at the item from which the slice goes on or at the list's length, over what is left out before it. Of the node itself, and of a value's leading side, `kept` is a stretch of the side that a token of the holder divides from the one next to the node.

### `packages/common/src/base-slice.ts::STANDING_PARTS`

Where the comments beside a value stand, and where the value itself stood once one with comments is replaced. These are kept beside the replaced ranges, under codes of their own, and native code never sees them. A later edit of a side needs them to know how far the range reaches it replaces.

### `packages/common/src/base-slice.ts::OUTER_SIDES`

The two sides that lie outside a node, in the order they are written.

### `packages/common/src/base-slice.ts::OuterSide`

One of `OUTER_SIDES`.

### `packages/common/src/base-slice.ts::isSameSpan`

Whether two spans have the same bounds.

### `packages/common/src/base-slice.ts::isWithin`

Whether the first span lies in the second. A span lies in itself.

### `packages/common/src/base-slice.ts::spanOver`

The smallest span that holds both, or the second where there is no first.

### `packages/common/src/base-slice.ts::FormerValue`

The value that stood in a slot before an edit, as each storage tells it to `BaseRows.noteValue`. `over` is the range of the base slice it stands for, with the comments inside it at its edges, and `undefined` where it has a text of its own. `own` is its node's range alone, where that is known to be narrower. `stood` finds the place of a value whose text is its own, for a comment and what lies in one. `sides` gives where its comments stand, or the ranges that replaced them, and `undefined` where nothing tells. The last three are functions, since most edits never ask them. A trailing side in several stretches (`BaseRows.stand`) makes the place of the value one no range can tell.

### `packages/common/src/base-slice.ts::PresentValue`

The value an edit put into a slot: its kind, whether it is a leaf, and the range of the holder's base slice it is over, `undefined` for a value from anywhere else.

### `packages/common/src/base-slice.ts::NotedRange`

The range from the first value an edit touched to the last, with their comments; a list that changed counts from its first item to its last. Only a root that lost the blank space at an end of its file needs it (`withoutEnds`), so nothing collects it otherwise.

### `packages/common/src/base-slice.ts::ReplacedRow`

One range as it is handed to a render. `word` is the slot's place in its record or in the kind's list of slots, counted from 1, and 0 stands for the node itself: a row of its two sides, or one of its whole body that says it is laid out anew.

### `packages/common/src/base-slice.ts::BaseRows`

The ranges of one changed node's base slice. They are held by the site and part they belong to, so replacing a value a second time replaces its range and adds none.

The item of a site is the one the value had in the list the base slice holds. So items that are put in, taken out or moved change no range of the ones beside them. Every method takes an item as it is in the list now and finds its place there by the runs of items that are kept (`noteItems`). A range of an item that was taken out stays unseen, so an item put back finds its own.

An open edit doesn't write to the ranges of the node it changes. It gets a layer over them (`staged`), and the layer goes into them once the edit is in (`settled`), so an edit that fails leaves them as they were. A copy of a node gets ranges of its own (`copy`).

### `packages/common/src/base-slice.ts::BaseRows::replaced`

The ranges a render writes, in no order. A value that had comments and was replaced with them gives three, one for each side and one for itself. That tells the writer which of the two gaps beside a comment that is gone is the one to keep. Leading comments that a token of the node divides give one more for each stretch before that token. A list whose items changed in number gives at most two for each place where they did (`added` and `kept` of `REPLACED_PARTS`).

### `packages/common/src/base-slice.ts::BaseRows::staged`

A layer over these ranges for an edit that is open. It reads through to them and writes only to itself.

### `packages/common/src/base-slice.ts::BaseRows::settled`

Puts the layer's changes into the ranges under it and returns those. Layers over layers go in from the innermost out.

### `packages/common/src/base-slice.ts::BaseRows::whole`

Whether the node is laid out anew by its template, so no byte of its base slice is copied.

### `packages/common/src/base-slice.ts::BaseRows::noteValue`

Notes that the value at a word and item went from one to another. The answer is false where a range can't tell what happened, and the caller then lays the node out anew: the old one's place isn't known, a token of the node divides the comments after it, or, outside a list, the new value comes from another place of the same slice. An item of a list may come from any (`inList`): the place is filled with it, and its part says so (`REPLACED_PARTS.moved`).

A value of the same kind over the same range needs no range, changed or not: it is a changed node at its own place, or the one that stood there put back. In a place replaced before, the range stays, and only its part changes, with the kind of the value and with where it comes from.

### `packages/common/src/base-slice.ts::BaseRows::noteItems`

Notes that the list at a word went from `before` items to `after`, of which `runs` stand where one of the list before stood (`standingRuns`). What an item among them became is noted by itself (`noteValue`), under the item it was. Only the places of the list's two ends and of the items beside a changed place are asked for, so a long list costs what changed of it. The answer is false for a list that keeps no item, was empty, or has an end whose place isn't known or starts with comments that a token of the node divides. A list that is again as it stood has no range. For a root that lost the blank space at an end of its file, the list's whole range is noted, also where every item keeps its place: one that an earlier edit added there has no place of its own in the slice, and one that is put in place of its equal is no change, so neither tells where the slice ends (`withoutEnds`).

### `packages/common/src/base-slice.ts::BaseRows::stand`

Notes where one part beside a value stands, or the value itself. Called again for the same side it adds another stretch of it: a token of the node that holds the value stands between two, as each `;` does among the comments of `i++` in `for (/* a */; /* b */; /* c */ i++)`. Native code tells the stretches, in the order they stand in (`NodeLayoutWire.stretches`, `arenaStanding`). A range over all of such a side would take the token with it.

### `packages/common/src/base-slice.ts::BaseRows::standingNode`

Where the value at a word and item stood, once an edit asked for it (`takeStanding`); `undefined` for any other. Only a value with a text of its own, a comment's or an opaque token's, has a place here, since every other value's own words say its range.

### `packages/common/src/base-slice.ts::BaseRows::takeStanding`

Takes over where one value and the comments beside it stand, from ranges asked for with the values. Those are asked for when an edit replaces such a value, and not before, since most edits never do.

### `packages/common/src/base-slice.ts::BaseRows::keepSides`

Takes the sides named out of the range of a replaced value, so the source keeps them. A leaf that got another text is a new leaf, but the comments its edit didn't write are still those that stood there.

### `packages/common/src/base-slice.ts::BaseRows::replaceSide`

Notes that the comments on one side of a value are others: the range reaches from the value to the end of what stood there, and is empty where nothing did. The answer is false where a token of the node divides those after the value, and the caller then lays the node out anew. Of divided ones before it the new entries fill the stretch next to the value, as `replaceOwnSide` says.

### `packages/common/src/base-slice.ts::BaseRows::replaceOwnSide`

`replaceSide` for a side of the node itself, which its holder isn't told of. Of a side in several stretches the new entries fill the one next to the node, and each other one is left out by a row of its own (`replaced`), so the tokens between them stay.

### `packages/common/src/base-slice.ts::BaseRows::replaceAll`

Notes that a value and all its comments are others, as `noteValue` does, for one whose last comment was just taken away. The answer is false as `replaceSide`'s is.

### `packages/common/src/base-slice.ts::BaseRows::layAnew`

Drops the ranges of all values and notes one over the whole node. The ranges of the node's own sides stay: these lie outside its slice, and the holder needs them.

### `packages/common/src/base-slice.ts::withoutEnds`

The base slice of a root less the end of its file whose blank space an edit gave up (`lostFlanks`): it then starts at the first comment or byte of what stands first, or ends at the last of what stands last.

### `packages/common/src/list-runs.ts::ItemRun`

`length` items of an edited list, from `item` on, that stand where those from `from` on stood in the list before. `untouched` says that they are the very items, so nothing about them needs a look. `others` says that items changed places here: a keyword among them can't be told from its equals, whose comments moved with their neighbours, so the caller has the node laid out anew.

### `packages/common/src/list-runs.ts::addRun`

Adds a run to those before it, as a part of the last one where it goes on with it in both lists.

### `packages/common/src/list-runs.ts::standingRuns`

Which items of an edited list stand where one of the list before stood, from the runs that tell where its items came from, in the order of the new list. That decides which gaps of the source stay, so both storages ask it here.

- Where the same items only changed places, all of them do: every gap stays, and each place takes the item that comes to it.
- Otherwise the items that stand are the most that kept their order, counted by items, and the rest were moved, which is taken out here and put in there. Then the items put in between two of them take the places of those that are gone from there, in order, and what is left on either side was added or taken out.

Finding the most that kept their order costs n log n for n runs, and only where some changed their order.

### `packages/common/src/node-base.ts::NodeBase`

A changed node's base slice in object storage: the coordinate that names the bytes (`at`), the table of the edit's result, and the names of the kind's slots, by which a render tells the values. The ranges are found by `holder`, an object made for this node alone. No table keeps a node: once the node is collected, its holder is, and with that its ranges.

### `packages/common/src/node-base.ts::ReplacedRowWire`

A range as it crosses to native code: the slot by its key, empty for the node itself.

### `packages/common/src/node-base.ts::NodeBaseWire`

A base slice as it crosses: its coordinate and its ranges, looked up at that moment (`rowsWire`).

### `packages/common/src/node-base.ts::baseCoordinate`

A coordinate of `at` over the bytes the node's template writes, which are more than the node's own where the items at its edges hold comments. It holds the tree `holder` came from.

### `packages/common/src/node-base.ts::standingRows`

The ranges of a node nobody changed yet: none replaced, and where its two outer sides stand, from the places of their entries. An `ERROR` has its text only, so where one is the outermost entry of a side, native code says where the sides end (`NodeLayoutWire.withSides`). It says too where a side stands that a token of the holder divides (`BaseRows.stand`).

### `packages/common/src/node-base.ts::rowsOf`

The ranges of a base slice, from its table.

### `packages/common/src/node-base.ts::rowsWire`

The ranges of a base slice as they cross.

### `packages/common/src/node-base.ts::isOneTree`

Whether two coordinates name nodes of one parsed tree. Offsets into two sources can be equal and mean nothing to each other.

### `packages/common/src/replacement-table.ts::RowsByHolder`

What a table keeps ranges in: a map by the record's address in arena storage, a weak map by the holder object in object storage.

### `packages/common/src/replacement-table.ts::ReplacementTable`

The replaced ranges of all changed nodes one edit's result has, by node (`BaseRows`). The result's root and every changed node in it name the one table, and an update of that result goes on with it. A side record holds no range, only the table.

Looking up a node the table doesn't have throws. Printing its base slice as if nothing in it were replaced would lose an edit without a word.

### `packages/common/src/replacement-table.ts::ReplacementTable::settle`

Puts the ranges an edit staged for its draft of a node under the node itself, once the edit is in.

### `packages/common/src/side-next.ts::module`

The JavaScript side of `arena/side_next.rs`: a side record that is one block, in which a record's rows lie beside its other fields or one link away, in a side record of rows alone. Both languages are held to the fixture `rust/crates/semmetree-core/src/arena/side-forms.json`, which gives the constants, the words of each side record and those both refuse. No engine reads or writes these words: an addon's side records are those of `record-cell.ts`, and what is the same in both formats is read by that file's functions.

A function on the path of every read tests, and leaves the words of a refusal to a function of their own (`refusedFields`, `checkMask`, `malformedTextRef`). The optimizer takes only so much code in at one place, whether that code runs or not, and a span read that no longer fits takes twice as long.

### `packages/common/src/side-next.ts::CODEC_VERSION`

The version of the record codec this package reads and writes. An addon exports its own as `RECORD_CODEC_VERSION`. Words of one version can read as other fields of another without an error. `[143, 5, 12, 3, 0, 2147483679, 1, 2, 3, 0, 2, 5, 6, 10, 14, 2]` is in version 1 the side record of a list with a place, edges, a span, the five words `2, 5, 6, 10, 14` of the node it was rebuilt from, and the delimiters 2. In this version the first of those five words is a replacement table and the second, 5, the delimiters. No mask tells the two apart, so `sideFormatOf` compares the versions before a word is read.

### `packages/common/src/side-next.ts::SideConstants`

The constants of the native record codec that a side record's format is made from (`sideFormatOf`): those of `RecordCodecConstants` that a side record is read with, the codec's version, every bit that names a field (`SIDE_FIELD_ALL`), the replacement table's bit and width, the two bits of the trailing choice, and an opaque token's mark. JavaScript learns the bits that name nothing from `SIDE_FIELD_ALL`, and so lists none itself. The shared fixture gives each constant under the name an addon exports it by, and a Rust test holds the fixture's values to native's own.

### `packages/common/src/side-next.ts::SideFormat`

The bits and widths a side record is read and written with. What it shares with `CellFormat` is `CellFormat`'s own field. The others:

- `sideAll` is every bit that names a field, and `sidePlain` those that may stand beside any other: a mask of these alone breaks no rule, so the usual mask costs two tests. `sideOfRecord` leaves out the fields of a read's own side records.
- `sideOwnRows` is the rows a side record holds itself, `sideLeadsToRows` those and the link.
- `sideFixed` lists the fields between the rows and the slot table in the order the side record holds them. Every reader steps over them by it.
- `sideEdges`, `sideSpan`, `sideTable` and `sideAtSite` are a field's bit and its words, `sideSlots` the bit and the words of one entry, `sideDepth` and `sideOpaqueToken` a bit alone.
- `sideTrailingChoice` has two bits: `bit` says that the list made a choice, `value` holds it.

### `packages/common/src/side-next.ts::BuiltSide`

A record's side record, field by field, as native's `SideRecord` has it. Every field a record's side record can hold is here, so writing a decoded side record (`builtSideWords`) gives back the words it was read from, and a caller that changes one field in a spread loses no other. A field the side record does not hold is `undefined`; `opaqueToken` is then `false` and `depth` 0.

- `rows` are the record's own rows, or a link alone: `next` is the side record that holds them, and nothing else is set. `decodeSideRows` follows it.
- `at` is the record's span. With `table` it is the base slice that the table's rows replace ranges of; with `opaqueToken` it is the token's whole text.
- `table` is the address of a replacement table, a borrow.
- `edges`, `span` and `slots` are their words as they lie, the slots with their count first.

It holds addresses and takes no hold. A second side record written from the answer names the same runs, the same linked side record and the same backing entry, so its writer takes a hold of each, or hands over those of the first.

### `packages/common/src/side-next.ts::sideFormatOf`

The format of a side record, from the constants of the addon that writes it. It compares `RECORD_CODEC_VERSION` first and refuses any other version, or none, naming both, because nothing read later could tell that the words are of another version.

### `packages/common/src/side-next.ts::sideListSettingOffset`

The words from a side record's mask to one of its fixed fields, `bit`, or past them all for a bit that is none of them, which is where the slot table lies. It sums the link or the rows and each field before it that the mask holds. Of the rows it reads the count of the sites alone, so a list setting of a record with many rows is found as fast as one of a record with a single row. A reader that asks an arena for a side record's words learns from it how many to ask for.

### `packages/common/src/side-next.ts::decodeSideSpan`

The span of the side record at `at` in `words` (`SideSpan`), `undefined` when it holds none. It is a slice of the blank kind, since a record's kind is its header's, and it ends where an offset reaches; any other TextRef is refused. A record with a replacement table (`decodeSideTable`) has its base slice here: the bytes it names are those from before the edits, so a reader of text asks for the table too.

### `packages/common/src/side-next.ts::decodeSideTable`

The address of the replacement table whose rows count in the offsets of the side record's span; `undefined` for a span that stands as it is. The side record borrows it. It has no hold of the table and releases nothing of it. A table without a span is refused with the mask, whichever field is asked for.

### `packages/common/src/side-next.ts::decodeSideSource`

The address of the backing entry that a read's own side record holds, its source; `undefined` for a record's side record.

### `packages/common/src/side-next.ts::decodeSideDelimiter`

A list's delimiters setting, a set of three bits (`Delimiter`): its separator before its first item, after its last, and after its last only when the list is broken. `undefined` is a list without a setting, and 0 one that was given the empty set. The word is answered as it lies: native refuses one with any other bit.

### `packages/common/src/side-next.ts::decodeSideSeparatorKind`

The kind id of the separator chosen for a list; `undefined` for a list without a choice.

### `packages/common/src/side-next.ts::decodeSideTrailingChoice`

A list's own choice for (`true`) or against (`false`) a separator after its last item, `undefined` for a list that made none and takes the default. Two bits of the mask hold it and no word does. The bit of the value without the bit of the choice is refused.

### `packages/common/src/side-next.ts::decodeSideOpaqueToken`

Whether the record is a token interior that no slot holds, so that its span is its exact text and its model words say nothing. A bit of the mask tells. The mask is refused when such a record has no span, a replacement table, or a site of its own. What only the record can tell, that its kind is a token interior, that its model words are all 0 and that its span is its entry's whole text, native checks (`admit_opaque`).

### `packages/common/src/side-next.ts::decodeSideAtSite`

The site of the cell that names the record's own node, `undefined` when no cell does. It lies past the slot table and the depth, whose words the mask and the table's count give. It refuses what `packedSite` would not pack: a site at word 0, or an item past what a node's name holds.

### `packages/common/src/side-next.ts::sideRowsHead`

The rows a side record leads to, as a head (`SideRowsHead`): the record's own leading, trailing and inner row, and where its sites lie and how many there are. `next` is the link it went through, or 0 for rows that lie in the side record itself. `undefined` for address 0 and for a side record that leads to no row.

A link is followed once. The side record it names holds rows and nothing else, and one with another field, a link of its own among them, is refused. A record's rows are therefore at most one step away, however often its side record was written anew. The head decodes no site, so a caller that wants one finds it with `siteIndexIn`.

### `packages/common/src/side-next.ts::decodeSideRows`

The rows a side record leads to (`SideRows`), every site among them, and `undefined` for none. It refuses sites out of key order, because a search for one site (`siteIndexIn`) halves the table and would miss it, and a row that marks changed edges, which only a slot's cell does.

### `packages/common/src/side-next.ts::sideSiteRow`

The row a side record leads to for one site, by the site's key (`siteKey`); `undefined` for none. It searches the table where it lies and decodes no other site, so a copy of many leaves' sides reads each in logarithmic time.

### `packages/common/src/side-next.ts::decodeBuiltSide`

Every field of a record's side record (`BuiltSide`), its link handed back and not followed. `builtSideWords` of the answer is the words it was read from. It refuses a read's own side record, since no record's side record is written from one, and a field past the words. A site table is measured before a site is read: the count is one word, and a wrong one would otherwise be read for minutes.

### `packages/common/src/side-next.ts::builtSideWords`

The words of a record's side record that holds these fields, in the order native reads them. It refuses two fields that don't go together, an address or flanks of 0, a slot table without an entry, a field of another number of words than its own, sites out of order, a row that marks changed edges, and a value that is no word. Kinds, edges, flanks and the delimiters setting pass as the words they are: native alone knows their values, and refuses any other when it reads the side record (`refusedByNative` in the shared fixture).

`[0]` is a side record that holds nothing, which a record names by address 0. The mask tells it and the number of words does not: a trailing choice and changed edges are bits of the mask and take no word.

### `packages/common/src/text-ref.ts::isWord`

Whether a number is one a word of the arena holds. Storing any other number in a `Uint32Array` raises no error: it keeps the low 32 bits, which name something else. So a writer asks first.

### `packages/common/src/text-ref.ts::textRefHead`

The first word of a TextRef of `kind` and `length` bytes, `undefined` for a whole string: the kind above the length field, and in that field the length, or one of the two reserved values (`TextRefFormat`). `textRefWords` of the head is the number of words the TextRef takes, so a caller can make room before it writes. A kind past the head's bits and a length past a word are refused.

### `packages/common/src/text-ref.ts::writeTextRef`

Writes a TextRef at word `at` of `words`, a chunk or an array that grows, and answers the words it took: 2 for a whole string, 3 for a slice, 4 for an extended one. The length alone decides which, so five bytes at offset 100,000 take 3. `decodeTextRef` reads the same fields back. Every field is checked before the first word is stored, so a refusal leaves `words` untouched. The type of `words` asks for what can be written, an index and `fill`. A reader's view of a chunk (`ChunkWords`) has no `fill`, and an index alone would let it through, since TypeScript doesn't compare whether an index is read-only.

### `packages/common/src/record-cell.ts::sideRowsOf`

A decoded head (`sideRowsHead`) with its sites as a list of keys and cells: `SideRows`. Both `decodeSideRows`, that of this file and that of `side-next.ts`, end in it.

### `packages/common/src/record-cell.ts::sideRowsIn`

The head of the rows that lie right after a side record's mask: the link, the leading, trailing and inner row, then the count of the sites, each where `mask` names it; `undefined` for a mask that names none. The one place where the order of these fields is read, whichever way the link leads. The caller has read the mask, so it is not read again. The words are asked for in two steps, the fields and then the table's length, so the arena refuses a table that runs past what was written.

### `packages/common/src/record-cell.ts::rowFieldWords`

The words a side record's link and its leading, trailing and inner row take, one for each that `mask` names. The count of the sites comes right after them.

### `packages/common/src/record-cell.ts::wordsFrom`

A copy of `length` words from word `at`, which a later write to the chunk does not change.

### `packages/common/src/query.ts::StartsWalk`

One call of the native walk under several nodes of one tree, the parts an edit left standing as read: the starts, the kinds and the plan every hit must meet, and where the call before stopped. Each start is a hit itself where it passes.

### `packages/common/src/query.ts::StartsResume`

Where a walk over several starts stopped: the start it was in, and the path under it to the last hit, empty when that was the start itself.

### `packages/common/src/query.ts::StartHits`

What one start gave: whether it is a hit itself (`own`), and the hits under it, with their routes from it.

### `packages/common/src/query.ts::StartsBatch`

What one call over several starts gave. A start with no hit is left out. `query.ts::partEntries` puts the hits between the changed nodes JavaScript walked, in the order of the walk.

### `packages/common/src/record-walk.ts::StoredRecord`

A node of a built or changed tree in arena storage as a query reads it: its kind and the address of its record, none for a leaf. Its text, the link its children hang under and its view are made only when asked for. `text` is `undefined` for a node that was changed and has parts, which has to be printed.

### `packages/common/src/record-walk.ts::recordIn`

The record at `at` as a query reads it (`StoredRecord`), held by the cell at `word` and `item` of the record `holder` leads to.

### `packages/common/src/record-walk.ts::leafIn`

The leaf whose `TextRef` is at `textRef` as a query reads it (`StoredRecord`), held by a cell of the record at `holder`, whose link is `link`.

### `packages/common/src/record-walk.ts::storedRecordOf`

An arena node in hand as a query reads it (`StoredRecord`), its view the node itself; `undefined` for a node no arena holds.

### `packages/common/src/record-walk.ts::delimiterIn`

The delimiters a list's record was given, for a condition on a trailing separator.

### `packages/common/src/record-walk.ts::valuesIn`

What a slot of a record holds, by the slot's number, as `storedItems` gives it in object storage: the values in order, a hole as `null`, and for a keyword how often it is there. The words of the record are read where the generated `visitPlaces` says. `undefined` for a leaf and for a token whose parts were not read, which have no slots.

### `packages/common/src/record-walk.ts::RecordHit`

A node the walk met, by numbers: the address of its record, of its `TextRef` or, for a word held as its kind, that kind, with the cell that holds it and the link of the holder. A `part` stands as it was read, and is searched by Rust in place of being entered.

### `packages/common/src/record-walk.ts::RecordWalkOver`

What a walk over records returns: the kinds wanted, whether it goes deeper than the children, and whether a part that stands as it was read is returned whole (`parts`).

### `packages/common/src/record-walk.ts::RecordWalk`

Walks the nodes under a record of a built or changed tree in arena storage, depth first and in the order of the slots, some hits at a time.

Nothing is made for a cell. The cells still to visit are numbers on one stack, each record on the way down has its stretch of it, and the generated `visitPlaces` gives the places of a kind as constants. A link is made for a hit and the records above it only, and the records of one path share theirs.

The words of a chunk are looked up once for each call of `next`. They are looked up again at the next call, because a release between two calls can free a chunk and give its number out again. Each call refuses a tree that was changed or released since.

### `packages/common/src/portable/placement.ts::placingAbove`

Gives a language's comment builder the move a build makes before it stands. `placed(args, ends)` takes the build's arguments and the comments among them that end a line (`ends`), and returns them with each such comment moved to where a line may end.

In a copy of the structure given, a comment inside an item of a list written one item per line goes to the leading side of that item, below the comments already there. What is built counts as such an item too where its kind starts a line wherever it is placed (`startsLine`). A value of any other kind may be nested anywhere, as a sum after `return`, where a comment moved in front of it would change what the code does: there only the lists inside it move comments. Of the comments in front of a value, those up to the last one in `ends` move, in their order; those after a value move all together when one of them is in `ends`. An item of a bracketed list keeps its own comments. A single value that brings its own brackets does not: they stand before or after them, so they move, and only what is inside stays.

An `inner` comment of an item that no node under it takes is written before the node it was given to, which a wrapper around that node can put in the middle of the statement, as `declare` does. Those up to the last one in `ends` move to the item's leading side too, in their order.

Where brackets join lines (`bracketsJoinLines`: python), nothing below a bracketed list or value moves either, until a list written one item per line starts again. Where the language takes a line comment only in front of an item (`frontOnly`: go), a trailing one goes to the front of the next item, or of its own where the next is no structure.

A moved comment given as a structure starts apart (`startsApart`), so it doesn't join a run with the comments it lands beside.

Only the way down to a comment that moves is copied, and a node already built is never entered, so a value the caller holds is never changed, and a comment of a value built on its own stays where it is. A structure with accessor properties can give a new comment on every read, so one of plain objects that has any is read once into a copy, the comments in `ends` are then matched by their path and text, and the copy is returned so the build is made from it. The engine calls it once for an outermost build that wrote such a comment, and builds again only where it returns something new. It goes once the writer moves such a comment itself.

`endsLine` answers whether a comment kind ends its line; `commentedBuild` asks it of each comment it writes.

### `packages/common/src/portable/placement.ts::SlotLayout`

How the items of a portable slot are written on the path that holds it: each on its own line (`lines`), between the holder's brackets (`bracket`), each value bringing its own (`ownBrackets`), or none of these. The path is empty for a structure that states none, which only a slot that reads the same on every path answers.

### `packages/common/src/portable/placement.ts::startsApart`

Whether a placement moved this comment structure to where it now stands. Comment structures that follow one another can be written as one comment, which a moved one must not join: it stood somewhere else in the source.
