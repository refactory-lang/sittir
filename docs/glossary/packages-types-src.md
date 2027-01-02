# `packages/types/src` — Type Glossary

### `packages/types/src/full-form.ts::MatchedAlternative`

The alternatives among `Alts` that the text `I` starts with. It distributes over `Alts`, because an `infer` inside a template literal captures a single character, not a whole alternative.

### `packages/types/src/full-form.ts::SpelledAffix`

The spelling a full-form coercer takes from its text: the alternative the text starts with, `Default` when it starts with none (bare content), and every alternative when the text is a plain `string`, since only the runtime knows it then.

### `packages/types/src/full-form.ts::WithSpelling`

A built node whose spelling slot `K` is narrowed to `P`, on both its stored field (`_<K>`) and its accessor. The narrowing comes first in the intersection, so the accessor call resolves to `P`.

### `packages/types/src/full-form.ts::Interior`

The text between a full form's delimiters, or the text itself when it does not carry both: the type mirror of `spelledInterior`'s delimiter strip. A type cannot test the interior pattern, so the runtime's fallback to the whole input (a lone `\` escape) has no mirror here; its only reader is the sibling-lead check, so the gap shows only for a polymorph arm whose interior accepts its own delimiter.

### `packages/types/src/full-form.ts::LeadCheck`

Walks a polymorph's sibling leads in the runtime's order and, for the first lead the interior starts with and none of the lead's third member (`LeadText.unless`) or the end behind it, gives an object type whose one key reads `starts the way <builder> does; build it with <builder>`. An argument intersected with it fails to compile with that key in the message. `unknown` when no lead matches.

### `packages/types/src/full-form.ts::SiblingLeadRefusal`

The compile-time form of a loose builder's sibling-lead check (`LeadFunctionInput`): a full-form coercer's input is `I & SiblingLeadRefusal<I, …>`, so a literal whose interior starts the way a sibling arm does is refused while it is being typed. A plain `string` and a config object pass unchanged and are checked at runtime, where the slot's resolver sees both.

### `packages/types/src/full-form.ts::AllOf`

Whether every character of `S` is one of `C`, walking `S` one leading character at a time: `true` for the empty rest, `false` at the first character outside `C`.

### `packages/types/src/full-form.ts::OnlyOf`

`I` when it is a non-empty string made only of characters in `C`, else `never`. A plain `string` passes unchanged, left to the runtime. Intersected with its own input (`I & OnlyOf<I, C>`), a literal outside the set fails to compile where it is written.

### `packages/types/src/options.ts::IndentOption`

The `indent` key a render's options carry, under the `layout` group: `layout.indent` is `I & OnlyOf<I, IndentChar>`, the unit as the caller spelled it and checked whole, for a grammar that admits an indent character. `unknown` (no key) when `IndentChar` is `never`. There is no top-level `indent`. `DerivedOptions` includes it at `I = string`, so a standalone `Options` value types `layout.indent` as `string`; `createEngine`, `createRenderEngine` and `render` include it at their inferred `I`.

### `packages/types/src/options.ts::NewlineOption`

The `layout.newline` key a render's options carry: one of the grammar's `LineEnding` arms (`'\n'`, `'\r\n'`, `'\r'`, the arms of its `_newline` whitespace member), for a grammar that admits `_newline`. `unknown` (no key) when `LineEnding` is `never`. `DerivedOptions` includes it, so the engine's and a call's options both carry it without a further generic.

### `packages/types/src/options.ts::WidthOption`

The `layout.width` key a render's options carry, for a grammar whose lists may break (`Width` is `true`): the column a line is kept within. `unknown` (no key) otherwise. A tab counts two columns, and lines are measured from column 0.

### `packages/types/src/options.ts::LayoutOption`

The `layout` group of a render's options: `IndentOption`, `NewlineOption` and `WidthOption` intersected, so one `layout` key holds every whole-render layout setting the grammar admits.

### `packages/types/src/options.ts::IndentOption::layout`

The `layout` group key that carries the indent setting. Absent when the grammar admits no indent character.

### `packages/types/src/options.ts::NewlineOption::layout`

The `layout` group key that carries the newline setting. Absent when the grammar admits no `_newline` member.

### `packages/types/src/engine-api.ts::TriviaFacts`

The grammar facts `$trivia` checks against: each kind's name, the gaps an empty node of each kind holds inner trivia in, and `ir.comment`, which builds a loose string into its default arm (taking either the full spelling or the interior). It lives here so a language's hooks can carry it without importing `@semmetree/common`, which re-exports it.

Every member is `readonly`, `comment` included: the facts belong to the language and are frozen where the language module builds them, so an engine cannot change them for the others. The comment coercer is a per-language fact fixed when `hooks` is built; nothing per engine sets it.

`Kind` types `kindName`'s argument by the language's kind ids. A language's hooks and engine identity carry `TriviaFacts<API['kindId']>`, so a generated language's `kindName` takes only its own `TSKindId`: another language's kind id, an unlisted literal or a kind name is a compile error, while a value typed as a plain `number` still compiles. `kindName` is a method, so a language's facts stay assignable to `TriviaFacts` over any kind id (the default), the type the language-agnostic trivia helpers take.

### `packages/types/src/engine-api.ts::ParseOptions`

Read depth is a performance parameter and never a semantic one. Under the default, a child with substructure comes back as a stub, and each hydration is one more crossing into the native reader. `deep` makes one crossing for the whole subtree, and the generated wrap types every slot-holding node of it as it wraps the parent (`storeExpanded`), so the typing a lazy read spreads over first accesses is paid inside the parse. The two modes agree on every result because each node a read hands back names its tree, whichever depth produced it (`canFold`).

### `packages/types/src/engine-api.ts::EngineIdentity`

What a node needs to know about its engine without holding it: the language's descriptor (which carries the grammar's name), the render module hash that identifies the generated surface, the engine's render options, and the language's trivia facts. Everything in it is plain data, so a node keeps it after its engine is disposed: the node guards read only the language, and `$trivia` reads its entries through the facts, while rendering and editing need the live engine.

### `packages/types/src/engine-api.ts::ParsedRead`

What a parse produces before wrapping: the raw root data and the tree it was read from. Both types are parameters, opaque by default; the native engine fixes them to its root data and its tree handle.

### `packages/types/src/engine-api.ts::EngineDiagnostics`

Diagnostic access to native build profile and a parsed tree with a lazy read root. Retaining only the tree exports no root data; accessing the root performs its requested-depth read and retains the existing parse-error and identity contract. Public parse still requests and wraps the root. Native tools may explicitly hydrate records through the retained handle instead.

### `packages/types/src/engine-api.ts::GrammarTypeMap`

The types a grammar's runtime is generic over: `namespaces` (its `NamespaceMap`), `empty` (a union of `{ node, empty }` pairs, one per kind that realizes empty), and `trivia` (the union of its trivia kind types). A trivia kind may be stored as a kind id, so the members are constrained only to `unknown`.

### `packages/types/src/core-types.ts::GrammarTriviaEntry`

A trivia entry as input: one of the grammar's trivia kinds or a string. A string is loose input: the runtime builds it into a node through the grammar's `ir.comment` (its full spelling loses the default arm's delimiters; any other text is that arm's interior), so a stored entry is always a node.

### `packages/types/src/core-types.ts::TriviaFlanks`

The in-line whitespace a caller writes around a trivia item the source fixes in place, `$before` and `$after`. A read writes neither: the gaps beside an `ErrorNode` or a line continuation come from the options, as any gap's do. An item with either renders verbatim with them (`TriviaText::verbatim`): on a side it carries, no seam below a whitespace entry's strength is written, a line break included, so only a whitespace entry the side holds, stored or written, replaces the run. Comments carry neither field.

### `packages/types/src/core-types.ts::ErrorNode`

An ERROR region read as a value. `$text()` returns the region's own bytes, a method as every node's text is (`asTextNode`); the native read's data carries them as a string. As a trivia item it also carries its in-line adjacency (`TriviaFlanks`). Its render writes the three verbatim and no seam on either side, because a seam beside what did not parse cannot be trusted. A line break beside it stays a layout entry of its side, and the run between two regions is the earlier one's `$after`.

### `packages/types/src/core-types.ts::TriviaSetter`

`$trivia` over a grammar's trivia union: `leading()` and `trailing()` read the entries of a side and take no arguments. With its defaults (`Self = AnyUntypedNode`, `Trivia = any`) it is the loose `$trivia` every `AnyUntypedNode` may carry, so a grammar's narrower setter is assignable to it. `with(sides)` returns a changed copy, or the node itself when no side is given; its type is `Self`.

### `packages/types/src/engine-api.ts::NodeMethods`

The members every built and wrapped node carries: `$render`, `toString` (its text, so a node renders inside a template string) and `$trivia` over the grammar's trivia union (`Trivia`, defaulting to `any` like `TriviaSetter`'s). The polymorphic `this` makes it self-referential, because `$trivia.with` gives a node typed as the same kind. NodeNs' default `Built` is the node with these methods. `$update(callback)`, typed by the grammar's default builder namespace `Build`: the callback's `draft` and `build` come from the node it is called on through a generic `this`, so one signature serves every kind and a union of kinds gets a union of drafts. A generated grammar gives every node type `NodeMethods<typeof ir>`; `Build` defaults to `unknown` for a node type written without a grammar.

### `packages/types/src/engine-api.ts::GrammarInnerTrivia`

The inner trivia of a node that realizes empty: `inner()` reads its inner entries. `with(sides)` takes `inner` beside the outer sides, for a node of an empty form.

### `packages/types/src/engine-api.ts::LanguageAPI`

The type-level shape of one language: its name, builder namespaces, guards, kind ids (`kinds`, and `kindId`, the grammar's kind-id enum, which types its trivia facts' `kindName`), the kind-to-node-type map (`types`, type-only), its root and any-node types, the kind ids that render standalone (`fixedTextKindId`: those whose kind alone determines their text), its render options, `empty` (the grammar's map from each kind that can be empty to its empty form), and `indentChar`, the characters an indent unit may be made of (`never` for a grammar with none). `indentChar` names the grammar's own `IndentChar` alias, because the options type cannot carry it: its `indent` key is typed at a plain `string` unit, which `OnlyOf` passes through unchanged. Every engine type is derived from it.

### `packages/types/src/engine-api.ts::Language`

A language descriptor: the light default export of a grammar package. `load()` imports the implementation and resolves its hooks. `__api` is a type-only brand carrying the `LanguageAPI` and is never set at run time.

It carries `fileTypes`, the file types the grammar declares upstream (an empty list when it declares none), stamped by the generator from the model.

### `packages/types/src/engine-api.ts::PortableLanguage`

The descriptor of a language with bindings. The second overload sits here and not on `Language`, so a language with no bindings refuses `api: 'portable'` as a type error and not when the engine is made. The generated descriptor states both overloads and narrows on `api`, since an arrow can't satisfy an overloaded type.

### `packages/types/src/engine-api.ts::PortableLanguage::createEngine`

The language's own way to make an engine, with the portable one beside the default and strict ones.

### `packages/types/src/engine-api.ts::NativeEngineOptions`

The options a language's native engine is created with: the render options under `options`, and the engine's `nodeStorage`. It is the native boundary's shape only; `createEngine` maps its own `render` option onto `options`.

### `packages/types/src/engine-api.ts::LanguageHooks`

What a language's `load()` resolves to: the builder namespaces, guards, kind ids, trivia facts and the render module hash as data, plus `createNative` to create a native engine, `wrap` to turn a read root and its tree into the language's root node, `view` to show the data an object engine stores as a node, and `setters` to load the setters every `$with` runs through. `membership` is the language's one membership test, shared by its `is.*` guards and a query's `ofType`. `queryFlags`, present for a grammar with bindings, is each kind's flag plans (`QueryFlags`) for a `where` recorder's `is`.

The optional `hydrate` hook reuses the grammar's `hydrateChild` for a shallow child read from its own tree. Generated languages supply it so factories can consume parsed list stubs without duplicating the grammar's depth or envelope normalization.

### `packages/types/src/engine-api.ts::LanguageHooks::draftBuilders`

The language's draft builders (`draft/build.ts`), loaded with every engine so that a synchronous callback can build through them.

### `packages/types/src/engine-api.ts::LanguageHooks::resolveSlot`

The generated `resolveSlot` of the default builders' module (`factories/coerce.ts`). The default builders are in that module, so loading it for an engine that has them adds no module, and an engine with the strict or the portable builders never loads it.

### `packages/types/src/engine-api.ts::NativeLanguageEngine`

One native engine instance: renders a node lazily, resolving the call's render options over the ones it was created with; applies edits to source text; parses and reads a source; reports whether a tree handle belongs to it; and releases its native state on `dispose`.

### `packages/types/src/engine-api.ts::Rendered`

A rendered node's text: rendered on first use and cached. Disposing it drops the cached text, and any use after that throws.

### `packages/types/src/engine-api.ts::Pending`

One staged change to one file. Awaiting it commits the change once; `await using` commits it at scope exit; one neither awaited nor disposed writes nothing.

### `packages/types/src/engine-api.ts::FileChange`

A file's text before and after a change, by path. `before` is `undefined` for a file the change creates.

### `packages/types/src/engine-api.ts::ApiSurface`

Which builder surface an engine's `build` exposes: the coercing default, the strict flavour, or the portable surface, which is reserved and not implemented.

### `packages/types/src/engine-api.ts::BuildSurface`

The type of an engine's `build` for a surface: the builder namespace, its strict surface, or `never` for the unimplemented portable surface.

### `packages/types/src/engine-api.ts::Engine`

A language engine: the only value surface of a language. It carries its `EngineIdentity` (descriptor, render module hash, options, trivia facts), and builds, guards (the node guards narrow to this engine's language, by the language a node's engine carries), parses and renders. Its `parse` takes text or UTF-8 bytes, its `read` parses a UTF-8 file into a root, and `create` and `write` save a root through the native writer. The engine's `types` member is type-only, mapping each kind to its node type for generic code. Its mode parameter is invariant (`in out`), so an engine built for either mode is not assignable to one built for the strict mode.

### `packages/types/src/engine-api.ts::Engine::read`

Reads and validates a regular UTF-8 file in native code and parses it on the calling thread. The promise resolves to the same root as `parse` of the text, with the same options, or rejects with the read or parse error. Only a parse hook calling `call.source()` needs the complete JavaScript string.

### `packages/types/src/engine-api.ts::NativeLanguageEngine::readSource`

Takes a file's path or a source's bytes. Returns an opaque native input for arena parsing, a way to parse it into an object tree and a way to request the original text for an interceptor. A backend without this capability refuses file reads and parses of bytes.

### `packages/types/src/engine-api.ts::RenderInput`

What `render` accepts: any of the language's nodes, a `Renderable` of the language, or the kind id of a kind whose text the kind determines, which renders as that text. A kind id with no fixed text (an identifier, a depth sentinel) is a type error, and throws at run time naming the kind.

### `packages/types/src/engine-api.ts::Renderable`

Anything keyed by one of the language's kind ids that carries `$render` or holds the tree it was parsed from: every `.Bound`, every `.Parsed`, and a `$with` draft, whose replaced slot reads as `.Bound` while the rest keeps its parsed surface. `$render` is declared once, on `NodeMethods`, the tree once, on `HoldsTree`, and a draft is exactly what a node method's own `this` type produces, so the parameter is the declarations' own types rather than a union that would have to enumerate each surface a node can take.

### `packages/types/src/engine-api.ts::RenderCall`

The one call signature `render` has for a given input type: the options generic `R`, its literal inference and its `RenderOptionsCheck`. `render` is two of them intersected, so a draft is matched by the `Renderable` signature before the language's node union is tried. Comparing a draft against that union relates each of its several hundred members and exhausts the checker's relation depth, which is why the draft signature comes first and is a separate signature rather than one more member of a shared input union.

### `packages/types/src/engine-api.ts::LayoutKeysCheck`

The `layout` half of `RenderOptionsCheck`: every key inside a caller's `layout` must be one the language's own declared `layout` carries (`DeclaredLayout`), so a language with `newline` but no `indent` (regex) rejects `layout.indent` even beside a valid `newline`, and a language with no `layout` rejects any.

### `packages/types/src/engine-api.ts::RenderOptionsCheck`

The compile-time check on a render options literal `R`, inferred `const` so its values keep their literal types: the `layout.indent` unit must be made only of the language's indent characters, every top-level key must be one the language's render options declare, or one of `Extra` (the per-call keys, for a single render), and every key inside `layout` must be `indent` or `newline`. A generic parameter is exempt from the excess-property check an object literal gets against a fixed type, so the rest restores it: a misspelled key, `layout` for a language with no layout setting, or `indent` at the top level, is a type error where it is written.

A grammar-independent engine (`Engine<LanguageAPI>`) declares the options every language shares, because `LanguageAPI['options']` is `object & CommonRenderOptions`: `layout`, with `indent` and `newline` strings inside it. The check needs no case for it. The intersection with `object` is what lets every language's own options still extend `LanguageAPI`: a bare `CommonRenderOptions` is a weak type, and a language whose options carry no `layout` has no property in common with it. The generic engine cannot know which languages admit an indent unit, so a call that is typed here can still be refused when it renders: a language with no indent characters (regex) refuses `layout.indent` with an unknown-key error, and the types only promise what every language's options share. A language's own `layout` still narrows to its indent characters; the generic one takes any string unit.

When `R` is exactly the language's declared options type, the check is `unknown`: such a value has no undeclared key and its indent unit is the declared one, so there is nothing to add. That identity is what lets a caller generic over the language forward options typed as `API['options']`, where the full check would stay deferred and reject the very type its parameter declares. It also leaves a value with only undeclared keys to the options type's own weak-type check, which the full check's intersection would defeat. An explicit `API` type argument disables inference, so `R` takes its default, the declared options type, and the check is skipped.

### `packages/types/src/type-utils.ts::NarrowedKeys`

The keys `Admit` keeps from a narrowed node, its accessors that a narrowing retyped. It gives `never`, meaning a full node (kept as its `$type` and node marker), when the node has any `_`- or `$`-prefixed, symbol or number key besides its `$type`, the hints a narrowing repeats from its fold (`NarrowingKeys`), its node marker and `RefusesWords`' key. That last key is skipped because a value carrying a slot's words is still the narrowed node it was: counted, it would read as a full node and lose its narrowed accessors. `Markers` names the keys a node may carry besides its accessors. A kind's own interface has storage keys, so it gives none. Both the node surface (`Resolve`) and the loose config (`LooseProjection`) ask it. The package does not re-export its module, so it is not public.

### `packages/types/src/type-utils.ts::ReadAt`

What accessor `P` of a node type reads; `never` where the type has no such accessor. The setters read the declared type of a slot with it, and the loose config of a narrowed slot reads both the kind's type and the narrowing's (`LooseProjection`).

### `packages/types/src/type-utils.ts::ItemOfRead`

The item type of a slot's read when the slot is a list, else the read itself. A word is refused on each item of a list, so the lookups that compare a read with keywords take the item.

### `packages/types/src/type-utils.ts::IsExactly`

Whether two types are identical, by comparing two generic signatures that differ only in `A` and `B`. The comparison is between function types, which are not generic objects, so it resolves even while `A` and `B` are still deferred type parameters. It is the one identity test of `@semmetree/types`: `RenderOptionsCheck` skips its check on it, and the refusal walk stops on it (`Refusals`). It lives in a module the package does not re-export, so it is not public. type-fest's `IsEqual` is not used in its place: it first tests assignability both ways, which does not resolve while `A` and `B` are deferred type parameters, so a caller generic over the language could no longer forward options typed `API['options']`, and across the refusal walk it costs about nine percent more instantiations.

### `packages/types/src/type-utils.ts::IsKindConstant`

Whether a number's type is a member of a grammar's kind enum and not a plain number. An enum member's text form reads back as a plain literal, which is another type than the member; for a plain literal both are the same. The types ask it to refuse a kind constant where a slot takes a number, because at run time the two are one value.

### `packages/types/src/engine-api.ts::EngineOptions`

An engine's options, grouped by concern: the API selection (`ApiSelection`, which requires `api` for every mode except the default) and the other settings (`EngineSettings`). It is a type alias, not an interface.

### `packages/types/src/engine-api.ts::Interceptor`

Middleware around an engine's operations. Each hook receives the call and a `next` that runs the rest of the chain. The first registered hook is outermost. A parse hook wraps both `parse` and `read`, including wrapping the result and handling errors. Its `call.source()` method returns the original input before or after `next()`. For a file the first call loads the snapshot into a string and later calls reuse it. Diagnostic reads bypass parse middleware. Render hooks can transform the rendered text. File hooks run before a pending write or creation commits and can request a diff.

### `packages/types/src/engine-api.ts::Project`

A group of engines over one file set. Their file changes are staged, inspected with `staged`, `diff` and `files`, and written all or none by `save`. Disposal discards what was not saved and disposes the engines. Draft `commit` updates a parsed tree; project `save` writes committed files to disk.

### `packages/types/src/engine-api.ts::KindTypes`

A language's kind-to-node-type map, derived from two emitted type maps: `Keys` names each kind id's ir key, and `NsMap` holds each kind id's namespace, whose `Node` is the kind's node type. The key is the stamped ir key, the same fact the builder table is keyed by.

### `packages/types/src/engine-api.ts::NodeOfNamespaces`

Every node a language builds or reads, derived from its namespace map: each kind's run-time forms, kept only where the namespace has a `Node` and a `Bound` and they are objects. A kind with a `Parsed` form (a branch) contributes `Bound | Parsed`; its `Node` is the storage shape, never a node value. A kind without one (a leaf) contributes `Node | Bound`, since a parsed leaf is its `Node`. So no kind puts both its data `Node` and its `Parsed` form in the union. That matters when TypeScript narrows a value by this union (`engine.isNode`): it relates the candidate to every union member, because a `$type` shared by several members resolves to no single member. Members of other kinds fail on `$type` at once, but a branch's data `Node` shares the candidate's `$type` and names the same accessors with data return types. Relating `Parsed` to that `Node` walks the node graph through those accessors, a distinct interface at every step, and fails only far down, so it can exceed the checker's depth limit depending on what is already cached. A keyword's namespace gives its kind id (a number) for both, so keywords drop out: a kind id is not a node. A grammar's `<Prefix>Node` (`RustNode`) is this union over its `NamespaceMap`, and it is the language API's `node`, so everything `build` returns and everything `parse` reads is accepted by `render` by identity, with no structural relation from a `Parsed` node to its storage type, with no second list of kinds.

### `packages/types/src/engine-api.ts::Types`

The kind-to-node-type map of an engine, for generic code over any engine.

### `packages/types/src/engine-api.ts::ApiOf`

The `LanguageAPI` a descriptor carries.

### `packages/types/src/engine-api.ts::CommonRenderOptions`

The render options every language shares, under the `layout` group (`indent` and `newline`, both strings): what a caller holding an `Engine<LanguageAPI>` can pass to `render`. `LanguageAPI['options']` is `object & CommonRenderOptions`, so the generic engine declares them and `RenderOptionsCheck` needs no generic case; a language's own options add its kinds' option sites and narrow `layout` to the units it admits. The `object &` keeps the declared type from being a weak type, which would reject every language whose options carry no `layout`.

### `packages/types/src/index.ts::ArgsOf`

The union of a function's argument tuples over every declared overload, up to eight (a list builder declares its items and its one array, each with and without the options, and a forwarding wrapper adds its own), a rest signature as much as a fixed one; a bare rest array reads as its element type's mutable array. Each `infer` is bounded by `readonly unknown[]`, because an unbounded rest `infer` carries a mutable `unknown[]` bound that a generated coercer's `readonly` rest parameter fails, and one failed signature fails the whole match. A forwarding wrapper declares its own surface first and its target's overloads after, and `infer P` against a plain call signature would keep only the last of them, so a seat typed through the wrapper would refuse the prebuilt node and the optional own-surface the wrapper accepts at runtime. The overlay wire types and any future consumer use this, never bare `Parameters`, for factory references. For a generic numeric call (`<const N extends …>(value: N & NumericLiteral<N, …>)`) the row is the widened call: each type parameter resolves at its constraint, where the refusal is the identity, so the row keeps the plain `string | number | bigint` and the comparison with the entry holds.

The builder is matched as a method (`SignaturesOf`), not as a function. Matching several signatures at once infers each argument list at its type parameters' constraints, then compares the signatures with every type parameter read as `any`, which a builder that infers its config's fields refuses. Between functions that comparison fails the whole match; between methods the parameters may differ in either direction, so it holds. The outer `F extends unknown` keeps a union of builders read one by one, and `never` as `never`.

### `packages/types/src/index.ts::FormValue`

The slot's type is read off the config the surface's own builder takes, so a form takes loose input on the loose surface and nodes on the strict one with no second list of types. A loose config carries an optional `$type`, which is what tells the two surfaces apart: the loose one takes the config beside the value, as its one-slot kinds do, and the strict one takes the value only.

### `packages/types/src/index.ts::FormArgs`

It distributes over the config so that the argument union is worked out where a call is checked. Written out at the route, the union of a slot's whole input beside another builder's arguments is too large for TypeScript to represent on a kind that holds many others.

### `packages/types/src/index.ts::FormItems`

The rest type of a form that leaves a list slot, taken from the array the slot's config key holds, so a non-empty list still asks for its first item.

### `packages/types/src/slot-hints.ts::SlotHint`

What one slot of a kind interface contributes to its node surfaces: the type its `$with` setter and factory take (`input`), whether the slot is optional, and whether the setter takes the input as rest arguments (`rest`, where the input is the rest type) rather than as one value. `config` names what the setter admits beside each element: the config object of the group an elements seat holds, or what an item reads as in a list that reads its items through their wrapper. The stored input keeps elements only. The emitter stamps one per slot on the interface's `__slotHints__`; every node surface reads the hints and never infers a slot's input from its storage key.

### `packages/types/src/slot-hints.ts::ListViewHint`

Marks a kind that reads as a list, a separated list or a list owner: the type its items read as (`Element`) and the options its list factory takes. Stamped under the reserved `$listView` key of `__slotHints__`. The node's surface becomes a `ListView` of those items, so one item type serves every surface: indexing and every array method yield it, and a slot's setter admits it, so a read item is always accepted back.

### `packages/types/src/slot-hints.ts::ListSlotHint`

Marks a slot that holds a list, carrying the arguments of the kind its setter builds (`Args`, that kind's `BuildArgs`). Stamped per slot under the reserved `$listSlots` key of `__slotHints__`. The slot's setter (`ItemsSetter`) takes the same arguments as that kind's strict builder, so `$with.<slot>` is that builder. The kind is either the slot's own list kind or the list a chain of wrappers holds (`hoistedListKind`); a builder whose sole slot repeats counts as a list (`buildsFromItems`). When a wrapper above the list is optional, `Args` adds `[]`, so the empty call drops the optional wrapper. An empty array is among `Args` where it builds something. Where it leaves an optional slot out, `Cleared` is true instead, and the slot of the result reads as `undefined`. The whole node and, on an optional slot, no argument stay separate setter forms.

### `packages/types/src/node-surface.ts::ArrayArgs`

Of a builder's argument lists, those that are one array of items. A setter whose slot takes a single value reads only an array as items, so it offers these and not the spread form.

### `packages/types/src/node-surface.ts::FlatShapesOf`

The flattened members of a seated node, one shape per seat, intersected; both the `Bound` and the `Parsed` alias of a seated kind add it to their surface. A required seat has one shape, present. An optional seat is the union of a present and an absent shape. Each flattened field is a property whose value is its reader: a function on the present shape and `undefined` on the absent one, so a plain property check narrows the whole shape, siblings included (`if (block.matchArms !== undefined) block.lastArm()`); `$has` (`FlatHas`) narrows it the same way, and also answers a flattened key that a node holds whatever its type.

The present shape reads the seat and every flattened field, and its `$with` sets every flattened field and the seat; clearing the seat yields the absent shape. The absent shape pins every flattened field to `undefined`, reads the seat as `undefined`, and its `$with` sets only the group's required field (when the group has exactly one) and the seat, each yielding the present shape; an optional field cannot be set on an absent group. Each setter names the node it yields (the surface, the other seats' shapes, and this seat's new shape), so a chain keeps the shapes. The surface's own `$with` omits the seat and its keys, so the shape's setters are the only ones. The union is one level per seat, which keeps it shallow for the checker.

### `packages/types/src/slot-hints.ts::FlatHint`

Marks a kind that seats a flattened group: the slot that holds the group (`Slot`), the group's type, the keys that flatten it (`Keys`, a map from the name the parent reads and sets each key by to the group field it stands for; the two differ only for a key the seat prefixed), and whether the seat is optional. Stamped under the reserved `$flat` key of `__slotHints__`, from the fact that gives the strict factory its flattened config keys; a kind that seats several groups stamps the union of their hints, and the surface types read each key, accessor and setter from the hint that names it. Each key is a reader property and a `$with` setter on the parent, with the shape the group's own accessor and setter have for its field, present or absent as `FlatShapesOf` gives them; the seat's own accessor stays, except where a key spells it.

### `packages/types/src/node-surface.ts::NarrowTo`

What a supertype guard narrows its input to, given the supertype's member kind ids `D`. A numeric input keeps the ids in `D`. A node whose `$type` is a union of ids keeps the whole node when they all lie in `D`, and is intersected with `{ $type: D }` on the ids that do. A node broadly typed `$type: number` is intersected with `{ $type: D }`; it is detected by identity with `number`, because a numeric enum member accepts any `number` in assignability and would otherwise be taken for a member. It reads the `$type` property only, so a `.Parsed` union is never related to a storage interface.

### `packages/types/src/slot-hints.ts::Remap`

Key-remapping removal of the keys `K` from `T`. It is the only form used to drop members: `Omit` does not distribute over a union and collapses it to its common keys, and a declared type built on it lost its keys and cascaded into thousands of errors. Remapping keeps each member's keys.

### `packages/types/src/slot-hints.ts::ModifiersHintOf`

The vocabulary flags a node type's kind declares, read from its `__flags__`, which a bound grammar's `portable.ts` declares on the kind's node interface and the parsed surface carries (`SurfaceOf`); `never` for a kind with none.

### `packages/types/src/slot-hints.ts::SlotHintsOf`

The slot hints of a kind interface without the reserved entries (`$listView`, `$listSlots`, `$placed`, `$flat`, `$branch`, `$clears`, `$text`, `$counted`), so a setter is produced per slot and never for those facts.

### `packages/types/src/slot-hints.ts::PlacedHint`

What the builder takes at a slot (`Input`, the slot's type in the loose config, texts and configs included), and the kind ids among it that it puts into a kind the slot holds, given alone (`Alone`) and in an array (`Items`). Stamped per slot under the reserved `$placed` key of `__slotHints__`, for a slot that takes more than it holds. A setter takes the nodes of `Input` and these ids, and puts each into the kind the builder puts it into; the texts, numbers and configs of `Input` go to the builder alone.

The ids are listed apart because `Input` can't give them back: next to `number`, TypeScript folds a kind id into it.

### `packages/types/src/node-surface.ts::PlacedAt`

The nodes and kind ids a slot's builder puts into a kind the slot holds, given alone. The slot's setter takes them too.

### `packages/types/src/node-surface.ts::PlacedItemAt`

The nodes and kind ids a slot's builder takes as items of an array.

### `packages/types/src/node-surface.ts::PlacedItems`

The arrays a slot's builder takes, with only the nodes and kind ids of their items left.

### `packages/types/src/node-surface.ts::OpenItemsSetter`

A list slot's setter for an array that may turn out empty, `names.map(…)` say, where an empty one leaves the slot out. It takes the array, or its items spread. A list literal and an array known to hold an item go to the setter's own rows, whose result says that the slot is set.

### `packages/types/src/node-surface.ts::PlacedList`

The arrays a slot's builder takes (`PlacedItems`). Where an empty array leaves the slot out, the array has at least one item (`SettingItems`).

### `packages/types/src/node-surface.ts::SettingItems`

A list type as the setter of a slot takes it that an empty array leaves out: with at least one item, since the setter's result says that the slot is set. An array of unknown length may be empty, so `OpenItemsSetter` takes it there. Every other slot takes the list as it is. A slot whose array may be empty or a list with a fixed last item, like rust's match arms, has two list types, and each is answered by itself: together they would take the items in any order.

### `packages/types/src/node-surface.ts::AdmitsList`

A setter of one array of items. The array is inferred as a tuple, so an item type that holds only for the last item (`[...A[], A | B]`) is checked by position.

### `packages/types/src/node-surface.ts::PlacedRows`

`PlacedList` as a setter's arguments: the array, or its items one by one where the setter's own rows (`Rows`) take items so. The array is a `ListItems`: a list node reads as an array of its items, so a bare array type would take a list node of another kind, which the builder refuses.

### `packages/types/src/node-surface.ts::SetterInput`

What a setter of one value takes: the slot's own input and the nodes and kind ids placed there (`PlacedAt`). An array in the input takes no list node (`ArraysAsItems`).

### `packages/types/src/node-surface.ts::ArraysAsItems`

A type with each array in it as a `ListItems`, so that no list node passes for one. An empty array is written `readonly never[]`, which only `[]` fits: beside `readonly []`, whose length is a literal, TypeScript tells the arrays of the union apart by `length` and then compares the rest member by member, where a tuple's last item is not one, so rust's match arms would pass without the last one.

### `packages/types/src/node-surface.ts::KeyInput`

What the setter of a flattened key takes: `SetterInput`, and the arrays the builder takes there.

### `packages/types/src/node-surface.ts::NodeIn`

The nodes among a slot's builder input. It is a conditional type of its own, since `Extract` in its place writes a declaration that refers to itself.

### `packages/types/src/node-surface.ts::AdmittedReads`

The narrowed readers of a value a setter is given, each with the type the slot admits. It is exported because the declaration files of the grammar packages name it: without a name, the declaration of a setter over a narrowed list refers to itself and can't be written.

### `packages/types/src/slot-hints.ts::CountedHintOf`

The `$counted` entry of a node type's `__slotHints__`: each slot that counts a repeated keyword, by its accessor, with the keyword's kind id; `{}` for a type with none. The accessor's type is the count, so the element type of the slot's view (`query.ts::SlotItem`) and its recorder member (`query.ts::SlotRefOf`) are read from here.

### `packages/types/src/slot-hints.ts::ListViewOf`

The `$listView` hint of a kind interface, or `never` when the kind does not read as a list. It is the single test, so no surface infers it from an accessor's name or from storage keys.

### `packages/types/src/slot-hints.ts::module`

The hints a grammar's interfaces carry about their slots, and the types that read them. The node surface and the draft types both learn a slot's input, whether it may be empty and what a kind holds as a list from here, so neither derives them again and neither module imports the other. `node-surface.ts` re-exports the ones generated code and callers name.

### `packages/types/src/slot-hints.ts::HintsOf`

The slot hints a node type is stamped with, reserved entries included; `never` where it has none.

### `packages/types/src/slot-hints.ts::FlatOf`

The `$flat` hint of a kind interface, a union where the kind seats several groups; `never` where it seats none.

### `packages/types/src/slot-hints.ts::FlatKeyNames`

The names a kind reads and sets its flattened groups' fields by.

### `packages/types/src/slot-hints.ts::FlatSeatSlots`

The slots that hold a flattened group.

### `packages/types/src/slot-hints.ts::BranchOf`

The `$branch` hint of a kind interface; `never` where the kind has no optional branch.

### `packages/types/src/slot-hints.ts::BranchNames`

The slots of an optional branch.

### `packages/types/src/slot-hints.ts::ListSlotsOf`

The `$listSlots` hints of a kind interface, by slot; an empty object where no slot holds a list.

### `packages/types/src/slot-hints.ts::ClearedBy`

The slots a setter clears besides the one it sets, by the `$clears` hint; `never` for a slot that clears none.

### `packages/types/src/slot-hints.ts::SlotInput`

What a slot's setter takes, by its hint.

### `packages/types/src/slot-hints.ts::SlotOptional`

Whether a slot may be empty, by its hint.

### `packages/types/src/slot-hints.ts::SlotRest`

Whether a slot's setter takes its input as rest arguments, by its hint.

### `packages/types/src/slot-hints.ts::SlotConfig`

What a slot's setter admits beside each element, by its hint.

### `packages/types/src/slot-hints.ts::IntersectionOf`

The intersection of a union's members.

### `packages/types/src/slot-hints.ts::IsBroadNumber`

Whether a type is `number` itself, by identity: a numeric enum member accepts any `number` in assignability, so a test by `extends` would take `number` for one of the members.

### `packages/types/src/node-surface.ts::ListView`

What a kind that reads as a list adds on top of its own accessors: `ReadonlyArray` of its items, and the list factory's options flattened on as read-only properties.

### `packages/types/src/node-surface.ts::Setters`

One setter per stamped slot, reading only `__slotHints__`, except a flattened group's seat and keys, whose setters `FlatShapesOf` gives per shape. The hints come from `Of`, which defaults to the node itself; a seated kind's surface reads them from its own interface while its setters return the alias, which would otherwise refer to itself. A required slot takes its input and returns the node with that slot's accessor retyped to the input. An optional slot also has a no-argument form that clears it, and reads back `undefined`. A slot stamped `rest` is set with rest arguments, its input being the rest type, exactly as the factory takes it; a slot whose input is an array but is not stamped `rest` takes the array as one value. The retyped accessor comes from the declared input, never from the argument's own type: inferring the argument per call is what made type-checking unbounded.

A slot stamped in `$listSlots` also takes the builder arguments of the list kind it holds, `(options, ...items)` or `(...items)`, each item admitted like the factory's element input; it returns what the slot's setter returns for the whole node. `$with` is never callable.

### `packages/types/src/node-surface.ts::WithOf`

The type of `$with` on a node: its slot setters. A node passes itself in (`WithOf<this>`) because `this` is not allowed inside a nested type literal.

### `packages/types/src/node-surface.ts::WithSlot`

The node after `$with.<slot>(v)` (the accessor reads the slot's input resolved through the `.Bound` map, so the replaced slot reads as its kind's `.Bound` surface): the node with the slot's accessor and `$with` removed by key-remapping and re-added, the accessor reading the slot's input type and `$with` pointing back at this type, so a chain accumulates. A plain intersection would leave each an overload pair in which the original signature wins. A resolved node that is itself a `ReadonlyArray` (a list view) is kept as it is, not read as a plain array. On a kind that is a required choice of arms, the slots the setter clears (the kind's `$clears` hint) are re-added reading what an unset slot reads (`LeftOutRead`), so a refinement an earlier setter in the chain gave a cleared slot does not outlive the switch.

An edited node keeps its parsed shape, so a child the edit left alone still reads as the parsed node it is. Its `$trivia` is retyped too (`EditedTrivia`): the setters return the kind's `.Bound` rather than the parsed node. An edited node is no longer the parsed node it was built from, and typing it this way is what lets the checker compare an edited node with the kind's `.Bound` and finish. With a parsed `$trivia`, that comparison asked again whether the parsed node is a `.Bound`, through `$with`, and each turn built a new edited type (`WithSlot<WithSlot<…>>`). The cycle never met a pair it had already seen, so the check ran out of stack depth (TS2321), or failed, depending on which files the program had checked first. An edited node is therefore not assignable to the parsed type; a slot takes it as an admitted input.

### `packages/types/src/node-surface.ts::LeftOutRead`

What the accessor of a slot `K` reads once the slot is left out: the empty list where the kind's own read is a list that is never `undefined`, else `undefined`.

### `packages/types/src/node-surface.ts::SetRead`

What an accessor reads after its setter was given a `V`: the input resolved to bound nodes, and `LeftOutRead` where `V` admits `undefined`.

### `packages/types/src/node-surface.ts::EditedTrivia`

The `$trivia` of an edited node: the trivia setter of `Self` with its result retyped to the kind's `.Bound` (`BoundFormOf`), keeping the trivia entry type.

### `packages/types/src/node-surface.ts::EditedQuery`

The `$query` of an edited node: that of the kind's `.Bound` (`BoundFormOf`), so its views hold bound nodes.

### `packages/types/src/node-surface.ts::BoundFormOf`

The `.Bound` surface of a node's kind: the entry of the `.Bound` map at the node's `$type`, or the node itself when its `$type` names no entry.

### `packages/types/src/node-surface.ts::BoundOf`

The surface of every engine-bound node, computed from a kind's main interface and the id-keyed map of `.Bound` interfaces. Accessors are the main interface's own, each returning the child's `.Bound` (a stored kind id passes through unchanged; a supertype distributes member by member); the storage members stay; kinds that read as a list gain `ListView`. A seated group's slot accessor and its flattened keys are left to `FlatShapesOf`, which the emitted `X.Bound` adds on top. It does not add `$with` or the node methods: the emitted `X.Bound` interface composes those on top (`$with` through `BoundWithNode`, which returns the node, and the methods through `NodeMethodsOf`). Children resolve through named interfaces in the map, so type-checking resolves lazily and never infers through the tree's recursion.

### `packages/types/src/node-surface.ts::ParsedOf`

The surface of a tree-bound node: the same computation as `BoundOf` with children resolved through the id-keyed map of `.Parsed` interfaces, so a parsed node's children are parsed nodes. A seated group's slot and flattened keys are left to `FlatShapesOf`, as for `BoundOf`. It receives only the parsed map. A parsed node carries its position (`$span`, a `ByteSpan`) at run time, but the position is not part of the public node type; internal tools read it through `spanOf` in `@semmetree/common/utils`. The emitted `X.Parsed` interface of a kind with a structure adds `HoldsTree`, the node methods and `$with` through `WithNode`, which takes the `.Bound` map, because a slot replaced through `$with` holds a factory node until it is committed and reads as its `.Bound` surface. A terminal kind's `X.Parsed` does not go through `ParsedOf`: it is the leaf's data over `HoldsTree`, with no node methods and no `$with`, because a parsed leaf is plain data.

### `packages/types/src/node-surface.ts::Admit`

What an input admits where it names a node: each member with a numeric `$type` becomes the object `{ readonly $type: Id } & NodeMarker` of that kind, written out in place so a hover shows it flat, plus the reads a narrowing record narrows (`AdmitNode`). A node that already carries a fold narrowing (`NarrowingMember`, which `Narrowed` sets on what a fold builder returns) is kept whole, which makes `Admit` idempotent on it: a setter's value is admitted twice, once by `ConfigFieldValue` and once by the setter, and a second pass that collapsed it would drop the reads the first kept. Both arms are facts of the object at run time, the ones `isNode` tests: every node holds a source stamp, set where a builder, a read or a validator's copy creates it, and every object read from a parse also holds its tree's token, a parsed leaf included. `Renderable`, what `engine.render` takes, is defined as `Admit` of a bare `$type`, so the two cannot drift apart. Arrays and tuples are mapped element by element, and everything else (leaf text, kind ids, brands, config objects) is unchanged. It distributes over unions. A built node, a parsed node and an edited node (a draft) all pass by kind with no structural comparison beyond a fold position's narrowed reads, so nesting a draft into a builder or a parent's slot cannot exceed the checker's depth. A storage-shaped object is refused, because the storage interfaces are internal and hold neither arm; so is a structured clone or a JSON copy of a parsed node, which leaves its tree behind. Builder parameters, strict config fields, setters and the generated coercers' internals all admit through it. By itself it cannot refuse an untyped node, since TypeScript admits a plain `number` into any numeric enum; a function that admits a node adds `RefuseUndeclared` over the value it infers. The loose surface applies it to each node arm where that arm enters the widening (the passthrough of `TagEachArm`, `LooseOrConfigBag` and the depth and cycle cut-offs, a leaf's node arm, a kind enum's node arm), never to a widened value as a whole: a kind-tagged config (`{ $type: Name } & <config>`) also carries a numeric `$type`, and for a kind without fields it is the same type as that kind's storage, so only the place a node arm is introduced can tell the two apart.

### `packages/types/src/node-surface.ts::DirectValue`

Written by the types emitter into `T.<Kind>.Loose` of each kind with a `directSlotOf`, over `LooseConfig`'s member for that slot, so the direct value and the config's slot can't differ. Only `Loose` has it: a slot that holds the kind reads `LooseConfig`, and takes no more than before. A tagged config (`$type` without a node marker) is a plain object and is left out too, as the builder's `_isConfig` test has it.

### `packages/types/src/node-surface.ts::ValueSetter`

A slot setter: one value admitted through `Admit` (for a repeated slot, its items as rest arguments or one array of them, each admitted the same way, a never-empty slot's items being `NonEmptyArgs` through `RestItems`), and no argument to clear an optional slot. It is generic over the value (`AdmitsOne`, `AdmitsEach`), so it refuses an untyped node, and a word whose literal text the slot refuses (`RefuseUndeclared` against `RefusedWordsAt<Of, K>`). Otherwise `$with.<slot>` takes every node, kind id and array of them that the builder takes for the slot (`SetterInput`); texts, numbers and configs go to the builder alone. The generated builders refuse an untyped node the same way.

### `packages/types/src/node-surface.ts::ItemsSetter`

A list slot's setter, generic over its arguments (`const A extends Args`), where `Args` is the `BuildArgs` of the kind the slot's setter builds, carried by `ListSlotHint`. The setter therefore takes what that kind's strict builder takes: its items, or one array of them, each with or without the options first. It also takes the nodes and kind ids that the slot's own builder takes there (`PlacedRows`). `RefusingInput` refuses an untyped item, and `RefuseLoneList` a lone array that is not the item list. The slot's whole node and, on an optional slot, no argument are the other signatures of `SlotSetterOf`.

### `packages/types/src/node-surface.ts::ListOptions`

A list's options bag where a caller passes it: a list slot's setter and a generated list builder (through `listOptionsParam`). It is closed to nodes by an absent `$type`: a list node reads as a `ListView` that carries the same option keys (`delimiter`), so without the closure a list node of another kind would be taken as the options. The `ListView` itself keeps the bare options, since a list node does have a `$type`.

### `packages/types/src/node-surface.ts::SlotSetterOf`

A slot's setter: `ValueSetter`, and for a list slot also `ItemsSetter`. Where an empty array leaves the slot out (`ListSlotHint`'s `Cleared`), `ClearingSetter` takes it, and `OpenItemsSetter` one that may be empty. They stand between the two, because a value typed `any` picks the first signature and `SetterResults` reads the last.

### `packages/types/src/node-surface.ts::WithNode`

`$with` for a node: the slot setters of `WithOf`, whose results read a replaced slot through the `.Bound` map. Each emitted `.Bound` and `.Parsed` interface declares it over `this`.

### `packages/types/src/node-surface.ts::WithEdits`

`$withEdits(callback)` for the node types that have a `$with`. One generic signature for every kind, whose `this` is the node it is called on, so the draft is typed by that node, a union of kinds included, and the result is the kind's bound node (`BoundFormOf`), since a callback's type can't prove it wrote nothing. `Build` is the grammar's default builder namespace, which the draft builders are typed from (`DraftBuilders`); `ByBound` maps a kind id to its bound node. A generated grammar gives it once, in `NodeMethodsOf`, to every node type with slots, and to each comment kind beside `NodeMethods` (a comment has slots but no sides); a leaf does not get it. The result of a setter (`WithSlot`) keeps it, since `WithSlot` keeps every member of the node but `$with`, `$trivia`, `$query` and `$snapshot`.

### `packages/types/src/index.ts::LayoutNs`

The namespace family of a layout kind: a member of the grammar's `_layout` supertype or a depth mover (tight, space, tab, newline, blankline, double blankline, indent, dedent, whichever the grammar declares; `layoutTokenKindsOf` is the one classifier). Like a keyword its storage is its id, so `Node` and `Bound` are the id and the builder takes no arguments. Unlike a keyword it has no text of its own, because the bytes a layout kind renders come from the render options (the newline arm, the indent unit): `Loose` is the kind id alone, and a text such as `' '` or `'\n'` is not accepted for a layout kind. It has the member set of `NodeNs` and `KeywordNs`, so `ConfigFor`, `LooseFor` and `WidenValue` index it the same way.

### `packages/types/src/index.ts::NodeNs`

The single computed namespace of a kind. `Bound`, `Parsed` and `Empty` are the kind's engine-bound surface, its tree-bound surface and its empty form (`never` when the kind cannot be empty). `Loose` and `LooseArgs` admit a node of the kind through `Admit`.

### `packages/types/src/node-surface.ts::SupertypeSurface`

The union over a declared supertype's members of the node each id-keyed map holds for it: a member with a `$type` resolves through the map, and a stored kind id passes through. It is the one derivation behind both `S.Bound` (the `.Bound` map) and `S.Parsed` (the `.Parsed` map), so the two unions can never disagree about which members a supertype has.

### `packages/types/src/node-surface.ts::FormsHolding`

The members of a supertype union whose `$with` setter for a slot admits a given value. A union's `$with` is the intersection of its members' setters, which is the sound type for a call that must work on every member, so a slot whose members disagree on its value type refuses all values at the union. The helper distributes over the union and keeps a member when one overload of its own `$with` setter takes the value as first argument, so it is derived from the same slot types the setters are and cannot drift from them. Overloads are read through `SetterParameters`, since inferring from an overloaded type sees only its last signature: an optional slot's nullary clearing overload and a list slot's rest overload would otherwise hide the overload that takes the node. The nullary overload admits nothing. Comparison is `[Value] extends Params`, not distributive over `Value`, so a union-valued `Value` must fit whole. A member without that setter, or whose setter does not admit the value, drops out; if none admits it the result is `never`. An untyped `Value` (any member whose `$type` is a plain `number`) gives `never` before the comparison: `SetterParameters` reads a generic setter's parameters with its type parameter at the constraint, which drops the `RefuseUndeclared` check the setter applies to the value it infers, and TypeScript admits `number` into any numeric enum, so the comparison alone would keep forms whose setters refuse the value. The check is the setters' own walk (`Refusals`), with no declared input.

### `packages/types/src/node-surface.ts::BoundWithNode`

`$with` for an engine-bound node: the same admitted slot setters as `WithNode`, but each returns the node itself, since a bound node is not tied to a tree and needs no retyped accessor. A tree-bound node keeps `WithNode`, whose setters return the node with the replaced slot reading as `.Bound`.

### `packages/types/src/index.ts::UndefinedIfOptional`

`undefined` for a key the node declares optional, `never` for a required one. `ConfigOf` appends it to the two keyword-presence arms (boolean keyword, kind enum), so an explicit `undefined` is accepted exactly where the key itself may be omitted. The optional key keeps it spelled out because the types are published, and a consumer compiling with `exactOptionalPropertyTypes` must still be able to pass `{ key: undefined }` for an optional slot.

### `packages/types/src/index.ts::PlainBuilders`

A builder's own public overloads are generic, and a generic parameter gives no contextual type to its argument, so a coercer's inner helper whose result is inferred from the parameter it fills (`_keywordOr`) would infer `unknown`. The first signature takes any overload's arguments, so a call with none, or a forwarding builder's first form, still resolves; the last is the builder's own last overload, so `Parameters<typeof F.buildX>` and `ReturnType<typeof F.buildX>` read what they read on the builder itself.

### `packages/types/src/vocabulary/utils.ts::Modifier`

Marks a modifier. `readonly async?: Modifier` declares one that a node's `$modifiers` lists; a guard tests it (`is`), and a builder step or a structure's `$modifiers` sets it. It is never a member of a structure. A `boolean` member is data, as the `sign` of a python complex pattern is.

`readonly accessLevel?: Modifier<Values>` says instead that a kind takes a fact its path keeps (`PathFacts`): the kind, and every kind beneath it, has a path for each of the values. `Modifier<V.AccessLevel.Any<G>>` takes every value and `Modifier<V.AccessLevel.PrivateName<G>>` that one. `never` in its place says that a kind beneath takes none.

No value satisfies the marker, so a structure can only leave the member out.

### `packages/types/src/vocabulary/utils.ts::ModifiersAt`

The names a path's `$modifiers` may list. A language's map says it where it has the path, since the vocabulary declares some that a language has no form for.

### `packages/types/src/vocabulary/utils.ts::ModifierOf`

Marks a kind beneath another as a value of a fact that its path keeps, by the fact's name: a static method and python's class method are values of `receiver`, a field's `?` and `!` of `presence`. Values of one fact exclude each other, and a value of one stands with a value of another in any order of steps. A kind without the mark keeps its place in the path, as `signature` does. Access levels and `extern` need no mark, since their paths are derived from the fact itself (`PathFacts`).

The mark adds nothing to the kind's type. The reader takes it from the declaration (`bindings/vocabulary.ts::VocabularyKind`), and only from the one that has the `$path`.

### `packages/types/src/vocabulary/utils.ts::PathFacts`

The facts a path keeps rather than a slot or a modifier, in the order the path writes them: `declaration.function.extern.public`. A value of a fact is declared once, in a namespace with the fact's name (`AccessLevel.Public`), and the paths are derived from the kinds that take it (`bindings/path-facts.ts::pathFacts`).

### `packages/types/src/vocabulary/utils.ts::RefinedBy`

A kind that takes one value of a fact its path keeps: the kind's own members, and the value's in place of those the value declares. A value adds a member (`Restricted` adds `path`), or leaves one out by declaring it `never` (`PrivateName` leaves `abstract` out). Only the generated augmentation writes it.

### `packages/types/src/keyword-presence.ts::BooleanKeyword`

The brand on a keyword-presence slot's boolean storage, carrying the keyword's text. It lives in its own module so the query types read it (`IsBooleanKeyword`) without importing the package index.

### `packages/types/src/keyword-presence.ts::CountedKeyword`

The brand on a count slot's input hint, carrying the keyword's text: the slot holds how many times a keyword the grammar repeats occurs. The type level reads a plain `number` in a hint as a bare kind id, so without the brand a count's loose input widens to `unknown`. `WidenBrandMembers` reads it as a number, and `BareKindId` leaves it out.

### `packages/types/src/keyword-presence.ts::IsCountedKeyword`

Whether a type carries the `CountedKeyword` brand. It distributes over a union, so an optional hint, which may be `undefined`, gives `boolean`, not `true`. `ConfigHoistedValue`'s count arm therefore applies only to a required hint (a `repeat1` count); an optional count's config value stays the brand, which takes a plain number, as an optional boolean slot's stays `BooleanKeyword`.

### `packages/types/src/query-plan.ts::QueryPlan`

The plan language one condition compiles to, which the native walk and `holds` both evaluate. Leaves read the values a slot holds, the slot named by its number in each kind (`SlotSubject`): `eq` and `match` their text, `present` that one exists, `absent` that the node has the slot and it holds none, so on a node without the slot both fail and only a `not` around one holds, and `is` their kind ids: the id the read stores for a value it stores as a unit (an enum kind's member, however its node spells it), and the stamped kind id of any other. An `is` leaf may instead test the reached value itself (`SelfText`), a node by its stamped kind and a unit by the id the read stores for it: under a `child` step that guards a kind's own plan to the nodes of that kind. The ids are expanded by membership when the plan is compiled, as `ofType` expands them, so the evaluators compare ids and never names. `child` moves the condition to a value the slot holds, a node or a unit, narrowed by an anchor that counts both, so a flag spelled inside a wrapper (rust `function_item (function_modifiers "async")`) is still one plan. `not`, `and` and `or` combine. A constant is `and` or `or` over no plans, never an op of its own: a plan that always holds (a flag the kind's own form spells) is `{ op: 'and', of: [] }`, and one that never holds is `{ op: 'or', of: [] }`. A `child` step with `same` also compares two texts (`SameText`), as `#eq? @_object @name` does in a tree-sitter query.

### `packages/types/src/query-plan.ts::SameText`

Two places of one match whose texts a `child` step compares: `item` leads from the value the step tests, `node` from the node that holds the value. It holds where each place has exactly one text and both are the same, so a slot that is empty, or has several values, never agrees. python's `@area.setter` above `def area` makes a setter: `item` is the object of the decorator's dotted name, `node` the method's name. It is evaluated only after the step's own condition holds on the value.

### `packages/types/src/slot-hints.ts::SlotModifiersHintOf`

The vocabulary flags a slot test can read on each of a node type's slots, by slot accessor, read from its `__slotFlags__`, which a bound grammar's `portable.ts` declares on the node interface beside `__flags__` and the parsed surface carries (`SurfaceOf`); `never` for a type with none. It is what types a flag carried by a kind read as a kind-id leaf, which has no node interface of its own.

### `packages/types/src/node-surface.ts::RefuseUndeclared`

Why the refusal needs a generic check. TypeScript admits a plain `number` into a numeric enum, into one of its members, into a union of members and into an object property typed by one, so `{ $type: number, $render }` fits `Admit` of every kind. No non-generic shape separates `number` from an enum member:
- Mapping the member to its numeric literal refuses `number`, but it admits another language's member of the same value, and the per-language enums are what refuse a foreign node.
- Intersecting the member with its literal reduces to `never`.
- Giving untyped nodes an enum of their own breaks `AnyUntypedNode` as the type every typed node flows into: a member of one enum is not assignable to another, and the only type every member flows into is `number`, which flows back into every enum.

So the admitting function is generic over the value, and the check reads the type it infers. A generic parameter also loses TypeScript's excess-property check, which applies only to a target that is not generic, so given the parameter's declared input the check refuses a key that input does not declare as well. One walk finds both (`Refusals`), reading the value beside its declared shape. A value typed `any` is refused inside a config and in an argument list, and passes as the whole value. Refused there too, it would take the type from `ReturnType` of every builder with one config parameter: `ReturnType` asks whether the function accepts `any` arguments, and answers `any` when it doesn't. An argument list is a tuple holding the `any`, so that question doesn't meet the refusal. The setters of the node surface are built on it (`AdmitsOne`, `AdmitsEach`, `ListItems`), and so is every generated builder: a strict builder per node-valued slot (`RefusingConfig`, a positional value, a rest of items), and a loose builder, or a strict one whose whole config is generic, over its whole input with that input as `Declared`.

The refusal is one fixed key, `refused`, whose value names the reasons. A key per reason fails both ways it can be written. Keyed by the walk directly, the mapped type makes TypeScript check at the declaration that the generic key is a property key, which chases the walk while its value is still a type parameter, where nothing ends it, until the instantiation depth overflows. Keyed by the walk through `infer`, the mapped type becomes a place TypeScript infers the value's type parameter from, and that pulls the parameter back to its constraint, the declared input, which the walk admits unwalked. A fixed key is neither. The alias stays a conditional on the walk, so while the value is a type parameter TypeScript keeps the name `RefuseUndeclared<…>` in hovers and declaration emit instead of expanding the walk, which the declaration of an exported setter could not serialize.

From type-fest, the walk takes `KeysOfUnion` for a union's keys (`KeyRefusals`). The rest of what it offers here does not fit. `IsEqual` is not the identity test (`IsExactly`). `IsAny` wraps its argument in `NoInfer`, which costs about eleven percent more instantiations at every step of the walk, so the walk tests `any` inline. `Exact` refuses keys alone, so it would be a second walk beside the one that finds untyped nodes; it recurses along the declared shape, which the named loose configs make recursive; and it is written as an F-bounded constraint.

### `packages/types/src/node-surface.ts::AdmitsOne`

A function that admits one value: generic over the argument list that holds it (`WholeAny`), so `RefuseUndeclared` can read what the caller passed and check it against `Declared`, the slot's words (`RefusedWordsAt`), and a value typed `any` is refused. Every single-value setter of the node surface (a slot, a flat key, a seat) is one; when its parameters are inferred from outside, as `FormsHolding` does, the value takes its constraint and the check is `unknown`.

### `packages/types/src/node-surface.ts::AdmitsEach`

The rest form of `AdmitsOne`: generic over the argument tuple, checked item by item against the slot's words (`ItemOf` hands each item the words), so a repeated slot or a flat key's rest refuses the call when any item is untyped or is a word the slot refuses, naming the item's index.

### `packages/types/src/node-surface.ts::RefusingConfig`

The refusal sits on the config rather than on each field because of how TypeScript infers a field's parameter. An optional field typed `S & RefuseUndeclared<S>` reads as the union `(S & RefuseUndeclared<S>) | undefined`, and against a union target TypeScript infers `S` from each member of a union value separately and keeps the first. A value that may be a built or a parsed node, `{ $type } & (HoldsTree | { $render })`, then infers as its held-tree member alone and fails. A field typed by the bare parameter infers whole. The mapped config also keeps TypeScript's excess-property check, which an intersection with the config, or one parameter over the whole config, loses. The refusal walks the inferred slots key by key against node `N`'s words (`RefusedWordsAt<N, K>`), not against `Config`, so a refused word names its key and the signature instantiates nothing of the config.

### `packages/types/src/node-surface.ts::Refusals`

What `RefuseUndeclared` refuses in a value, as a union of reasons: `an untyped node has no language`, `an unknown key: <path>`, `a value typed any: <path>`, or `an input nested too deep to check: <path>`, the path being the keys and tuple indices from the parameter down, dotted (`Step`). It walks the value beside `Declared`, the declared shape at the same place, so a nested config's keys are checked against the configs its field declares; with no declared shape only untyped nodes and values typed `any` are found. A value typed `any` proves nothing, so it is refused where the walk meets it, at any depth; `RefuseUndeclared` and `FormsHolding` let one through that is the whole value (`WholeRefusals`). A config's `$type` is exempt from the walk, but not when it is typed `any`. A value identical to its declared shape, or to one of its members (`IsOneOf`), holds nothing undeclared by construction, and a builder's type parameter read at its constraint (`ArgsOf`, `Parameters`) is exactly that value, so reading a signature from outside costs no walk; a nested value typed by a generated loose config stops there too, one level below where it enters. Otherwise it distributes over a union value.

The walk has one termination rule: it opens at most `WalkDepth` lists and configs on a path (`Depth`), and refuses what lies deeper by name rather than admitting it unread. Loose configs nest without a bound, since a kind's named loose config restarts the widening's own depth, so a cut-off that admitted would admit an untyped node or a misspelled key below it. The walk does not stop at a type it has already opened. That test would rest on TypeScript's identity relation, which stops comparing after about three nested levels of one tuple or array target and calls the two types identical, so a literal would match one of its own ancestors and leave its subtree unread; a finite literal never contains itself, so any such match is false. A user-declared recursive type, and a type that expands as it recurses, are refused at the bound instead.

### `packages/types/src/node-surface.ts::MemberRefusals`

One member of a union value. A `$type` that is a plain `number` is an untyped node: `` `${number}` `` is assignable to the template of `$type` only when `$type` is `number` itself, the template of an enum member or a numeric literal being one numeral, while a conditional on `number extends Id` cannot tell them apart, since `number` is assignable to any numeric enum member. A node (`NodeMarker`: a source stamp, or a held tree) ends the walk, since its fields are typed storage, once its words are checked (`WordRefusals`); a config that names `$render` or `$source` is no node, and is opened. Any other object with a key is opened (`OpenedRefusals`): a list, a config, a config tagged with a kind, and a function carrying config fields, which the coercer reads as a config. An object with no key, a bare function included, and anything that is no object (leaf text, a kind id, `undefined`) holds nothing.

### `packages/types/src/node-surface.ts::OpenedRefusals`

A list's or a config's refusals. It stops at a value identical to a member of its declared shape, and refuses one with `WalkDepth` values already opened above it on its path as too deep to check. Otherwise a list (`ListOf`) walks its items (`ItemRefusals`), and anything else is a config, an object a list was spread into included, which refuses the keys none of its declared configs names (`KeyRefusals`) and walks each field beside the same field of those configs (`FieldRefusals`), each one level deeper.

### `packages/types/src/node-surface.ts::ConfigShapes`

The declared configs a config can be: the config members of its declared shape (`Configs`), narrowed by its `$type` when it carries one (`Tagged`), as TypeScript narrows a union by its discriminant, and to those that need no `$type` when it carries none (`Untagged`). So a one-slot builder, whose declared shape also holds the configs of its slot's kinds, holds an untagged config to its own keys: `awaitExpression({ expression, operator })` names a key only a unary expression has.

### `packages/types/src/node-surface.ts::Untagged`

The declared configs a config without a `$type` can be: those that declare no `$type`, or an optional one.

### `packages/types/src/node-surface.ts::Configs`

The members of a declared shape that a config is checked against: its objects that are neither a list, a function nor a node (`NodeMarker`), nor hold only a slot's words (`Shaped`).

### `packages/types/src/node-surface.ts::Tagged`

The declared configs whose `$type` admits a tag. A config that declares no `$type` is kept.

### `packages/types/src/node-surface.ts::KeyRefusals`

The keys of a config that none of its declared configs names, each as `an unknown key: <path><key>`, a numeric or symbol key included (`KeyText`). `$type` is the tag, which the declared configs narrow by, not a key to check. A config with no declared config at its place, as on a strict builder's value, has no key check. With several declared configs a key is checked against the keys of all of them together (type-fest's `KeysOfUnion`), as TypeScript's own excess-property check does against a union: an untagged config can name a key of any declared config that needs no `$type`, as where a list's own config and that of its one item kind stand at the same place.

### `packages/types/src/node-surface.ts::FieldRefusals`

Each field of a config walked beside the same field of its declared configs (`FieldOf`), its key appended to the path as `KeyText` spells it. `$type` is the tag, not a field.

### `packages/types/src/node-surface.ts::FieldOf`

A field's declared shape: the field's type in each declared config that names it, without `undefined`.

### `packages/types/src/node-surface.ts::ItemRefusals`

A list's items walked beside its declared list's items (`ItemOf`). A tuple, which a `const` parameter infers for a list literal and a rest parameter for its arguments, walks each item beside the declared item at its index, the index appended to the path; a list of unknown length walks its item type. A tuple's optional items are walked as required ones: an absent item holds nothing, and its `undefined` must not reach the reasons.

### `packages/types/src/node-surface.ts::ItemOf`

The declared item at an index: a declared tuple's element there, or a declared list's item type. A declared type that is not a list hands each item only the words it carries (`WordsOnly`).

### `packages/types/src/node-surface.ts::IsOneOf`

Whether a type is identical to some member of a union (`IsExactly`), not merely assignable to it: an untyped node is assignable to a declared shape, which is why the walk exists.

### `packages/types/src/node-surface.ts::WalkDepth`

How many lists and configs the refusal walk opens on one path before it refuses the next as too deep to check. Twenty is set by probe, with margin below where the checker itself gives up, so every input ends in a named refusal, never in the checker's own depth error: a type that expands as it recurses exhausts the checker's instantiation depth at a bound of 24, and a chain of tagged block configs at 30 configs deep. At twenty, a chain of block configs nineteen levels below the input is read whole, one value opened per level, and a statements → expression statement → block chain six levels below, three values opened per level. A statements chain fifteen or more levels deep fails in the checker regardless: comparing a generic input that deep against its declared loose shape exceeds the checker's stack, with or without the refusal.

### `packages/types/src/node-surface.ts::Step`

A refusal's path one key or tuple index deeper, dotted, with no leading dot at the top.

### `packages/types/src/node-surface.ts::NodeMarker`

What makes an object a node, for admission and for the refusal walk alike, the same fact `isNode` tests at run time. Every `.Bound` and `.Parsed` node and every leaf a builder made has it; a parsed node also holds its tree (`HoldsTree`). `Admit` requires it of a member with a numeric `$type`, the walk stops at a value that carries it (`MemberRefusals`), and a declared shape's members that carry it are nodes, not configs to check keys against (`Configs`). One definition serves all three. Its symbol (`NodeBrand`) is not exported as a value, so no literal carries it: a config that names `$render` is still a config, and the key is undeclared, refused like any other.

### `packages/types/src/node-surface.ts::ListOf`

A value when it is a list, `never` otherwise: an array or tuple type, which carries a numeric index signature, with no key that an array does not have. Anything else that is assignable to `readonly unknown[]` is a config, checked key by key, because the coercer reads it as one:

- an object literal with a list spread into it has the list's own keys (its indices, `length`, its methods) and no numeric index, yet inferred from a literal it is assignable to `readonly unknown[]`; walked as a list, its keys would go unchecked and the spread items be lost without a word;
- an array carrying config fields (`Object.assign([], { statements })`) has the numeric index, but its fields are what the coercer reads; walked as a list, only its items would be checked.

Checked as a config, each such value has its array keys refused as unknown.

### `packages/types/src/node-surface.ts::KeyText`

A key as a refusal spells it: a string key as it is, a numeric key as its numeral, and a symbol key as `[symbol]`, which a template literal cannot spell. A key intersected with `string` instead would be `never` for a numeric or symbol key, and a template literal over `never` is `never`, so the refusal would vanish and the key pass unchecked.

### `packages/types/src/query.ts::SlotModifierNameOf`

The flags a slot's `is` takes: the slot's entry in its node type's `SlotFlagsHintOf`, or `never` when the slot has none. `SlotRefOf` passes it to `SlotRef`, per member of a union view, so the flags a union's slot takes are those every member's slot lists.

### `packages/types/src/query.ts::ModifierNameOf`

The flags a recorder's `is` takes for a view's element type: each member's `FlagsHintOf`, intersected over a union (`SharedFlags`, by contravariant inference), so only the flags every member declares; `never` for no element type, or a member with no flags. A flag that depends on the node's context is never declared, so it is a type error as well as a refusal.

### `packages/types/src/query.ts::QueryModifiers`

Each kind's vocabulary flags by stamped kind id, each the plan that tests the flag on a node of the kind, or `null` when the flag depends on the node's context (its placement, or a test on its parent), which a node-local plan cannot express. Generated from the bindings (`flagPlansOf`); a grammar without bindings has none.

### `packages/types/src/query.ts::QuerySlotModifiers`

Each kind's slot flags by stamped kind id and slot accessor (`slotFlagsOf`): for each flag a kind the slot can hold declares, a `SlotFlagTest`, the types of the kinds that always carry it, which a slot's `is` tests by membership, and the ids of the kinds that carry it by their own slots, whose plans it runs on the node the slot holds; or a `SlotFlagRefusal` naming the kind that declares it through its context, which no plan of the slot's owner can read. A slot that holds a kind-id leaf, an enum member whose fixed text spells the flag, is how the flag is reached at all: the leaf is no node a view returns.

### `packages/types/src/query-plan.ts::StepAnchor`

The one anchor vocabulary shared by a portable read test's `via` step, a plan's `child` step and a build table's step (`PortableSlotStep::anchor`), declared with the query plan, which the build table's module in `@semmetree/model` imports it from: `first`, `last`, `rest`, which reaches every value after the first, or `only`, which reaches the value only when the slot holds exactly one.

### `packages/types/src/query-plan.ts::SlotSubject`

A slot by its number in each kind that has it, keyed by stamped kind id. The number is the slot's position among the kind's native node slots, the numbering the native read routes children by, so a plan names a slot exactly as the read does: the evaluator asks the node's kind how it finds its slots (`ReadNode::router`: its children one at a time, a group of its token's text, or the node itself for an envelope) and keeps what lands in that number. Numbers are per kind, so a plan over several kinds, or a step that lands on several, carries one per kind, expanded when it is compiled as `is` membership is. A node of a kind the map lacks holds nothing there.

### `packages/types/src/query.ts::SlotRefOf`

The recorder member of one slot of a node type: a `PresenceRef` when the slot's hint takes a `BooleanKeyword` or the slot counts a repeated keyword (`CountedHintOf`), else a `SlotRef`. Over a union the kinds that hold a text share one `SlotRef` (`HoldersOf`), which takes the modifiers they all list and whose items are any of theirs. A slot that is boolean in one kind and text in another is the union of both members, so its `eq` takes `string & boolean`, which no argument satisfies: the union rule the recorder applies to slots, applied to their members. `ItemSlotRefOf`, for a slot of an item inside `some`, takes a modifier any of them lists.

### `packages/types/src/query-plan.ts::QueryPlan::delimiter`

The delimiter a query plan reads through, when it has one.

### `packages/types/src/query-plan.ts::QueryPlan::min`

The least number of values the slot must hold. Zero holds on every node that has the slot, and on no other.

### `packages/types/src/query-plan.ts::QueryPlan::below`

The number of values the slot must hold fewer of, when it is set. A bound of zero never holds. With `min` it says each comparison of a count: `n` alone is `min: n, below: n + 1`, fewer than `n` is `min: 0, below: n`, and more than `n` is `min: n + 1` with no bound. The generator writes a test for exactly `n` children the same way.

### `packages/types/src/query-plan.ts::ItemPlace`

The place of the one value a text comparison reads, beside its slot. The slot's values are counted as an array's `at` counts them, from the end when the place is negative, a place past either end holding none. It narrows `eq`, `match` and a `child` step, the step for a list whose items an accessor reads through. The steps the generator writes narrow by their `StepAnchor`, the vocabulary the build tables share.

### `packages/types/src/query.ts::TextRef`

The two comparisons of a text. A `SlotRef` has them over every value of its slot, and `at` returns them over one.

### `packages/types/src/query.ts::CountRef`

The comparisons of how many values a slot holds. They are methods and not a number, because the condition is recorded before any node is read.

### `packages/types/src/query.ts::Counted`

What the members of a text slot and of a keyword slot share: `count()`.

### `packages/types/src/engine-api.ts::StructureRow`

One kind's structure facts, as the generated types prove them, keyed by slot storage key. The two checks read different fields. On a built node, `verifyStructure` checks `required` (the slot holds a value), `nonEmpty` (the list holds an item), `nodeOnly` (the slot holds a built node, never bare text), `folds` (a node of a fold the slot stores fits one of the grammar kinds the slot holds, read through the fold's own `narrowings`, whose read may in turn name the folds whose nodes it holds) and `arms` (one arm of the kind's choice admits the slots it fills). On a builder's input, `checkInput` checks `config` (the keys the kind declares) and `lists` (each list's `holes` and `arrival`). A kind with nothing to check has no row.

### `packages/types/src/engine-api.ts::NodeMethods::$render`

The node's rendered text.

### `packages/types/src/engine-api.ts::HoldsTrivia::$trivia`

The trivia attached to the node.

### `packages/types/src/engine-api.ts::ParsedRoot::$errors`

Every ERROR and MISSING region of the source, in source order; empty when the source parsed cleanly.

### `packages/types/src/engine-api.ts::PortableSurfaceOptions`

The options a portable surface takes.

### `packages/types/src/engine-api.ts::SpelledTrivia`

The trivia of a node as its spelled text.

### `packages/types/src/engine-api.ts::StructureRow::booleans`

`[storageKey, label]`: the slot holds a boolean, or nothing.

### `packages/types/src/engine-api.ts::StructureRow::kindIds`

The kind ids a slot may hold.

### `packages/types/src/engine-api.ts::StructureRow::texts`

The text a slot must hold.

### `packages/types/src/vocabulary/argument.ts::ArgumentSynonyms::named`

The synonym that stands for the canonical `named` in this vocabulary: 'keyword'.

### `packages/types/src/vocabulary/clause.ts::ClauseSynonyms::bounds`

The synonym that stands for the canonical `bounds` in this vocabulary: 'constraint'.

### `packages/types/src/vocabulary/clause.ts::ClauseSynonyms::case`

The synonym that stands for the canonical `case` in this vocabulary: 'arm'.

### `packages/types/src/vocabulary/clause.ts::ClauseSynonyms::catch`

The synonym that stands for the canonical `catch` in this vocabulary: 'except' | 'rescue'.

### `packages/types/src/vocabulary/element.ts::ElementSynonyms::resource`

The synonym that stands for the canonical `resource` in this vocabulary: 'using'.

### `packages/types/src/vocabulary/clause.ts::ClauseSynonyms::wildcard`

The synonym that stands for the canonical `wildcard` in this vocabulary: 'glob'.

### `packages/types/src/vocabulary/declaration.ts::DeclarationSynonyms::constructor`

The synonym that stands for the canonical `constructor` in this vocabulary: 'initializer' | 'init'.

### `packages/types/src/vocabulary/declaration.ts::DeclarationSynonyms::enum_member`

The synonym that stands for the canonical `enum_member` in this vocabulary: 'variant' | 'enumerator'.

### `packages/types/src/vocabulary/declaration.ts::DeclarationSynonyms::extension`

The synonym that stands for the canonical `extension` in this vocabulary: 'impl'.

### `packages/types/src/vocabulary/declaration.ts::DeclarationSynonyms::foreign`

The synonym that stands for the canonical `foreign` in this vocabulary: 'extern'.

### `packages/types/src/vocabulary/declaration.ts::DeclarationSynonyms::index`

The synonym that stands for the canonical `index` in this vocabulary: 'indexer'.

### `packages/types/src/vocabulary/declaration.ts::DeclarationSynonyms::internal`

The synonym that stands for the canonical `internal` in this vocabulary: 'crate'.

### `packages/types/src/vocabulary/declaration.ts::DeclarationSynonyms::module`

The synonym that stands for the canonical `module` in this vocabulary: 'mod'.

### `packages/types/src/vocabulary/declaration.ts::DeclarationSynonyms::receiver`

The synonym that stands for the canonical `receiver` in this vocabulary: 'self' | 'this'.

### `packages/types/src/vocabulary/declaration.ts::DeclarationSynonyms::special`

The synonym that stands for the canonical `special` in this vocabulary: 'dunder' | 'magic'.

### `packages/types/src/vocabulary/declaration.ts::DeclarationSynonyms::struct`

The synonym that stands for the canonical `struct` in this vocabulary: 'record'.

### `packages/types/src/vocabulary/declaration.ts::DeclarationSynonyms::type_alias`

The synonym that stands for the canonical `type_alias` in this vocabulary: 'typedef' | 'typealias'.

### `packages/types/src/vocabulary/element.ts::ElementSynonyms::map`

The synonym that stands for the canonical `map` in this vocabulary: 'dictionary' | 'dict'.

### `packages/types/src/vocabulary/element.ts::ElementSynonyms::spread`

The synonym that stands for the canonical `spread` in this vocabulary: 'splat' | 'unpack'.

### `packages/types/src/vocabulary/expression.ts::ExpressionSynonyms::coalesce`

The synonym that stands for the canonical `coalesce` in this vocabulary: 'nullish'.

### `packages/types/src/vocabulary/expression.ts::ExpressionSynonyms::compound`

The synonym that stands for the canonical `compound` in this vocabulary: 'augmented'.

### `packages/types/src/vocabulary/expression.ts::ExpressionSynonyms::conditional`

The synonym that stands for the canonical `conditional` in this vocabulary: 'ternary'.

### `packages/types/src/vocabulary/expression.ts::ExpressionSynonyms::construct`

The synonym that stands for the canonical `construct` in this vocabulary: 'new'.

### `packages/types/src/vocabulary/expression.ts::ExpressionSynonyms::generator`

The synonym that stands for the canonical `generator` in this vocabulary: 'gen'.

### `packages/types/src/vocabulary/expression.ts::ExpressionSynonyms::lambda`

The synonym that stands for the canonical `lambda` in this vocabulary: 'closure' | 'arrow'.

### `packages/types/src/vocabulary/expression.ts::ExpressionSynonyms::list`

The synonym that stands for the canonical `list` in this vocabulary: 'array'.

### `packages/types/src/vocabulary/expression.ts::ExpressionSynonyms::map`

The synonym that stands for the canonical `map` in this vocabulary: 'dictionary' | 'dict'.

### `packages/types/src/vocabulary/expression.ts::ExpressionSynonyms::matrix_multiply`

The synonym that stands for the canonical `matrix_multiply` in this vocabulary: 'matmul'.

### `packages/types/src/vocabulary/expression.ts::ExpressionSynonyms::member`

The synonym that stands for the canonical `member` in this vocabulary: 'attribute' | 'field' | 'property'.

### `packages/types/src/vocabulary/expression.ts::ExpressionSynonyms::propagate`

The synonym that stands for the canonical `propagate` in this vocabulary: 'try'.

### `packages/types/src/vocabulary/expression.ts::ExpressionSynonyms::qualified`

The synonym that stands for the canonical `qualified` in this vocabulary: 'path' | 'scoped'.

### `packages/types/src/vocabulary/expression.ts::ExpressionSynonyms::reference`

The synonym that stands for the canonical `reference` in this vocabulary: 'borrow'.

### `packages/types/src/vocabulary/expression.ts::ExpressionSynonyms::subscript`

The synonym that stands for the canonical `subscript` in this vocabulary: 'index'.

### `packages/types/src/vocabulary/features/async-await/declaration.ts::Declaration`

The async-await declaration of the vocabulary.

### `packages/types/src/vocabulary/features/async-await/declaration.ts::Declaration::Member::Constructor`

The constructor of the async-await declaration.

### `packages/types/src/vocabulary/features/parametric-polymorphism/declaration.ts::Declaration::Member::Constructor`

The constructor of the parametric-polymorphism declaration.

### `packages/types/src/vocabulary/features/parametric-polymorphism/generic-calls/expression.ts::Expression`

The generic-calls expression of the vocabulary.

### `packages/types/src/vocabulary/features/parametric-polymorphism/generic-calls/expression.ts::Expression::Call`

The `Call` namespace of generic calls: `expression.call` gains the slot `typeArguments`; `expression.call.member` gains the slot `typeArguments`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/generic-calls/index.ts::GenericCalls`

The generic-calls feature: a call states the type arguments of what it calls. C#, Go, Java, Rust and TypeScript compose it.

### `packages/types/src/vocabulary/features/type-annotations/declaration.ts::Declaration`

The type-annotations declaration of the vocabulary.

### `packages/types/src/vocabulary/features/type-annotations/declaration.ts::Declaration::Member::Constructor`

The constructor of the type-annotations declaration.

### `packages/types/src/vocabulary/features/type-annotations/definite-assignments/declaration.ts::Declaration`

The definite-assignments declaration of the vocabulary.

### `packages/types/src/vocabulary/features/type-annotations/definite-assignments/declaration.ts::Declaration::Member`

The `Member` namespace of definite assignments: `declaration.member.field.definite` is a kind of its own; `declaration.member.property.definite` is a kind of its own.

### `packages/types/src/vocabulary/identifier.ts::IdentifierSynonyms::receiver`

The synonym that stands for the canonical `receiver` in this vocabulary: 'self' | 'this'.

### `packages/types/src/vocabulary/identifier.ts::IdentifierSynonyms::super`

The synonym that stands for the canonical `super` in this vocabulary: 'base'.

### `packages/types/src/vocabulary/literal.ts::LiteralSynonyms::character`

The synonym that stands for the canonical `character` in this vocabulary: 'char' | 'rune'.

### `packages/types/src/vocabulary/literal.ts::LiteralSynonyms::interpolated`

The synonym that stands for the canonical `interpolated` in this vocabulary: 'f' | 'template'.

### `packages/types/src/vocabulary/literal.ts::LiteralSynonyms::multiline`

The synonym that stands for the canonical `multiline` in this vocabulary: 'triple'.

### `packages/types/src/vocabulary/literal.ts::LiteralSynonyms::null`

The synonym that stands for the canonical `null` in this vocabulary: 'none' | 'nil'.

### `packages/types/src/vocabulary/pattern.ts::PatternSynonyms::list`

The synonym that stands for the canonical `list` in this vocabulary: 'array' | 'slice'.

### `packages/types/src/vocabulary/pattern.ts::PatternSynonyms::map`

The synonym that stands for the canonical `map` in this vocabulary: 'dictionary' | 'dict'.

### `packages/types/src/vocabulary/pattern.ts::PatternSynonyms::spread`

The synonym that stands for the canonical `spread` in this vocabulary: 'splat' | 'unpack'.

### `packages/types/src/vocabulary/pattern.ts::PatternSynonyms::struct`

The synonym that stands for the canonical `struct` in this vocabulary: 'record'.

### `packages/types/src/vocabulary/statement.ts::StatementSynonyms::empty`

The synonym that stands for the canonical `empty` in this vocabulary: 'pass'.

### `packages/types/src/vocabulary/statement.ts::StatementSynonyms::import`

The synonym that stands for the canonical `import` in this vocabulary: 'use'.

### `packages/types/src/vocabulary/statement.ts::StatementSynonyms::resource`

The synonym that stands for the canonical `resource` in this vocabulary: 'using'.

### `packages/types/src/vocabulary/statement.ts::StatementSynonyms::throw`

The synonym that stands for the canonical `throw` in this vocabulary: 'raise'.

### `packages/types/src/vocabulary/type.ts::TypeSynonyms::boolean`

The synonym that stands for the canonical `boolean` in this vocabulary: 'bool'.

### `packages/types/src/vocabulary/type.ts::TypeSynonyms::character`

The synonym that stands for the canonical `character` in this vocabulary: 'char'.

### `packages/types/src/vocabulary/type.ts::TypeSynonyms::float64`

The synonym that stands for the canonical `float64` in this vocabulary: 'double'.

### `packages/types/src/vocabulary/type.ts::TypeSynonyms::int16`

The synonym that stands for the canonical `int16` in this vocabulary: 'short'.

### `packages/types/src/vocabulary/type.ts::TypeSynonyms::int8`

The synonym that stands for the canonical `int8` in this vocabulary: 'byte'.

### `packages/types/src/vocabulary/type.ts::TypeSynonyms::reference`

The synonym that stands for the canonical `reference` in this vocabulary: 'borrow'.

### `packages/types/src/vocabulary/type.ts::TypeSynonyms::spread`

The synonym that stands for the canonical `spread` in this vocabulary: 'splat' | 'unpack'.

### `packages/types/src/vocabulary/statement.ts::StatementSynonyms::internal`

The synonym that stands for the canonical `internal` in this vocabulary: 'crate'.

### `packages/types/src/vocabulary/type.ts::TypeSynonyms::string`

The synonym that stands for the canonical `string` in this vocabulary: 'str'.

### `packages/types/src/vocabulary/utils.ts::ModifierSynonyms`

The other words for the vocabulary's modifiers. A claim may write one, and the modifier keeps its own name.

### `packages/types/src/vocabulary/utils.ts::ModifierFeatures`

For each path, the modifiers a feature adds to it and that feature. The generated augmentation fills it, so a grammar without the feature doesn't list the modifier.

### `packages/types/src/vocabulary/argument.ts::ArgumentSynonyms`

The synonyms the `Argument` vocabulary resolves: each canonical kind mapped to the spellings that stand for it.

### `packages/types/src/vocabulary/argument.ts::Argument`

The argument node: a call's argument, read through its `value` slot.

### `packages/types/src/vocabulary/clause.ts::ClauseSynonyms`

The synonyms the `Clause` vocabulary resolves: each canonical kind mapped to the spellings that stand for it.

### `packages/types/src/vocabulary/clause.ts::Clause`

The base vocabulary type of clauses. Each feature adds its clause variants.

### `packages/types/src/vocabulary/declaration.ts::DeclarationSynonyms`

The synonyms the `Declaration` vocabulary resolves: each canonical kind mapped to the spellings that stand for it.

### `packages/types/src/vocabulary/declaration.ts::DeclarationSynonyms::parameters`

The synonyms of a declaration's parameters.

### `packages/types/src/vocabulary/declaration.ts::Declaration`

The base vocabulary type of declarations. Each feature adds its declaration variants.

### `packages/types/src/vocabulary/element.ts::ElementSynonyms`

The synonyms the `Element` vocabulary resolves: each canonical kind mapped to the spellings that stand for it.

### `packages/types/src/vocabulary/element.ts::Element`

The base vocabulary type of elements, the items a list holds. Each feature adds its element variants.

### `packages/types/src/vocabulary/expression.ts::ExpressionSynonyms`

The synonyms the `Expression` vocabulary resolves: each canonical kind mapped to the spellings that stand for it.

### `packages/types/src/vocabulary/expression.ts::Expression`

The base vocabulary type of expressions. Each feature adds its expression variants.

### `packages/types/src/vocabulary/identifier.ts::IdentifierSynonyms`

The synonyms the `Identifier` vocabulary resolves: each canonical kind mapped to the spellings that stand for it.

### `packages/types/src/vocabulary/literal.ts::LiteralSynonyms`

The synonyms the `Literal` vocabulary resolves: each canonical kind mapped to the spellings that stand for it.

### `packages/types/src/vocabulary/macro.ts::Macro`

The base vocabulary type of the macro namespace: a macro's own syntax, as rustc's macro parser holds it, beneath a root of its own rather than in the host's levels. Each feature adds its macro variants.

### `packages/types/src/vocabulary/pattern.ts::PatternSynonyms`

The synonyms the `Pattern` vocabulary resolves: each canonical kind mapped to the spellings that stand for it.

### `packages/types/src/vocabulary/statement.ts::StatementSynonyms`

The synonyms the `Statement` vocabulary resolves: each canonical kind mapped to the spellings that stand for it.

### `packages/types/src/vocabulary/type.ts::TypeSynonyms`

The synonyms the `Type` vocabulary resolves: each canonical kind mapped to the spellings that stand for it.

### `packages/types/src/engine-api.ts::HoldsTrivia`

The shape of a value that holds trivia side entries. `Leaf` takes `$trivia.with` away, for a leaf, whose sides change through `$update`.

### `packages/types/src/index.ts::WidenSlots`

Widens the slot input types of a factory signature, keyed by slot name. A slot named in `W` also takes that input whole; a list slot named in `E` takes it at every position of the list, so the list keeps its shape: a list that needs two items still refuses none and one, from whichever end its items are fixed.

### `packages/types/src/vocabulary/features/rust-declarations/clause.ts::Clause::Case`

The match-arm clause of rust's declarations: an arm's `attributes`.

### `packages/types/src/vocabulary/features/rust-declarations/declaration.ts::Declaration::Extension`

The `declaration.extension` members under rust declarations: `declaration.extension` gains the modifier `unsafe`.

### `packages/types/src/vocabulary/features/rust-declarations/declaration.ts::Declaration::Function`

The `Function` namespace of rust declarations: `declaration.function.signature` gains the modifier `safe`.

### `packages/types/src/vocabulary/features/destructuring/python-destructuring/pattern.ts::Pattern::Expression::Binary::Arithmetic`

The `pattern.expression.binary.arithmetic` node: python's complex-number pattern, `case 1+2j:`, which `ast` reads as a `MatchValue` holding a `BinOp`. It holds the two numbers as `left` and `right`, as every binary operation does, and `negative` when the left one is negated; `.add` and `.subtract` name the operator.

### `packages/types/src/vocabulary/identifier.ts::Identifier::Qualified`

The qualified identifier kind.

### `packages/types/src/engine-api.ts::LanguageHooks::namespaces`

The namespace loaders, one per builder mode: each loads the builder namespace that mode's `api` names.

### `packages/types/src/engine-api.ts::BuilderMode`

The builder mode an engine loads: `default` or `strict`.

### `packages/types/src/engine-api.ts::ApiSelection`

The `api` option. It is required for every mode except the default.

### `packages/types/src/engine-api.ts::ApiSelection::api`

The API mode the engine loads.

### `packages/types/src/engine-api.ts::EngineSettings`

The engine options that are not the builder mode: render, interceptors and verify-structure.

### `packages/types/src/engine-api.ts::EngineSettings::render`

The render options, checked against the API.

### `packages/types/src/engine-api.ts::EngineSettings::intercept`

The interceptors, in registration order.

### `packages/types/src/engine-api.ts::EngineSettings::verifyStructure`

Whether structure is verified at compile time only, or also at run time.

### `packages/types/src/node-surface.ts::Seat`

A row call's signature: generic over its arguments, refusing undeclared keys, and returning its result. A call with one argument that is an empty array is refused when the row takes items but never none: that argument is the item list, the reading the coercer gives a lone array, and an empty array inside the list or beside another argument stays one item. A seat that names the numeric slots of its config (`W`) or whether a bare value is an integer (`Bare`) also refuses the numeric literals `RefuseNumeric` refuses in the first argument, as the builder does; one that names neither, and a row called with no argument, refuse nothing more. A seat that builds a kind with an optional branch names the slots the branch requires (`Needed`) and returns the shape the config decides (`BuiltShape`): `build({ integer: 1, exponent: 3 })` is the present shape and `build({ integer: 1 })` the absent one, with no guard needed on a node just built. The trailing `Words` generic names what the declared input carries beside the signature's own input (`ShadowedTextsAt`), so a signature declared through the alias refuses the same texts as the coercer it describes.

### `packages/types/src/node-surface.ts::ConfigSeat`

A config-only signature: one loose config argument, refusing undeclared keys, returning its result. The trailing `Words` generic names what the declared input carries beside the signature's own input (`ShadowedTextsAt`), so a signature declared through the alias refuses the same texts as the coercer it describes.

### `packages/types/src/node-surface.ts::OptionalConfigSeat`

A config-only signature whose argument may be left out. The trailing `Words` generic names what the declared input carries beside the signature's own input (`ShadowedTextsAt`), so a signature declared through the alias refuses the same texts as the coercer it describes.

### `packages/types/src/node-surface.ts::EmptyForm`

A builder's empty form: a zero-argument call returning the empty type, intersected with the builder.

### `packages/types/src/node-surface.ts::RefuseUndeclared::refused`

Type-level only. The refusal list `{ readonly refused: … }` that `RefuseUndeclared` yields when an argument holds an untyped node or an undeclared key. No argument carries it at run time; the type names each refusal message.

### `packages/types/src/node-surface.ts::NarrowTo::$type`

The numeric kind id a node carries at runtime, the `$type` property. `NarrowTo` narrows a wide node type to one kind by intersecting it with `$type: D`; the alias emits no code.

### `packages/types/src/node-surface.ts::AdmitNode::$type`

The numeric kind id a node carries at runtime, the `$type` property. `AdmitNode` keeps that existing numeric tag on each node `Admit` takes and attaches the node marker beside it; the alias emits no code.

### `packages/types/src/node-surface.ts::RefuseNumericFirst`

The numeric refusal a `Seat` applies to the first argument of its row: `RefuseNumeric` of it, and `unknown` when the seat names no numeric slot or bare value, or the row is called with no argument.

### `packages/types/src/slot-hints.ts::BranchHint`

The `$branch` entry of a node's `__slotHints__`: the names the optional branch holds (`Names`), the ones whose presence makes it present (`Required`), and the config slots a present-shaped `$with` setter needs (`Needed`). `BranchShapesOf` reads it to type the node as branch-present or branch-absent; `SlotHintsOf` removes it so the hint never appears as a slot.

### `packages/types/src/node-surface.ts::BranchGetter`

The getter of one branch slot on one shape of a branch-typed node. On the present shape a required slot returns its value and an optional one its value or `undefined`; on the absent shape every branch getter returns `undefined`.

### `packages/types/src/node-surface.ts::BranchSetter`

The `$with` setter of one branch slot on one shape. On the absent shape only the slot the branch requires has one, and it returns the present shape; on the present shape each setter keeps the present shape, except that clearing a required slot clears the whole branch and returns the absent shape. Every setter returns an edited node, which has no `$query` or `$snapshot`, as `WithSlot` does.

### `packages/types/src/node-surface.ts::BranchMembers`

The properties of one shape of a branch-typed node: the stored property of each branch name, the narrowed getters (`BranchGetter`) and the shape's `$with` setters (`BranchSetter`). `BranchShapesOf` builds one for the present shape and one for the absent shape.

### `packages/types/src/node-surface.ts::BranchShapesOf`

The node surface of a kind that has an optional branch, as a union of its branch-present and branch-absent shapes, the way `FlatShapesOf` does for a flattened group. The generated `Bound` and `Parsed` of such a kind are the surface intersected with it, so a branch slot read or written without first narrowing to the shape that holds it is a type error, and the absent shape's `$with` takes only the slot the branch requires.

### `packages/types/src/node-surface.ts::PresentOf`

The members of a branch-typed node type `R` that are the branch-present shape: those whose getter for a `Needed` slot cannot return `undefined`.

### `packages/types/src/node-surface.ts::AbsentOf`

The members of a branch-typed node type `R` that are the branch-absent shape: those whose getter for a `Needed` slot returns only `undefined`.

### `packages/types/src/node-surface.ts::BuiltShape`

What a seat that builds a kind with an optional branch returns for its call `A`: the present shape (`PresentOf`) when the config names a slot the branch requires, the absent shape (`AbsentOf`) when it names none of them, and the whole node type when the config does not prove it: a held value that may be either, a key set to `undefined`, text, a number, or a node passed as the config (its slots are read by getters, not named by key). A seat whose kind has no branch (`Needed` is `never`) returns its node type as before. The decision is made on the literal config, since the seat takes its arguments as `const`.

### `packages/types/src/node-surface.ts::FlatHas`

The `$has` of a node that seats a flattened group, declared once for the whole union of its shapes (a declaration inside each shape would leave TypeScript two unrelated signatures, and the guard would not narrow). Naming the seat or the group's one required key narrows the node to its present shape when true and to its absent shape when false; naming any other key answers a boolean. The setter results carry it too (`ShapeNode`).

### `packages/types/src/node-surface.ts::BranchNode`

A branch-typed node of the given shape as a setter returns it: the surface without `$snapshot` (`Edited`, since a rebuilt node keeps no parse), the shared `$has` (`BranchHas`) and the shape's members.

### `packages/types/src/node-surface.ts::BranchHas`

The `$has` of a node with an optional branch, declared once for both shapes. Naming a slot the branch requires narrows the node to its present shape when true and to its absent shape when false, and any one required slot decides it; naming any other slot of the branch answers a boolean and narrows nothing, since an optional slot says nothing about the branch.

### `packages/types/src/node-surface.ts::RefusingInput`

A seat's parameter, and the one place its refusals are composed: the value intersected with `RefuseUndeclared` against the declared input, and with `RowRefusals` when the input is a row. `RefuseUndeclared` reads the value without `undefined`, so a value left out refuses nothing and an optional config is judged as the config it holds. `Seat` takes it, `ConfigSeat` and `OptionalConfigSeat` take the same refusals through `RefusingArgument`, and a coercer's declaration (`declaredOverload`) prints the same signatures, so a coercer's type is its seat alias's type.

### `packages/types/src/node-surface.ts::InputRefusals`

The refusals `RefusingInput` intersects with the value, without the value, so that `RefusingArgument` can carry them on an argument list.

### `packages/types/src/node-surface.ts::WholeAny`

Refuses a whole value typed `any` and otherwise gives what else is refused. It can only refuse on an argument list: `any` is assignable to every parameter type, the refusal included, while the list `[any]` is not assignable to a list intersected with the refusal. A call of one argument is therefore declared as `<const A extends [x: T]>(...x: A & …)`. The type parameter has to be the list itself: a `const` parameter inferred as the list's element, or through the refusal, widens literals, and the reserved-word refusals read them. `ReturnType` and `Parameters` of such a function are unchanged, where refusing a whole argument on a plain parameter made `ReturnType` `any`.

### `packages/types/src/node-surface.ts::RefusingArgument`

What a config seat's argument list refuses: a whole value typed `any`, and otherwise what `RefusingInput` refuses of the one value, with the same paths.

### `packages/types/src/node-surface.ts::RowRefusals`

The refusals a row adds to `RefusingInput`: `RefuseLoneList` and `RefuseNumericFirst` when the value and the declared input are both argument lists, and `unknown` otherwise. A config seat's declared input is one argument, a config or a kind's loose input; it reads as a row only when every form it admits is a list. The words and texts a slot refuses ride in the declared input as forms of their own that hold only their marker (`RefusesWords`, `ShadowsTexts`); they are left out first (`Shaped`), so a list coercer whose items shadow an enum's member texts keeps its row's refusals.

### `packages/types/src/node-surface.ts::LeafLiteral`

The type a leaf builder returns (`LeafLiteral<T.Identifier.Bound['$type']>` in a generated factory). It carries the node's brand (`NodeMarker`), so a slot admits it (`Admit`) as it admits a built node of the kind, and only the members a node has before it is placed: no `$trivia`, `$equals` or `$with`. `$type` and `$text` are read-only here, since the object itself isn't frozen; `$update` alone changes the text, so a `Text` literal says what the leaf was built with. The read type of the slot keeps the kind's `.Bound` members, which is where trivia is written. `Text` is the literal a word builder was given (its text parameter is `const`), which `WordRefusals` reads against the slot's words; text known only at run time leaves it `string`.

### `packages/types/src/node-surface.ts::LeafLiteral::toString`

The member every other node has (`NodeMethods::toString`), so a leaf stands in a template string before it is placed as it does after.

### `packages/types/src/node-surface.ts::FoldRead`

A position narrows its slot to the grammar kind it holds, so a fold builder's result has to say exactly what it was given for a position to take it or refuse it. Every fold builder, strict and loose, reads each slot through this one type, whatever form the value came in, so a value reads the same wherever it is given. Three rules decide the read:

- Where the types can tell what a value builds, the read is that kind and no other. A keyword's text is its kind id, other text is the leaf the slot builds from it, a number or boolean is the leaves whose scalar takes it, and a config is the node of its kind.
- Where they can't, the read is what the slot reads, `Read`, which is at least as wide as what may be built. A position narrower than that then refuses the node, and never takes a node it can't hold.
- A node reads as itself, even where the slot holds no such node. Reading it as the slot's own member of that kind would hide a misfit, and every position would take the result.

A builder's parameter takes only what the slot holds, a node or a config alike and however deep the config, so the last two rules rest on it: a config nested in a slot is read against the node the slot holds, and that is safe because one the slot doesn't hold was refused at the call. What a position compares then never has to be exact far down. That matters because TypeScript compares two types that recurse through the same declaration only three levels down when each level's type is newer than the one above it, and then takes them as assignable. A type read back from an emitted declaration file always resolves in that order.

What text and scalars build depends on the grammar and not on the builder, so it is not spelled at each builder: `Facts` is the grammar's one table (the generated `FoldFacts`), and a config nested in a slot is read from the same table as the outer one. `Depth` counts the configs of folds opened on the way down. A fold's loose config holds its own kind again, so without a limit TypeScript would expand it without end; past `MaxFoldDepth` a config reads as the slot's node of its fold.

A slot whose read is a list goes to `FoldList`, any other to `FoldValue`, through `FoldThrough` for a slot that reads through a wrapper. Some node types are list-like, so `ListIn` counts only the members with no `$type`. A value typed `any` reads as `any`, so it passes in a narrower place as it does everywhere.

A slot that holds a list as a node, beside nodes of other kinds, names the list an array builds there (`Slot.list`), and an array goes to `FoldListed`.

### `packages/types/src/node-surface.ts::FoldListed`

What a slot that names a list kind reads from an array: the list node the array builds, read as a config of that kind with the array as its items. An array with no items builds no node, so it reads as what the slot reads when left empty (`EmptyIn`), and so may an array of unknown length.

### `packages/types/src/node-surface.ts::EmptyIn`

What a slot's read says of an empty slot: `undefined`, or the empty list an accessor gives that reads through a wrapper.

### `packages/types/src/node-surface.ts::FoldThrough`

What a slot that reads through a wrapper reads from the wrapper passed whole: what the wrapper's own accessor gives, so a list built one step before keeps what it was given. `Slot.through` names that accessor by the wrapper's kind id. Any other value reads as `Otherwise`.

### `packages/types/src/node-surface.ts::FoldList`

What a list slot reads from the value given for it. A tuple keeps its length and each item's own read. A spread between a first and a last item of unknown count (`FoldEnded`) keeps the last item's read apart from the others'. A slot left out reads as `undefined`, or as an empty list where the slot's read may be empty and has no `undefined`. An array with no items reads as `undefined` where it leaves the slot absent, and as an empty list elsewhere, which a slot that needs an item doesn't take. An array of unknown length may be either (`FoldArray`). One value given alone is a list of that value. A node that is not one of the slot's items is the list node or the wrapper passed whole, so it reads as the slot's own read. The read is `readonly`, as the kind's accessor declares it: without that, the kind's bound node would not be assignable to what its builder returns.

### `packages/types/src/node-surface.ts::FoldEnded`

The list an array of unknown length with a last item (`[...items, last]`) reads as: never empty, and ending in the last item's read. Where that read is one of the others', the position says nothing more, and the list reads as a non-empty array.

### `packages/types/src/node-surface.ts::FoldItem`

One item of a list slot, read from the value given for it. An item that is or may be `undefined` builds no kind then, and the list has a gap in its place, so `undefined` stays in the read and a slot whose items are nodes doesn't take the list. An item typed `any` reads as `any`. Any other reads as `FoldValue` reads it.

### `packages/types/src/node-surface.ts::FoldArray`

What a list slot reads from an array of unknown length (`V`). One that has an item at its end, as `[...names, 'last']` does, is never empty, and reads as a list with at least one. Any other may turn out empty. Where the slot may be absent (`Absent` is `undefined`) an empty array leaves it so, and any other gives the slot's list, with at least one item where the list always has one. Where the slot is always there, nothing tells an empty array from another, so it reads as an array of any length: a slot that needs an item doesn't take it, as it doesn't take the empty array the caller may be holding.

### `packages/types/src/node-surface.ts::FoldValue`

What a slot, or one item of a list slot, reads from one value. It distributes over a union, so `'Y' | 'super'` reads as `Identifier | Super` and a position that takes only an identifier refuses it. `Otherwise` is the read of a value the types can't place: the slot's own read for a slot, the item type for a list's item, and `never` for a value given alone to a list slot, which tells `FoldList` that the value is not an item.

### `packages/types/src/node-surface.ts::FoldNode`

The node a config of a fold builds: the fold's node, narrowed to what each of its slots reads from the config. An omitted slot reads as `undefined` given. `FoldBuilt` reads the outer value through it and `FoldValue` a config nested in a slot, so both levels follow the same rules. `Held` is the node whose reads stand in where the types can't tell: any node of the fold for the outer value, and the node the slot holds for a nested config.

It builds the narrowed node itself instead of giving the reads to `SupertypeSurface`, because that resolves every node in them again. A node that was built is already the bound node its accessor returns. Resolving it once more makes a pair of nodes of it, one for each mark a node may carry, so a path built one step at a time doubled in size with each step and stopped type-checking at the eleventh.

### `packages/types/src/node-surface.ts::FoldSurface`

What an accessor of a fold's node returns for a read: each leaf, kind id and unnarrowed node resolved to its bound node, as `Resolve` does, a list item by item, and a node that is already a narrowed bound node as it is (`ReadsAsBound`).

### `packages/types/src/node-surface.ts::ReadsAsBound`

Whether a node is a bound node read as narrower than its kind, which is what a fold builder returns and needs no more resolving. A leaf as its builder returns it, a node of its whole kind and a parsed node are not. It answers with a type of its own and not in a condition over the read, because in the true branch of a condition TypeScript intersects the type with what it was tested against. For a builder's own type parameter that crosses every node of the grammar with the test, and the checker gives up.

### `packages/types/src/node-surface.ts::FoldReads`

The reads of a fold's slots, from what a config of the fold gives for each: the values `FoldNode` makes accessors of. `Held` is the node whose own reads they fall back on.

### `packages/types/src/node-surface.ts::FoldText`

What text builds at a slot, from the slot's row in the grammar's table: a text in `texts` is that kind, any other text is `leaf`. A slot whose other text goes to a compound kind's coercer has `never` as its leaf, since what the coercer builds depends on the text, and then reads as `Otherwise`. Text known only at run time (`string`) reads as `leaf` too, though it may spell a keyword: most names a caller holds are such strings, and a type can't refuse them without refusing every one.

### `packages/types/src/node-surface.ts::FoldScalar`

What a number, bigint or boolean builds at a slot: the slot's leaves whose scalar takes it, found in the grammar's `LeafScalarMap`. A number that is one of the kind ids the slot holds is that id. The type `number` may be either, so it reads as both. It is told from a literal by its template text: `number` is assignable to a numeric enum member, so asking whether it extends the slot's ids would answer yes. A whole number also counts as a bigint, because an integer leaf takes both.

### `packages/types/src/node-surface.ts::AfterOptions`

The arguments left after a list builder's leading options. A node, scalar, array or `undefined` stays in the arguments. `Options` holds the list's option keys. An untagged object is skipped only when every key is an option, as the generated builder decides at run time, so `{}` and a typed `ListOptions` count as options while a group config, or a config under the list's own key, counts as an item. The optional `$type?: never` in `ListOptions` adds no run-time key. A head typed as either is taken both ways, so the count is a union. With `false`, all arguments stay.

### `packages/types/src/node-surface.ts::FoldSelf`

What a builder over one slot or one list hands back unchanged when it is given alone. For most folds it is a node or config of the fold. A fold that holds its own kind (`SelfHeld`) hands back only the config: go's `pointerType(pointerType('T'))` is a pointer to a pointer, so a node given to it is the slot's value. The generator passes the flag by the test that decides the builder's own check (`compiler/model/held-lists.ts::holdsOwnKind`).

### `packages/types/src/node-surface.ts::FoldItems`

A generated list builder finds its items after a leading options object (`AfterOptions`), in one array, or under the list's key in a lone config. `Options` names the allowed option keys where the first item can itself be a plain group config. It gives a config of the one slot instead of a read, so a list builder's result goes through the same `FoldBuilt` as every other fold builder's. A lone node with a `$type` is an item unless its kind is the fold's own, since the builder hands back a node of its own kind and never reads it as its items. It may still be the list the fold forwards to: `FoldRead` tells, since only the slot's facts name the kinds it reads through, and a list of one such node reads as that node's own items. `Keyed` is a parameter because not every list builder takes a config under its key.

It spells the arguments by their parts (`readonly [Head, ...Rest]`, `readonly [Only]`) and not as `A`, because in the true branch of a condition TypeScript intersects a type parameter with what it was tested against. Where the head is a union, each member would then be crossed with the whole tuple, and the list would read as one of unknown length that no slot takes.

### `packages/types/src/node-surface.ts::FoldSpread`

The arguments of a list builder as its items. An argument alone may be no item: a lone array is the items, a lone object without a `$type` is the options, and a lone node of the list's own kind (`Self`) comes back as it is, with what it holds. `FoldArguments` has read a call of one argument already, so here such a node stands among others, where the list doesn't hold it, or in a call that may turn out to have no other. Either way the arguments read as an array of any length, which may be empty (`FoldArray`), and a slot that needs an item doesn't take it.

Where the number of arguments isn't known, the same holds for the other two: a call written `(...names, last)` has one argument when `names` is empty. So the arguments are certainly items only when the first is in place and is an item on its own (`ItemArgument`), when two of them are always there with the first in place, or when each would be an item on its own. Two arguments at the end only, after a spread, don't count as two: the first of them may be the options. Each argument is looked at in its own place, because one typed `any` would hide the others in a union.

### `packages/types/src/node-surface.ts::ItemArgument`

An argument a list builder takes as an item even when it is the only one: a text, a number or boolean, and anything with a `$type`. An array is the items and any other object the options or the list's config.

### `packages/types/src/node-surface.ts::FoldBuilt`

The return of every fold builder, strict or loose, and the only type a generated builder names for it. The input is first put as a config of the fold's slots (`FoldItems`, `FoldGiven`, or the config the builder takes), so one derivation reads them all. A builder hands back a node of its own kind unchanged, so such an input keeps its own type (`FoldOwn`); the marker tells it from a config with the same `$type`, which is built. An input typed `never` (a cast) says nothing about what was given, so it returns the fold's bound node, where a conditional over it would collapse to `never`.

It takes `Given` through `[Given] extends [infer Known]`, so that a builder called inside another's config is typed from its own argument alone. TypeScript also infers a call's type parameter by matching the return type with what the place expects. With the parameter in sight inside the return type, it unrolled the outer builder's whole input to find a match, and go's `pointerType({ type: pointerType('T') })` failed as excessively deep. Inference doesn't look through the checked side of a condition. `NoInfer` around the parameter would stop it too, but it stays around the value, and a union in it is then no longer read member by member.

### `packages/types/src/node-surface.ts::FoldOwn`

A node of the fold handed back by its own builder. A bound node keeps its exact type, narrowings included. A node type named without its bound surface is resolved to it, since what the builder returns has the surface.

### `packages/types/src/node-surface.ts::AdmitNode`

`Admit`'s collapse of one node type to what an input checks: `{ readonly $type: Id } & NodeMarker`, plus each read the type narrows (`NarrowedKeys`), admitted in turn. A plain node type declares no narrowed reads and collapses to its kind alone; a narrowing record (rust's `ScopedTypeIdentifier`, a `qualified_identifier` whose `name()` is an identifier) keeps the reads it narrows, so the position that names it still refuses a fold whose reads do not fit. Arrays and tuples map item by item, and any other value passes unchanged.

### `packages/types/src/node-surface.ts::Narrowed`

The surface of a kind where something narrower than the kind is known. A slot that holds a copy shown as its source reads as this, built or parsed, and so does what a fold's builder returns, since both go through `Resolve`. The `$with` of its own comes first in the intersection: its overloads then win, and the node stays assignable to the whole kind, whose `$with` is still a member. It is exported because declaration output has to name it, and with it the unique symbol `NarrowingMember`, wherever a program exports such a node.

A node typed as its whole kind is not one of these. Setting a slot on it gives the whole kind back, whatever the value.

### `packages/types/src/node-surface.ts::NarrowedSetters`

The setters of a `Narrowed` node. Each takes what the kind's own setter takes, because the edited node may go anywhere the kind goes; the place it is put into decides whether it fits. A slot that takes a list keeps both of its forms, items given apart and items in one array. A slot that holds a list node (`$listSlots`) also takes that list's builder arguments, with or without its leading options, so every form the kind's own setter accepts returns the narrowed node.

### `packages/types/src/node-surface.ts::NarrowedReads`

The reads a fold's narrowed kind has of its own: for each slot the narrowing names, the accessor with what the narrowing reads there, resolved against the bound or the parsed kinds. TypeScript writes it out where a declaration file holds the type of such a read, so it is exported.

### `packages/types/src/node-surface.ts::SetNarrowed`

What a narrowed node's setter returns: the node the kind's own setter returns, narrowed by the value given (`GivenRead`) and by the narrowings of the slots left alone. Setting a slot drops the narrowings of the slots it clears (`ClearedBy`), since those no longer hold what was read from them.

The slot that was set starts from what the kind's own setter declares it to read as, never from the slot's read before the edit. A child put into a parsed node was not parsed, so it reads as a built one, while the children left alone still read as parsed.

### `packages/types/src/node-surface.ts::GivenRead`

What a slot reads as once a value of type `V` was given to it, where the kind's own setter declares it to read as `Declared`. A setter also takes values the slot never reads back: a config, a wrapper whose items the slot stores, a list written as separate arguments. So the value narrows the read only where it is one of the declared reads. A node keeps its kind (`GivenNode`), and its own narrowings where it has any. A list is taken item by item and reads as `readonly`, as every list a node returns is frozen (`GivenItems`). It is the same list whether its items are given apart or in one array, and whether or not options lead them (`RowItems`). A list node given alone is not one item, and its type doesn't say how many it holds, so the slot reads as declared. Anything else does too.

### `packages/types/src/node-surface.ts::NarrowingMember`

`Narrowed` sets it on the surface of a fold's narrowed kind, holding the narrowing as `Admit` gives it. `Resolve` follows it to map such a node through another surface map by its narrowing rather than by its `$type`, which names the fold, and `Admit` keeps a node that carries it whole, so the narrowing's reads survive a second admission.

### `packages/types/src/node-surface.ts::FoldGiven`

A builder over one slot takes that slot's value bare or in a config under the slot's name. This puts both as the config, by the generated builder's own test: a value with a `$type` or a text is the slot's value, and an object holding the slot's key is the config. A config with no keys leaves the slot out, as the builder does. A node or config of the fold itself is given as it is.

### `packages/types/src/node-surface.ts::RefusesWords`

Its key, `refusedWords`, is a unique symbol that is declared and never defined, so no object literal can name it. Because the property is optional, every value assigns to a type carrying it and that type assigns back: a read node (whose text is `string`), a built node and run-time text all pass. Only a leaf whose literal text is one of the words is refused, by `WordRefusals`. `Admit`'s `NarrowedKeys` skips the key. Counted as a key, it would make a value read as a full node and lose its narrowed accessors.

The words come from one source, the node's words table (`__refusedWords__`), which the codegen writes from the run-time check's site map, with a fold's further keywords beside it (`__foldKeywords__`). Every surface reads them by slot key: `RefusedWordsAt` where only the words are needed, `WithRefusedWords` on the loose bag's values.

### `packages/types/src/node-surface.ts::WordsAt`

The words a declared type carries under `RefusesWords`' key, as a union of their texts; `never` when it carries none. It distributes over a declared union, so the words of every member that carries some count.

### `packages/types/src/node-surface.ts::WordRefusals`

The refusal of a node value placed where its declared type carries words: a word leaf (`LeafLiteral<Kind, Text>`) whose literal text is one of them gives `'<text>' is a word this slot refuses`, followed by `: <path>` below the top. A leaf whose text is `string` is known only at run time, where the builder checks it, so it refuses nothing here; nor does any other node.

### `packages/types/src/node-surface.ts::RefusedWordsOf`

A node type's words table, the generated `__refusedWords__` member: each word slot's key mapped to the union of words it refuses. A node with no word slot has no table, and the lookups through it give nothing.

### `packages/types/src/node-surface.ts::FoldKeywordsAt`

The keywords of a fold's slot that only some of the kinds under the fold hold, each text with its kind id, from the node's `__foldKeywords__` table. The words table can't say these: whether python's `rest_pattern` refuses `_` as a name depends on whether it is a case pattern, and the fold's builder does not know.

### `packages/types/src/node-surface.ts::HeldKeywords`

The keywords a narrower read holds, and so refuses as a word's text. A keyword counts when its kind id is in the read, because there the parser reads the text as the keyword. A read that holds keywords and no word refuses none, since no leaf text can be placed there at all.

### `packages/types/src/node-surface.ts::RefusedWordsAt`

Read by the strict config bag per key (`RefusingConfig`), by positional and list builders, and by the setters of a narrowed node. No declared type names a node's `Config`. `NonNullable<T.<Kind>.Config>[key]` in a builder's declared type is instantiated with every instantiation of the builder. It pushes TypeScript's checks of unions over every node past its instantiation limit (TS2589 on csharp), at sites that depend on check order: one project passes while another that reaches the same files fails. The walker treats a declared type that holds only these words as shapeless (`Shaped`) and hands it to a list's items (`WordsOnly`).

`Read` is for a fold. Its builder takes a word as text whenever one of the fold's kinds does, and the position the node is put into decides; a slot already narrowed to one grammar kind refuses that kind's keywords (`HeldKeywords`). A builder passes no `Read`.

### `packages/types/src/node-surface.ts::SetterWordsAt`

The words the setters of a node of the whole kind refuse: `RefusedWordsAt`'s, and on a fold every keyword any kind under it holds. Setting a slot on such a node gives the whole kind back, so no later position can tell that the text was a keyword of the grammar kind the node really is. It names the keywords by key and not by the slot's read, because a setter that reads its own node's slots makes the type of `$with` circular.

### `packages/types/src/node-surface.ts::UntakenText`

The value of a config's field without the texts that some form of the config takes there. A slot may hold a kind in two narrower forms, one that refuses a text and one that builds it: python's case tuple holds a rest as a target, whose `_` is refused, and as a case item, whose `_` is the wildcard. The refusal reads the declared field of every form at once, so without this one form's refusal would hold for all. It asks each form as a whole, since a single form's field also has string arms that carry no refused text. Only a config that names its kind is read this way: one that doesn't may be the config of any kind the place takes, and their fields say nothing about each other.

### `packages/types/src/node-surface.ts::NamesInParts`

How many names a text of a qualified name may hold, carried by the declared input of the kind's coercer as `RefusesWords` carries words. A text written at the call is refused where it has no mark though the kind needs one (rust's `qualifiedIdentifier('a')`), or a third name where two fit (go's `qualifiedType('a.b.C')`). It is read at the whole value only: a slot that takes such a text hands it to the coercer, whose own checks at run time apply. A value typed `string` is not refused, since only the run time sees its text; nor are the parts read, so `A<B>.C` compiles and the builder refuses it.

### `packages/types/src/node-surface.ts::SeveralNames`

The arguments that build a qualified name from its parts, two names or more, or two at most where the left end can't be a qualified name (go).

### `packages/types/src/node-surface.ts::NamesFromText`

The arguments a spread gives, one name or several. The first is a text, because a plain name on its own is built from text. Where two names are the most, these are two lists and not one with an optional name, which would take `undefined` for a name.

### `packages/types/src/node-surface.ts::SpreadNames`

Refuses the spread signature for exactly one argument. That call belongs to the last signature, the one for a single name, which `ReturnType` reads.

### `packages/types/src/node-surface.ts::NoMoreNames`

What may follow a single name: nothing, as no value has the type. It refuses `names.map(build.identifier)`. It also carries what the builder refuses, as three lists: the language's reserved words, those the first of several names refuses, and those each later one does. An edit's builders read them from it (`draft-surface.ts::AfterOneName`), since the overloads of a builder can't be asked about one text.

### `packages/types/src/node-surface.ts::NameArgs`

The `LooseArgs` row of a grammar's plain name: every argument list its default builder takes.

### `packages/types/src/node-surface.ts::NamesHeld`

The config that several names stand for, nested from the left end; `never` for a list of unknown length. Where the left end of a language's qualified name is a qualified name of one part (python), a lone name on the left is held as that (`LeftHeld`), so the type says what the builder makes of it.

### `packages/types/src/node-surface.ts::LeftHeld`

What the qualifier of several names holds: the one name that is left, or the qualified name of the rest. With `Alone`, a name that is no qualified name already is put into one of a single part.

### `packages/types/src/node-surface.ts::NamesBuilt`

The return type of a builder of several names, on both surfaces. Each slot reads as the name it holds, so a slot that takes only some qualified names takes the result: rust's type slots refuse a last name `super`, and python's decorator needs two names. Where the number of names isn't known, it is any node the builder returns, `Whole`, which the portable builder narrows to the path's default form.

### `packages/types/src/node-surface.ts::NamesStated`

The two names of a portable structure `{ qualifier, name }` as a list for `NamesBuilt`, so `build.identifier.qualified` returns as narrow a type as `build.identifier` does. Only texts and built nodes are read. A structure in a slot, or a slot that may be left out, gives a list of unknown length, and with it the whole type.

### `packages/types/src/node-surface.ts::NameWordsAt`

The words that refuse a name at one slot of a qualified name, whether it comes as a text or as a leaf node. The tables are the slot's own (`ShadowedTextsAt`, `RefusedWordsAt`), so a word is refused among several names exactly where it is refused in the config of the qualified name: rust's `crate` starts a path, and typescript's `class` ends one.

### `packages/types/src/node-surface.ts::NamedWords`

A list of words in the form in which the types refuse a name: as a text, and as a leaf node that holds it. `RefuseNames` reads it where the words come as a plain list: those of a name on its own, and those of the portable map.

### `packages/types/src/node-surface.ts::RefuseNames`

Refuses a reserved word among several names, in any place. It walks the arguments as `RefuseUndeclared` walks a list, with the first name's words at index `0` and the later names' words everywhere else, so a spread is read as far as its type names the texts. A spread of one name or several builds one of two kinds, so its two lengths are checked apart: typescript's `['class'] | ['a', 'b']` passes, because `class` is refused as a first name and taken as a name on its own.

### `packages/types/src/node-surface.ts::RefusedWord`

The text a refused word is reported with, one wording for texts and leaf nodes, for both surfaces.

### `packages/types/src/node-surface.ts::NameTextHeld`

The config of a qualified name given as one text: a literal text is split at its mark. A text the types can't read, such as `string` or one that starts with the mark, gives `never`.

### `packages/types/src/node-surface.ts::ShadowsTexts`

The texts a slot's enum arms spell where the slot also admits another arm that a bare text would build, carried by the slot's declared type under an optional key no value holds, as `RefusesWords` carries words, and read from the node's `__shadowedTexts__` table. A builder's parameter refuses a string literal equal to one of them, `'<text>' is a word this slot refuses: <path>`, and takes the member's kind id instead; a leaf node holding the text is not refused, and nor is a value typed `string`. The texts also hold the reserved words that build nothing at the slot. It is a separate key from the words because a word node is refused for every reserved word, while a text such as `this` may still build. `ShadowedTextsAt` reads the table by slot key; a coercer's declared input and the loose bag's string arms carry it. An object arm carries nothing, and `Configs` reads no primitive arm as a config shape, because `keyof string` holds `number` and would admit every numeric key.

### `packages/types/src/node-surface.ts::StartingWith`

Every text that starts with one of `Starts`. A slot that refuses texts by how they start lists them this way in `__shadowedTexts__`, beside the texts it refuses whole.

### `packages/types/src/node-surface.ts::ShadowedTextsAt`

The member texts node `N` shadows at slot `Key`, read from the node's `__shadowedTexts__` table as the `ShadowsTexts` a refusal reads; `never` when the slot shadows none. A coercer's declared input names it beside `RefusedWordsAt`, for a kind whose bare slot has some, and the options overloads and a list coercer's items name it alone. The loose bag carries it on a value's string arms only. The strict builders and the setters read the words alone.

### `packages/types/src/node-surface.ts::WithRefusedWords`

Used by the loose bag (`LooseConfigBody`), keyed by each field's slot key. There, the declared type the loose builder's refusal walks is the loose input itself, and loose bags nest, so the words ride on each value rather than beside it. Where the bag belongs to a narrowed kind (`NarrowedLooseValue`), it hands on what the slot reads there, as `RefusedWordsAt` takes it. A strict surface hands its refusal `RefusedWordsAt` instead; `ConfigOf` carries no words.

### `packages/types/src/node-surface.ts::CarriedWords`

Puts the words on a value, or on each item of a list or tuple. `undefined` and `null` stay bare, so an optional slot's absence and a hole in a list carry nothing.

### `packages/types/src/node-surface.ts::Shaped`

A declared type with the members that hold only `RefusesWords`' key removed. `Configs` and `NegativeRefusals` read through it, so a words-only declared type (`RefusedWordsAt`) gives no config shape and no number constraint. A value checked against it is checked for words alone. List setters admit element config bags; read as a shape, a words-only declared type would refuse every bag key as unknown. A declared type that has the key next to members of its own, such as a loose value carrying words, keeps its shape.

### `packages/types/src/node-surface.ts::WordsOnly`

What `ItemOf` gives a list's items when the list's declared type is not a list: the words it carries, alone, or `never`. A rest or list setter and a list builder therefore hand their refusal one `RefusedWordsAt`, with no list-shaped variant, and each item is checked for the slot's words.

### `packages/types/src/node-surface.ts::ListItems`

The one-array form of a list's items. `Readonly<A>` admits a list read back, which is readonly, as well as a fresh array. The absent `$type` closes it to nodes, so a list node passed alone stays that node, as `restItems` reads it at run time. Every list builder, strict and loose, and every list setter has this form beside its rest form, each with and without the leading options. The array is typed by the same items type as the rest (`NonEmptyArgs<E>` or `E[]`), so a never-empty list refuses `[]` and an array of unknown length.

### `packages/types/src/node-surface.ts::RestItems`

The items type of a repeated slot's own setter: a `NonEmptyArray` rest becomes `NonEmptyArgs`, so the setter takes an item appended or prepended to a spread read, and any other rest stays as it is. `ValueSetter` takes these items spread (`AdmitsEach`) or as one array (`AdmitsOne` over `ListItems`).

### `packages/types/src/node-surface.ts::RefuseLoneList`

Refuses a lone array argument that is not the item list. A lone node passes as itself, a list node included. A lone array passes only when the slot's arguments have an unbounded rest (`number extends Args['length']`) and the array is itself one of the argument lists (`Only extends Readonly<Args>`); that check is what keeps a never-empty read's tuple shape. Any other lone array would be read as the item list at run time, so typing it as one item would build something other than what the type says.

### `packages/types/src/node-surface.ts::FoldHoistedRead`

Kept for callers that name it; no generated module does. `FoldRead` takes the slot's own read and so covers a slot that reads through its wrapper: the wrapper or list node passed whole is not one of the slot's items, and reads as the slot does. It has no facts of a grammar, so a config nested in the value reads as the slot holds that kind.

### `packages/types/src/engine-api.ts::StructureRow::single`

The single-slot entries of a structure row, as storage key and label pairs.

### `packages/types/src/engine-api.ts::StructureRow::final`

`true` on the structure row for a final seat.

### `packages/types/src/engine-api.ts::NativeLanguageEngine::writeText`

Writes `text` to `path` through the native writer: a new file when `create`, which refuses a file already at the path and, when the write fails, leaves the partial file in place and says so; otherwise an in-place write that restores the file's original bytes when it fails. Answers whether it wrote.

### `packages/types/src/engine-api.ts::SavesFile`

A root that saves itself. `$save(path)` returns the pending write of the root through its engine: nothing is written until the result is awaited or disposed, and then it is written once.

### `packages/types/src/engine-api.ts::StructureRow::arms`

The arms of a kind's one required choice of arms, emitted from the arm stamps that also type the builder's `ArmRows` (`armRowsOf`). `checkArms` reads it on each built node in `'runtime'` mode, so the refusal and the types agree on which slots go together.

### `packages/types/src/portable.ts::ModifierSteps`

The type of a kind's build function with its modifiers as steps. It is one type for all languages and every state of a chain: the path the steps have led to, and the listed names chosen so far. A step for a value the path keeps goes by `Leads`, which has an entry only where a path holds both, so a second access level has none. A step for a listed name leaves itself out. The build at each state is the path's own (`Builds`), so it asks for what the path asks for and refuses the words it refuses.

Where a node around the kind writes a modifier (typescript's `declare`, rust's `m!();`), a structure that states it builds that node, and `WrappedBuild` reads this from the input. A step states it without the input, so `Wraps` names the node, and the build behind such a step returns it.

A value that no form has on its own (java's `protected`, which stands only as `protected.internal`) is in `Leads` and not in `Builds`: it has steps and can't be called.

### `packages/types/src/portable.ts::PortableNamespace`

The value the shared kind tree holds at a vocabulary namespace, a prefix of kind paths that is no kind itself (`vocabularyNamespaces`): `{ $namespace: path }`, frozen and the same object in every language, beside a kind's `PortableKind`. It has no `$path`, since no node reads as a namespace itself; a namespace names the kinds beneath it. `ofType` takes it as it takes a portable kind and selects what the namespace's guard holds for (`ofTypeSteps`), and each grammar's generated `PortableKindsAt` stamps it on the namespace's entry (`emitPortableSurface`).

An alias path has the same node: it is no kind, and it names what its target holds in a language that holds the alias.

### `packages/types/src/portable.ts::PathsMayMeet`

Whether some `$path` of one union and some of another might be the same string, which is how a language guard on the portable surface decides to drop a structure from a true branch. TypeScript reduces two different literals to `never` when it intersects them, but not two template types that differ, such as `` `literal.${string}` `` and `` `expression.call.${string}` ``. `SegmentsMayMeet` therefore compares them segment by segment, and answers no only where two literal segments differ. A segment holding a `${string}` can stand for several segments, so it ends the comparison with yes (`{} extends Record<S, 1>` holds for such an `S` and for no literal): a member is dropped only where it can't be one the guard holds for, and kept, intersected with the accepted paths, wherever it might.

### `packages/types/src/query-plan.ts::PortableDecimalParts`

The parts of a decimal number: integer, fraction, exponent, marker and the exponent's sign.

### `packages/types/src/query-plan.ts::PortableDecimalParts::integer`

The integer part.

### `packages/types/src/query-plan.ts::PortableDecimalParts::fraction`

The fraction part.

### `packages/types/src/query-plan.ts::PortableDecimalParts::exponent`

The exponent part.

### `packages/types/src/query-plan.ts::PortableDecimalParts::marker`

The marker part.

### `packages/types/src/query-plan.ts::PortableDecimalParts::exponentSign`

The exponent's sign.

### `packages/types/src/query-plan.ts::QuerySlotPath`

What lets a condition on a slot mean what the slot's accessor returns. The generator writes it from the model's chain, as a constant `QuerySlotPaths` returns, so the recorder steps through the same nodes the accessor does and neither works them out.

### `packages/types/src/query-plan.ts::SelfText`

The subject of a test on the node itself. Only a read test has one: the native walk evaluates a `where` before it hands the node over.

### `packages/types/src/query-plan.ts::QuerySubject`

The subjects a read test's plan takes.

### `packages/types/src/query-plan.ts::PortableStep`

One step of the way from a node to the text a fact compares (`PortableFact::same`).

### `packages/types/src/query-plan.ts::PortableFact`

What an item of a list says of a node: a path or a modifier the node reads as when the list has an item the test holds for, with the test on the node itself when there is one (`own`), the slot that spells the fact and the two texts that must be the same. The list is that of the node around it (`container`), or, without a `container`, the node's own. python's `@property` above a method makes it an accessor, and `@x.setter` does only when `x` is the method's name. A reader takes the item out of the slot and keeps its place, and a build writes it back.

### `packages/types/src/vocabulary/features/static-storage/declaration.ts::Declaration`

The static-storage declaration feature.

### `packages/types/src/vocabulary/features/static-storage/declaration.ts::Declaration::Variable`

A variable declaration with static storage.

### `packages/types/src/vocabulary/features/static-storage/index.ts::StaticStorage`

The static-storage feature.

### `packages/types/src/vocabulary/features/static-storage/index.ts::StaticStorage::static-storage`

The static-storage keyword.

### `packages/types/src/vocabulary/features/string-interpolation/format-specifiers/expression.ts::Expression`

The format-specifiers expression of the vocabulary.

### `packages/types/src/vocabulary/features/string-interpolation/format-specifiers/expression.ts::Expression::Interpolation`

The `Interpolation` namespace of format specifiers: `expression.interpolation` gains the slot `formatSpec`; `expression.interpolation.format` is a kind of its own, with the slot `elements`. It is the text after the colon (C#'s `$"{x:N2}"`, python's `f"{x:.2f}"`).

### `packages/types/src/vocabulary/features/string-interpolation/format-specifiers/index.ts::FormatSpecifiers`

The format-specifiers feature: an interpolation says how its value is written. C# and Python compose it.

### `packages/types/src/vocabulary/identifier.ts::IdentifierSynonyms::qualified`

The alternative spellings of a qualified identifier.

### `packages/types/src/index.ts::OmitRegistered`

Omits the keys of a type that are registered, leaving the rest.

### `packages/types/src/index.ts::OmitLeadingOption`

A positional builder's argument tuples with a key removed from the options object the tuple leads with. A tuple whose options keep no key other than `$type` after the removal becomes `never`. A tuple that leads with a child rather than an options object is left unchanged.

### `packages/types/src/vocabulary/features/range-expressions/inclusive-ranges/expression.ts::Legacy`

The legacy form of the inclusive range expression: a sub-kind of `Expression.Range.Inclusive`, with the `$kind` `expression.range.inclusive.legacy`, claimed by the `r` pattern.

### `packages/types/src/vocabulary/features/range-expressions/inclusive-ranges/index.ts::InclusiveRanges`

The inclusive-ranges feature: a range that holds its last value too, and a pattern that a range's values match. Rust composes it.

### `packages/types/src/vocabulary/features/range-expressions/inclusive-ranges/pattern.ts::Legacy`

The legacy form of the inclusive range pattern: a sub-kind of `Pattern.Expression.Range.Inclusive`, with the `$kind` `pattern.expression.range.inclusive.legacy`, claimed by the `r` pattern.

### `packages/types/src/vocabulary/features/range-expressions/inclusive-ranges/pattern.ts::Pattern`

The inclusive-ranges pattern of the vocabulary.

### `packages/types/src/vocabulary/features/range-expressions/inclusive-ranges/pattern.ts::Pattern::Expression`

The `Expression` namespace of inclusive ranges: `pattern.expression.range` is a kind of its own, with the slots `end` and `start`; `pattern.expression.range.exclusive` is a kind of its own; `pattern.expression.range.inclusive` is a kind of its own; `pattern.expression.range.inclusive.legacy` is a kind of its own.

### `packages/types/src/vocabulary/features/raw-strings/raw-interpolated-strings/index.ts::RawInterpolatedStrings`

The raw-interpolated-strings feature: an interpolated string whose text escapes nothing. C# and Python compose it.

### `packages/types/src/vocabulary/features/raw-strings/raw-interpolated-strings/literal.ts::Literal`

The raw-interpolated-strings literal of the vocabulary.

### `packages/types/src/vocabulary/features/raw-strings/raw-interpolated-strings/literal.ts::Literal::String`

The `String` namespace of raw interpolated strings: `literal.string.interpolated.raw` is a kind of its own.

### `packages/types/src/vocabulary/features/c-strings/index.ts::CStrings`

The C-strings vocabulary feature, a namespace of the C-string kinds.

### `packages/types/src/vocabulary/features/c-strings/literal.ts::Literal`

The C-string literal namespace: the literal kinds the C-strings feature defines.

### `packages/types/src/vocabulary/features/parametric-polymorphism/generic-lambdas/expression.ts::Expression`

The generic-lambda expression namespace: the expression kinds the generic-lambdas feature defines.

### `packages/types/src/vocabulary/features/parametric-polymorphism/generic-lambdas/index.ts::GenericLambdas`

The generic-lambdas vocabulary feature, a namespace of the generic-lambda kinds.

### `packages/types/src/vocabulary/features/c-strings/index.ts::CStrings::c-strings`

The `c-strings` feature key of the C-strings vocabulary.

### `packages/types/src/vocabulary/features/c-strings/literal.ts::Literal::String`

The string member of the C-string literal namespace.

### `packages/types/src/vocabulary/features/checked-arithmetic/declaration.ts::Declaration`

The checked-arithmetic declaration of the vocabulary.

### `packages/types/src/vocabulary/features/checked-arithmetic/declaration.ts::Declaration::Member`

The `Member` namespace of checked arithmetic: `declaration.member.operator` gains the modifier `checked`.

### `packages/types/src/vocabulary/features/checked-arithmetic/expression.ts::Expression`

The checked-arithmetic expression of the vocabulary.

### `packages/types/src/vocabulary/features/checked-arithmetic/expression.ts::Expression::Checked`

The `expression.checked` kind under checked arithmetic: `expression.checked` is a kind of its own, with the slot `expression`. C#'s `checked(a + b)`: an operation inside it that overflows throws.

### `packages/types/src/vocabulary/features/checked-arithmetic/expression.ts::Expression::Unchecked`

The `expression.unchecked` kind under checked arithmetic: `expression.unchecked` is a kind of its own, with the slot `expression`. C#'s `unchecked(a + b)`: an operation inside it that overflows wraps.

### `packages/types/src/vocabulary/features/checked-arithmetic/index.ts::CheckedArithmetic`

The checked-arithmetic feature: whether an operation that overflows its type throws. C# composes it.

### `packages/types/src/vocabulary/features/checked-arithmetic/statement.ts::Statement`

The checked-arithmetic statement of the vocabulary.

### `packages/types/src/vocabulary/features/checked-arithmetic/statement.ts::Statement::Block`

The `Block` namespace of checked arithmetic: `statement.block.checked` is a kind of its own; `statement.block.unchecked` is a kind of its own. They are C#'s `checked { … }` and `unchecked { … }`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/generic-lambdas/expression.ts::Expression::Lambda`

The lambda member of the generic-lambda expression namespace.

### `packages/types/src/vocabulary/features/parametric-polymorphism/generic-lambdas/index.ts::GenericLambdas::generic-lambdas`

The `generic-lambdas` feature key of the generic-lambdas vocabulary.

### `packages/types/src/vocabulary/features/parametric-polymorphism/generic-type-aliases/declaration.ts::Declaration`

The generic-type-aliases declaration of the vocabulary.

### `packages/types/src/vocabulary/features/parametric-polymorphism/generic-type-aliases/declaration.ts::Declaration::Type`

The `Type` namespace of generic type aliases: `declaration.type.type_alias` gains the slot `typeParameters`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/generic-type-aliases/index.ts::GenericTypeAliases`

The generic-type-aliases feature: a type alias takes type parameters. Go, Python, Rust and TypeScript compose it.

### `packages/types/src/vocabulary/features/attributes/field-attributes/declaration.ts::Declaration::Parameter`

A parameter's `attributes`, which typescript, rust and java hold.

### `packages/types/src/vocabulary/features/unicode-strings/index.ts::UnicodeStrings`

The unicode-strings vocabulary feature.

### `packages/types/src/vocabulary/features/unicode-strings/index.ts::UnicodeStrings::unicode-strings`

The `unicode-strings` member of the unicode-strings feature.

### `packages/types/src/vocabulary/features/unicode-strings/literal.ts::Literal`

The unicode string literal vocabulary entry.

### `packages/types/src/vocabulary/features/unicode-strings/literal.ts::Literal::String`

The string member of the unicode literal.

### `packages/types/src/vocabulary/attribute.ts::Attribute`

The attribute node: an annotation on a declaration, read through its `content` slot.

### `packages/types/src/vocabulary/comment.ts::Comment`

The comment node: a comment in the source, read through its `content` slot.

### `packages/types/src/vocabulary/compositions.ts::JavaScriptFeatures`

JavaScript's features. TypeScript is these and its typing features.

### `packages/types/src/vocabulary/compositions.ts::PythonFeatures`

Python's features, those it spells by content included: accessors and operators by naming convention.

### `packages/types/src/vocabulary/compositions.ts::RustFeatures`

Rust's features, operator overloading through its traits included.

### `packages/types/src/vocabulary/compositions.ts::TypeScriptFeatures`

TypeScript's features: JavaScript's features, and its typing features.

### `packages/types/src/vocabulary/compositions.ts::ProbeAllFeatures`

Every feature of the vocabulary, each named bare, as the vocabulary reader resolves a composition's heritage. A grammar bootstrapped to measure the vocabulary composes this, so no claim it makes is gated by a feature it lacks.

### `packages/types/src/vocabulary/compositions.ts::CFeatures`

C's features: every feature (`ProbeAllFeatures`), since C is a grammar bootstrapped to measure the vocabulary, and its claims are measured ungated.

### `packages/types/src/vocabulary/compositions.ts::CsharpFeatures`

C#'s features: every feature (`ProbeAllFeatures`), as for C.

### `packages/types/src/vocabulary/compositions.ts::GoFeatures`

Go's features: every feature (`ProbeAllFeatures`), as for C.

### `packages/types/src/vocabulary/compositions.ts::JavaFeatures`

Java's features: every feature (`ProbeAllFeatures`), as for C.

### `packages/types/src/vocabulary/expression.ts::Expression::Identifier`

The alias `expression.identifier`, of `identifier`: an identifier lies beneath `expression` in every language.

### `packages/types/src/vocabulary/expression.ts::Expression::Literal`

The alias `expression.literal`, of `literal`: a literal lies beneath `expression` in every language.

### `packages/types/src/vocabulary/features/annotated-lambdas/index.ts::AnnotatedLambdas`

Annotated lambdas: the type a lambda returns.

### `packages/types/src/vocabulary/features/annotated/index.ts::Annotated`

Annotated typing: generic programming, type annotations and type aliases.

### `packages/types/src/vocabulary/features/arbitrary-precision-integers/big-integer-radixes/index.ts::BigIntegerRadixes`

Big integer radixes: arbitrary-precision integers written in binary, octal or hex.

### `packages/types/src/vocabulary/features/arbitrary-precision-integers/index.ts::ArbitraryPrecisionIntegers`

Arbitrary-precision integers: an integer type of no fixed width, and its literals.

### `packages/types/src/vocabulary/features/arguments/index.ts::Arguments`

Arguments: an argument read as its own node.

### `packages/types/src/vocabulary/features/assertions/index.ts::Assertions`

Assertions: a statement that fails when its condition does not hold, `assert`.

### `packages/types/src/vocabulary/features/async-await/async-blocks/index.ts::AsyncBlocks`

Asynchronous blocks: a block expression that evaluates to a future of its value.

### `packages/types/src/vocabulary/features/async-await/async-contexts/index.ts::AsyncContexts`

Asynchronous contexts: `async` on comprehensions, constructors and resource statements.

### `packages/types/src/vocabulary/features/async-await/async-function-expressions/index.ts::AsyncFunctionExpressions`

Asynchronous function expressions: an anonymous function that suspends at `await`.

### `packages/types/src/vocabulary/features/async-await/async-function-signatures/index.ts::AsyncFunctionSignatures`

Asynchronous function signatures: a function declared without a body that suspends at `await`.

### `packages/types/src/vocabulary/features/async-await/async-iteration/index.ts::AsyncIteration`

Asynchronous iteration: a loop that awaits each element of an asynchronous sequence.

### `packages/types/src/vocabulary/features/async-await/async-lambdas/index.ts::AsyncLambdas`

Asynchronous lambdas: a lambda or method signature that suspends at `await`.

### `packages/types/src/vocabulary/features/async-await/async-resources/index.ts::AsyncResources`

The async-resources feature: a resource statement that awaits as it opens and closes what it holds. C# and Python compose it.

### `packages/types/src/vocabulary/features/async-await/async-resources/statement.ts::Statement`

The async-resources statement of the vocabulary.

### `packages/types/src/vocabulary/features/async-await/async-resources/statement.ts::Statement::Resource`

The `statement.resource` members under async resources: `statement.resource` gains the modifier `async`.

### `packages/types/src/vocabulary/features/async-await/index.ts::AsyncAwait`

Asynchronous functions: a function suspends at `await` until the value it awaits is ready.

### `packages/types/src/vocabulary/features/asynchronous/index.ts::Asynchronous`

Asynchronous programming: asynchronous functions and coroutines.

### `packages/types/src/vocabulary/features/rust-declarations/argument.ts::Argument`

Rust's argument holds `attributes`: an attribute on a closure's or function's argument.

### `packages/types/src/vocabulary/features/rust-declarations/clause.ts::Clause::Bounds`

The `Bounds` namespace of rust declarations: `clause.bounds.removed` is a kind of its own, with the slot `type`; `clause.bounds.use` is a kind of its own, with the slot `bounds`.

### `packages/types/src/vocabulary/features/attributes/index.ts::Attributes`

Attributes: annotations on a declaration that are not evaluated.

### `packages/types/src/vocabulary/features/attributes/standalone-attributes/index.ts::StandaloneAttributes`

The standalone-attributes feature: an attribute that stands among a file's statements, on no declaration. C# and Rust compose it.

### `packages/types/src/vocabulary/features/attributes/standalone-attributes/statement.ts::Statement`

The standalone-attributes statement of the vocabulary.

### `packages/types/src/vocabulary/features/attributes/standalone-attributes/statement.ts::Statement::Attribute`

The `statement.attribute` name under standalone attributes: it stands for `V.Attribute.Any`, so every place that takes a statement takes it. C#'s `[assembly: X]` and rust's `#[x]` before no item read so.

### `packages/types/src/vocabulary/features/attributes/struct-attributes/declaration.ts::Declaration`

The struct-attributes declaration of the vocabulary.

### `packages/types/src/vocabulary/features/attributes/struct-attributes/declaration.ts::Declaration::Type`

The `Type` namespace of struct attributes: `declaration.type.struct` gains the slot `attributes`.

### `packages/types/src/vocabulary/features/attributes/struct-attributes/index.ts::StructAttributes`

The struct-attributes feature: attributes on a struct. C# composes it.

### `packages/types/src/vocabulary/features/attributes/attribute.ts::Attribute`

An attribute's `path`, its name. `@(g)` has none, so it is optional.

### `packages/types/src/vocabulary/features/attributes/attribute-arguments/index.ts::AttributeArguments`

The feature of an attribute's parsed argument list, `arguments`. Python, typescript and java hold it; rust's input is a token tree, which isn't parsed.

### `packages/types/src/vocabulary/features/attributes/attribute-targets/attribute.ts::Attribute`

The attribute-targets attribute of the vocabulary.

### `packages/types/src/vocabulary/features/attributes/attribute-targets/attribute.ts::Attribute::List`

The `attribute.list` kind under attribute targets: `attribute.list` is a kind of its own, with the slots `attributes` and `target`. `target` is the word before the colon: C#'s `[return: NotNull]`, `[assembly: AssemblyVersion("1.0")]`.

### `packages/types/src/vocabulary/features/attributes/attribute-targets/index.ts::AttributeTargets`

The attribute-targets feature: a list of attributes says which part of the declaration it is on. C# composes it.

### `packages/types/src/vocabulary/features/attributes/attribute-arguments/attribute.ts::Attribute`

An attribute's `arguments`. An item may be an attribute itself, since a java element value may be an annotation (`@A(@B)`).

### `packages/types/src/vocabulary/features/attributes/class-attributes/index.ts::ClassAttributes`

The feature of `attributes` on a class, and on the constructor, methods and properties a class holds.

### `packages/types/src/vocabulary/features/attributes/constant-attributes/declaration.ts::Declaration`

The constant-attributes declaration of the vocabulary.

### `packages/types/src/vocabulary/features/attributes/constant-attributes/declaration.ts::Declaration::Constant`

The `declaration.constant` members under constant attributes: `declaration.constant` gains the slot `attributes`.

### `packages/types/src/vocabulary/features/attributes/constant-attributes/index.ts::ConstantAttributes`

The constant-attributes feature: attributes on a constant. C# and Java compose it.

### `packages/types/src/vocabulary/features/attributes/class-attributes/declaration.ts::Declaration`

The declarations that hold `attributes` under the class attributes feature.

### `packages/types/src/vocabulary/features/attributes/class-attributes/declaration.ts::Declaration::Type`

The class declaration's `attributes`.

### `packages/types/src/vocabulary/features/attributes/class-attributes/declaration.ts::Declaration::Member`

The constructor's, method's and property's `attributes`.

### `packages/types/src/vocabulary/features/attributes/field-attributes/index.ts::FieldAttributes`

The feature of `attributes` on a field and on a parameter.

### `packages/types/src/vocabulary/features/attributes/field-attributes/declaration.ts::Declaration`

The declarations that hold `attributes` under the field attributes feature.

### `packages/types/src/vocabulary/features/attributes/field-attributes/declaration.ts::Declaration::Member`

The field's `attributes`.

### `packages/types/src/vocabulary/features/attributes/enum-member-attributes/index.ts::EnumMemberAttributes`

The feature of `attributes` on an enum's member and on a type parameter, which rust, java and C# hold and typescript doesn't.

### `packages/types/src/vocabulary/features/attributes/enum-member-attributes/declaration.ts::Declaration`

The declarations that hold `attributes` under the enum member attributes feature.

### `packages/types/src/vocabulary/features/attributes/enum-member-attributes/declaration.ts::Declaration::Member`

The enum member's `attributes`.

### `packages/types/src/vocabulary/features/attributes/enum-member-attributes/declaration.ts::Declaration::TypeParameter`

The type parameter's `attributes`.

### `packages/types/src/vocabulary/features/decorators/index.ts::Decorators`

The feature of an attribute whose content is an expression that is no name, which python and typescript hold: `@(a[0])`, `@buttons[0].clicked`.

### `packages/types/src/vocabulary/features/decorators/attribute.ts::Attribute`

An attribute's `expression`, held where the content is no name. Typescript writes it in parentheses, and python as it stands.

### `packages/types/src/vocabulary/features/typescript-types/index.ts::TypeScriptTypes`

The area feature of typescript's types beside the shared ones: a decorator's call's type arguments.

### `packages/types/src/vocabulary/features/typescript-types/attribute.ts::Attribute`

An attribute's `typeArguments`, as `@f<T>(x)` holds them. C# spells a generic attribute's type arguments in its name instead.

### `packages/types/src/vocabulary/features/python-declarations/declaration.ts::Declaration::Member::Method::Class`

A method called on its class, which receives the class (`declaration.member.method.class`): python's `@classmethod` with an untyped `cls` first. The path says the receiver, so `parameters` leaves `cls` out and a build writes it back with the decorator. A method that receives no class or instance is `declaration.member.method.static`.

### `packages/types/src/vocabulary/features/python-declarations/declaration.ts::Declaration::Function`

Python's function declaration: its `attributes`, which python writes as decorators, and its `doc`.

### `packages/types/src/vocabulary/features/python-declarations/declaration.ts::Declaration::Type`

Python's class declaration: its `doc`. Its `attributes` are the class attributes feature's.

### `packages/types/src/vocabulary/features/block-comments/index.ts::BlockComments`

Block comments: a comment between delimiters that can span lines.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/bound-clauses/clause.ts::Clause::Bounds`

The bounds of a bound clause, claimed by the runtime tree. Its `bounds` slot is a list of constraint nodes: a macro call, an identifier, a higher-ranked bound, a removed bound, or a type. Each is a `clause.bounds` path under the `Clause` interface.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/bound-clauses/clause.ts::Clause`

The `Clause` namespace of bound clauses. It groups the `Bounds` arm, the constraints a bound clause places on a type parameter. The namespace declares no slots of its own; the arm is documented under its own key.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/bound-clauses/index.ts::BoundClauses`

The bound-clauses feature marker: an interface extending `BoundedQuantification` with `'bound-clauses': true`. A declaration that carries the marker admits the bounds written as a clause, and it adds no slots of its own.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/constrained-type-parameters/index.ts::ConstrainedTypeParameters`

The constrained-type-parameters feature marker: an interface extending `BoundedQuantification` and `PythonTypeForms` with `'constrained-type-parameters': true`. It adds `type.constrained`, a type parameter with the type it is restricted to, whose `constraint` is required. The kind is declared here and not among python's type forms, so a language that composes only those has no such path, instead of one it can't write.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/constrained-type-parameters/type.ts::Type::Constrained`

The `type.constrained` node: a type parameter's annotation (`T: int`), the parameter in `baseType` and the type it is restricted to in `constraint`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/declaration.ts::Declaration::Type::Enum`

The `declaration.type.enum` arm under bounded quantification. It declares no slots of its own; its bounds come from the base declaration family.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/declaration.ts::Declaration::Extension`

The `declaration.extension` arm under bounded quantification. It declares no slots of its own; its bounds come from the base declaration family.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/declaration.ts::Declaration::Function`

The `declaration.function` arm under bounded quantification. It declares no slots of its own; its bounds come from the base declaration family.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/declaration.ts::Declaration::Member::Method`

The `declaration.member.method` arm under bounded quantification. It declares no slots of its own; its bounds come from the base declaration family.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/declaration.ts::Declaration::Type::TypeAlias`

The `declaration.type.type_alias` arm under bounded quantification. It declares no slots of its own; its bounds come from the base declaration family.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/declaration.ts::Declaration::TypeParameter`

The `declaration.type_parameter` node under bounded quantification. Its `bounds` slot lists the constraints on the parameter: a macro call, an identifier, a higher-ranked bound, a removed bound, or a type. Its `Parameters`, `Value` and `Variadic` arms set `bounds` to never.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/declaration.ts::Declaration::Type::Union`

The `declaration.type.union` arm under bounded quantification. It declares no slots of its own; its bounds come from the base declaration family.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/declaration.ts::Declaration`

The `Declaration` namespace of bounded quantification. It groups the declaration arms that can carry bounds on their type parameters: enum, extension, function, interface, method, type alias, type parameter and union. The namespace declares no slots of its own; each arm is documented under its own key.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/element.ts::Element::TypeArgument`

The `element.type_argument` node: a type argument at a use site. Its `bounds` slot lists the constraints on the argument, using the same node kinds as a type parameter's bounds.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/element.ts::Element`

The `Element` namespace of bounded quantification. It groups the `TypeArgument` arm, a type argument at a use site with its bounds. The namespace declares no slots of its own; the arm is documented under its own key.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/higher-rank-polymorphism/index.ts::HigherRankPolymorphism`

Higher-rank polymorphism: an interface extending `BoundedQuantification` with `'higher-rank-polymorphism': true`. A bound under it quantifies over type parameters of its own, the `Clause.Bounds.HigherRanked` arm.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/index.ts::BoundedQuantification`

Bounded quantification: an interface extending `ParametricPolymorphism` with `'bounded-quantification': true`. It joins the declaration and element arms, and the bounds a type parameter must satisfy appear in its constraint and in where clauses.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/element.ts::Element::Predicate`

The `element.predicate` node: one where predicate, rustc's `WherePredicate`, held in its declaration's `bounds`. Its `bounded` names what the predicate constrains, rustc's and syn's `bounded_ty`, its `bounds` list the constraints, and its `typeParameters` hold a `for<…>` binder's parameters. `fn f<T>() where T: Copy {}` reads `declaration.function{bounds: [element.predicate{bounded: T, bounds: [Copy]}]}`. No node stands for the where clause, as none stands for a bounds clause.

### `packages/types/src/vocabulary/features/rust-declarations/element.ts::Element::Predicate::Lifetime`

The `element.predicate.lifetime` node: a where predicate on a lifetime, `'a: 'b`, rustc's `WhereRegionPredicate`, whose `bounded` admits only a lifetime and whose `bounds` list the lifetimes it outlives. `fn f<'a, 'b>() where 'a: 'b {}` reads `element.predicate.lifetime{bounded: 'a, bounds: ['b]}`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/item-where-clauses/declaration.ts::Declaration::Type::Enum`

An enum declaration whose where predicates sit in its `bounds`, each an `Element.Predicate`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/item-where-clauses/declaration.ts::Declaration::Extension`

An extension declaration whose where predicates sit in its `bounds`, each an `Element.Predicate`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/item-where-clauses/declaration.ts::Declaration::Type`

The `Type` namespace of item where clauses: `declaration.type.enum` gains the slot `bounds`; `declaration.type.type_alias` gains the slot `bounds`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/declaration.ts::Declaration::Function`

A function declaration whose where predicates sit in its `bounds`, each an `Element.Predicate`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/declaration.ts::Declaration::Member`

The `Member` namespace of where clauses: `declaration.member.method` gains the slot `bounds`; `declaration.member.method.signature` gains the slot `bounds`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/declaration.ts::Declaration::Member::Method`

A method declaration whose where predicates sit in its `bounds`, each an `Element.Predicate`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/declaration.ts::Declaration::Type`

The `Type` namespace of where clauses: `declaration.type.interface` gains the slot `bounds`; `declaration.type.struct` gains the slot `bounds`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/element.ts::Element`

The where-clauses element of the vocabulary.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/item-where-clauses/declaration.ts::Declaration::Type::TypeAlias`

A type alias declaration whose where predicates sit in its `bounds`, from both of its places: before the `=` and after the aliased type. `split` counts those before the second place, as rustc_ast's `TyAliasWhereClauses` does; a read writes it when the trailing place holds a predicate. With no count a build writes every predicate at the leading place, the one place a free alias, an impl item and a trait item with a default all accept.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/item-where-clauses/index.ts::ItemWhereClauses`

The item-where-clauses feature: an enumeration, an extension or a type alias bounds its type parameters in where clauses. Rust composes it.

### `packages/types/src/vocabulary/features/rust-declarations/element.ts::Element::TypeArgument`

The `element.type_argument` node under where clauses: a type argument whose `bounds` slot lists its constraints, in the same node kinds as a type parameter's bounds.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/index.ts::WhereClauses`

Where clauses: an interface with `'where-clauses': true`. It places bounds on type parameters after the signature, separately from the parameter list: each where predicate is an `Element.Predicate` in its declaration's `bounds`, and no node stands for the clause.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/item-where-clauses/declaration.ts::Declaration`

The item-where-clauses declaration of the vocabulary.

### `packages/types/src/vocabulary/features/python-statements/clause.ts::Clause::Case::Match`

The match case's slot under Python's statements: an optional `statements` list, the statements of `case p:`'s suite, indented or inline, read and built as an `else` holds its suite. Rust's arm has no `statements`; it keeps its expression in `body`, gated by `rust-expressions`. Python only.

### `packages/types/src/vocabulary/features/python-statements/clause.ts::Clause::Case`

The cases Python's statements add slots to: `Clause.Case.Match`, whose suite holds statements.

### `packages/types/src/vocabulary/features/python-statements/statement.ts::Statement::Delete`

The `statement.delete` node, Python's `del` statement, claimed by the `p` claim tag. Its `expressions` slot lists the targets to delete, each an expression, identifier, literal or pattern.

### `packages/types/src/vocabulary/features/range-expressions/inclusive-ranges/expression.ts::Expression`

The inclusive-ranges expression of the vocabulary.

### `packages/types/src/vocabulary/features/range-expressions/inclusive-ranges/expression.ts::Expression::Range`

The `Range` namespace of inclusive ranges: `expression.range.inclusive` is a kind of its own; `expression.range.inclusive.legacy` is a kind of its own.

### `packages/types/src/vocabulary/features/if-alternative/statement.ts::Statement::If`

The `if`'s member under if alternatives: an optional `alternative` list, the statements the `if` runs when its condition fails, as tsc's `elseStatement`, python's ast `orelse` and syn's `else_branch` hold them. An `else` block's statements sit in it directly, and an `else if` (python's `elif`) is the one `statement.if` it holds, so no clause kind stands between an `if` and its alternative.

### `packages/types/src/vocabulary/features/python-statements/index.ts::PythonStatements`

Python statements: an interface marked `'python-statements': true`. It covers Python's `elif` clause, its `del` statement, and `else` on loops.

### `packages/types/src/vocabulary/features/typescript-declarations/clause.ts::Clause::Implements`

The `clause.implements` node, claimed by the `t` claim tag. Its `types` slot lists the interfaces or types a class implements, each an identifier or a type.

### `packages/types/src/vocabulary/features/interface-conformance/declaration.ts::Declaration::Type::Class`

The `declaration.type.class` node with an `implements` slot listing the interfaces or types the class conforms to, each an identifier or a type. The `t` claim tag claims the node.

### `packages/types/src/vocabulary/features/interface-conformance/expression.ts::Expression::Class`

The `expression.class` node, a class written as an expression, with an `implements` slot listing the interfaces or types it conforms to, each an identifier or a type.

### `packages/types/src/vocabulary/features/interface-conformance/index.ts::InterfaceConformance`

Nominal interface conformance: an interface marked `'interface-conformance': true`. A class declares the interfaces it implements through the `implements` slot.

### `packages/types/src/vocabulary/features/annotated-lambdas/expression.ts::Expression`

The `Expression` namespace of annotated lambdas. It groups the `Lambda` arm. The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/annotated-lambdas/expression.ts::Expression::Lambda`

The `Lambda` arm of annotated lambdas, claimed by the `r` claim tag only. Its optional `returnType` slot holds the lambda's return type: a removed bounds clause, a macro call, an identifier, or a type.

### `packages/types/src/vocabulary/features/assertions/statement.ts::Statement`

The `Statement` namespace of assertions. It groups the `Assert` arm. The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/assertions/statement.ts::Statement::Assert`

The `statement.assert` node, claimed by the `p` claim tag. It holds the `condition` asserted and an optional `message`, as python's `assert x > 0, "m"` and its ast's `Assert(test, msg)` do; each is an expression, identifier, literal or pattern.

### `packages/types/src/vocabulary/features/async-await/async-blocks/statement.ts::Statement`

The async-blocks statement of the vocabulary.

### `packages/types/src/vocabulary/features/async-await/async-blocks/statement.ts::Statement::Block`

The block async-blocks adds beneath `statement.block`.

### `packages/types/src/vocabulary/features/rust-declarations/pattern.ts::Pattern`

The marks rust sets on a pattern: a binding taken by reference, exclusively or mutably, and the attributes it lets stand before a field of a struct pattern, as in `S { #[cfg(all())] x, .. }`.

### `packages/types/src/vocabulary/features/rust-declarations/statement.ts::Statement`

The statement aliases of rust's declarations.

### `packages/types/src/vocabulary/features/block-comments/comment.ts::Comment`

The `Comment` namespace of block comments. It groups the `Block` arm. The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/block-comments/comment.ts::Comment::Block`

The `comment.block` node, claimed by the `rt` claim tag. Its optional `content` slot is claimed by the `r` claim tag only.

### `packages/types/src/vocabulary/features/type-expressions/index.ts::TypeExpressions`

Type expressions: an interface marked `'type-expressions': true`. A type is read where an expression stands.

### `packages/types/src/vocabulary/features/type-expressions/type.ts::Type`

The `type` node read as an expression, claimed by the `prt` claim tag only. Its optional `content` slot holds the type.

### `packages/types/src/vocabulary/features/type-patterns/index.ts::TypePatterns`

The type-patterns feature: a pattern that a value of the type it names matches. C# composes it.

### `packages/types/src/vocabulary/features/type-patterns/pattern.ts::Pattern`

The type-patterns pattern of the vocabulary.

### `packages/types/src/vocabulary/features/type-patterns/pattern.ts::Pattern::Instanceof`

The `pattern.instanceof` kind under type patterns: `pattern.instanceof` is a kind of its own, with the slot `type`. It matches a value that is an instance of a type, and binds no name (C#'s `case int:`), the pattern's side of `expression.binary.membership.instanceof`.

### `packages/types/src/vocabulary/features/c-family-unary-operators/expression.ts::Expression`

The `Expression` namespace of C-family unary operators. It groups the `Unary` namespace. The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/c-family-unary-operators/expression.ts::Expression::Unary`

The `Unary` namespace of C-family unary operators. It groups the `BitwiseNot` and `Plus` arms, each a unary expression with no slots of its own.

### `packages/types/src/vocabulary/features/c-family-unary-operators/index.ts::CFamilyUnaryOperators`

C-family unary operators: an interface marked `'c-family-unary-operators': true`, covering bitwise not and unary plus.

### `packages/types/src/vocabulary/features/coercive-equality/expression.ts::Expression`

The `Expression` namespace of coercive equality. It groups the `Binary` namespace. The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/coercive-equality/expression.ts::Expression::Binary`

The `Binary` namespace of coercive equality. It groups the `Comparison` namespace, whose `LooseEqual` and `LooseNotEqual` arms are claimed by the `t` claim tag and set `operator` to never. The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/coercive-equality/expression.ts::Expression::Binary::Comparison`

The `Comparison` namespace of coercive equality. It groups the `LooseEqual` and `LooseNotEqual` arms. The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/coercive-equality/expression.ts::Expression::Binary::Comparison::LooseEqual`

The `==` arm of coercive equality: a binary expression whose `operator` slot is set to never. The arm is claimed by the `t` claim tag, and the `$path` is the `expression.binary.comparison.loose_equal` kind.

### `packages/types/src/vocabulary/features/coercive-equality/expression.ts::Expression::Binary::Comparison::LooseNotEqual`

The `!=` arm of coercive equality: a binary expression whose `operator` slot is set to never. The arm is claimed by the `t` claim tag, and the `$path` is the `expression.binary.comparison.loose_not_equal` kind.

### `packages/types/src/vocabulary/features/coercive-equality/index.ts::CoerciveEquality`

Coercive equality: an interface marked `'coercive-equality': true`. `==` and `!=` convert their operands' types before comparing.

### `packages/types/src/vocabulary/features/compile-time-evaluation/pattern.ts::Pattern`

The compile-time-evaluation pattern of the vocabulary.

### `packages/types/src/vocabulary/features/compile-time-evaluation/pattern.ts::Pattern::Statement::Block::Const`

The `pattern.statement.block.const` node: rust's const block in a pattern, `const { N } => …`, syn's `Pat::Const`. It holds the block's `statements` and `trailingExpression`, as the host's `statement.block.const` does.

### `packages/types/src/vocabulary/features/compile-time-evaluation/statement.ts::Statement`

The compile-time-evaluation statement of the vocabulary.

### `packages/types/src/vocabulary/features/compile-time-evaluation/statement.ts::Statement::Block`

The block compile-time-evaluation adds beneath `statement.block`.

### `packages/types/src/vocabulary/features/conditional-expressions/expression.ts::Expression`

The `Expression` namespace of conditional expressions. It groups the `Conditional` arm. The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/conditional-expressions/expression.ts::Expression::Conditional`

The `expression.conditional` node, claimed by the `pt` claim tag. Its `condition`, `consequence` and `alternative` slots each hold a module declaration, an expression, an identifier, a literal or a pattern.

### `packages/types/src/vocabulary/features/conditional-expressions/index.ts::ConditionalExpressions`

Conditional expressions: an interface marked `'conditional-expressions': true`. An expression that evaluates one of two operands by a condition.

### `packages/types/src/vocabulary/features/constants/declaration.ts::Declaration`

The `Declaration` namespace of constants. It groups the `Constant` arm. The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/constants/declaration.ts::Declaration::Constant`

The `declaration.constant` node, claimed by the `pr` claim tag. Its `name` slot holds an identifier, and its optional `value` slot holds an expression, an identifier, a literal or a statement. The `name` and `value` slots are claimed by the `r` claim tag only.

### `packages/types/src/vocabulary/features/constants/declaration.ts::Declaration::Member`

The alias constants adds beneath `declaration.member`: a constant declared in a type body.

### `packages/types/src/vocabulary/features/constants/index.ts::Constants`

Constants: an interface marked `constants: true`. A binding declared as constant.

### `packages/types/src/vocabulary/features/coroutines/generator-blocks/statement.ts::Statement`

The generator-blocks statement of the vocabulary.

### `packages/types/src/vocabulary/features/coroutines/generator-blocks/statement.ts::Statement::Block`

The block generator-blocks adds beneath `statement.block`.

### `packages/types/src/vocabulary/features/counted-loops/index.ts::CountedLoops`

Counted loops: an interface marked `'counted-loops': true`. A loop with an initializer, a condition and an update.

### `packages/types/src/vocabulary/features/counted-loops/statement.ts::Statement`

The `Statement` namespace of counted loops. It groups the `Loop` namespace. The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/counted-loops/statement.ts::Statement::Loop`

The `Loop` namespace of counted loops. It groups the `Counted` arm, a loop whose `initializer`, `condition`, `increment` and `statements` slots may each be left out, since `for (;;)` writes none of the first three. The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/csharp-declarations/declaration.ts::Declaration`

The csharp-declarations declaration of the vocabulary.

### `packages/types/src/vocabulary/features/csharp-declarations/declaration.ts::Declaration::Constant`

The `declaration.constant` members under csharp declarations: `declaration.constant` gains the modifier `hiding`. `hiding` is C#'s `new` on a member that hides one of its base type.

### `packages/types/src/vocabulary/features/csharp-declarations/declaration.ts::Declaration::Function`

The `declaration.function` members under csharp declarations: `declaration.function` gains the modifier `static`.

### `packages/types/src/vocabulary/features/csharp-declarations/declaration.ts::Declaration::Member`

The `Member` namespace of csharp declarations: `declaration.member.accessor.setter` gains the modifier `readonly`; `declaration.member.accessor.setter.init` is a kind of its own; `declaration.member.accessor.setter.init.signature` is a kind of its own; `declaration.member.accessor.getter` gains the modifier `readonly`; `declaration.member.constructor` gains the modifiers `static`, `unsafe` and `extern`; `declaration.member.destructor` gains the modifier `extern`; `declaration.member.operator` gains the modifiers `accessLevel`, `static`, `abstract`, `final`, `override`, `unsafe` and `virtual`; `declaration.member.event` gains the modifiers `final`, `hiding`, `override`, `partial`, `readonly`, `unsafe`, `virtual` and `extern`; `declaration.member.event.signature.abstract` is a kind of its own; `declaration.member.index` gains the modifiers `final`, `hiding`, `override`, `partial`, `readonly`, `unsafe`, `virtual` and `extern`; `declaration.member.index.signature.abstract` is a kind of its own; `declaration.member.field` gains the modifiers `fixed`, `hiding`, `required` and `unsafe`; `declaration.member.field.event` gains the modifiers `final`, `partial`, `virtual` and `extern`; `declaration.member.method` gains the modifiers `hiding` and `partial`; `declaration.member.property` gains the modifiers `final`, `hiding`, `partial`, `readonly`, `required`, `unsafe` and `extern`.

### `packages/types/src/vocabulary/features/csharp-declarations/declaration.ts::Declaration::Module`

The `Module` namespace of csharp declarations: `declaration.module.file_scoped` is a kind of its own. It is C#'s `namespace N;`, which holds the rest of its file.

### `packages/types/src/vocabulary/features/csharp-declarations/declaration.ts::Declaration::Parameter`

The `declaration.parameter` members under csharp declarations: `declaration.parameter` gains the modifiers `extension` and `scoped`.

### `packages/types/src/vocabulary/features/csharp-declarations/declaration.ts::Declaration::Type`

The `Type` namespace of csharp declarations: `declaration.type.delegate` is a kind of its own, with the slots `attributes`, `bounds`, `name`, `parameters`, `returnType` and `typeParameters` and the modifiers `hiding`, `unsafe` and `accessLevel`; `declaration.type.struct` gains the modifiers `byRefLike`, `hiding`, `partial`, `readonly` and `unsafe`; `declaration.type.struct.record` is a kind of its own; `declaration.type.class` gains the modifiers `hiding`, `partial` and `unsafe`; `declaration.type.enum` gains the modifier `hiding`; `declaration.type.interface` gains the modifiers `hiding` and `partial`.

### `packages/types/src/vocabulary/features/csharp-declarations/declaration.ts::Declaration::Variable`

The `declaration.variable` members under csharp declarations: `declaration.variable` gains the slot `length`. The slot is the length of a fixed-size buffer (C#'s `fixed int a[8]`).

### `packages/types/src/vocabulary/features/csharp-declarations/index.ts::CsharpDeclarations`

The csharp-declarations feature: delegates, record structs, file-scoped modules, init-only setters, and the modifiers no other language states on them. C# composes it.

### `packages/types/src/vocabulary/features/csharp-expressions/argument.ts::Argument`

The csharp-expressions argument of the vocabulary.

### `packages/types/src/vocabulary/features/csharp-expressions/argument.ts::Argument::Positional`

The `argument.positional` kind under csharp expressions: `argument.positional` is a kind of its own, with the slots `parameter` and `value`. It is an attribute's argument given by its parameter's name (C#'s `[A(count: 1)]`), where `argument.named` sets a property (`[A(Count = 1)]`).

### `packages/types/src/vocabulary/features/csharp-expressions/expression.ts::Expression`

The csharp-expressions expression of the vocabulary.

### `packages/types/src/vocabulary/features/csharp-expressions/expression.ts::Expression::Collection`

The `Collection` namespace of csharp expressions: `expression.collection.list.bare` is a kind of its own; `expression.collection.list.inferred` is a kind of its own; `expression.collection.list.stack_allocated` is a kind of its own. `bare` is an initializer without a type (C#'s `int[] a = { 1 }`), `inferred` takes its element type from its items (`new[] { 1 }`), and `stack_allocated` is `stackalloc int[3]`.

### `packages/types/src/vocabulary/features/csharp-expressions/expression.ts::Expression::Declaration`

The `expression.declaration` kind under csharp expressions: `expression.declaration` is a kind of its own, with the slots `name` and `type`. It declares a variable where an operand stands (C#'s `out int x`).

### `packages/types/src/vocabulary/features/csharp-expressions/expression.ts::Expression::Function`

The `expression.function` members under csharp expressions: `expression.function` gains the modifier `static`.

### `packages/types/src/vocabulary/features/csharp-expressions/expression.ts::Expression::Interpolation`

The `expression.interpolation` members under csharp expressions: `expression.interpolation` gains the slot `alignment`. The slot is the width the text is padded to (C#'s `$"{x,10}"`).

### `packages/types/src/vocabulary/features/csharp-expressions/expression.ts::Expression::Lambda`

The `expression.lambda` members under csharp expressions: `expression.lambda` gains the slot `attributes`.

### `packages/types/src/vocabulary/features/csharp-expressions/expression.ts::Expression::Makeref`

The `expression.makeref` kind under csharp expressions: `expression.makeref` is a kind of its own, with the slot `expression`. It is C#'s `__makeref(x)`.

### `packages/types/src/vocabulary/features/csharp-expressions/expression.ts::Expression::Reftype`

The `expression.reftype` kind under csharp expressions: `expression.reftype` is a kind of its own, with the slot `expression`. It is C#'s `__reftype(r)`.

### `packages/types/src/vocabulary/features/csharp-expressions/expression.ts::Expression::Refvalue`

The `expression.refvalue` kind under csharp expressions: `expression.refvalue` is a kind of its own, with the slots `type` and `value`. It is C#'s `__refvalue(r, T)`.

### `packages/types/src/vocabulary/features/csharp-expressions/expression.ts::Expression::Subscript`

The `Subscript` namespace of csharp expressions: `expression.subscript.implicit` is a kind of its own, with no `object`. It is the index after `?` in C#'s `a?[0]`, which has no object of its own.

### `packages/types/src/vocabulary/features/csharp-expressions/expression.ts::Expression::Unary`

The `Unary` namespace of csharp expressions: `expression.unary.from_end` is a kind of its own. It is an index counted from the end (C#'s `^1`).

### `packages/types/src/vocabulary/features/csharp-expressions/expression.ts::Expression::With`

The `expression.with` kind under csharp expressions: `expression.with` is a kind of its own, with the slots `fields` and `object`. It is a copy with changed members (C#'s `p with { X = 1 }`).

### `packages/types/src/vocabulary/features/csharp-expressions/identifier.ts::Identifier`

The csharp-expressions identifier of the vocabulary.

### `packages/types/src/vocabulary/features/csharp-expressions/identifier.ts::Identifier::Instantiation`

The `identifier.instantiation` name under csharp expressions: it stands for `V.Type.Expression.Instantiation.Any`, so every place that takes an identifier takes it. A generic name is a name in C#, as Roslyn's `GenericNameSyntax` is a `SimpleNameSyntax`, so it stands where a name or an expression does (`List<int>.Empty`).

### `packages/types/src/vocabulary/features/csharp-expressions/identifier.ts::Identifier::Qualified`

The `Qualified` namespace of csharp expressions: `identifier.qualified.alias` is a kind of its own. It is a name looked up in an alias (C#'s `global::System`).

### `packages/types/src/vocabulary/features/csharp-expressions/index.ts::CsharpExpressions`

The csharp-expressions feature: declarations and typed references as operands, copies with changed members, bare, inferred and stack-allocated lists, positions from the end, default values, and the alignment of an interpolation. C# composes it.

### `packages/types/src/vocabulary/features/csharp-expressions/literal.ts::Literal`

The csharp-expressions literal of the vocabulary.

### `packages/types/src/vocabulary/features/csharp-expressions/literal.ts::Literal::Default`

The `literal.default` kind under csharp expressions: `literal.default` is a kind of its own, with the slot `type`. It is a type's default value (C#'s `default(int)` and `default`).

### `packages/types/src/vocabulary/features/csharp-patterns/index.ts::CsharpPatterns`

The csharp-patterns feature: the comparisons, the conjunction and the negation of patterns, and the name a structured pattern binds. C# composes it.

### `packages/types/src/vocabulary/features/csharp-patterns/pattern.ts::Pattern`

The csharp-patterns pattern of the vocabulary.

### `packages/types/src/vocabulary/features/csharp-patterns/pattern.ts::Pattern::Constant`

The `pattern.constant` name under csharp patterns: it stands for `V.Expression.Any`, so every place that takes a pattern takes it. A constant pattern is its expression, so no node stands around it (C#'s `case 1:`).

### `packages/types/src/vocabulary/features/csharp-patterns/pattern.ts::Pattern::Expression`

The `Expression` namespace of csharp patterns: `pattern.expression.call.construct` gains the slot `name`; `pattern.expression.collection.list` gains the slot `name`; `pattern.expression.binary.comparison.less` is a kind of its own, with the slot `right`; `pattern.expression.binary.comparison.less_equal` is a kind of its own, with the slot `right`; `pattern.expression.binary.comparison.greater` is a kind of its own, with the slot `right`; `pattern.expression.binary.comparison.greater_equal` is a kind of its own, with the slot `right`; `pattern.expression.binary.logical.and` is a kind of its own, with the slot `patterns`; `pattern.expression.unary.not` is a kind of its own, with the slot `argument`.

### `packages/types/src/vocabulary/features/csharp-statements/clause.ts::Clause`

The csharp-statements clause of the vocabulary.

### `packages/types/src/vocabulary/features/csharp-statements/clause.ts::Clause::Case`

The `Case` namespace of csharp statements: `clause.case.match` gains the slot `value`. The slot is what an arm of a switch expression gives (C#'s `1 => "one"`).

### `packages/types/src/vocabulary/features/csharp-statements/index.ts::CsharpStatements`

The csharp-statements feature: pinned variables, jumps between the cases of a switch, the end of a generator, and imports for a whole program. C# composes it.

### `packages/types/src/vocabulary/features/csharp-statements/statement.ts::Statement`

The csharp-statements statement of the vocabulary.

### `packages/types/src/vocabulary/features/csharp-statements/statement.ts::Statement::Fixed`

The `statement.fixed` kind under csharp statements: `statement.fixed` is a kind of its own, with the slots `declaration` and `statements`. It pins a variable while its statements run (C#'s `fixed (int* p = a) { … }`).

### `packages/types/src/vocabulary/features/csharp-statements/statement.ts::Statement::Goto`

The `Goto` namespace of csharp statements: `statement.goto.case` is a kind of its own, with the slot `expression`, and no `label`; `statement.goto.default` is read as its text. They jump to a case of the switch around them (C#'s `goto case 1;` and `goto default;`).

### `packages/types/src/vocabulary/features/csharp-statements/statement.ts::Statement::Import`

The `statement.import` members under csharp statements: `statement.import` gains the modifiers `global` and `unsafe`. `global` is C#'s `global using`, an import for every file of the program.

### `packages/types/src/vocabulary/features/csharp-statements/statement.ts::Statement::Return`

The `Return` namespace of csharp statements: `statement.return.generator` is read as its text. It ends a generator (C#'s `yield break;`).

### `packages/types/src/vocabulary/features/csharp-types/clause.ts::Clause`

The csharp-types clause of the vocabulary.

### `packages/types/src/vocabulary/features/csharp-types/clause.ts::Clause::Bounds`

The `Bounds` namespace of csharp types: `clause.bounds.constructor` is read as its text; `clause.bounds.non_null` is read as its text; `clause.bounds.reference_type` is a kind of its own, with the modifier `nullable`; `clause.bounds.unmanaged` is read as its text; `clause.bounds.value_type` is read as its text. They are the bounds that name no type (C#'s `where T : class?`, `struct`, `notnull`, `unmanaged` and `new()`).

### `packages/types/src/vocabulary/features/csharp-types/index.ts::CsharpTypes`

The csharp-types feature: the bounds that name no type, decimals, scoped references and arrays with a list of lengths for each pair of brackets. C# composes it.

### `packages/types/src/vocabulary/features/csharp-types/type.ts::Type`

The csharp-types type of the vocabulary.

### `packages/types/src/vocabulary/features/csharp-types/type.ts::Type::Element`

The `Element` namespace of csharp types: `type.element.dimension` gains `lengths`, one item for each dimension its pair of brackets has, a hole where it states no length (`[,]` holds two).

### `packages/types/src/vocabulary/features/csharp-types/type.ts::Type::Expression`

The `Expression` namespace of csharp types: `type.expression.collection.list` gains the slots `lengths` and `dimensions`; `type.expression.function.pointer` gains the slot `callingConvention`; `type.expression.reference` gains the modifier `readonly`. `lengths` are those of the first pair of brackets, the outermost array, and `dimensions` the pairs after it, from the outside in: `int[][,]` is an array whose elements are arrays of two dimensions. `callingConvention` is a function pointer's (`delegate* unmanaged[Cdecl]<int, void>`).

### `packages/types/src/vocabulary/features/csharp-types/type.ts::Type::Primitive`

The `Primitive` namespace of csharp types: `type.primitive.decimal` is read as its text.

### `packages/types/src/vocabulary/features/csharp-types/type.ts::Type::Scoped`

The `type.scoped` kind under csharp types: `type.scoped` is a kind of its own, with the slot `type`. It is a reference that may not leave its method (C#'s `scoped Span<int>`).

### `packages/types/src/vocabulary/features/error-propagation/statement.ts::Statement`

The error-propagation statement of the vocabulary.

### `packages/types/src/vocabulary/features/error-propagation/statement.ts::Statement::Block`

The block error-propagation adds beneath `statement.block`.

### `packages/types/src/vocabulary/features/executable-class-bodies/declaration.ts::Declaration`

The executable-class-bodies declaration of the vocabulary.

### `packages/types/src/vocabulary/features/executable-class-bodies/declaration.ts::Declaration::Member`

The shared union executable-class-bodies adds beneath `declaration.member`: a member or a statement, what python's class body holds.

### `packages/types/src/vocabulary/features/executable-class-bodies/index.ts::ExecutableClassBodies`

The marker of class bodies that run statements among their members, as python's does.

### `packages/types/src/vocabulary/features/match-expressions/let-patterns/expression.ts::Expression`

The let-patterns expression of the vocabulary.

### `packages/types/src/vocabulary/features/match-expressions/let-patterns/expression.ts::Expression::AnyWithLet`

A union slots share: `Expression.Any` and `Clause.Let.Any`. It is ungated, as a level is, and rust's conditions and guards name it.

### `packages/types/src/vocabulary/features/nested-types/declaration.ts::Declaration`

The nested-types declaration of the vocabulary.

### `packages/types/src/vocabulary/features/nested-types/declaration.ts::Declaration::Member`

The alias nested-types adds beneath `declaration.member`: a type declared in a type body.

### `packages/types/src/vocabulary/features/nested-types/index.ts::NestedTypes`

The marker of nested types: a type declared in a type body, which `declaration.member.type` places beneath the member kind-set.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/bound-clauses/type.ts::Type`

The bound-clauses type of the vocabulary.

### `packages/types/src/vocabulary/features/parametric-polymorphism/bounded-quantification/bound-clauses/type.ts::Type::AnyWithBounds`

A union slots share: `Type.Any` and `Clause.Bounds.Any`. It is ungated, as a level is, and rust's bound positions name it.

### `packages/types/src/vocabulary/features/parametric-polymorphism/generic-items/type.ts::Type::AnyWithTypeArgument`

A union slots share: `Type.Any`, a type argument, a type binding, and rust's const arguments, a literal or a block. It is ungated, as a level is, and the type argument lists name it.

### `packages/types/src/vocabulary/features/rust-expressions/expression.ts::Expression::Block`

The alias `expression.block`, of `statement.block`: rust's blocks, its modifier blocks included, are expressions.

### `packages/types/src/vocabulary/features/rust-expressions/expression.ts::Expression::Break`

The alias `expression.break`, of `statement.break`: rust's `break` is an expression.

### `packages/types/src/vocabulary/features/rust-expressions/expression.ts::Expression::Continue`

The alias `expression.continue`, of `statement.continue`: rust's `continue` is an expression.

### `packages/types/src/vocabulary/features/rust-expressions/expression.ts::Expression::If`

The alias `expression.if`, of `statement.if`: rust's `if` is an expression.

### `packages/types/src/vocabulary/features/rust-expressions/expression.ts::Expression::Loop`

The alias `expression.loop`, of `statement.loop`: rust's loops are expressions.

### `packages/types/src/vocabulary/features/rust-expressions/expression.ts::Expression::Match`

The alias `expression.match`, of `statement.match`: rust's `match` is an expression.

### `packages/types/src/vocabulary/features/rust-expressions/expression.ts::Expression::Return`

The alias `expression.return`, of `statement.return`: rust's `return` is an expression.

### `packages/types/src/vocabulary/features/spreads/expression.ts::Expression`

The spreads expression of the vocabulary.

### `packages/types/src/vocabulary/features/spreads/expression.ts::Expression::AnyWithArgument`

A union slots share: `Expression.Any`, `Argument.Any` and `Element.Spread.Any`. It is ungated, as a level is, and the argument lists of calls, constructions and attribute calls, and a class's bases, name it.

### `packages/types/src/vocabulary/features/spreads/expression.ts::Expression::AnyWithSpread`

A union slots share: `Expression.Any`, `Element.Spread.Any` and `Element.Attributed`. It is ungated, as a level is, and the elements of a list, a set and a tuple name it.

### `packages/types/src/vocabulary/features/static-lambdas/expression.ts::Expression`

The static-lambdas expression of the vocabulary.

### `packages/types/src/vocabulary/features/static-lambdas/expression.ts::Expression::Lambda`

The `expression.lambda` members under static lambdas: `expression.lambda` gains the modifier `static`.

### `packages/types/src/vocabulary/features/static-lambdas/index.ts::StaticLambdas`

The static-lambdas feature: a lambda that takes nothing from the code around it, or outlives it. C# and Rust compose it.

### `packages/types/src/vocabulary/features/syntactic-metaprogramming/declaration.ts::Declaration::Member`

The alias syntactic-metaprogramming adds beneath `declaration.member`: a macro call in a type body.

### `packages/types/src/vocabulary/features/syntactic-metaprogramming/macro.ts::Macro`

The syntactic-metaprogramming macro of the vocabulary.

### `packages/types/src/vocabulary/features/syntactic-metaprogramming/macro.ts::Macro::Clause`

The `Clause` namespace of the macro namespace. It declares no kind of its own: `macro.clause.case.match`, a `macro_rules!` rule, sits beneath it, its `matcher` and its `transcriber` each a token tree (rustc's `MacroMatcher => MacroTranscriber`).

### `packages/types/src/vocabulary/features/syntactic-metaprogramming/macro.ts::Macro::Group`

The `macro.group` node: the delimited tokens a macro call's arguments and an attribute's input hold, rustc's `DelimArgs`. Its `tokens` take literals, identifiers and nested groups, never a metavariable or a repetition, so `m!(a, b)` reads `macro.group.paren{tokens: [a, ",", b]}`. The delimiter is the refinement: `.paren`, `.bracket` or `.brace`.

### `packages/types/src/vocabulary/features/syntactic-metaprogramming/macro.ts::Macro::Identifier`

The `Identifier` namespace of the macro namespace. It declares no kind of its own; it holds `macro.identifier.metavariable` and its refinements.

### `packages/types/src/vocabulary/features/syntactic-metaprogramming/macro.ts::Macro::Identifier::Metavariable`

The `macro.identifier.metavariable` node: a `$x` in a macro rule's transcriber, rustc's `MetaVar`. It is one name, so it reads and builds as that name's text, `{ $value: 'x' }`. Its refinements are a matcher's `$x:expr` declarations, rustc's `MetaVarDecl`, one path per fragment. Each holds the `$x` it declares in `name`, so it has no `$value`.

### `packages/types/src/vocabulary/features/syntactic-metaprogramming/macro.ts::Macro::Repetition`

The `macro.repetition` node: a macro rule's `$( … )` with its `separator` and `tokens`, rustc's `SequenceRepetition`. The kleene operator is the refinement: `.zero_or_more` (`*`), `.one_or_more` (`+`) or `.zero_or_one` (`?`). A matcher's repetition and a transcriber's sit on each path as two kinds, so a `tokens` slot takes either, and the build refuses the one its holder doesn't nest.

### `packages/types/src/vocabulary/features/syntactic-metaprogramming/macro.ts::Macro::TokenTree`

The `macro.token_tree` node: a macro rule's delimited tree, rustc's `Delimited`, the matcher's and the transcriber's alike. The delimiter is the refinement: `.paren`, `.bracket` or `.brace`. Each family nests only its own trees, so a nested tree goes into `tokens` as a structure only, and a built tree there is a type error.

### `packages/types/src/vocabulary/features/syntactic-metaprogramming/pattern.ts::Pattern`

The syntactic-metaprogramming pattern of the vocabulary.

### `packages/types/src/vocabulary/features/syntactic-metaprogramming/pattern.ts::Pattern::Expression::Call::Macro`

The `pattern.expression.call.macro` node: a macro call in a pattern position, rustc's `PatKind::MacCall` and syn's `Pat::Macro`. It is the pattern sub-grammar's own kind, not an alias of the host's `expression.call.macro`.

### `packages/types/src/vocabulary/features/syntactic-metaprogramming/type.ts::Type`

The syntactic-metaprogramming type of the vocabulary.

### `packages/types/src/vocabulary/features/syntactic-metaprogramming/type.ts::Type::Expression::Call::Macro`

The `type.expression.call.macro` node: a macro call in a type position, rustc's `TyKind::MacCall` and syn's `Type::Macro`. It is the type sub-grammar's own kind, not an alias of the host's `expression.call.macro`.

### `packages/types/src/vocabulary/features/type-aliases/associated-types/declaration.ts::Declaration::Member`

The alias associated-types adds beneath `declaration.member`: an associated type in a trait or impl body.

### `packages/types/src/vocabulary/features/type-annotations/python-type-forms/type.ts::Type::AnyWithExpression`

The union a python annotation takes: a type, or, where the map composes python type forms, an expression, since a python annotation is an expression. Elsewhere the expression arm is `Missing`, so the other languages' annotations stay types. A type parameter's bounds and a generic's type arguments take it too.

### `packages/types/src/vocabulary/features/type-annotations/raw-pointer-types/index.ts::RawPointerTypes`

The raw-pointer-types feature: a pointer the language neither checks nor frees. C# and Rust compose it.

### `packages/types/src/vocabulary/features/type-annotations/raw-pointer-types/type.ts::Type`

The raw-pointer-types type of the vocabulary.

### `packages/types/src/vocabulary/features/type-annotations/raw-pointer-types/type.ts::Type::Expression`

The `Expression` namespace of raw pointer types: `type.expression.reference.raw` is a kind of its own, with the modifier `writable`. It is C#'s `int*`.

### `packages/types/src/vocabulary/features/unsafe-code/declaration.ts::Declaration`

The marks unsafe-code sets on declarations. `unsafe`: its use, or for a trait or an `extern` block its implementation or its items, needs an unsafe block. `safe`: an item of an `unsafe extern` block that code may use without one. Only a function or method without a body and a variable take `safe`, since only those stand in such a block.

### `packages/types/src/vocabulary/features/unsafe-code/statement.ts::Statement`

The unsafe-code statement of the vocabulary.

### `packages/types/src/vocabulary/features/unsafe-code/statement.ts::Statement::Block`

The block unsafe-code adds beneath `statement.block`.

### `packages/types/src/vocabulary/input.ts::BuildInput`

The input type of the build for path `P` in grammar `G`: its structure (`StructureInput`), or its text where it takes one. `A` names the arms of the path a place holds, as `Read`'s third argument does; without it the input is the whole path's. Each member's input adds to the member's read what a build also takes, so a read fits the input of its own path and arms. A family's path has the input of its default form, spelled with the family's path: `BuildInput<G, 'identifier'>` takes `'x'` and `{ $path: 'identifier', $value: 'x' }`, and refuses `identifier.simple`, as a path's build refuses every path but its own.

### `packages/types/src/vocabulary/input.ts::StructureInput`

A path's input as a structure: the input of what reads as that path (`FormsRead`), without the bare text a path made of text also takes. A build's item types name it where the slot takes no bare text (`ExactSet::structured`): the pieces of a python f-string, where `'a'` could be the string's text or an expression.

### `packages/types/src/vocabulary/input.ts::MemberInput`

What a place takes, from what it reads as: for a structure the read itself, its input (`_Inputs`), and the shorter forms the place allows, down to its bare text and its nodes. A list becomes the list of its items' inputs.

The read adds no value, since every read fits its own input, and leaving it out changes no answer in principle. It is named so that a read given back to its place is found in the union as the same type. Otherwise the compiler compares the two structures, level by level. In a program that has compared nothing yet, that can take more type instantiations than one statement may use. And three levels down it stops comparing, answers that the two fit, and keeps that answer for the rest of the program, also where they don't.

### `packages/types/src/vocabulary/input.ts::_Inputs`

A read type's members, each as its input (`Member`).

The underscore is part of how it works. TypeScript 7 keeps the members of a union in the order of their names and gives a value to them in that order, and `_` sorts after every capital letter. In `MemberInput`'s union the read therefore stands ahead of its input, and a read given back is taken as the same type. Under a name such as `Inputs`, which sorts ahead of `Sequence` or `Throw`, the compiler compares the structures first, and the first line of a program can exceed the limit of type instantiations.

### `packages/types/src/vocabulary/input.ts::AtSlot`

What a map member `F` that is keyed by path and then by slot states for member `M` of the read `R`, or `None` where it states nothing. `Decided`, `Tails`, `Narrowings` and `BareText` are this over their own map members.

### `packages/types/src/vocabulary/input.ts::BareText`

The path a bare text stands for at member `M` of the read `R`, from the map's `bareTexts`, or `never` where the member takes none.

### `packages/types/src/vocabulary/input.ts::HoldsOneAtMost`

Whether a list type is an `AtMostOneArray` and no tuple of a known length. `MemberInput` makes the input of such a list by name (`AtMostOneInput`): mapped over its keys, its `length` would become a member like any other, and the list a plain one.

### `packages/types/src/vocabulary/input.ts::AtMostOneInput`

What a build takes for a list a read gives as `AtMostOneArray`: any array whose length the compiler doesn't know, and one known to hold no more than one item. `'1'?: never` refuses a written-out second item, and `'0'` makes the compiler read a literal as a tuple, so that it sees one. A second item in an array of unknown length is refused by the build, by name.

### `packages/types/src/vocabulary/input.ts::TakesOneAtMost`

Whether a list of an input type is an `AtMostOneInput`: it declares the member `'1'` as a tuple of two does, but no item there.

### `packages/types/src/vocabulary/input.ts::PathInput`

A path function's input: the path's build input, or its form without `$path`, with its named flags. A path's own `$path` is optional because the function already names the path. A path whose structure has no members other than `$path` takes the weak type `{ readonly $path?: P }` alone, so a number or a text is refused: an intersection with the empty member set would not be weak, and TypeScript would admit every non-nullish value. A path its override reads as text also takes that text, and no other (`TextRead`), so its root function builds from what the read gives: typescript's `expression.meta` takes `'import.meta'` or `'new.target'`. `S` adds the tails the input may spell `$path` with (`TailInput`): an arm function takes the tails every slot that seats it admits, and a root function takes none. `A` names the arms of the path a place holds, as in `BuildInput`. A family's path takes its default form's members with `$path` left out or set to the family's (`Headed`).

### `packages/types/src/vocabulary/input.ts::TailInput`

Path `P`'s input spelled with `$path` set to one of its tails `S` instead of its full name: what a slot that admits `P` under the tail `S` takes. A root build takes no tail, so `BuildInput` and `PathInput` without `S` never admit one.

### `packages/types/src/vocabulary/input.ts::Headed`

A read type's members as inputs with `$path` left out or set to `H`, the path above it whose function builds it.

### `packages/types/src/vocabulary/input.ts::DefaultFormOf`

The path of the form the family's path `P` builds (`DefaultForms`), as a path of `G`'s map. The family is looked up in the vocabulary and not in `G`, so TypeScript settles it for a path it knows while the grammar is still open.

### `packages/types/src/vocabulary/input.ts::Tails`

The tails member `M` of read type `R` admits, from the grammar map's `tails`: each admitted path keyed to its tail, or `{}` when the slot has none.

### `packages/types/src/vocabulary/input.ts::Tailed`

A read type's members as inputs with `$path` set to the spelling `S`; nothing when `S` is `never`.

### `packages/types/src/vocabulary/input.ts::Members`

A read type's members other than `$path`, each as its input; `Pathless` and `Tailed` add their own `$path` to it.

### `packages/types/src/vocabulary/input.ts::TextRead`

The text path `P`'s override reads it as (its `$text`), or `never` for a path with none. `PathInput` takes it at the root and `ReadOf` collects it over every path (`TextReads`), so the text a read gives and the text a build takes have one derivation.

### `packages/types/src/vocabulary/input.ts::ArmInput`

A path's input narrowed slot by slot: each slot `K` that `S` names takes `S[K]`'s items in place of what the vocabulary admits there (`ArmSlot`), and every other slot keeps its type. A built node passes through unchanged. The generated portable build module writes `S` as a `<key>$Slots` alias that holds, for each slot it narrows, the union of the item types of the slot functions reading that slot, so the narrowed input admits what those functions take and nothing a holder arm's seats don't place. A path function's parameter and a seat's item type narrow by the arms that place the path there; only the module's internal arm and slot functions take the union over every arm one value can reach.

### `packages/types/src/vocabulary/input.ts::ArmSlot`

One slot of `ArmInput`: the vocabulary's slot type `V` with its values replaced by the items `E`. A slot that is only a list keeps the list's shape with each item `E` (`ArmItems`), so a list the vocabulary takes non-empty, or two or more long, stays so: python's `expression.collection.set` refuses `elements: []` in a narrowed input as it does in the vocabulary's. Any other slot takes `E`, and its lists of inputs too (`InputLists`), each item `E`, when `V` also holds them (a slot of one value or a list). A list in `V` that holds only built nodes or kind ids, the node of a list-shaped path, is kept only as far as `E` holds it, so a path the arm drops takes its nodes with it. `undefined` stays wherever `V` has it, and a slot that admits only the empty list keeps `V`.

### `packages/types/src/vocabulary/input.ts::ArmItems`

A list type `A` with each item replaced by `E`, its shape kept: a mapped type over the list's own keys, so `readonly [X, ...X[]]` becomes `readonly [E, ...E[]]` and `readonly X[]` becomes `readonly E[]`, distributing over a union of lists. `ArmSlot` narrows a list slot through it, which keeps the length a vocabulary list requires (`NonEmptyArray`, `TwoOrMoreArray`). A list of one item at most is rebuilt as `AtMostOneInput` (`TakesOneAtMost`). The vocabulary's lists hold one item type throughout, so replacing every position with `E` loses no positional distinction.

### `packages/types/src/vocabulary/input.ts::InputLists`

The lists of inputs in a slot type `V`: its list members, less those that hold only built nodes or kind ids (a list whose items are all `{ $type }` or numbers). `ArmSlot` reads it to tell a slot of one value or a list, whose list it narrows item by item, from a slot whose only list is the node of a list-shaped path, which it keeps only as far as the narrowed items hold it.

### `packages/types/src/vocabulary/input.ts::StatedInput`

The parameter type of a portable build function: `T`, with the argument's own type inferred as `I`. TypeScript infers into both branches of a conditional type before it evaluates it, so `I` takes the argument's type and the parameter then is `T` itself. An argument is therefore checked against `T` alone, and its errors read as those of a builder that takes `T`. An intersection with `I` would let an unknown member through, and a type parameter that extends `T` would too.

A reserved word is found by comparing `I` with a mirror of it (`Refusing`) that has the refusal in the word's place and the input's own type in every other. Only when they differ is the mirror the parameter, so the error stands at the word, and an input without one pays for the comparison alone. The comparison goes property by property, so it has no depth limit. A type that collected the refusals would count every level towards the compiler's limit on nested types, and refused a valid structure ten calls deep.

`NoInfer` keeps the compiler from inferring `I` from `T` as well, where nothing is to be inferred. It walked all of `T` for that, and `Parameters<typeof build.file>` went over its limit.

### `packages/types/src/vocabulary/input.ts::StatedLeaf`

What the portable builder of a plain name returns: its leaf, with the text the caller wrote as its type. A slot that takes the leaf can then refuse it where its text is a reserved word. The builders don't check a leaf's text again when it is placed, so `callee: build.identifier('class')` would write `class()` in typescript, where `class` is a name after a dot.

### `packages/types/src/vocabulary/input.ts::StatedBuild`

A portable build function as its callers see it. The generated module keeps its functions plain and puts this type on them where it exports them, for every path that takes a name somewhere. Nothing changes at run time. A function that is generic already, because its return type depends on the input, writes `StatedInput` itself.

### `packages/types/src/vocabulary/input.ts::PathWords`

The words a slot of a path refuses, in the form `RefuseNames` reads, for `build.identifier` with several names. They are those of the path built on its own (`rootRefusedWords`).

### `packages/types/src/vocabulary/input.ts::Refusing`

The mirror of an input that `StatedInput` compares it with: the refusal where a text is one of `Words`, a list or a structure mirrored item by item, and the value's own type for everything else. Each member of a union is mirrored on its own, so `'ok' | ['class']` is refused for its list. The words come from the map by path and slot. A structure's path is its own `$path`, a short form of one, or what the slot decides for a structure without one. Structures of several paths in one union aren't read: each path brings its own slots and words, which costs the compiler far more than one path does, and the builder still refuses the word when it is called. A built node isn't read either, since its builder has checked its words, except a plain name's leaf: its text is read (`RefusingText`), since another place may refuse what its builder took. A plain name given as a structure refuses the words of its own text as well as those of its slot: java's `return` takes `'this'`, and `{ $path: 'identifier.simple', $value: 'this' }` says it is a name.

### `packages/types/src/vocabulary/input.ts::WordsUnless`

A slot's words without those a modifier of the structure lifts: python's `property: 'class'` is a word, and with `privateName` it is `__class`. The modifier lifts them only where the structure's type says that it is given, in every member of a union (`SurelyGives`). A list that may leave it out lifts nothing.

### `packages/types/src/vocabulary/input.ts::WrappedBuild`

What a builder returns that puts its node in a wrapper where the caller states one of the wrapper's slots (`S`) or modifiers (`F`): `Wrapper` where the argument's type `I` surely states one, `Inner` where it surely states none, and both where its type leaves it open (an optional member, a list of unknown length, `any`, `never`). An empty list and `undefined` state nothing, as at run time. A member the type of `I` doesn't have counts as not stated. TypeScript can't tell a literal without `decorators` from a variable whose declared type leaves them out, so a value that holds more than its type says gets `Inner`'s type. Several wrappers nest, the first the build tries outermost: `Inner` is then another `WrappedBuild`.

### `packages/types/src/vocabulary/map.ts::NodesAt`

The node type the grammar map records for path `P`, or `never` when the grammar has no `nodes` entry for it.

### `packages/types/src/vocabulary/map.ts::NodeInput`

The nodes a slot takes for a path: those the map records for it, and the leaf a builder returns. A leaf's builder gives a value of its own (`LeafLiteral`) and no node of the tree, so the two types don't fit each other. Only inputs have it. What a read returns is a node of the tree, and keeps the narrower type.

### `packages/types/src/vocabulary/map.ts::LeafOf`

The value a leaf's builder returns, for each leaf among the nodes `N`. A leaf is told by its `$text(): string`, which the node of a kind with slots doesn't have.

### `packages/types/src/vocabulary/map.ts::NodesOf`

Maps each key of `Ids` to its node type, bound by `Bound` and parsed as `Parsed`. A kind with no bound node type, a fixed word, maps to `never`: no slot holds a bare kind id, so a fixed word reads and builds as its structure or its text.

### `packages/types/src/vocabulary/map.ts::TextInput`

The string input accepted for path `P`: the string members of its input type, or `never` when the grammar has no input entry for `P`.

### `packages/types/src/vocabulary/map.ts::OverrideAt`

What a grammar's map states for a member of a path, in a one-element tuple, or the empty tuple where it states nothing. The tuple keeps a stated `never` apart from nothing stated.

### `packages/types/src/portable.ts::ReadsAs`

The mark a guard leaves on what it had to look into, in a property no value has. TypeScript drops a type from the branch of a failed guard where that type fits what the guard narrows to. A kind id fits a union of kind ids, so a guard for `declaration.member.method.private` that narrows a node to "a method" would drop every method when it fails, and not only the private ones. No type fits the marked one until a guard gave it the mark, so the node stays. The names are the keys of an object type, since two guards that both pass leave two marks, and two different texts would meet in `never`.

### `packages/types/src/portable.ts::PortableGuardTypes`

What the generator states about a language's guards, in one place for both of its guard trees (`emitPortableSurface`): the language's own, which take no structures, and those of a portable surface.

### `packages/types/src/portable.ts::PortableGuardAt`

A path's guard from what the language states at it. The kinds the path's test has to look into (`tested`) get the path's mark (`ReadsAs`), and the others stay as they are, so a guard that the kind alone decides still rules its kinds out. The marks are made here and not in the ids, because a query reads the ids too, as the kinds to look for.

### `packages/types/src/portable.ts::PortableGuardSteps`

The type of a kind's guard with its modifiers as steps, one type for every state of a chain as `ModifierSteps` is for the builders. A value the path keeps leads to the guard of the path that holds it too, so both orders have the same type. A listed name adds its mark: to a node's kind id, to a text, and to a structure's `$modifiers`. The mark keeps two things right that a list with at least one item would not. A structure that failed `async` may still be asked for `override`, and one that passed `async` may still fail `override`.

### `packages/types/src/portable.ts::PortableSurfaceGuards`

The type of a portable surface's `is`: the language's guard tree with each guard also taking structures. A kind with modifier steps gets them from `PortableGuardSteps`, and only the kinds beneath it are walked further (`StepsAt` names its steps). It is a mapped type over the interfaces the language's own guards already have, so it is instantiated only where a surface's `is` is read.

### `packages/types/src/vocabulary/contract.ts::FeatureOf`

Each feature flag's marker interface, augmented by the generated `augment.ts`.

### `packages/types/src/vocabulary/contract.ts::Closed`

The features a set of flags stands for: the intersection of each flag's marker, which extends the features it builds on, so `{ classes: true }` includes `methods`.

### `packages/types/src/vocabulary/contract.ts::Lacks`

What a flag's type is asked to be when the language has no such feature, so that the refusal names the feature.

### `packages/types/src/vocabulary/contract.ts::Offered`

The constraint on the flags a surface may become: each flag the language holds stays as written, and each other one must be `Lacks`, which `true` is not.

### `packages/types/src/vocabulary/contract.ts::LanguageFeatures`

Per language with a portable surface, the feature flags it composes; augmented by the generated `augment.ts`.

### `packages/types/src/vocabulary/contract.ts::NotBuilt`

Per vocabulary path that a language composes and does not build, the languages that lack the builder; augmented by the generated `augment.ts`.

### `packages/types/src/vocabulary/contract.ts::NotBuiltBy`

What `build` holds at a path some language with the contract's features does not build. It has no call signature, so the refusal names the languages.

### `packages/types/src/vocabulary/contract.ts::TakesText`

Per vocabulary path, the languages whose guard answers true for some bare text there; augmented by the generated `augment.ts`.

### `packages/types/src/vocabulary/contract.ts::DefaultForms`

Per path above a family's default form, that form's path: `identifier` builds as `identifier.simple`. Augmented by the generated `augment.ts` from the `DefaultForm` types of the vocabulary's namespaces. It is a fact of the vocabulary, so no grammar's map repeats it.

### `packages/types/src/vocabulary/contract.ts::TextArm`

`string` where a language with the contract's features takes a text at the path, and `never` otherwise: what a guard keeps of a value's text members.

### `packages/types/src/vocabulary/contract.ts::NamesOnly`

Whether every `$path` a guard's type claims lies under the guard's own path. A path with a modifier or refinement segment (`clause.case.label`) is claimed as its kind's whole set, since a `$path` may hold those segments in any order; a failed guard must then remove no structure, so the structure arms are marked too. A path `$path` does name exactly keeps the narrowing of both branches, which rests on its guard holding for every structure under it.

### `packages/types/src/vocabulary/contract.ts::Holding`

The languages that have every flag of a contract: with `{}`, all of them.

### `packages/types/src/vocabulary/contract.ts::FeatureContract`

The contract a set of feature flags stands for, with the languages that have them as `holders`, which decides the paths `build` offers.

### `packages/types/src/vocabulary/contract.ts::Lacking`

The languages among a contract's `holders` that do not build a path. A grammar map without `holders` lacks none.

### `packages/types/src/vocabulary/contract.ts::Builder`

The function that builds a path, or `NotBuiltBy` where a language with the contract lacks it. A contract offers only what every such language builds, so a build that type-checks exists on whichever of them runs it.

### `packages/types/src/vocabulary/contract.ts::Build`

What `build` holds at a path: the `$missing` marker where the contract lacks the feature, and `Builder` otherwise.

### `packages/types/src/vocabulary/contract.ts::Unnarrowed`

The mark on the members a failed guard must not remove, `KeptArms` and the structures under a path `$path` can't name exactly: a class with a private member, so no plain type is assignable to a marked one. It is exported from the package so that a consumer's own declarations can name it; a mark that is not exported stops `declaration` emit of any value a guard has narrowed.

### `packages/types/src/vocabulary/contract.ts::KeptArms`

The node and kind id members of a value's type, and its text members where the path takes a text (`TextArm`), each marked `Unnarrowed`. A guard that holds keeps them, since any of them may answer true without being the path's structure, so a value that can be one is checked, with `isNode` or `typeof`, before a member is read. The mark keeps a failed guard from removing them: a type predicate removes from the other branch whatever is assignable to the asserted type, a plain type is not assignable to a marked one, and a value that fails the guard may still be any of them.

### `packages/types/src/vocabulary/contract.ts::TreeMode`

Which tree `PathTree` is read as: the build functions, the guards or the kinds.

### `packages/types/src/vocabulary/contract.ts::PathTree`

The vocabulary's paths nested by segment, augmented by the generated `augment.ts`. One tree serves `build`, `is` and `kinds`, so the three cannot list different paths.

### `packages/types/src/vocabulary/contract.ts::PathGuard`

A guard over a contract. A node, kind id or text on its own, and an `unknown` value, get a plain `boolean`: a guard can say nothing about the members of a node or an id, and narrowing one would also rule it out where the guard fails. A value that may be a structure narrows to the path's structure, beside whatever nodes and kind ids its type holds, and its texts where the path takes one (`KeptArms`). A comparison of `$path` cannot narrow such a value, because the open type of a value outside the contract may hold the same path.

### `packages/types/src/vocabulary/contract.ts::PathAt`

A path's member of the tree: a build function (`Missing<Feature>`, which has no call signature, where the contract lacks the path, and `NotBuiltBy` where a language with the contract does not build it), a guard, or its kind.

### `packages/types/src/vocabulary/contract.ts::SpaceAt`

A namespace's member of the tree: nothing to build, a guard whose structures are known only by their open `$path`, and its `$namespace`.

### `packages/types/src/vocabulary/contract.ts::AliasAt`

An alias path's member of the tree: nothing to build, the guard of what it reaches, and its `$namespace`.

### `packages/types/src/vocabulary/map.ts::Outside`

The type of a value in a contract's slot whose kind the contract lacks: its true `$path` is open under its namespace, and `$outside`, which no value has, keeps it from being written by hand. A value that was read passes through; only a guard looks into it. `Contract` states `composed`, which is what gives its slots this type; a grammar's map, and any other map, is untouched.

### `packages/types/src/vocabulary/map.ts::Slot`

The type of a path's slot in a grammar: what the grammar's map states for it, or else what the vocabulary declares, with each path's modifiers and nodes added.

### `packages/types/src/vocabulary/map.ts::Held`

What a slot holds of the vocabulary's types `D`, per member: under a contract, a kind the contract lacks becomes `Outside` of its namespace; under a grammar's map with nodes, a path the map has no node for is dropped; and a kind read as text adds that text's input. It is one conditional per member because a second pass over `D` costs types in every slot of the vocabulary.

### `packages/types/src/vocabulary/map.ts::AnyOutside`

The values a contract can't name, as `Outside` of every namespace. A contract surface's projection gives them, since a node read through it keeps its true path whatever the contract has. It names every namespace and not only those holding a lacked path: finding those means reading every path, which costs a tenth of the vocabulary's types, and a contract that lacks nothing in a namespace is rare.

### `packages/types/src/vocabulary/map.ts::Outsides`

The `Outside` of each namespace, each instantiated once. A slot's union takes its lacked members from here, so members of one namespace are one type and collapse; an `Outside` instantiated per member leaves a union the compiler refuses to narrow.

The vocabulary's side stands in the conditional's branch, so the compiler expands it only where someone reads the slot. A slot's declared type can hold more than a hundred paths, and every program that imports a language checks every slot's declaration. Passed to a helper type as an argument, that side is expanded at each declaration, and the vocabulary takes seven times the types and memory to check. `packages/tools/tests/vocabulary/type-count.test.ts` holds the count.

### `packages/types/src/vocabulary/map.ts::ArmsAt`

The forms the grammar's map states at a path under `$arms`, for the named arms.

### `packages/types/src/vocabulary/map.ts::FormsRead`

What reads as the path `P`, by its forms: the whole path's where `A` is `never`, else those of the arms `A` names. `Read` and the input types take it, so a place's read and its input follow the same arms.

### `packages/types/src/vocabulary/map.ts::Structure`

A path's read as a structure, without the bare text (`Valued`) that `Read` adds for a path made of text. The map writes it at a slot that never reads a bare text (`ExactSet::structured`), so a read's type says which places hold `'a'` and which hold `{ $path, $value: 'a' }`.

### `packages/types/src/vocabulary/map.ts::GrammarMap::bareTexts`

For each path and slot that has no text of its own and yet takes a bare text, the path that text stands for (`ExactSet::textPath`): python's `literal.string` takes `elements: ['a']` as `literal.string.text`. A slot of a string with interpolations has no entry, since a bare text there could be its text or an expression.

### `packages/types/src/vocabulary/map.ts::GrammarMap::onlyTexts`

The paths that read as a text alone, although the vocabulary gives them a structure, with their texts: typescript's `expression.meta` reads as `'import.meta'` or `'new.target'`. No structure of such a path builds, so its `$forms` is `never`.

### `packages/types/src/vocabulary/map.ts::OnlyText`

The texts of a path that reads as a text alone (`GrammarMap::onlyTexts`), else `never`. `Read` and `BuildInput` take them in. It looks the path up by its key and tests no form, so that a type generic over the path can still index the read.

### `packages/types/src/vocabulary/map.ts::FormMisfit`

A path's forms that name a member the path lacks, or narrow one to a type outside it: one misfit per member, and one for something that is no `Form`, reported at the member `N` (`$forms`, or `$arms.<name>` for an arm).

### `packages/types/src/vocabulary/map.ts::ArmMisfit`

The misfits of a path's `$arms`: each arm's forms as `FormMisfit` judges them, and each arm whose read isn't part of the path's own read.

### `packages/types/src/vocabulary/map.ts::Valued`

For a type `D` shaped `{ $path; $value: string }`, the text input of that path. Any other `D` gives `never`. A slot takes the same text through `Held`, which decides it in the one pass it makes over `D`.

### `packages/types/src/vocabulary/map.ts::Form`

One build arm's form of a path, as a grammar map's `$forms` states it: `R` the members the arm requires present, `A` those it requires absent, `M` members it narrows to the types the arm admits, `N` the list members it requires to hold at least one item, `T` those it requires to hold at least two, and `O` those that hold one item at most. `Formed` applies a path's forms to its read and its input, so on both a member in `N` is a `NonEmptyArray` and one in `T` a `TwoOrMoreArray`, one in `O` an `AtMostOneArray`, and one in both `N` and `O` a tuple of one.

### `packages/types/src/vocabulary/map.ts::NonEmptyOf`

A list type as a `NonEmptyArray` of its items; any other type unchanged. A union keeps its single-value arms, so a slot that holds one value or a list refuses only the empty list.

### `packages/types/src/vocabulary/map.ts::TwoOrMoreOf`

A list type as a `TwoOrMoreArray` of its items; any other type unchanged, as `NonEmptyOf` leaves it.

### `packages/types/src/vocabulary/map.ts::AtMostOneOf`

A list type as an `AtMostOneArray` of its items; any other type unchanged, as `NonEmptyOf` leaves it.

### `packages/types/src/vocabulary/map.ts::OneOf`

A list type as the tuple of one of its items; any other type unchanged.

### `packages/types/src/vocabulary/map.ts::MemberOf`

The type a form gives a member before its item count is applied: the form's own narrowed type where the form narrows the member in `M`, else the read's, without `undefined`.

### `packages/types/src/vocabulary/map.ts::FilledMembers`

The members a form names in `N` or `T`, each required and typed `NonEmptyOf` or `TwoOrMoreOf` its type (`MemberOf`). A member in `N` that holds one item at most is a tuple of one (`OneOf`). A form with neither leaves its members as they are.

### `packages/types/src/vocabulary/map.ts::SingleMembers`

The members a form names in `O` alone, each typed `AtMostOneOf` its type. One the form also requires is present, and any other stays as optional as the path declares it. A member the form names in `N` too is `FilledMembers`'.

### `packages/types/src/vocabulary/features/visibility/scoped-visibility/index.ts::ScopedVisibility`

The scoped-visibility feature's marker: the `scoped-visibility` flag on a type that extends `Visibility`. The path it is limited to lives in the `path` slot of the level `Restricted` (`access-level.ts::AccessLevel`), not on this marker.

### `packages/types/src/vocabulary/features/visibility/struct-visibility/declaration.ts::Declaration`

The struct-visibility declaration of the vocabulary.

### `packages/types/src/vocabulary/features/visibility/struct-visibility/declaration.ts::Declaration::Type`

The `Type` namespace of struct visibility: `declaration.type.struct` gains the modifier `accessLevel`.

### `packages/types/src/vocabulary/features/visibility/scoped-visibility/access-level.ts::AccessLevel`

The `AccessLevel` namespace of scoped visibility: the value `Public.Restricted`, a declaration visible in the module its `path` names. Rust writes it `pub(super)`, or `pub(in a::b)`. A language without the feature has no such level.

### `packages/types/src/vocabulary/features/visibility/module-visibility/index.ts::ModuleVisibility`

The module-visibility feature's marker: the levels of a constant and an enum of a module. It extends `Visibility` alone: a level on an enum is there only in a language that composes `Enumerations` too.

### `packages/types/src/vocabulary/features/visibility/internal-visibility/access-level.ts::AccessLevel`

The `AccessLevel` namespace of module visibility: the value `Public.Internal`, a declaration visible in its own compilation unit. Rust writes it `pub(crate)`.

### `packages/types/src/vocabulary/features/visibility/class-visibility/access-level.ts::AccessLevel`

The `AccessLevel` namespace of class visibility: the value `Protected`, a member its subclasses see. Its `K` names the declarations it applies to: a class's members, a constructor's parameters, and the types a class can hold.

### `packages/types/src/vocabulary/features/visibility/union-visibility/access-level.ts::AccessLevel`

The `AccessLevel` namespace of union visibility, which holds the level under `Protected`.

### `packages/types/src/vocabulary/features/visibility/union-visibility/access-level.ts::AccessLevel::Protected`

The `Protected` namespace of union visibility: the value `Protected.Internal`, a declaration open to the types derived from its type and to its whole compilation unit. C# writes it `protected internal` and Java `protected`, whose unit is the package.

### `packages/types/src/vocabulary/features/visibility/union-visibility/index.ts::UnionVisibility`

The union-visibility feature: a level that admits the readers of either of two others. C# and Java compose it. It extends no internal visibility, so a language with the union gains no `.public.internal`.

### `packages/types/src/vocabulary/features/visibility/intersection-visibility/access-level.ts::AccessLevel`

The `AccessLevel` namespace of intersection visibility, which holds the level under `Private`.

### `packages/types/src/vocabulary/features/visibility/intersection-visibility/access-level.ts::AccessLevel::Private`

The `Private` namespace of intersection visibility: the value `Private.Protected`, a declaration open only to the derived types of its own compilation unit. It is C#'s `private protected`.

### `packages/types/src/vocabulary/features/visibility/intersection-visibility/index.ts::IntersectionVisibility`

The intersection-visibility feature: a level that admits only the readers two others share. C# composes it.

### `packages/types/src/vocabulary/features/visibility/file-visibility/access-level.ts::AccessLevel`

The file-visibility accesslevel of the vocabulary.

### `packages/types/src/vocabulary/features/visibility/file-visibility/access-level.ts::AccessLevel::Private`

The `Private` namespace of file visibility: `access_level.private.file` gains . It is C#'s `file`: only the file the type is declared in.

### `packages/types/src/vocabulary/features/visibility/file-visibility/index.ts::FileVisibility`

The file-visibility feature: a level that shows a declaration to its own file only. C# composes it.

### `packages/types/src/vocabulary/features/visibility/access-level.ts::AccessLevel`

The access levels every language with visibility has: `Public` and `Private`. A level is a value of the fact `accessLevel` (`utils.ts::PathFacts`), not a kind: a declaration that takes it has a path of its own for each level (`declaration.function.public`). Narrower features add the levels between them, each in its own `access-level.ts`.

### `packages/types/src/vocabulary/features/encapsulation/access-level.ts::AccessLevel`

The `AccessLevel` namespace of encapsulation: the value `PrivateName`, a member whose name itself hides it from code outside the class. TypeScript writes `#x` and Python `__x`, and the member reads as `declaration.member.field.private_name` with the name `x`. Its `K` leaves the abstract members out, which no language lets have such a name, and its members `abstract` and `ambient` are `never`, so its paths have neither.

### `packages/types/src/vocabulary/features/foreign-function-interface/extern.ts::Extern`

The one value of the fact `extern` (`utils.ts::PathFacts`): a function another language implements or calls. Rust's `extern "C" fn f()` reads as `declaration.function.extern` with the ABI in `abi`, and Java's `native void f()` as `declaration.member.method.signature.extern`, which names none.

### `packages/types/src/vocabulary/features/foreign-function-interface/foreign-functions/foreign-modules/declaration.ts::Declaration`

The foreign-modules declaration of the vocabulary.

### `packages/types/src/vocabulary/features/foreign-function-interface/foreign-functions/foreign-modules/declaration.ts::Declaration::Module`

The `Module` namespace of foreign modules: `declaration.module.foreign` is a kind of its own, with the slot `abi`.

### `packages/types/src/vocabulary/features/foreign-function-interface/foreign-functions/foreign-modules/index.ts::ForeignModules`

The foreign-modules feature: a group of declarations that another language defines, and the interface they are called by. Rust composes it.

### `packages/types/src/vocabulary/features/foreign-function-interface/type.ts::Type`

The function types that take `extern`: `type.expression.function.extern` is rust's `extern "C" fn(i32)`. A constructor type takes none.

### `packages/types/src/vocabulary/features/rust-declarations/statement.ts::Statement::Import`

The import statement under module visibility. It takes every access level the language has, so rust's `pub(crate) use a::b` reads as `statement.import.public.internal`. The forms that import `from` a module, a future feature or a module as a whole say `never`: no language marks those.

### `packages/types/src/vocabulary/features/visibility/module-visibility/declaration.ts::Declaration`

The declarations that take an access level under module visibility: each says `accessLevel?: Modifier<V.AccessLevel.Any<G>>`, which gives it, and every kind beneath it, a path for each level the language has (`bindings/path-facts.ts::pathFacts`). A kind beneath that no language marks says `never`.

### `packages/types/src/vocabulary/features/visibility/module-visibility/declaration.ts::Declaration::Constant`

Constant declarations take every access level: rust's `pub const A`, and a Go constant whose name begins with a capital.

### `packages/types/src/vocabulary/features/visibility/module-visibility/declaration.ts::Declaration::Type::Enum`

Enum declarations take every access level.

### `packages/types/src/vocabulary/features/rust-declarations/declaration.ts::Declaration::Member::EnumMember`

Enum members take every access level, the ones with fields (`struct`, `tuple`) included.

### `packages/types/src/vocabulary/features/visibility/top-level-visibility/declaration.ts::Declaration::Function`

Functions take every access level, and so does a function without a body (`Signature`).

### `packages/types/src/vocabulary/features/rust-declarations/declaration.ts::Declaration::Type::Interface`

Of the interfaces, a trait takes every access level.

### `packages/types/src/vocabulary/features/rust-declarations/declaration.ts::Declaration::Module`

Modules take every access level. A module that only names a file or a package (`External`), a block of foreign functions (`Foreign`) and the global scope (`Global`) take none.

### `packages/types/src/vocabulary/features/visibility/struct-visibility/declaration.ts::Declaration::Type::Struct`

Struct declarations take every access level, the tuple and unit ones included.

### `packages/types/src/vocabulary/features/visibility/struct-visibility/index.ts::StructVisibility`

The struct-visibility feature: an access level on a struct. C#, Go and Rust compose it.

### `packages/types/src/vocabulary/features/visibility/top-level-visibility/declaration.ts::Declaration::Type::TypeAlias`

Type aliases take every access level. An associated type takes none, since the trait's level decides.

### `packages/types/src/vocabulary/features/rust-declarations/declaration.ts::Declaration::Type::Union`

Untagged unions take every access level, and where predicates in their `bounds`, each an `Element.Predicate`.

### `packages/types/src/vocabulary/features/rust-declarations/element.ts::Element::Predicate`

The `Predicate` namespace of rust declarations: `element.predicate.lifetime` is a kind of its own, with the slot `bounded`.

### `packages/types/src/vocabulary/features/visibility/top-level-visibility/declaration.ts::Declaration::Variable`

Variables take every access level: rust's `pub static A`, and a Go variable whose name begins with a capital. A local constant, a pattern and a reassignable variable take none.

### `packages/types/src/query.ts::NativeSlotReader`

A native slot read: called on the node, returns the slot as the tree stores it.

### `packages/types/src/query.ts::NativeSlot`

A storage's answer to which reader takes a slot as the tree stores it, by kind id and accessor name.

### `packages/types/src/query.ts::QueryModifiers::planOf`

The generated `switch` over kind and modifier that a recorder's `is` asks. `null`, a modifier that depends on the node's context, and `undefined`, one the kind does not declare, are refused with different messages.

### `packages/types/src/query.ts::QueryModifiers::isDeclared`

The check a `where` runs before its view's kinds are known.

### `packages/types/src/query.ts::QuerySlotModifiers::testOf`

The generated `switch` a slot's `is` asks. The answer gives the kinds that always carry the modifier and those whose own plan tells, or a refusal that names the kind whose context decides it.

### `packages/types/src/query.ts::QuerySlotModifiers::isDeclared`

The check a `where` runs on a slot before its view's kinds are known.

### `packages/types/src/query.ts::QueryPath`

What `ofType` needs of one portable kind or namespace: the kinds it admits, and the guard's own test where they do not decide it.

### `packages/types/src/query.ts::QueryPaths`

The `queryPaths` hook, a generated `switch` on the path. `undefined` stands for a path the language does not read, and is what a caller's own text gives.

### `packages/types/src/query.ts::QuerySlotPaths`

The `querySlotPaths` hook, a generated `switch` on the kind and the slot's accessor. A query asks it once for each slot of a kind it meets, and no node asks it.

### `packages/types/src/query.ts::QuerySlotKinds`

The `querySlotKinds` hook, a generated `switch` on the kind and the slot's accessor. It gives what the accessor returns the items of, so what a slot reads through is not among them. Only the callback of a slot's `some` asks it, once per recorded condition. Two kinds that share an id get the kinds either holds.

### `packages/types/src/query.ts::ItemRecorder`

What the callback of a slot's `some` receives. It has every slot some kind of item has, where `Recorder` has only the shared ones, because `some` is asked of slots that hold many kinds, and an item without the slot is not one the condition is about.

### `packages/types/src/query.ts::HoldersOf`

The members of a node union that have the slot `S`, as a keyword's presence or not. A recorder member is one `SlotRef` over all of them, not a union of one per kind: a union of `some` methods could not type its callback's parameter.

### `packages/types/src/vocabulary/features/valued-blocks/statement.ts::Statement::Loop`

The loop's slot under valued blocks: an optional `trailingExpression`, the expression a loop's statements end with that is no statement of its own, read through the loop's block where the loop holds one (rust's `loop`, `while` and `for` bodies). The loop's other contents are its `statements`. Rust only.

### `packages/types/src/vocabulary/features/valued-blocks/statement.ts::Statement::If`

The `if`'s slot under valued blocks: an optional `trailingExpression`, the expression its statements end with that is no statement of its own, read through the `if`'s block (rust's `if c { g(); 1 }`). The `if`'s other contents are its `statements`. Rust only.

### `packages/types/src/vocabulary/features/valued-blocks/declaration.ts::Declaration::Function`

The function's slot under valued blocks: an optional `trailingExpression`, the expression its statements end with that is no statement of its own, read through the function's block (rust's `fn f() { g(); 1 }`). The function's other contents are its `statements`. Rust only.

### `packages/types/src/vocabulary/features/valued-blocks/declaration.ts::Declaration::Member::Method`

The method's slot under valued blocks: an optional `trailingExpression`, the expression its statements end with that is no statement of its own, read through the method's block (rust's `fn m(&self) { g(); 1 }`). The method's other contents are its `statements`. Rust only.

### `packages/types/src/vocabulary/features/valued-blocks/declaration.ts::Declaration`

The declarations valued blocks add slots to: `Declaration.Function` and `Declaration.Member.Method`, whose block may end with a value.

### `packages/types/src/vocabulary/pattern.ts::Pattern::Identifier`

The alias `pattern.identifier`, of `identifier`: a binding or assignment target may be a name.

### `packages/types/src/vocabulary/pattern.ts::Pattern::Literal`

The alias `pattern.literal`, of `literal`: rust's patterns and python's case patterns hold a literal, and a target slot narrows it.

### `packages/types/src/vocabulary/pattern.ts::Pattern::AnyWithExpression`

A union slots share: `Pattern.Any` and `Expression.Any`. It is ungated, as a level is, and the assignment targets and the catch name, since rust's assignment target and python's catch name are expressions, name it.

### `packages/types/src/vocabulary/statement.ts::Statement::Declaration`

The alias `statement.declaration`, of `declaration`: a statement position admits a declaration.

### `packages/types/src/vocabulary/statement.ts::Statement::Expression`

The alias `statement.expression`, of `expression`: an expression statement reads as its expression.

### `packages/types/src/vocabulary/type.ts::Type::Identifier`

The alias `type.identifier`, of `identifier`: a type position may be a name.

### `packages/types/src/vocabulary/type.ts::Type::Literal`

The alias `type.literal`, of `literal`: a literal type is the literal itself, as tsc's `LiteralType` wraps an expression literal, so typescript's `literal_type` is a container a type slot reads as its literal (`let x: "a"` reads `literal.string`).

### `packages/types/src/vocabulary/utils.ts::Missing`

What a gated member or alias is where the language lacks the feature that owns it: an interface no value has, whose `$missing` names the feature. Its `$path` is a brand, `$missing:${string}`, so reading `$path` on a kind-set stays a `string` with no `undefined`, narrowing on a path leaves the arm out, and `Extract` by a kind's path does not select it.

### `packages/types/src/vocabulary/utils.ts::CommentStructure`

A comment as a portable structure holds it: a path under `comment` and the text between the language's marks. A build in another language writes that language's marks around the same text.

### `packages/types/src/vocabulary/utils.ts::StructureTrivia`

The comments a portable structure carries, by the sides the direct API's `$trivia` has: before it, after it, and inside it where no structure of its own stands to take them. A structure without comments has no `$trivia`.

### `packages/types/src/vocabulary/features/valued-blocks/expression.ts::Expression::Lambda`

The lambda's slot under valued blocks: an optional `trailingExpression`, the expression its statements end with that is no statement of its own, read through the lambda's block (rust's `|| { g(); 1 }`). The lambda's other block contents are its `statements`, and an expression body stays `body`. Rust only.

### `packages/types/src/vocabulary/features/valued-blocks/expression.ts::Expression`

The expressions valued blocks add slots to: `Expression.Lambda`, whose block may end with a value.

### `packages/types/src/vocabulary/features/rust-expressions/clause.ts::Clause::Case::Match`

The match case's slot under rust's expressions: `body`, the value of `p => expr`, which stays one slot as a lambda's expression body does. It is optional here so that a language without this feature is not asked for it, and rust's map requires it. Python's case has no `body`; it holds `statements`, gated by `python-statements`. Rust only.

### `packages/types/src/vocabulary/features/rust-expressions/clause.ts::Clause::Case`

The cases rust's expressions add slots to: `Clause.Case.Match`, whose arm holds an expression.

### `packages/types/src/vocabulary/features/rust-expressions/clause.ts::Clause`

The clauses rust's expressions add slots to: `Clause.Case`.

### `packages/types/src/index.ts::NoneOf`

A config type whose every key of `T` is optional and `never`: it names the keys a config must not carry. A group's flattened keys are `NoneOf` of themselves in the arm of a parent's input that seats no group, so the keys come together or not at all.

### `packages/types/src/index.ts::WithoutGroup`

A parent's own input where the group's flattened keys are forbidden beside the seat: `P` with `NoneOf<G>` added, so a config that gives the seat cannot give a key of the group beside it. A parent that is `undefined` (an optional argument left out) or already a built node (it has a `$type`) is let through as it is: a node is not a config, and its accessors share the group's key names.

### `packages/types/src/index.ts::BranchPresent`

A config row's first member with the branch present: the `Needed` keys are required. A member that is not an object (loose text, a number) or is a built node passes as it is.

### `packages/types/src/index.ts::BranchAbsent`

A config row's first member with the branch absent: none of the `Branch` keys. Only an object member that names a key of the branch has an absent shape; loose text, a number or a built node belongs to the present shape alone.

### `packages/types/src/index.ts::CoOptionalRows`

The argument tuples of a builder whose config holds an optional branch of several slots and has no group node to seat it, as a union of two tuples: `[config: BranchPresent, options?: O]`, and `[config: BranchPresent | BranchAbsent, options?: O without the branch's options]`. The branch is present as a whole, which needs its `Needed` keys, or absent as a whole, which names none of its `Branch` keys nor the options in `BranchOptions`. The second tuple keeps the other options, and takes a held union of both shapes, which no one tuple of the pair takes; it takes no option of the branch, since a union does not say the branch is present. The row is a union of tuples rather than overloads because `ArgsOf` reads only the last overload. A float's exponent is the example: `{ integer: 1, exponent: 2 }` takes `{ marker: 'E' }`, `{ integer: 1 }` does not, and `{ integer: 1, exponentSign: '+' }` takes neither. A row whose config is optional (`[config?: C, options?: O]`, a kind made only of the branch) keeps that arity in the second tuple, so a call with no argument still compiles; the first tuple stays required, since it needs the branch's keys. The emitter writes it from the kind's `coOptional` stamps (`coOptionalBranchOf`).

### `packages/types/src/index.ts::RefusedSlots`

The numeric slots of a config `C` (the keys of `W`) that hold a literal `NumericLiteral` refuses, each member of a union judged on its own. A value that is not a literal is never refused.

### `packages/types/src/index.ts::RefuseNumeric`

What `NumericInput` refuses, as a value an argument list holds or not, the way `RefuseUndeclared` is: `unknown` when `I` holds no refused literal, otherwise `{ readonly refused: … }`, which no argument carries, naming the refused slots (`a bare number` for the bare value). `NumericInput` itself is an intersection, which changes the argument list of a generic whose parameters are read at their constraint (`ArgsOf`); this is `unknown` there, so a row that carries the refusal is still the call it describes.

### `packages/types/src/index.ts::NumericRefusals`

The refusals `RefuseNumeric` reports, named once: `a bare number` when the bare value is a literal `NumericLiteral` refuses, and the numeric slots of a config that hold one (`RefusedSlots`). `never` when nothing is refused, which `RefuseNumeric` tests against.

### `packages/types/src/index.ts::ArmRows`

The argument tuples of a builder whose rule is a required choice of arms that hold different slots: one tuple per arm, each needing the keys its arm requires and naming none that only another arm holds, so mixing arms and an empty config are type errors. A key every arm holds is in each tuple. A row that leads with an optional config keeps it optional in a tuple only when that arm requires nothing. A config member that is not an object, or is a built node, is in every tuple. The tuples are a union and not overloads, because `ArgsOf` and `Parameters` read only an overload's last signature. An arm's config replaces the keys it requires instead of intersecting them (`Omit` then `Required<Pick>`): intersecting a slot's widened union with itself multiplies its members and overflows the checker on a kind reached through a flattened group.

### `packages/types/src/index.ts::ConfigObject`

The config objects among `C`, the members that are objects and not built nodes. It types the config a merging mount takes: the mount partitions its config's own keys between parent and child, so it builds only from a config object. Bare text spreads as character keys (`'0'`), and a built node's own properties become config keys, so the parent receives keys it does not declare. Dropping those members also keeps the checker from comparing the cross product of the parent's config union and the child's whole argument union, which on a choice of arms (`ArmRows`, where every arm's tuple keeps the non-object members) exceeds its comparison budget (TS2859).

### `packages/types/src/index.ts::TwoOrMoreArray`

The list a rule that needs two items holds: two or more, never one (`readonly [T, T, ...T[]]`). A read of such a list and its slot type are this, as a never-empty list's are `NonEmptyArray`.

### `packages/types/src/index.ts::AtMostOneArray`

The list of a slot whose build route seats one item: that item, or none (`readonly T[] & { readonly length: 0 | 1 }`). It is no union of `[]` and `[T]`, because reads give it: `includes` on that union takes nothing but `never`, and this is one array type whose methods take a `T`. An input takes more (`AtMostOneInput`): an array of unknown length too.

### `packages/types/src/index.ts::TwoOrMoreArgs`

The arguments of a list whose rule needs two items, as a builder's or setter's rest parameter takes them: two or more, known from either end (`[T, T, ...T[]] | [...T[], T, T]`), as `NonEmptyArgs` is for one. The one-item call and the one-array-of-one call are refused in every form the list takes.

### `packages/types/src/index.ts::NonEmptyArgs`

The arguments of a never-empty list, as a builder's or setter's rest parameter takes them: one or more items, known to be there from either end (`[T, ...T[]] | [...T[], T]`). The second arm is what lets `(...read, item)` type when `read` is an array of unknown length, and the first types `(item, ...read)`. A bare `(...read)` matches neither and is refused, like the empty call. Unlike the readonly `NonEmptyArray`, it is mutable: a rest parameter constrained by a union of tuples keeps that union as written, so a readonly union would never equal the mutable tuples of a `BuildArgs` row, and `ArgsOf` compares a builder's overloads against that row. Stored lists and reads keep `NonEmptyArray`.

### `packages/types/src/vocabulary/features/modules/static-imports/index.ts::StaticImports`

The static-imports feature: an import of a type's static members, which the importing file then uses by their own names. It gates the `static` flag on an import statement.

### `packages/types/src/vocabulary/features/modules/static-imports/statement.ts::Statement`

The static-imports statement feature.

### `packages/types/src/vocabulary/features/modules/static-imports/statement.ts::Statement::Import`

An import statement that may import a type's static members: its `static` flag says so (Java's `import static a.B.c;`).

### `packages/types/src/vocabulary/features/modules/module-declarations/open-modules/index.ts::OpenModules`

The open-modules feature: a module that opens all of its packages to reflection at run time. It gates the `reflective` flag on a module declaration.

### `packages/types/src/vocabulary/features/modules/module-declarations/open-modules/declaration.ts::Declaration`

The open-modules declaration feature.

### `packages/types/src/vocabulary/features/modules/module-declarations/open-modules/declaration.ts::Declaration::Module`

A module declaration that may open all of its packages to reflection: its `reflective` flag says so (Java's `open module m {}`).

### `packages/types/src/vocabulary/features/methods/member-references/index.ts::MemberReferences`

The member-references feature: a method or a constructor named as a value, without calling it. It gates the path `expression.member_reference`.

### `packages/types/src/vocabulary/features/methods/member-references/expression.ts::Expression`

The member-references expression feature.

### `packages/types/src/vocabulary/features/methods/member-references/expression.ts::Expression::MemberReference`

A reference to a member, named as a value without calling it (Java's `A::m`, `A.super::m`, `A::<T>m`, `A::new`): its qualifier, an expression or a type, in `object`; its type arguments in `typeArguments`; and the member in `name`, the word `new` for a constructor. It follows javac's member reference: the qualifier, its type arguments and the member's name.

### `packages/types/src/vocabulary/features/methods/classes/class-literals/index.ts::ClassLiterals`

The class-literals feature: a type named as a value, the class object it stands for (Java's `String.class`, `int.class`, `void.class`). It gates the path `literal.class`.

### `packages/types/src/vocabulary/features/methods/classes/class-literals/literal.ts::Literal`

The class-literals literal feature.

### `packages/types/src/vocabulary/features/methods/classes/class-literals/literal.ts::Literal::Class`

A class literal (JLS 15.8.2): the type it names, in `type` (`String`, `int`, `void`, `String[]`). `literal` belongs to no level, so `type` takes any type, and the literal sits wherever an expression does, as the object of a member access or a member reference (`String.class::getName`).

### `packages/types/src/vocabulary/features/methods/classes/constructor-initializers/declaration.ts::Declaration`

The constructor-initializers declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/classes/constructor-initializers/declaration.ts::Declaration::Member`

The `Member` namespace of constructor initializers: `declaration.member.constructor` gains the slot `initializer`. It is the call after the parameters (C#'s `C() : base(1)`).

### `packages/types/src/vocabulary/features/methods/classes/constructor-initializers/index.ts::ConstructorInitializers`

The constructor-initializers feature: a constructor's head calls another constructor. C# composes it.

### `packages/types/src/vocabulary/features/methods/classes/destructors/declaration.ts::Declaration`

The destructors declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/classes/destructors/declaration.ts::Declaration::Member`

The `Member` namespace of destructors: `declaration.member.destructor` is a kind of its own, with the slots `attributes`, `name` and `statements`. It is C#'s `~C() { … }`.

### `packages/types/src/vocabulary/features/methods/classes/destructors/index.ts::Destructors`

The destructors feature: what runs when an object ends. C# composes it.

### `packages/types/src/vocabulary/features/methods/classes/explicit-overrides/accessor-overrides/declaration.ts::Declaration`

The accessor-overrides declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/classes/explicit-overrides/accessor-overrides/declaration.ts::Declaration::Member`

The `Member` namespace of accessor overrides: `declaration.member.accessor.getter` gains the modifier `override`; `declaration.member.accessor.setter` gains the modifier `override`.

### `packages/types/src/vocabulary/features/methods/classes/explicit-overrides/accessor-overrides/index.ts::AccessorOverrides`

The accessor-overrides feature: a getter or a setter marked as overriding the one it replaces. Python and TypeScript compose it.

### `packages/types/src/vocabulary/features/array-creation-expressions/expression.ts::Expression`

The array-creation-expressions expression of the vocabulary.

### `packages/types/src/vocabulary/features/array-creation-expressions/expression.ts::Expression::Collection`

The `Collection` namespace of array creation expressions. Its `List` member adds `lengths` to `expression.collection.list`: the length of each dimension an array creation gives (Java's `new int[3][4]`), as javac's `JCNewArray.dims`. A length whose brackets have attributes of their own is a `type.element.dimension` that holds it (`new int @A [3]`). Its `dimensions` are the pairs of brackets of a new array that give no length of their own: those after the lengths (`new int[3][]`), or all of them where an initializer follows. The namespace declares no kind of its own.

### `packages/types/src/vocabulary/features/array-creation-expressions/index.ts::ArrayCreationExpressions`

The array-creation-expressions feature: a new array, created with the length of each of its dimensions, and with one item for each pair of brackets behind those of the lengths. It gates the path `type.element.dimension` and adds the `lengths` and `dimensions` members of `expression.collection.list`. Java and C# hold it, and on paper C++.

### `packages/types/src/vocabulary/features/array-creation-expressions/type.ts::Type`

What array creation adds to types: the kind `type.element.dimension`.

### `packages/types/src/vocabulary/features/array-creation-expressions/type.ts::Type::Element`

The `Element` namespace of array creation: `type.element.dimension` is one pair of brackets, a part of a type and no type by itself.

### `packages/types/src/vocabulary/features/java-expressions/type.ts::Type`

The dimension's member under array creation: `length`, the length its brackets give (Java's `new int @A [3]`).

### `packages/types/src/vocabulary/features/java-expressions/type.ts::Type::Element`

The `Element` namespace of java expressions: `type.element.dimension` gains the slot `length`.

### `packages/types/src/vocabulary/features/array-dimensions/index.ts::ArrayDimensions`

The array-dimensions feature: pairs of brackets that stand apart from the element type, one item for each pair (Java's `int a[][]` and `int f()[]`), and the attributes of a pair (`int @A []`). It adds the `dimensions` members of declarations and the `attributes` of a `type.element.dimension`, and gives an array type the `attributes` of its own pair. Java holds it, and on paper C++.

### `packages/types/src/vocabulary/features/array-dimensions/declaration.ts::Declaration`

The members array dimensions add to declarations: `dimensions`, the pairs of brackets written after the name of a parameter, a variable or a method, which can't join the type written before it, each a `type.element.dimension`. Their number is the list's length.

### `packages/types/src/vocabulary/features/array-dimensions/type.ts::Type`

What array dimensions add to types: `type.element.dimension` gains `attributes`. `type.expression.collection.list` gains `attributes`, those of its own pair: `int @A [] @B []` is an array with `@A` whose elements are arrays with `@B`.

### `packages/types/src/vocabulary/features/attributed-types/index.ts::AttributedTypes`

The attributed-types feature: a type use that carries attributes (Java's annotations on types, Swift's type attributes). It gates the path `type.element.attributed`. Java holds it, and on paper Swift.

### `packages/types/src/vocabulary/features/attributed-types/type.ts::Type`

The attributed-types type of the vocabulary.

### `packages/types/src/vocabulary/features/attributed-types/type.ts::Type::Element`

The `Element` namespace of attributed types. Its `Attributed` kind, `type.element.attributed`, is a type use with annotations on it (Java's `@A String`), the annotations in `attributes` and the type in `type`, as javac's `JCAnnotatedType`.

### `packages/types/src/vocabulary/features/composite-literals/expression.ts::Expression`

The composite-literals expression of the vocabulary.

### `packages/types/src/vocabulary/features/composite-literals/expression.ts::Expression::Collection`

The `Collection` namespace of composite literals. Its `List` member adds an optional `type` to `expression.collection.list`: the type a literal names before its elements, as Go's `[]int{1, 2}` and Java's `new int[]{1, 2}` write it. The namespace declares no kind of its own.

### `packages/types/src/vocabulary/features/composite-literals/index.ts::CompositeLiterals`

The composite-literals feature: a literal that names its type, then lists its elements in braces (Go's composite literal, Java's array creation with an initializer). It adds the `type` member of `expression.collection.list`.

### `packages/types/src/vocabulary/features/comprehension-clauses/clause.ts::Clause`

The comprehension-clauses clause of the vocabulary.

### `packages/types/src/vocabulary/features/comprehension-clauses/clause.ts::Clause::Comprehension`

The `Comprehension` namespace of comprehension clauses: `clause.comprehension` is a kind of its own; `clause.comprehension.for` is a kind of its own, with the slots `iterable` and `target`; `clause.comprehension.if` is a kind of its own, with the slot `condition`.

### `packages/types/src/vocabulary/features/comprehension-clauses/index.ts::ComprehensionClauses`

The comprehension-clauses feature: the clauses that iterate over a source and filter it. C# and Python compose it.

### `packages/types/src/vocabulary/features/comprehension-clauses/query-expressions/clause.ts::Clause`

The query-expressions clause of the vocabulary.

### `packages/types/src/vocabulary/features/comprehension-clauses/query-expressions/clause.ts::Clause::Comprehension`

The `Comprehension` namespace of query expressions: `clause.comprehension.group` is a kind of its own, with the slots `body` and `key`; `clause.comprehension.into` is a kind of its own, with the slots `body`, `clauses` and `target`; `clause.comprehension.join` is a kind of its own, with the slots `into`, `iterable`, `left`, `right`, `target` and `type`; `clause.comprehension.let` is a kind of its own, with the slots `name` and `value`; `clause.comprehension.sort` is a kind of its own, with the slot `orderings`; `clause.comprehension.for` gains the slot `type`. They are the clauses of a C# query, `join`, `let`, `group … by` and `into`.

### `packages/types/src/vocabulary/features/comprehension-clauses/query-expressions/element.ts::Element`

The query-expressions element of the vocabulary.

### `packages/types/src/vocabulary/features/comprehension-clauses/query-expressions/element.ts::Element::Ordering`

The `Ordering` namespace of query expressions: `element.ordering` is a kind of its own, with the slot `expression`; `element.ordering.ascending` is a kind of its own; `element.ordering.descending` is a kind of its own. One key of a C# query's `orderby`, in the order the keys apply.

### `packages/types/src/vocabulary/features/comprehension-clauses/query-expressions/expression.ts::Expression`

The query-expressions expression of the vocabulary.

### `packages/types/src/vocabulary/features/comprehension-clauses/query-expressions/expression.ts::Expression::Comprehension`

The `Comprehension` namespace of query expressions: `expression.comprehension.query` is a kind of its own, with the slots `body`, `clauses` and `continuations`. It is C#'s `from x in xs where p select x`.

### `packages/types/src/vocabulary/features/comprehension-clauses/query-expressions/index.ts::QueryExpressions`

The query-expressions feature: a comprehension that also names, joins, sorts and groups. C# composes it.

### `packages/types/src/vocabulary/features/conditional-casts/expression.ts::Expression`

The conditional-casts expression of the vocabulary.

### `packages/types/src/vocabulary/features/conditional-casts/expression.ts::Expression::Cast`

The `Cast` namespace of conditional casts: `expression.cast.conditional` is a kind of its own, with the slots `expression` and `type`. It is C#'s `x as T`, which gives null where the value is of another type.

### `packages/types/src/vocabulary/features/conditional-casts/index.ts::ConditionalCasts`

The conditional-casts feature: a cast that gives nothing where the value is of another type. C# composes it.

### `packages/types/src/vocabulary/features/constant-parameters/declaration.ts::Declaration`

The constant-parameters declaration of the vocabulary.

### `packages/types/src/vocabulary/features/constant-parameters/declaration.ts::Declaration::Parameter`

The `Parameter` namespace of constant parameters. Its `Constant` kind, `declaration.parameter.constant`, is a parameter the body cannot assign (Java's `final int x`), a parameter in every other respect, and `declaration.parameter.variadic.constant` is the same for a variadic one (`final int... xs`). The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/constant-parameters/index.ts::ConstantParameters`

The constant-parameters feature: a parameter the function's body cannot assign. It gates the paths `declaration.parameter.constant` and `declaration.parameter.variadic.constant`. Java holds it (a `final` parameter), and on paper C and C++ (a `const` parameter). Swift's parameters are always constant and rust's are unless `mut`, so neither holds the refinement.

### `packages/types/src/vocabulary/features/constructor-names/declaration.ts::Declaration`

The constructor-names declaration of the vocabulary.

### `packages/types/src/vocabulary/features/constructor-names/declaration.ts::Declaration::Member`

The `Member` namespace of constructor names. Its `Constructor` member adds `name` to `declaration.member.constructor`: the class's name the constructor repeats (Java's `Point(int x) { … }`). The namespace declares no kind of its own.

### `packages/types/src/vocabulary/features/constructor-names/index.ts::ConstructorNames`

The constructor-names feature: a constructor named by its class's name, which it repeats as variable text. It adds the `name` member of `declaration.member.constructor`. Java holds it, and on paper C# and C++. Python's, typescript's and Swift's constructors have fixed spellings (`__init__`, `constructor`, `init`), so they don't.

### `packages/types/src/vocabulary/features/counted-loops/counted-loop-lists/index.ts::CountedLoopLists`

The counted-loop-lists feature: a counted loop that initializes and updates several expressions. It extends counted loops and adds the `initializers` and `increments` members of `statement.loop.counted`. Java holds it, and on paper C#. C and typescript write one comma expression instead.

### `packages/types/src/vocabulary/features/counted-loops/counted-loop-lists/statement.ts::Statement`

The counted-loop-lists statement of the vocabulary.

### `packages/types/src/vocabulary/features/counted-loops/counted-loop-lists/statement.ts::Statement::Loop`

The `Loop` namespace of counted loop lists. Its `Counted` member adds `initializers` and `increments` to `statement.loop.counted`: the lists before the first `;` and after the second (Java's `for (i = 0, j = 0; …; i++, j--)`), always lists, as javac's `JCForLoop{init, step}`. The namespace declares no kind of its own.

### `packages/types/src/vocabulary/features/declaration-patterns/expression.ts::Expression`

The declaration-patterns expression of the vocabulary.

### `packages/types/src/vocabulary/features/declaration-patterns/expression.ts::Expression::AnyWithPattern`

The union `instanceof`'s right operand takes: an expression, or, where the map composes declaration patterns, a type or a pattern, as javac's `JCInstanceOf.pattern` holds a type or a pattern. Elsewhere the type and pattern arms are `Missing`, so typescript's right operand stays an expression.

### `packages/types/src/vocabulary/features/declaration-patterns/index.ts::DeclarationPatterns`

The declaration-patterns feature: a pattern that tests a value's type and declares a variable bound to it (Java's type pattern, C#'s declaration pattern), and the type test that takes one. It gates the path `pattern.declaration.variable` and the type and pattern arms of `instanceof`'s right operand. Java holds it, and on paper C#.

### `packages/types/src/vocabulary/features/declaration-patterns/pattern.ts::Pattern`

The declaration-patterns pattern of the vocabulary.

### `packages/types/src/vocabulary/features/declaration-patterns/pattern.ts::Pattern::Declaration`

The `Declaration` namespace of declaration patterns, beneath `pattern.declaration`. It adds `type` to `pattern.declaration.variable`: a type pattern (Java's `String s`) declares a variable of the type it tests, as javac's `JCBindingPattern` holds a variable declaration. It is optional, since match expressions add the path and a language may have them without declaration patterns.

### `packages/types/src/vocabulary/features/match-expressions/pattern.ts::Pattern::Or`

The alias `pattern.or`, of `pattern.expression.binary.logical.or`: an or-pattern, rust's `A | B` and python's `case A | B:`, is the pattern sub-grammar's logical or, as the host's `expression.binary.logical.or` is the expression's.

### `packages/types/src/vocabulary/features/methods/accessors/abstract-accessors/declaration.ts::Declaration`

The abstract-accessors declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/accessors/abstract-accessors/declaration.ts::Declaration::Member`

The `Member` namespace of abstract accessors: `declaration.member.accessor.getter.signature.abstract` is a kind of its own; `declaration.member.accessor.setter.signature` gains the slot `parameter`; `declaration.member.accessor.setter.signature.abstract` is a kind of its own, with the slot `parameter`.

### `packages/types/src/vocabulary/features/methods/accessors/abstract-accessors/index.ts::AbstractAccessors`

The abstract-accessors feature: a signature names the parameter its setter takes, and an abstract class declares a getter or a setter that its derived classes write. TypeScript composes it.

### `packages/types/src/vocabulary/features/pattern-variables/pattern.ts::Pattern::Declaration`

The `Declaration` namespace of match expressions' patterns. Its `Variable`, `pattern.declaration.variable`, is a pattern that binds a `name`: rust's `mut x`, `ref x`, `ref mut x` and `x @ p` and python's `case p as x`, which rustc reads as one `PatKind::Binding` and syn as one `PatIdent`. Pattern matching adds the subpattern `pattern?`, rust's declarations add the binding's `mutable`, `byReference` and the borrow's `exclusive`, and declaration patterns add the `type` a type pattern tests.

### `packages/types/src/vocabulary/features/pointer-member-access/expression.ts::Expression`

The pointer-member-access expression of the vocabulary.

### `packages/types/src/vocabulary/features/pointer-member-access/expression.ts::Expression::Member`

The `Member` namespace of pointer member access: `expression.member.pointer` is a kind of its own. It is C#'s `p->x`.

### `packages/types/src/vocabulary/features/pointer-member-access/index.ts::PointerMemberAccess`

The pointer-member-access feature: a member read through a pointer. C# composes it.

### `packages/types/src/vocabulary/features/declarator-lists/declaration.ts::Declaration`

The declarator-lists declaration of the vocabulary.

### `packages/types/src/vocabulary/features/declarator-lists/constant-declarator-lists/declaration.ts::Declaration::Constant`

The constant declaration's member under constant declarator lists: `declarators`, the constants one declaration introduces together. In a Java interface's `int A = 1, B = 2;` each is a `declaration.variable`, as in a variable declaration; in Go's `const ( a = 1; b = 2 )` each is a `declaration.constant` of its own.

### `packages/types/src/vocabulary/features/declarator-lists/declaration.ts::Declaration::Variable`

The variable declaration's member under declarator lists: `declarators`, the variables one declaration introduces together, each a `declaration.variable` or a pattern binding (typescript's `let a = 1, b = 2`, Go's `var ( a = 1; b = 2 )`).

### `packages/types/src/vocabulary/features/declarator-lists/field-declarator-lists/declaration.ts::Declaration`

The field-declarator-lists declaration of the vocabulary.

### `packages/types/src/vocabulary/features/declarator-lists/field-declarator-lists/declaration.ts::Declaration::Member`

The `Member` namespace of field declarator lists. Its `Field` member adds `declarators` to `declaration.member.field`: the variables one field declaration introduces together, each a `declaration.variable` (Java's `int a, b = 1;`). The namespace declares no kind of its own.

### `packages/types/src/vocabulary/features/declarator-lists/field-declarator-lists/index.ts::FieldDeclaratorLists`

The field-declarator-lists feature: one field declaration that introduces several fields (Java's `int a, b = 1;`). It extends declarator lists and adds the `declarators` member of `declaration.member.field`. Java holds it, and on paper C#, C, C++ and Swift.

### `packages/types/src/vocabulary/features/declarator-lists/index.ts::DeclaratorLists`

The declarator-lists feature: one variable declaration that introduces several variables, each by its own declarator. It adds the `declarators` member of `declaration.variable`. Typescript, Go and Java hold it; JavaScript bindings, field declarator lists and constant declarator lists extend it.

### `packages/types/src/vocabulary/features/deferred-execution/statement.ts::Statement`

The deferred-execution statement of the vocabulary.

### `packages/types/src/vocabulary/features/deferred-execution/statement.ts::Statement::Defer`

The `statement.defer` node: a call run when the enclosing function returns (Go's `defer f()`), the call in `call`. It follows go/ast's `DeferStmt`.

### `packages/types/src/vocabulary/features/enum-conformance/declaration.ts::Declaration`

The enum-conformance declaration of the vocabulary.

### `packages/types/src/vocabulary/features/enum-conformance/declaration.ts::Declaration::Type`

The `Type` namespace of enum conformance. Its `Enum` member adds `implements` to `declaration.type.enum`: the interfaces an enum implements (Java's `enum E implements I`). The namespace declares no kind of its own.

### `packages/types/src/vocabulary/features/enum-conformance/index.ts::EnumConformance`

The enum-conformance feature: an enumeration declares the interfaces it implements. It extends interface conformance and enumerations, and adds the `implements` member of `declaration.type.enum`. Java holds it, and on paper Swift. C#'s enums name only an integral base type.

### `packages/types/src/vocabulary/features/enumerations/enum-underlying-types/declaration.ts::Declaration`

The enum-underlying-types declaration of the vocabulary.

### `packages/types/src/vocabulary/features/enumerations/enum-underlying-types/declaration.ts::Declaration::Type`

The `Type` namespace of enum underlying types: `declaration.type.enum` gains the slot `underlyingType`. It is the type its members are stored as (C#'s `enum E : byte`).

### `packages/types/src/vocabulary/features/enumerations/enum-underlying-types/index.ts::EnumUnderlyingTypes`

The enum-underlying-types feature: an enumeration names the type that holds its values. C# composes it.

### `packages/types/src/vocabulary/features/exception-specifications/declaration.ts::Declaration`

The exception-specifications declaration of the vocabulary.

### `packages/types/src/vocabulary/features/exception-specifications/declaration.ts::Declaration::Member`

The `Member` namespace of exception specifications. Its `Method` and `Constructor` members add `thrown`, the types after `throws` (Java's `void f() throws IOException`), as javac's `JCMethodDecl.thrown`. The namespace declares no kind of its own.

### `packages/types/src/vocabulary/features/exception-specifications/index.ts::ExceptionSpecifications`

The exception-specifications feature: the exception types a method or a constructor declares it may throw (Java's throws clause, Swift's typed throws). It adds the `thrown` member of `declaration.member.method` and `declaration.member.constructor`. Java holds it, and on paper Swift. C++'s dynamic exception specification isn't counted: C++17 removed it.

### `packages/types/src/vocabulary/features/exceptions/exception-filters/clause.ts::Clause`

The exception-filters clause of the vocabulary.

### `packages/types/src/vocabulary/features/exceptions/exception-filters/clause.ts::Clause::Catch`

The `clause.catch` members under exception filters: `clause.catch` gains the slot `guard`. The clause is taken only where the guard holds (C#'s `catch (E e) when (p)`).

### `packages/types/src/vocabulary/features/exceptions/exception-filters/index.ts::ExceptionFilters`

The exception-filters feature: a handler takes an exception only when a condition holds. C# composes it.

### `packages/types/src/vocabulary/features/exceptions/throw-expressions/expression.ts::Expression`

The throw-expressions expression of the vocabulary.

### `packages/types/src/vocabulary/features/exceptions/throw-expressions/expression.ts::Expression::Throw`

The `expression.throw` kind under throw expressions: `expression.throw` is a kind of its own, with the slot `expression`. It is C#'s `x ?? throw e`.

### `packages/types/src/vocabulary/features/exceptions/throw-expressions/index.ts::ThrowExpressions`

The throw-expressions feature: a throw stands where an expression does. C# composes it.

### `packages/types/src/vocabulary/features/explicit-fallthrough/index.ts::ExplicitFallthrough`

The explicit-fallthrough feature: a statement that ends a case by passing control to the next case's statements, where cases don't fall through on their own. It gates the path `statement.fallthrough`. Go holds it, and on paper Swift, whose pinned grammar reads `fallthrough` as a token ending a case rather than a statement node. C's fallthrough is implicit.

### `packages/types/src/vocabulary/features/explicit-fallthrough/statement.ts::Statement`

The explicit-fallthrough statement of the vocabulary.

### `packages/types/src/vocabulary/features/explicit-fallthrough/statement.ts::Statement::Fallthrough`

The `statement.fallthrough` node: Go's `fallthrough`, which passes control to the next case's statements. It holds no slot; go/ast holds it as a `BranchStmt` with `FALLTHROUGH`.

### `packages/types/src/vocabulary/features/go-declarations/declaration.ts::Declaration`

The go-declarations declaration of the vocabulary.

### `packages/types/src/vocabulary/features/go-declarations/declaration.ts::Declaration::Constant`

The constant declaration's members under Go's declarations: `names` and `values`, as the variable declaration's (Go's `const a, b = 1, 2`).

### `packages/types/src/vocabulary/features/go-declarations/declaration.ts::Declaration::Function`

The function declaration's member under Go's declarations: `results`, the function's result parameters, each a parameter whose name may be absent (Go's `func f() (int, error)`). It follows go/ast's `FuncType.Results`.

### `packages/types/src/vocabulary/features/go-declarations/declaration.ts::Declaration::Member`

The `Member` namespace of Go's declarations. Its `Method` member adds `results` to `declaration.member.method`, as the function's. Its `Field` member adds to `declaration.member.field` `names`, the field names declared together with one type (Go's `X, Y int`), and `tag`, the string literal after a struct field (Go's `` X int `json:"x"` ``, go/ast's `Field.Tag`). The namespace declares no kind of its own.

### `packages/types/src/vocabulary/features/go-declarations/declaration.ts::Declaration::Parameter`

The parameter's member under Go's declarations: `names`, the identifiers declared together with one type (Go's `func f(a, b int)`), as go/ast's `Field.Names`.

### `packages/types/src/vocabulary/features/go-declarations/declaration.ts::Declaration::Type`

The `Type` namespace of Go's declarations. Its `Definition` kind, `declaration.type.definition`, is a type definition, a new named type (Go's `type Celsius float64`): `name`, optional `typeParameters`, and the type it is defined as in `value`, as go/ast's `TypeSpec` without `Assign`. Its refinements `.public` and `.private` say whether the name starts with an upper-case letter, as a struct's do. Its `List` kind, `declaration.type.list`, is a type declaration with its specs in `declarators`, each a definition, an alias, a struct or an interface (Go's `type ( A int; B = C )`), as go/ast's `GenDecl`.

### `packages/types/src/vocabulary/features/go-declarations/declaration.ts::Declaration::TypeParameter`

The type parameter's member under Go's declarations: `names`, the type parameters declared together with one constraint (Go's `[K, V any]`).

### `packages/types/src/vocabulary/features/go-declarations/declaration.ts::Declaration::Variable`

The variable declaration's members under Go's declarations: `names`, the variables declared together, and `values`, one value for each (Go's `var a, b = 1, 2`), as go/ast's `ValueSpec{Names, Values}`. `nil`, `true` and `false` are predeclared names in Go and no keywords, so a `:=` may declare one of them. The parser can't tell such a name from the literal, so it stands in `names` as that literal.

### `packages/types/src/vocabulary/features/go-declarations/expression.ts::Expression`

The go-declarations expression of the vocabulary.

### `packages/types/src/vocabulary/features/go-declarations/expression.ts::Expression::Function`

The function literal's member under Go's declarations: `results`, its result parameters, as a function declaration's.

### `packages/types/src/vocabulary/features/go-declarations/index.ts::GoDeclarations`

The go-declarations feature: what Go's declarations hold that the other languages' don't. It gates the paths `declaration.type.definition` and `declaration.type.list`. It adds `results` to functions, methods, function literals and function types, `tag` to struct fields, and the identifier lists: `names` on parameters, type parameters, fields, variables and constants, and `values` on variables and constants, several names declared together with one type and a value for each (go/ast's `Field.Names` and `ValueSpec`).

### `packages/types/src/vocabulary/features/go-declarations/type.ts::Type`

The go-declarations type of the vocabulary.

### `packages/types/src/vocabulary/features/go-declarations/type.ts::Type::Expression::Function`

The function type's member under Go's declarations: `results`, its result parameters, as a function declaration's.

### `packages/types/src/vocabulary/features/go-expressions/expression.ts::Expression`

The go-expressions expression of the vocabulary.

### `packages/types/src/vocabulary/features/go-expressions/expression.ts::Expression::AnyWithType`

The union a slot takes where go/ast reads a type as an expression (`make([]int, n)`, `new(T)`, a conversion, a type switch's case values): an expression, or, where the map composes go-expressions, a type. Elsewhere the type arm is `Missing`, so other languages' slots stay expressions.

### `packages/types/src/vocabulary/features/go-expressions/expression.ts::Expression::Assignment`

The assignment's members under Go's expressions: `targets` and `values`, the lists of a tuple assignment (Go's `a, b = b, a`), always lists, as go/ast's `AssignStmt{Lhs, Rhs}`. Its `Compound` namespace holds `expression.assignment.compound.bitwise_and_not`, Go's `a &^= b`.

### `packages/types/src/vocabulary/features/go-expressions/expression.ts::Expression::Binary`

The `Binary` namespace of Go's expressions. Its `Bitwise` namespace holds `expression.binary.bitwise.and_not`, Go's bit clear `a &^ b` (go/ast's `AND_NOT`), which, as the other bitwise kinds, sets `operator` to never. The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/go-expressions/expression.ts::Expression::Collection`

The `Collection` namespace of Go's expressions. Its `Elided` kind, `expression.collection.elided`, is a composite literal written without its type inside another one (Go's `{1, 2}` in `[][]int{{1, 2}}`), its elements in `elements`; "elided" is the Go spec's word, and go/ast holds it as a `CompositeLit` with no type. Its `Map` member adds `type` to `expression.collection.map`, the type a map literal names.

### `packages/types/src/vocabulary/features/go-expressions/expression.ts::Expression::Slice`

The slice expression's members under Go's expressions: `object`, the operand sliced, and `capacity`, the third index of a full slice expression (Go's `a[1:2:3]`), as go/ast's `SliceExpr{X, Max}`.

### `packages/types/src/vocabulary/features/go-expressions/expression.ts::Expression::Unary`

The `Unary` namespace of Go's expressions. Its `Receive` kind, `expression.unary.receive`, is a receive from a channel (Go's `<-ch`), a unary expression whose operand is the channel. The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/go-expressions/index.ts::GoExpressions`

The go-expressions feature: what Go's expressions hold that the other languages' don't. It gates the paths `expression.collection.elided`, `expression.binary.bitwise.and_not`, `expression.assignment.compound.bitwise_and_not` and `expression.unary.receive`, and adds an assignment's `targets` and `values`, a slice's `object` and `capacity`, and a map literal's `type`.

### `packages/types/src/vocabulary/features/go-statements/clause.ts::Clause`

The go-statements clause of the vocabulary.

### `packages/types/src/vocabulary/features/go-statements/clause.ts::Clause::Case`

The `Case` namespace of Go's statements. Its `Select` kind, `clause.case.select`, is one case of a select statement: the send or receive it waits on in `communication` (absent for `default`), and the statements it runs in `statements`. It follows go/ast's `CommClause`.

### `packages/types/src/vocabulary/features/go-statements/index.ts::GoStatements`

The go-statements feature: what Go's statements hold that the other languages' don't. It gates the paths `statement.switch.type`, `statement.go`, `statement.select`, `clause.case.select` and `statement.send`, and the alias `declaration.type_switch`, and adds a return's `values` and a range loop's `key`, `value` and `define`. Goroutines, channels and `select` are Go's alone: Swift's concurrency is actors and `async`, and C++'s is coroutines.

### `packages/types/src/vocabulary/features/go-statements/statement.ts::Statement`

The go-statements statement of the vocabulary.

### `packages/types/src/vocabulary/features/go-statements/statement.ts::Statement::Go`

The `statement.go` node: a call run in a new goroutine (Go's `go f()`), the call in `call`. It follows go/ast's `GoStmt`.

### `packages/types/src/vocabulary/features/go-statements/statement.ts::Statement::Loop`

The `Loop` namespace of Go's statements. Its `ForEach` member adds to `statement.loop.for_each` a range clause's `key` and `value`, and the flag `define`, set when they're declared with `:=` (Go's `for k, v := range m`), as go/ast's `RangeStmt{Key, Value, Tok}`. The namespace declares no kind of its own.

### `packages/types/src/vocabulary/features/go-statements/statement.ts::Statement::Return`

The return statement's member under Go's statements: `values`, the results it returns, always a list (Go's `return a, b`), as go/ast's `ReturnStmt.Results`.

### `packages/types/src/vocabulary/features/go-statements/statement.ts::Statement::Select`

The `statement.select` node: a statement that waits on several channel operations (Go's `select`), its cases in `cases`, each a `clause.case.select`. It follows go/ast's `SelectStmt`.

### `packages/types/src/vocabulary/features/go-statements/statement.ts::Statement::Send`

The `statement.send` node: a value sent on a channel (Go's `ch <- v`), the channel in `channel` and the value in `value`. It follows go/ast's `SendStmt`.

### `packages/types/src/vocabulary/features/go-statements/statement.ts::Statement::Switch`

The `Switch` namespace of Go's statements. Its `Type` kind, `statement.switch.type`, is a type switch (Go's `switch v := x.(type)`), the bound name in `name`, as go/ast's `TypeSwitchStmt`. The name may be `nil`, `true` or `false`, as in a variable's `names`. Java's, C#'s and Swift's type cases are patterns instead. The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/go-types/index.ts::GoTypes`

The go-types feature: what Go's types hold that the other languages' don't. It gates the paths `type.expression.unary.underlying`, `type.declaration.interface` and `type.channel` with `.send_only` and `.receive_only`.

### `packages/types/src/vocabulary/features/go-types/type.ts::Type`

The go-types type of the vocabulary.

### `packages/types/src/vocabulary/features/go-types/type.ts::Type::Channel`

The `type.channel` node: a channel type (Go's `chan T`), its element type in `element`. Its refinements `.send_only` (`chan<- T`) and `.receive_only` (`<-chan T`) name the direction; a plain channel goes both ways. It follows go/ast's `ChanType`.

### `packages/types/src/vocabulary/features/go-types/type.ts::Type::Declaration`

The `Declaration` namespace of Go's types. Its `Interface` kind, `type.declaration.interface`, is an interface type written where a type stands (Go's `interface { M() }`), its methods in `members` and its embedded elements in `extends`, as go/ast's `InterfaceType`. Beneath `type`, the host's `declaration.type.interface` drops its repeated `type` segment.

### `packages/types/src/vocabulary/features/go-types/type.ts::Type::Expression`

The `Expression` namespace of Go's types, beneath `type.expression`. Its `Unary.Underlying` kind is an underlying-type term (Go's `~int`), the type in `type`, mirroring the host's unary expressions, as go/ast's `UnaryExpr` with `TILDE`.

### `packages/types/src/vocabulary/features/goto-statements/index.ts::GotoStatements`

The goto-statements feature: a jump to a labeled statement. It gates the path `statement.goto`. Go holds it, and on paper C#, C and C++.

### `packages/types/src/vocabulary/features/goto-statements/statement.ts::Statement`

The goto-statements statement of the vocabulary.

### `packages/types/src/vocabulary/features/goto-statements/statement.ts::Statement::Goto`

The `statement.goto` node: a jump to a label (Go's `goto L`), the label in `label`. It follows go/ast's `BranchStmt` with `GOTO`.

### `packages/types/src/vocabulary/features/java-declarations/declaration.ts::Declaration`

The java-declarations declaration of the vocabulary. A variable, a constant and a module take `attributes`, the annotations on them.

### `packages/types/src/vocabulary/features/java-declarations/declaration.ts::Declaration::Member`

The `Member` namespace of Java's declarations. `declaration.member.constructor.compact` is a record's compact constructor, which writes no parameters, with an access level (`.private`, `.protected.internal`, `.public`). A constructor gains `receiver`, a method `split` and the flags `strictfp` and `synchronized`, a field the flag `transient`, an enum constant its `arguments` and the `members` of its body, and an annotation interface's method (`declaration.member.method.signature`) its `defaultValue`. `split` counts the method's `attributes` written before its type parameters (`@B <T> @A int f()`), since no annotation's kind tells its place. The flags are named for javac's `Flags`. C# marks synchronization and serialization with attributes, so they are Java's alone.

### `packages/types/src/vocabulary/features/java-declarations/declaration.ts::Declaration::Parameter`

The `Parameter` namespace of Java's declarations. Its `Receiver` member adds `qualifier` to `declaration.parameter.receiver`: the enclosing class's name before `this` (Java's `Outer.this`), one identifier or qualified identifier, as javac holds it in one name expression. Its `Variadic` member adds `split` to `declaration.parameter.variadic`: how many of its `attributes` stand before the type, the others standing before the `...` (`@B String @A ... xs`).

### `packages/types/src/vocabulary/features/java-declarations/declaration.ts::Declaration::Type`

The `Type` namespace of Java's declarations. A class and an interface gain the flags `sealed`, `nonSealed` and `strictfp`, and `permitting`, the types after `permits`; a class nested in another gains `static`, and an enum `strictfp`. `declaration.type.interface.annotation` is an annotation interface (Java's `@interface`), with an access level (`.private`, `.protected.internal`, `.public`). C#'s `sealed` is Java's `final`, another fact, so Java's `sealed` is Java's alone.

### `packages/types/src/vocabulary/features/java-declarations/declaration.ts::Declaration::Variable`

The variable declaration's member under Java's declarations: `attributes`, the annotations on it.

### `packages/types/src/vocabulary/features/java-declarations/index.ts::JavaDeclarations`

The java-declarations feature: what Java's declarations hold that no other language in the feature matrix does. It gates the paths `declaration.member.constructor.compact` and `declaration.type.interface.annotation`, each with its access levels, and adds the flags `synchronized`, `transient`, `strictfp`, `sealed` and `nonSealed`, `permitting`, the `attributes` of variables, constants and modules, an enum constant's `arguments` and `members`, a constructor's `receiver` and the receiver's `qualifier`, an annotation method's `defaultValue`, and `split` where annotations stand in two places.

### `packages/types/src/vocabulary/features/java-expressions/expression.ts::Expression`

The java-expressions expression of the vocabulary.

### `packages/types/src/vocabulary/features/java-expressions/expression.ts::Expression::Call`

The `Call` namespace of Java's expressions. Its `Construct` member adds to `expression.call.construct` the `object` a creation is called on (Java's `outer.new Inner()`), the `attributes` on the created type and `members`, an anonymous class's body (Java's `new @A T() { … }`), as javac's `JCNewClass.encl` and `.def`. The namespace declares no kind of its own.

### `packages/types/src/vocabulary/features/java-expressions/expression.ts::Expression::Collection`

The member Java's expressions add to `expression.collection.list`: `attributes`, the annotations on the element type of a new array (`new @A int[3]`).

### `packages/types/src/vocabulary/features/java-expressions/index.ts::JavaExpressions`

The java-expressions feature: what Java's expressions hold that no other language in the feature matrix does. It adds an instance creation's `object`, `attributes` and `members`, an anonymous class's body, and the `attributes` on a new array's element type; C#'s anonymous types hold no class body.

### `packages/types/src/vocabulary/features/java-patterns/index.ts::JavaPatterns`

The java-patterns feature: a type pattern whose variable is final. It extends declaration patterns and gates the path `pattern.declaration.variable.constant`.

### `packages/types/src/vocabulary/features/java-patterns/pattern.ts::Pattern`

The java-patterns pattern of the vocabulary.

### `packages/types/src/vocabulary/features/java-patterns/pattern.ts::Pattern::Declaration`

The `Declaration` namespace of Java's patterns, beneath `pattern.declaration`. Its `Variable.Constant` kind, `pattern.declaration.variable.constant`, is a type pattern declared `final` (Java's `final String s`). The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/java-statements/index.ts::JavaStatements`

The java-statements feature: what Java's statements hold that no other language in the feature matrix does. It adds a try-with-resources' `handlers` and `finalizer`; C#'s `using` takes no catch.

### `packages/types/src/vocabulary/features/java-statements/statement.ts::Statement`

The java-statements statement of the vocabulary.

### `packages/types/src/vocabulary/features/java-statements/statement.ts::Statement::Resource`

The resource statement's members under Java's statements: `handlers`, its catch clauses, and `finalizer`, the statements of its `finally` block, named as the try statement's. Java's try-with-resources with a catch or a finally is a resource statement inside an ordinary try (JLS 14.20.3.2), so the resource scope holds them.

### `packages/types/src/vocabulary/features/lock-statements/index.ts::LockStatements`

The lock-statements feature: a block that runs while it holds an object's lock (Java's synchronized statement, C#'s lock statement). It gates the path `statement.lock`. Java holds it, and on paper C#.

### `packages/types/src/vocabulary/features/lock-statements/statement.ts::Statement`

The lock-statements statement of the vocabulary.

### `packages/types/src/vocabulary/features/lock-statements/statement.ts::Statement::Lock`

The `statement.lock` node: statements run while holding an object's monitor (Java's `synchronized (l) { … }`, C#'s `lock`), the object in `value` and the body in `statements`. It follows javac's `JCSynchronized`.

### `packages/types/src/vocabulary/features/map-types/index.ts::MapTypes`

The map-types feature: the type of a map from a key type to a value type (Go's map types, Swift's dictionary type). It gates the path `type.expression.collection.map`. Go holds it, and on paper Swift.

### `packages/types/src/vocabulary/features/map-types/type.ts::Type`

The map-types type of the vocabulary.

### `packages/types/src/vocabulary/features/map-types/type.ts::Type::Expression`

The `Expression` namespace of map types, beneath `type.expression`. Its `Collection.Map` kind is a map type (Go's `map[K]V`), its `key` and `value` types, as go/ast's `MapType`.

### `packages/types/src/vocabulary/features/methods/specialization/declaration.ts::Declaration::Member::Method`

`default` on a method: an implementation that another may replace. Rust writes it on an item of an impl (specialization), Java on a method of an interface. Neither language has it on a free function.

### `packages/types/src/vocabulary/features/methods/static-methods/declaration.ts::Declaration::Member::Method::Static`

A method that receives neither an instance nor its class (`declaration.member.method.static`): python's `@staticmethod`, typescript's `static` method, and rust's function with no receiver in an impl or a trait. Its `parameters` are every parameter it declares.

### `packages/types/src/vocabulary/features/methods/classes/final-classes/declaration.ts::Declaration`

The final-classes declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/classes/final-classes/declaration.ts::Declaration::Member`

The `Member` namespace of final classes. Its `Method` member adds the flag `final` to `declaration.member.method`: a method no subclass overrides. The namespace declares no kind of its own.

### `packages/types/src/vocabulary/features/methods/classes/final-classes/declaration.ts::Declaration::Type`

The `Type` namespace of final classes. Its `Class` member adds the flag `final` to `declaration.type.class`: a class no class extends. The namespace declares no kind of its own.

### `packages/types/src/vocabulary/features/methods/classes/final-classes/index.ts::FinalClasses`

The final-classes feature: a class no class extends, and a method no subclass overrides (Java's `final`, C#'s `sealed`, C++'s and Swift's `final`). It extends classes, as abstract classes does, and adds the flag `final` on `declaration.type.class` and `declaration.member.method`. Java holds it, and on paper C#, C++ and Swift. C#'s claim maps its `sealed` to `final`; `sealed` is no synonym, since Java's `sealed` is another fact.

### `packages/types/src/vocabulary/features/methods/classes/records/declaration.ts::Declaration`

The records declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/classes/records/declaration.ts::Declaration::Type`

The `Type` namespace of records. Its `Class.Record` kind, `declaration.type.class.record`, is a record (Java's `record P(int x, int y) { … }`), its components in `parameters`, as javac's record class holds them. The namespace declares no slots of its own.

### `packages/types/src/vocabulary/features/methods/classes/records/index.ts::Records`

The records feature: a class declared by its components, from which the language derives its fields, its canonical constructor and its accessors (Java's records, C#'s records). It extends classes and gates the path `declaration.type.class.record`. Java holds it, and on paper C#.

### `packages/types/src/vocabulary/features/methods/classes/static-classes/declaration.ts::Declaration`

The static-classes declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/classes/static-classes/declaration.ts::Declaration::Type`

The `Type` namespace of static classes: `declaration.type.class` gains the modifier `static`.

### `packages/types/src/vocabulary/features/methods/classes/static-classes/index.ts::StaticClasses`

The static-classes feature: a class that takes no instance of its own or of the class around it. C# and Java compose it.

### `packages/types/src/vocabulary/features/modules/java-modules/clause.ts::Clause`

The java-modules clause of the vocabulary.

### `packages/types/src/vocabulary/features/modules/java-modules/clause.ts::Clause::Module`

The `Module` namespace of Java's modules, beneath `clause.module`: the directives of a module declaration, each naming its module, package or service in `name`. `clause.module.requires` adds the flags `transitive` and `static`, as javac's `JCRequires`. `.exports` and `.opens` add `modules`, the optional `to` list of module names (javac's `moduleNames`). `.provides` adds `providers`, the `with` list of implementation types, at least one (javac's `implNames`). `.uses` holds `name` alone, as javac's `JCUses`.

### `packages/types/src/vocabulary/features/modules/java-modules/index.ts::JavaModules`

The java-modules feature: the directives of Java's module declarations, and the import of a whole module. It extends modules and gates the paths `clause.module.requires`, `.exports`, `.opens`, `.uses` and `.provides`, and `statement.import.module`.

### `packages/types/src/vocabulary/features/modules/java-modules/statement.ts::Statement`

The java-modules statement of the vocabulary: `Import.Module`, Java's `import module java.base;`, which imports every package the module named in `argument` exports.

### `packages/types/src/vocabulary/features/package-clauses/file.ts::File`

The file's member under package clauses: `package`, the name of the package the file belongs to (Go's `package main`, Java's `package a.b;`), as go/ast's `File.Name` and javac's compilation unit hold it.

### `packages/types/src/vocabulary/features/package-clauses/index.ts::PackageClauses`

The package-clauses feature: a source file names the package it belongs to. It adds the `package` member of `file`.

### `packages/types/src/vocabulary/features/python-declarations/declaration.ts::Declaration::Member`

The `Member` namespace of python's declarations. Its `Constructor` member adds `doc` to `declaration.member.constructor`: the docstring a constructor's body opens with, as a function's `doc` holds it.

### `packages/types/src/vocabulary/features/python-declarations/declaration.ts::Declaration::Parameter::AnyWithPattern`

The union a parameter list takes: a parameter, or, where the map composes python declarations, a pattern, since python's grammar reads a pattern where a parameter stands, as in the tuple parameter `def f((a, b)):`. Elsewhere the pattern arm is `Missing`, so the other languages' parameters stay parameters. Function, method, constructor, setter and lambda parameter lists take it.

### `packages/types/src/vocabulary/features/selection-initializers/index.ts::SelectionInitializers`

The selection-initializers feature: a statement an `if` or a `switch` runs before it tests, scoped to the statement (C++17's selection statements with initializer, Go's simple statement before the condition). It adds the `initializer` member of `statement.if` and `statement.switch`. Go holds it, and on paper C++.

### `packages/types/src/vocabulary/features/selection-initializers/statement.ts::Statement`

The selection-initializers statement of the vocabulary.

### `packages/types/src/vocabulary/features/selection-initializers/statement.ts::Statement::If`

The if statement's member under selection initializers: `initializer`, the simple statement before the condition (Go's `if v := f(); v > 0 {`), as go/ast's `IfStmt.Init`.

### `packages/types/src/vocabulary/features/selection-initializers/statement.ts::Statement::Switch`

The switch statement's member under selection initializers: `initializer`, the simple statement before the tag (Go's `switch v := f(); v {`), as go/ast's `SwitchStmt.Init`.

### `packages/types/src/vocabulary/features/switch-expressions/expression.ts::Expression`

The switch-expressions expression of the vocabulary.

### `packages/types/src/vocabulary/features/switch-expressions/expression.ts::Expression::Switch`

`expression.switch`: a switch that gives a value, the `value` it tests and its `cases`, the clauses `statement.switch` holds (Java's `return switch (i) { … };`), as javac's `JCSwitchExpression`. It is a kind of its own and no alias of the statement, since an arm that gives a value and an arm that runs statements are different forms.

### `packages/types/src/vocabulary/features/switch-expressions/index.ts::SwitchExpressions`

The switch-expressions feature: a switch that stands where an expression stands and yields a value (Java's, C#'s and Swift's switch expressions). It gates the path `expression.switch`. Java holds it, and on paper C# and Swift.

### `packages/types/src/vocabulary/features/valued-breaks/index.ts::ValuedBreaks`

The valued-breaks feature: a `break` that carries a value out of the construct it leaves (rust's `break 'a v`, Java's `yield v`). It adds the `expression` member of `statement.break`. Valued blocks extends it.

### `packages/types/src/vocabulary/features/valued-breaks/statement.ts::Statement`

The valued-breaks statement of the vocabulary.

### `packages/types/src/vocabulary/features/valued-breaks/statement.ts::Statement::Break`

The break statement's member under valued breaks: `expression`, the value the break carries out of the block, loop or switch expression it leaves.

### `packages/types/src/vocabulary/features/volatile-fields/declaration.ts::Declaration`

The volatile-fields declaration of the vocabulary.

### `packages/types/src/vocabulary/features/volatile-fields/declaration.ts::Declaration::Member`

The `Member` namespace of volatile fields. Its `Field` member adds the flag `volatile` to `declaration.member.field`. The namespace declares no kind of its own.

### `packages/types/src/vocabulary/features/volatile-fields/index.ts::VolatileFields`

The volatile-fields feature: a field every thread reads and writes through memory, never through a cached copy (Java's and C#'s volatile fields). It adds the flag `volatile` on `declaration.member.field`. Java holds it, and on paper C#. C's and C++'s `volatile` is a type qualifier, another fact.

### `packages/types/src/vocabulary/features/declarator-lists/constant-declarator-lists/index.ts::ConstantDeclaratorLists`

The constant-declarator-lists feature: one constant declaration that introduces several constants, each by its own declarator (C#'s constant declarators, Go's const groups, a Java interface's constants). It extends declarator lists and adds the `declarators` member of `declaration.constant`. Go and Java hold it, and on paper C# and C++. C reads its `const` declarations as `declaration.variable.constant`; python's and rust's constants declare one name; typescript holds no `declaration.constant`, so the member stays out of declarator lists, which typescript composes.

### `packages/types/src/vocabulary/features/declarator-lists/constant-declarator-lists/declaration.ts::Declaration`

The constant-declarator-lists declaration of the vocabulary.

### `packages/types/src/vocabulary/features/javascript-statements/index.ts::JavaScriptStatements`

The statements JavaScript alone holds among the vocabulary's languages: the `for…in` loop that enumerates an object's keys, `statement.loop.for_each.enumerate`. `JavaScriptFeatures` composes it, so typescript has it.

### `packages/types/src/vocabulary/features/javascript-statements/statement.ts::Statement::Loop::ForEach::Enumerate`

`for (k in o)`: the for-each loop over an object's enumerable keys, ECMA-262's enumerate iteration kind. A refinement of `statement.loop.for_each` with no slot of its own: it holds the loop's `target` and `iterable`, and `for…of` stays `statement.loop.for_each`. Typescript's claim picks it by the loop's `in` operator.

### `packages/types/src/vocabulary/features/multiway-branch/clause.ts::Clause::Case::Label::Default`

The `default` label of a switch case. `default:` is a `clause.case.switch` like `case 1:`, its `labels` holding this label, so one case shape serves both; the other labels a case holds are the expressions, types or patterns themselves, unwrapped. It holds no slot and is a text path (listed in `TextPaths`), so a read states it as its text: `default:` reads `labels: ['default']`. Typescript reads it from the `default` token its layer aliases to `default_case_label` in `switch_default`'s `labels` field.

### `packages/types/src/vocabulary/features/python-statements/element.ts::Element::Resource`

One resource of a `statement.resource`, held in its `resources` list: python's `open(f) as fh` in `with open(f) as fh, g():`. `value` is the expression whose context the statement enters, and `target`, when present, what `as` binds it to.

### `packages/types/src/vocabulary/features/constructor-patterns/pattern.ts::Pattern::Expression::Call::Construct`

A pattern that matches a value a constructor built and destructures it: rust's `S { a: p }` and `S(a, b)`, java's record pattern. `type` names the constructor, the positional subpatterns are `arguments` and the named ones `fields` (each a `pattern.element.struct.field`). Rust's braced and parenthesized forms are two kinds of this one path: the build takes the braced form for `fields` and the parenthesized one for `arguments`, so `m::S {}` (`fields: []`) and `m::S()` (`arguments: []`) each rebuild as themselves.

### `packages/types/src/vocabulary/features/switch-patterns/index.ts::SwitchPatterns`

Switch patterns: a switch case labelled by a pattern the value matches, with an optional guard. Its labels are the patterns themselves, held in `clause.case.switch`'s `labels`; the feature adds the case's `guard`, as javac's `CaseTree.getGuard()` holds it on the case.

### `packages/types/src/vocabulary/features/switch-patterns/clause.ts::Clause`

The clauses switch patterns add members to: `Clause.Case.Switch`, whose case gains an optional `guard`, the expression a matched pattern must also satisfy.

### `packages/types/src/vocabulary/features/java-statements/clause.ts::Clause`

The clauses Java's statements add. `clause.case.switch.rule` is the arrow form `case 1 -> f();` of a switch case, a refinement of `clause.case.switch`: the statements its arm runs are its `statements`, and `body` is only the expression of an arm that gives a value. `clause.catch` gains the `attributes` and the flag `final` of the parameter it declares.

### `packages/types/src/vocabulary/features/resource-management/disposable-declarations/index.ts::DisposableDeclarations`

Disposable declarations: a binding disposed of when its scope exits, JavaScript's `using` and `await using`. It adds the `disposable` and `async` flags to `declaration.variable`, as tsc's `Using` and `AwaitUsing` declaration flags hold them.

### `packages/types/src/vocabulary/features/resource-management/disposable-declarations/declaration.ts::Declaration`

The declarations disposable declarations add flags to: `Declaration.Variable`, which gains `disposable` and `async`.

### `packages/types/src/vocabulary/features/resource-management/disposable-declarations/declaration.ts::Declaration::Variable`

The variable declaration's flags under disposable declarations. `disposable` marks a `using` binding and is set on every one; `async` marks `await using`, which is disposable too (tsc's `AwaitUsing = Const | Using`). Each flag sits on the token that says it, so `using x` reads `[disposable]` and `await using x` reads `[disposable, async]`, in a statement, a `for…of` head and a counted loop's initializer alike.

### `packages/types/src/vocabulary/features/parametric-polymorphism/generic-function-types/type.ts::Type`

The generic-signatures type namespace: the type kinds the generic-signatures feature adds slots to.

### `packages/types/src/vocabulary/features/parametric-polymorphism/generic-function-types/type.ts::Type::Expression::Function`

A function type's `typeParameters`: the type parameters and lifetimes a generic function type declares. The slot sits in generic-signatures rather than parametric-polymorphism, so a grammar that composes parametric polymorphism without generic signatures, as python does, holds no such slot.

### `packages/types/src/vocabulary/features/type-annotations/primitive-types/index.ts::PrimitiveTypes`

The primitive-types vocabulary feature: the boolean type and the floating type built into a language, `type.primitive.boolean`, `type.primitive.floating` and `type.primitive.floating.float64`. It covers a type a keyword names, java's `double`, and one a predeclared name does in a type position, rust's `f64`, so a consumer reads both under one path. Typescript, java and rust compose it. The string and character types and the sized numbers are features of their own, since typescript has one number type of no stated size and java has no built-in string type. `type.primitive` itself and `type.primitive.never` belong to static types.

### `packages/types/src/vocabulary/features/type-annotations/primitive-types/index.ts::PrimitiveTypes::primitive-types`

The `primitive-types` feature key of the primitive-types vocabulary.

### `packages/types/src/vocabulary/features/type-annotations/primitive-types/type.ts::Type`

The primitive-types type namespace: the text paths under `type.primitive` that every language composing the feature claims.

### `packages/types/src/vocabulary/features/type-annotations/primitive-string-types/index.ts::PrimitiveStringTypes`

The primitive-string-types vocabulary feature: a string type built into the language, `type.primitive.string`. Typescript and rust compose it. Java doesn't: its `String` is a class of the library, so the name reads as `identifier`, though java has string literals. It extends type annotations and no other primitive feature, because a language can have a string type without the character type or the sized numbers.

### `packages/types/src/vocabulary/features/type-annotations/primitive-string-types/index.ts::PrimitiveStringTypes::primitive-string-types`

The `primitive-string-types` feature key of the primitive-string-types vocabulary.

### `packages/types/src/vocabulary/features/type-annotations/primitive-string-types/type.ts::Type`

The primitive-string-types type namespace: the string type's text path.

### `packages/types/src/vocabulary/features/type-annotations/primitive-character-types/index.ts::PrimitiveCharacterTypes`

The primitive-character-types vocabulary feature: a type of single characters built into the language, `type.primitive.character`. Java and rust compose it. It extends type annotations and no other primitive feature. Its literals are the characters feature's, since a language can have one and not the other.

### `packages/types/src/vocabulary/features/type-annotations/primitive-character-types/index.ts::PrimitiveCharacterTypes::primitive-character-types`

The `primitive-character-types` feature key of the primitive-character-types vocabulary.

### `packages/types/src/vocabulary/features/type-annotations/primitive-character-types/type.ts::Type`

The primitive-character-types type namespace: the character type's text path.

### `packages/types/src/vocabulary/features/type-annotations/primitive-object-types/index.ts::PrimitiveObjectTypes`

The primitive-object-types feature: a built-in type that every object is of. C# and TypeScript compose it.

### `packages/types/src/vocabulary/features/type-annotations/primitive-object-types/type.ts::Type`

The primitive-object-types type of the vocabulary.

### `packages/types/src/vocabulary/features/type-annotations/primitive-object-types/type.ts::Type::Primitive`

The `Primitive` namespace of primitive object types: `type.primitive.object` is read as its text.

### `packages/types/src/vocabulary/features/type-annotations/primitive-types/primitive-sized-number-types/index.ts::PrimitiveSizedNumberTypes`

The primitive-sized-number-types vocabulary feature: the numbers of a stated size built into a language, `type.primitive.floating.float32` and the 8, 16, 32 and 64-bit refinements of `type.primitive.integral`. It extends primitive types, whose `floating` the 32-bit type refines, and primitive integer types, whose `integral` the others refine. Java and rust compose it. Typescript doesn't, since its one number type states no size.

### `packages/types/src/vocabulary/features/type-annotations/primitive-types/primitive-sized-number-types/index.ts::PrimitiveSizedNumberTypes::primitive-sized-number-types`

The `primitive-sized-number-types` feature key of the primitive-sized-number-types vocabulary.

### `packages/types/src/vocabulary/features/type-annotations/primitive-types/primitive-sized-number-types/type.ts::Type`

The primitive-sized-number-types type namespace: the 32-bit floating type and the integers up to 64 bits.

### `packages/types/src/vocabulary/features/type-annotations/primitive-types/primitive-integer-types/index.ts::PrimitiveIntegerTypes`

The primitive-integer-types vocabulary feature: an integer type of no stated size built into a language, `type.primitive.integral` (python's `int`, Go's `int` and `uint`). It extends primitive types, and the sized number types extend it.

### `packages/types/src/vocabulary/features/type-annotations/primitive-types/primitive-integer-types/type.ts::Type`

The primitive-integer-types type namespace: the integer's text path, which takes the `unsigned` modifier that Go's `uint` and rust's `u8` set.

### `packages/types/src/vocabulary/features/type-annotations/primitive-types/primitive-sized-number-types/primitive-pointer-sized-integer-types/index.ts::PrimitivePointerSizedIntegerTypes`

The primitive-pointer-sized-integer-types vocabulary feature: the integers as wide as a pointer built into a language, `type.primitive.integral.size`. It extends the sized number types, whose `integral` it refines. Rust composes it, for `isize` and `usize`. It is apart from the wide integers because a language can have one and not the other: C# has `nint` and no 128-bit keyword.

### `packages/types/src/vocabulary/features/type-annotations/primitive-types/primitive-sized-number-types/primitive-pointer-sized-integer-types/index.ts::PrimitivePointerSizedIntegerTypes::primitive-pointer-sized-integer-types`

The `primitive-pointer-sized-integer-types` feature key of the primitive-pointer-sized-integer-types vocabulary.

### `packages/types/src/vocabulary/features/type-annotations/primitive-types/primitive-sized-number-types/primitive-pointer-sized-integer-types/type.ts::Type`

The primitive-pointer-sized-integer-types type namespace: the pointer-sized integer's text path.

### `packages/types/src/vocabulary/features/type-annotations/primitive-types/primitive-sized-number-types/primitive-wide-integer-types/index.ts::PrimitiveWideIntegerTypes`

The primitive-wide-integer-types vocabulary feature: the 128-bit integers built into a language, `type.primitive.integral.int128`. It extends the sized number types, whose `integral` it refines. Rust composes it, for `i128` and `u128`.

### `packages/types/src/vocabulary/features/type-annotations/primitive-types/primitive-sized-number-types/primitive-wide-integer-types/index.ts::PrimitiveWideIntegerTypes::primitive-wide-integer-types`

The `primitive-wide-integer-types` feature key of the primitive-wide-integer-types vocabulary.

### `packages/types/src/vocabulary/features/type-annotations/primitive-types/primitive-sized-number-types/primitive-wide-integer-types/type.ts::Type`

The primitive-wide-integer-types type namespace: the 128-bit integer's text path.

### `packages/types/src/vocabulary/features/type-annotations/systems-types/bare-trait-objects/index.ts::BareTraitObjects`

The bare-trait-objects vocabulary feature: a trait object written without `dyn`, which rustc still parses (`TraitObjectSyntax::None`). It extends systems types, and only rust composes it.

### `packages/types/src/vocabulary/features/type-annotations/systems-types/bare-trait-objects/index.ts::BareTraitObjects::bare-trait-objects`

The `bare-trait-objects` feature key of the bare-trait-objects vocabulary.

### `packages/types/src/vocabulary/features/type-annotations/systems-types/bare-trait-objects/type.ts::Type`

The bare-trait-objects type namespace: the type kinds the bare-trait-objects feature defines.

### `packages/types/src/vocabulary/features/type-annotations/systems-types/bare-trait-objects/type.ts::Type::Dynamic`

The trait-object namespace under bare-trait-objects, which holds the bare refinement of `type.dynamic`.

### `packages/types/src/vocabulary/features/type-annotations/systems-types/bare-trait-objects/type.ts::Type::Dynamic::Bare`

The `type.dynamic.bare` node: a trait object written without `dyn`. It holds the same `bounds` as `type.dynamic`. Rust's `B + Send` reads it, and so does a `?Sized` alone in a type position, which rustc reads as a trait object of that one bound. It is a refinement, not a spelling, because the bare form is one the language offers and rustc's AST keeps the difference, as with turbofish.

### `packages/types/src/vocabulary/features/destructuring/tuple-patterns/pattern.ts::Pattern::Expression::Parenthesized`

The `pattern.expression.parenthesized` node: a pattern in parentheses, which binds as the pattern inside it does. It holds one `pattern`. Rust's `(p)` reads it, as rustc's `PatKind::Paren` holds it, and so does python's, in a case clause and on a target, while `(p,)` is a one-element `pattern.expression.collection.tuple`; the two bind differently, since with `t: (u8,)` the pattern `(a)` binds `a` to the whole tuple and `(b,)` binds `b` to its `u8`.

### `packages/types/src/vocabulary/features/key-value-patterns/pattern.ts::Pattern::Element::Pair`

The `pattern.element.pair` node: one entry of a pattern that matches by key, binding what it finds under `key` to the pattern in `value`. Typescript's `{ a: x }` in a destructuring pattern reads it, and so does python's `"a": x` in a mapping pattern, `case {"a": x}:`, which holds its pairs as a dict expression holds its own. It belongs to the key-value-pairs feature, which python composes, rather than to destructuring. Its key takes `V.Pattern.AnyWithExpression | string`, as its value does, so python's number keys, negative or complex, fit without a slot whose type spells kinds of two sub-grammars.

### `packages/types/src/vocabulary/features/labeled-statements/index.ts::LabeledStatements`

The labeled-statements feature: a statement named by a label, for `break` and `continue` to name. C#, Go, Java and JavaScript compose it.

### `packages/types/src/vocabulary/features/labeled-statements/statement.ts::Statement`

The labeled-statements statement of the vocabulary.

### `packages/types/src/vocabulary/features/labeled-statements/statement.ts::Statement::Labeled`

The `statement.labeled` kind under labeled statements: `statement.labeled` is a kind of its own, with the slots `body` and `label`. It is `done: f();`, a statement a jump may name.

### `packages/types/src/vocabulary/features/modules/javascript-modules/clause.ts::Clause::Import::Attributes::Legacy`

The `clause.import.attributes.legacy` node: an import attribute clause written with `assert` where the current form writes `with`, as in `import j from './a.json' assert { type: 'json' };`. It holds the same `elements` as `clause.import.attributes`. tsc still parses the older keyword, keeps which one was written, and reports that `with` replaced it (TS2880), so a reread source keeps its keyword.

### `packages/types/src/vocabulary/features/modules/javascript-modules/declaration.ts::Declaration::Export`

The `declaration.export` node: a name a module exports. It is a kind of its own, so the generated names of its two refinements keep the word: a specifier of an export is `specifier_export_declaration`, one of an import `specifier_import_declaration`.

### `packages/types/src/vocabulary/features/modules/javascript-modules/declaration.ts::Declaration::Export::Namespace`

The `declaration.export.namespace` node: `* as ns` in `export * as ns from "m"`, one exported `name` for everything the other module exports.

### `packages/types/src/vocabulary/features/modules/javascript-modules/declaration.ts::Declaration::Export::Specifier`

The `declaration.export.specifier` node: one name between the braces of an export. `name` is the name it exports. What stands before `as` is `local` where the name is this module's own, `export { a as b }`, and `export` where it is a name the other module exports, `export { a as b } from "m"`; both are absent when the name isn't changed.

### `packages/types/src/vocabulary/features/modules/javascript-modules/declaration.ts::Declaration::Import::Alias`

Typescript's `import x = …`, tsc's `ImportEqualsDeclaration`: it declares `name` in the file. `import x = A.B` holds what `A.B` reaches in `path`, a namespace, a class, an enum or a value, so its kind varies. `import x = require('m')` holds the module it loads in `module`, and may be type-only.

### `packages/types/src/vocabulary/features/modules/javascript-modules/declaration.ts::Declaration::Import::Clause`

The `declaration.import.clause` node: what a typescript import statement declares, tsc's `ImportClause`. `name` is the default import's, as in `import x from 'm'`, and `specifiers` holds the named imports or the one namespace import beside it.

### `packages/types/src/vocabulary/features/modules/import-bindings/declaration.ts::Declaration::Import`

The `declaration.import` kind: a name an import declares in its file. Every form refines it (a specifier, a namespace, typescript's clause and alias, rust's `extern crate`), so one guard tells an imported name from any other declaration. It holds nothing of its own. A wildcard declares no name, so it is `clause.import.wildcard`, outside this kind.

### `packages/types/src/vocabulary/features/modules/import-aliases/declaration.ts::Declaration::Import::Specifier`

The `declaration.import.specifier` node: one export or one item, imported under `name`. The other side is absent where the source writes no rename, so `name` is then the name as written. It is named for what it reaches: `export` is another module's export, as in typescript's `{ a as b }` and python's `from m import a as b`, and `path` is an item a qualified path reaches, as in rust's `use a::b as c`. No language has both, so named imports hold the first and import trees the second.

### `packages/types/src/vocabulary/features/modules/namespace-imports/declaration.ts::Declaration::Import::Namespace`

The `declaration.import.namespace` node: a whole module bound to one name, as in typescript's `* as ns`, python's `import a.b as c` and go's `import f "fmt"`. `module` is the module where the binding itself names it, in a grammar that composes import lists; typescript's sits on the statement. `name` is absent where go writes none, since the package then declares its own name.

### `packages/types/src/vocabulary/features/modules/namespace-imports/index.ts::NamespaceImports`

The feature of a grammar that binds a whole module to one name, after tsc's `NamespaceImport`. Go, python and typescript compose it.

### `packages/types/src/vocabulary/features/modules/path-aliases/declaration.ts::Declaration`

The path-aliases declaration of the vocabulary.

### `packages/types/src/vocabulary/features/modules/path-aliases/declaration.ts::Declaration::Import`

The `Import` namespace of path aliases: `declaration.import.package` is a kind of its own, with the slots `module` and `name`; `declaration.import.specifier` gains the slot `path`. It is what the alias stands for (C#'s `using X = A.B;`).

### `packages/types/src/vocabulary/features/modules/import-aliases/named-imports/index.ts::NamedImports`

The feature of a grammar that imports the exports of a module by name, each under its own name or another. Typescript and python compose it. Rust renames an import too, but what it renames is an item a path reaches, so it composes import aliases and import trees instead.

### `packages/types/src/vocabulary/features/modules/import-aliases/named-imports/declaration.ts::Declaration::Import::Specifier`

The specifier's `export` under named imports: the name of the module's export, set where the source renames it, as in typescript's `{ a as b }` and python's `from m import a as b`.

### `packages/types/src/vocabulary/features/modules/import-aliases/named-imports/statement.ts::Statement::Import`

The import statement's `module` under named imports: the module whose exports the statement names. It is restated by python's `statement.import.from`, so python shows it on a plain `import a` as well, where nothing fills it.

### `packages/types/src/vocabulary/features/modules/namespace-imports/import-lists/index.ts::ImportLists`

The feature of a grammar whose one import statement lists several modules, python's `import a, b as c` and go's `import ( … )`, so that each binding names its own module. Typescript has namespace imports without it, since its statement names the one module.

### `packages/types/src/vocabulary/features/modules/namespace-imports/import-lists/statement.ts::Statement`

The import statement's member under import lists: `names`, the bindings it lists, each a namespace, a specifier, a wildcard or a module's name, which stands for itself.

### `packages/types/src/vocabulary/features/modules/namespace-imports/import-lists/declaration.ts::Declaration::Import::Namespace`

The namespace binding's `module` under import lists: the module this binding loads, beside the other bindings of the same statement.

### `packages/types/src/vocabulary/features/modules/import-paths/statement.ts::Statement::Import`

The import statement's `argument` under import trees: the one tree a rust `use` declares, a path, a renamed item, a list or a wildcard.

### `packages/types/src/vocabulary/features/modules/path-aliases/declaration.ts::Declaration::Import::Specifier`

The specifier's `path` under import trees: the item a qualified path reaches, set where the source renames it, as in rust's `use a::b as c`.

### `packages/types/src/vocabulary/features/modules/path-aliases/index.ts::PathAliases`

The path-aliases feature: an import gives a path a name of its own, or takes in a whole package by its name. C# and Rust compose it.

### `packages/types/src/vocabulary/features/modules/javascript-modules/statement.ts::Statement::Export::Assignment`

The `statement.export.assignment` node: a statement that exports a value, `export default x;` or, with `equals`, `export = x;`. It is one kind, as tsc's `ExportAssignment` is.

### `packages/types/src/vocabulary/features/modules/javascript-modules/statement.ts::Statement::Import`

The import statement's slots under javascript modules: `importClause`, the names it declares, and `attributes`, the import attributes after its module.

### `packages/types/src/vocabulary/features/modules/lazy-imports/statement.ts::Statement::Import`

The `lazy` mark on python's `lazy import json` and `lazy from json import dumps`: the module is loaded when one of the names is first used. Python's compiler takes it at the top level of a module only, and not before `import *`; its parser, and so our grammar, takes it at every import.

### `packages/types/src/vocabulary/features/modules/type-only-imports/declaration.ts::Declaration::Export::Specifier`

`typeOnly` on an export specifier, `export { type T }`: the name is exported as a type alone.

### `packages/types/src/vocabulary/features/modules/type-only-imports/declaration.ts::Declaration::Import::Alias`

The `typeOnly` mark on typescript's `import type x = require('m')`. tsc refuses it on `import type x = A.B` (TS1392), and so does the grammar.

### `packages/types/src/vocabulary/features/go-declarations/clause.ts::Clause::Import::Wildcard`

The wildcard's `module` under go declarations: go's `import . "fmt"` names the module in the binding itself, where python's statement names it and rust's wildcard holds a `path`.

### `packages/types/src/vocabulary/features/modules/type-only-imports/declaration.ts::Declaration::Import::Specifier`

The `typeOnly` mark on an import specifier, typescript's `import { type A }`: the name is used only as a type, and is erased at run time.

### `packages/types/src/vocabulary/features/type-annotations/ambient-declarations/declaration.ts::Declaration::Import::Alias`

Import aliases under ambient declarations: the `ambient` flag says an alias was written after `declare`, as in `declare import A = N.B;`. Typescript's grammar parses that form, while tsc refuses it (TS1079, a `declare` modifier on an import declaration); the flag keeps what the source wrote so a reread source renders unchanged.

### `packages/types/src/vocabulary/features/type-annotations/ambient-declarations/declaration.ts::Declaration::Module`

Module declarations under ambient declarations: the `ambient` flag says a module was declared with `declare`, as typescript's `declare namespace N {}` is, stating its shape without emitting it. Its `Global` refinement is `declare global { … }`.

### `packages/types/src/vocabulary/features/type-annotations/ambient-declarations/declaration.ts::Declaration::Module::Global`

The `declaration.module.global` node: typescript's `declare global { … }`, which adds declarations to the global scope from inside a module. It holds the `statements` of its block, as a module does. It refines `declaration.module` because tsc reads it as a module declaration named `global` and flagged as a global augmentation.

### `packages/types/src/vocabulary/features/type-annotations/ambient-declarations/declaration.ts::Declaration::Type::Class`

Class declarations under ambient declarations: the `ambient` flag says a class was declared with `declare`, as in typescript's `declare class C {}`, which states its shape without emitting it.

### `packages/types/src/vocabulary/features/type-annotations/ambient-declarations/declaration.ts::Declaration::Type::Enum`

Enum declarations under ambient declarations: the `ambient` flag says an enum was declared with `declare`, as in typescript's `declare enum E { A }`, whose members exist at run time though no code for them is emitted.

### `packages/types/src/vocabulary/features/type-annotations/ambient-declarations/declaration.ts::Declaration::Type::Interface`

Interface declarations under ambient declarations: the `ambient` flag says an interface was written with `declare`, as in typescript's `declare interface I {}`. An interface emits nothing either way, so the flag records only what the source wrote.

### `packages/types/src/vocabulary/features/type-annotations/ambient-declarations/declaration.ts::Declaration::Type::TypeAlias`

Type alias declarations under ambient declarations: the `ambient` flag says an alias was written with `declare`, as in typescript's `declare type T = number;`. An alias emits nothing either way, so the flag records only what the source wrote.

### `packages/types/src/vocabulary/features/type-annotations/ambient-declarations/declaration.ts::Declaration::Variable`

Variable declarations under ambient declarations: the `ambient` flag says a variable was declared with `declare`, as in typescript's `declare const x: number;`, which states that it exists without giving it a value.

### `packages/types/src/vocabulary/features/type-annotations/annotated-function-expressions/expression.ts::Expression`

The annotated-function-expressions expression of the vocabulary.

### `packages/types/src/vocabulary/features/function-expressions/function-expression-parameters/expression.ts::Expression::Function`

The `expression.function` members under function expression parameters: `parameters`, required.

### `packages/types/src/vocabulary/features/function-expressions/function-expression-parameters/index.ts::FunctionExpressionParameters`

The function-expression-parameters feature: a function expression always writes its parameter list, empty or not. JavaScript and Go compose it. C# doesn't: `delegate { }` leaves the list out and converts to a delegate of any parameters, while `delegate() { }` takes none, so its `parameters` read `undefined` for the first and an empty list for the second.

### `packages/types/src/vocabulary/features/type-annotations/annotated-function-expressions/expression.ts::Expression::Function`

The `expression.function` members under annotated function expressions: `expression.function` gains the slot `returnType`.

### `packages/types/src/vocabulary/features/type-annotations/annotated-function-expressions/index.ts::AnnotatedFunctionExpressions`

The annotated-function-expressions feature: the type a function expression returns. TypeScript composes it.

### `packages/types/src/vocabulary/features/methods/accessors/auto-accessors/declaration.ts::Declaration::Member::Property`

The `declaration.member.property` node: a property whose getter and setter the language writes over a field it keeps, typescript's `accessor x = 1`. It holds the `name` and the initial `value`; type annotations add its `type`, and access levels are kept in its path. A getter or a setter written out is an accessor (`declaration.member.accessor`), and a plain class field a `declaration.member.field`.

### `packages/types/src/vocabulary/features/methods/accessors/auto-accessors/index.ts::AutoAccessors`

The auto-accessors vocabulary feature: properties declared without writing their getter and setter. It defines `declaration.member.property`. It extends accessors, and accessor signatures extend it, since the property's signature forms are theirs. Python composes accessors and writes every one of them out, so it composes accessors alone.

### `packages/types/src/vocabulary/features/methods/accessors/events/declaration.ts::Declaration`

The events declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/accessors/events/declaration.ts::Declaration::Member`

The `Member` namespace of events: `declaration.member.event` is a kind of its own, with the slots `accessors`, `attributes`, `name` and `type` and the modifiers `static` and `accessLevel`; `declaration.member.field.event` is a kind of its own, with the slot `declarators`; `declaration.member.accessor.adder` is a kind of its own, with the slots `attributes` and `statements` and the modifier `accessLevel`; `declaration.member.accessor.adder.signature` is a kind of its own; `declaration.member.accessor.remover` is a kind of its own, with the slots `attributes` and `statements` and the modifier `accessLevel`; `declaration.member.accessor.remover.signature` is a kind of its own. `event` is C#'s `event F E { add { … } remove { … } }`, and `field.event` is one without accessors (`event F E;`).

### `packages/types/src/vocabulary/features/methods/accessors/events/index.ts::Events`

The events feature: a member that others add their handlers to. C# composes it.

### `packages/types/src/vocabulary/features/methods/accessors/indexers/declaration.ts::Declaration`

The indexers declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/accessors/indexers/declaration.ts::Declaration::Member`

The `Member` namespace of indexers: `declaration.member.index` is a kind of its own, with the slots `accessors`, `attributes`, `parameters` and `type` and the modifier `accessLevel`. It is C#'s `int this[int i] { get; }`.

### `packages/types/src/vocabulary/features/methods/accessors/indexers/index.ts::Indexers`

The indexers feature: a member read and written by an index. C# composes it.

### `packages/types/src/vocabulary/features/methods/accessors/named-accessors/declaration.ts::Declaration`

The named-accessors declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/accessors/named-accessors/declaration.ts::Declaration::Member`

The `Member` namespace of named accessors: `declaration.member.accessor.getter` gains the slot `name`; `declaration.member.accessor.setter` gains the slots `name` and `parameter`.

### `packages/types/src/vocabulary/features/methods/accessors/named-accessors/index.ts::NamedAccessors`

The named-accessors feature: an accessor states the name of the property it reads or writes, and a setter the parameter it takes. JavaScript and Python compose it.

### `packages/types/src/vocabulary/features/methods/accessors/property-accessors/declaration.ts::Declaration`

The property-accessors declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/accessors/property-accessors/declaration.ts::Declaration::Member`

The `Member` namespace of property accessors: `declaration.member.property` gains the slot `accessors`.

### `packages/types/src/vocabulary/features/methods/accessors/property-accessors/index.ts::PropertyAccessors`

The property-accessors feature: a property holds its accessors in one body. C# composes it.

### `packages/types/src/vocabulary/features/methods/classes/abstract-classes/abstract-fields/declaration.ts::Declaration`

The abstract-fields declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/classes/abstract-classes/abstract-fields/declaration.ts::Declaration::Member`

The `Member` namespace of abstract fields: `declaration.member.field` gains the modifier `abstract`.

### `packages/types/src/vocabulary/features/methods/classes/abstract-classes/abstract-fields/index.ts::AbstractFields`

The abstract-fields feature: a class declares a field that its derived classes write. C# and TypeScript compose it.

### `packages/types/src/vocabulary/features/methods/classes/base-lists/declaration.ts::Declaration`

The base-lists declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/classes/base-lists/declaration.ts::Declaration::Type`

The `Type` namespace of base lists: `declaration.type.class` gains the slot `bases`. A list that doesn't say which base is a class and which an interface stays one list, in its order.

### `packages/types/src/vocabulary/features/methods/classes/base-lists/index.ts::BaseLists`

The base-lists feature: a class lists what it derives from in one list, which doesn't say which entry is a class and which an interface. C# and Python compose it.

### `packages/types/src/vocabulary/features/type-annotations/definite-assignments/declaration.ts::Declaration::Member::Field::Definite`

The `declaration.member.field.definite` node: a class field with a definite assignment assertion, `x!: number;`, which tells the checker the field is assigned before use though no initializer shows it. It holds what a field holds. A variable carries the same assertion as the `definite` flag instead.

### `packages/types/src/vocabulary/features/type-annotations/definite-assignments/declaration.ts::Declaration::Member::Property::Definite`

The `declaration.member.property.definite` node: a class's auto-accessor with a definite assignment assertion, `accessor x!: number;`, which tells the checker the property is assigned before use though no initializer shows it. It holds what a property holds.

### `packages/types/src/vocabulary/features/type-annotations/definite-assignments/declaration.ts::Declaration::Variable`

Variable declarations under definite assignments: the `definite` flag says a variable carries a definite assignment assertion, `let x!: number;`, which tells the checker it is assigned before use. A class field carries the same assertion as the `Field.Definite` refinement instead, and an auto-accessor as `Property.Definite`.

### `packages/types/src/vocabulary/features/type-annotations/definite-assignments/index.ts::DefiniteAssignments`

The definite-assignments feature: a declaration says that its variable has a value before its first use. TypeScript composes it.

### `packages/types/src/vocabulary/features/type-annotations/function-pointer-types/index.ts::FunctionPointerTypes`

The function-pointer-types feature: the type of a pointer to a function. C# composes it.

### `packages/types/src/vocabulary/features/type-annotations/function-pointer-types/type.ts::Type`

The function-pointer-types type of the vocabulary.

### `packages/types/src/vocabulary/features/type-annotations/function-pointer-types/type.ts::Type::Expression`

The `Expression` namespace of function pointer types: `type.expression.function.pointer` is a kind of its own, with the slots `parameters` and `returnType`. It is C#'s `delegate*<int, void>`.

### `packages/types/src/vocabulary/features/type-annotations/non-null-assertions/expression.ts::Expression::Cast::NonNull`

The `expression.cast.non_null` node: typescript's postfix `x!`, asserting that a value is neither null nor undefined. It holds the `expression` asserted. It is a cast because, like `as`, it changes only the value's static type and emits nothing.

### `packages/types/src/vocabulary/features/type-annotations/non-null-assertions/index.ts::NonNullAssertions`

The non-null-assertions vocabulary feature: asserting that a value, or a variable before its assignment, is not null. It defines the postfix `x!` (`expression.cast.non_null`), the definite field `x!: T` (`declaration.member.field.definite`), the definite auto-accessor `accessor x!: T` (`declaration.member.property.definite`) and the variable's `definite` flag. It extends type annotations, and of the grammars only typescript composes it.

### `packages/types/src/vocabulary/features/type-annotations/optional-members/declaration.ts::Declaration::Member::Field::Optional`

The `declaration.member.field.optional` node: a class field marked optional, `x?: number;`, whose value may be absent. It holds what a field holds. A signature in an interface or object type, and a method or parameter, carries optionality as the `optional` flag instead.

### `packages/types/src/vocabulary/features/type-annotations/parenthesized-types/type.ts::Type::Expression::Parenthesized`

The `type.expression.parenthesized` node: a type in parentheses, which means the type inside it. It holds one `type`. Typescript's `(A | B)[]` reads it, and so does rust's `(T)` in a type or a trait bound, while rust's `(T,)` is a one-element `type.expression.collection.tuple`.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/type.ts::Type::Declaration::TypeParameter`

The `type.declaration.type_parameter` node: the key a mapped type iterates, `K in T` in `{ [K in T]: V }`. It holds the `name` it binds and the `bounds` it ranges over. It is a declaration inside a type, as tsc's mapped type holds a type parameter declaration whose constraint is the keys' type.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/type.ts::Type::Element::Tuple`

The `type.element.tuple` node: an element of a tuple type that is more than a type. It is a kind of its own, so the generated names of its refinements keep the word `tuple`.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/type.ts::Type::Element::Tuple::Member`

The `type.element.tuple.member` node: a named member of a tuple type, `a: A` in `[a: A]`. Its `name` is optional because its `Optional` refinement also covers the unnamed form.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/type.ts::Type::Element::Tuple::Member::Optional`

The `type.element.tuple.member.optional` node: a member a tuple may lack, `b?: B` with its `name` and `B?` without one.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/mapped-types/index.ts::MappedTypes`

Mapped types, `{ [K in T]: V }`: the paths of `type.expression.comprehension`. A feature of its own beside `TypeAlgebra`, whose other forms a language can have without it: Java has intersections of types, Go has type assertions, and neither has a mapped type.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/mapped-types/type.ts::Type::Expression::Comprehension`

The `type.expression.comprehension` node: a type computed once for each key of another type.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/mapped-types/type.ts::Type::Expression::Comprehension::Map`

The `type.expression.comprehension.map` node: a mapped type, `{ [K in T]: V }`. It holds the `typeParameter` it iterates, the member `type`, and the `nameType` an `as` clause gives the members. It is the type-level counterpart of a map comprehension: one entry per key. `Type.Mapped` is another name for it, after tsc's `MappedType`.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/mapped-types/type.ts::Type::Expression::Comprehension::Map::Mutable`

The `type.expression.comprehension.map.mutable` node: a mapped type whose members drop `readonly`, `{ -readonly [K in T]: V }`. It holds what `type.expression.comprehension.map` holds; the path, not a slot, tells the modifier, as it does for every mapped refinement. Its `Optional` and `Required` refinements also set the members' optionality. The two axes are the two modifiers tsc keeps on a mapped type, its readonly token and its question token.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/mapped-types/type.ts::Type::Expression::Comprehension::Map::Mutable::Optional`

The `type.expression.comprehension.map.mutable.optional` node: a mapped type whose members drop `readonly` and become optional, `{ -readonly [K in T]?: V }`. It holds what `type.expression.comprehension.map` holds; the path tells both modifiers.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/mapped-types/type.ts::Type::Expression::Comprehension::Map::Mutable::Required`

The `type.expression.comprehension.map.mutable.required` node: a mapped type whose members drop both `readonly` and optionality, `{ -readonly [K in T]-?: V }`. It holds what `type.expression.comprehension.map` holds; the path tells both modifiers.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/mapped-types/type.ts::Type::Expression::Comprehension::Map::Readonly`

The `type.expression.comprehension.map.readonly` node: a mapped type whose members become readonly, `{ readonly [K in T]: V }`. It holds what `type.expression.comprehension.map` holds; the path, not a slot, tells the modifier. Its `Optional` and `Required` refinements also set the members' optionality.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/mapped-types/type.ts::Type::Expression::Comprehension::Map::Readonly::Optional`

The `type.expression.comprehension.map.readonly.optional` node: a mapped type whose members become readonly and optional, `{ readonly [K in T]?: V }`. It holds what `type.expression.comprehension.map` holds; the path tells both modifiers.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/mapped-types/type.ts::Type::Expression::Comprehension::Map::Readonly::Required`

The `type.expression.comprehension.map.readonly.required` node: a mapped type whose members become readonly and drop optionality, `{ readonly [K in T]-?: V }`. It holds what `type.expression.comprehension.map` holds; the path tells both modifiers.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/mapped-types/type.ts::Type::Expression::Comprehension::Map::Optional`

The `type.expression.comprehension.map.optional` node: a mapped type whose members become optional, `{ [K in T]?: V }`. It holds what `type.expression.comprehension.map` holds; the path, not a slot, tells the modifier.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/mapped-types/type.ts::Type::Expression::Comprehension::Map::Required`

The `type.expression.comprehension.map.required` node: a mapped type whose members drop optionality, `{ [K in T]-?: V }`. It holds what `type.expression.comprehension.map` holds; the path, not a slot, tells the modifier.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/type.ts::Type::Expression::Unary::Keyof`

The `type.expression.unary.keyof` node: `keyof T`, the union of a type's keys. It holds the operand `type`, which, unlike the optional operand of `type.expression.unary`, it requires.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/type.ts::Type::Expression::Unary::Readonly`

The `type.expression.unary.readonly` node: `readonly T[]` or `readonly [A, B]`, an array or tuple type whose elements cannot be assigned. It holds the operand `type`, which, unlike the optional operand of `type.expression.unary`, it requires.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/type.ts::Type::Expression::Unary::Unique`

The `type.expression.unary.unique` kind: `unique symbol`, the type of one particular symbol value. Typescript's grammar reads it as a predefined type, so the kind is its text, with no operand slot, though tsc reads it as the `unique` operator applied to `symbol`.

### `packages/types/src/vocabulary/features/type-annotations/type-algebra/type.ts::Type::Primitive::Symbol`

The `type.primitive.symbol` kind: typescript's `symbol` type, the type of every symbol value. The kind is its text. A predefined type whose text is `symbol` reads it, and one whose text starts with `unique` reads `type.expression.unary.unique` instead.

### `packages/types/src/vocabulary/features/type-annotations/intersection-types/type.ts::Type::Intersection`

The alias `type.intersection`, of `type.expression.binary.logical.and`: an intersection type, typescript's `A & B`, is the type sub-grammar's logical and. Typescript's list form and its leading-`&` form fold into one kind, `and_type_expression`.

### `packages/types/src/vocabulary/features/type-annotations/intersection-types/type.ts::Type::Expression::Binary::Logical::And`

The `type.expression.binary.logical.and` kind: an intersection type, typescript's `A & B`, the type sub-grammar's logical and, its members in one list, `types`. A lone `& B` reads a one-member intersection, as tsc's parser makes one. `type.intersection` is its alias.

### `packages/types/src/vocabulary/features/modules/path-aliases/declaration.ts::Declaration::Import::Package`

The `declaration.import.package` node: rust's `extern crate`, an item in rustc that binds a crate, the crate in `module` and the name it declares in `name` when renamed. `extern crate serde as s;` reads `{module: serde, name: s}`. Rust's bindings spell it `crate`, its synonym of `package`.

### `packages/types/src/vocabulary/features/rust-declarations/declaration.ts::Declaration::Import`

The imports that are declarations: `Package` takes an access level.

### `packages/types/src/vocabulary/features/rust-declarations/declaration.ts::Declaration::Import::Package`

A package import takes every access level, so rust's `pub extern crate serde;` reads as `declaration.import.package.public`.

### `packages/types/src/vocabulary/features/go-statements/declaration.ts::Declaration`

The go-statements declaration of the vocabulary.

### `packages/types/src/vocabulary/features/go-statements/declaration.ts::Declaration::TypeSwitch`

The alias `declaration.type_switch` of `statement.switch.type`: a type switch declares the name it binds (Go's `switch v := x.(type)`), so it joins the declaration namespace, under go/ast's `TypeSwitchStmt`. The alias takes its own name, since `declaration.type` is a namespace.

### `packages/types/src/vocabulary/features/function-expressions/declaration.ts::Declaration`

The javascript-expressions declaration of the vocabulary.

### `packages/types/src/vocabulary/features/function-expressions/declaration.ts::Declaration::FunctionExpression`

The alias `declaration.function_expression` of `expression.function`: a named function expression declares its name, so it joins the declaration namespace, under tsc's `FunctionExpression`. The alias takes its own name, since `declaration.function` is a kind. It goes by kind, so go's function literal, which claims `expression.function`, reads as it too.

### `packages/types/src/vocabulary/features/methods/classes/javascript-classes/declaration.ts::Declaration::ClassExpression`

The alias `declaration.class_expression` of `expression.class`: a class expression declares its name, so it joins the declaration namespace, under tsc's `ClassExpression`.

### `packages/types/src/vocabulary/declaration.ts::DeclarationSynonyms::package`

The synonym that stands for the canonical `package` in this vocabulary: 'crate'.

### `packages/types/src/vocabulary/features/type-annotations/union-types/type.ts::Type::Union`

The alias `type.union`, of `type.expression.binary.logical.or`: a union type, typescript's `A | B` and python's `X | Y`, is the type sub-grammar's logical or, as the host's `expression.binary.logical.or` is the expression's. Typescript's list form and its leading-`|` form fold into one kind, `or_type_expression`.

### `packages/types/src/vocabulary/features/type-annotations/union-types/type.ts::Type::Expression::Binary::Logical::Or`

The `type.expression.binary.logical.or` kind: a union type, the type sub-grammar's logical or, its members in one list, `types`. Typescript's `A | B` and python's `X | Y` in an annotation read it, and so does typescript's lone `| B`, a one-member union as tsc's parser makes one. `type.union` is its alias.

### `packages/types/src/index.ts::LooseProjection`

The loose config a slot takes for one of the kinds it holds. For a kind's own interface it is the kind's `LooseConfig`, read from its namespace row. For a fold's narrowing (`NarrowedKeys`) it is that config with each key the narrowing names replaced by the loose form of what the narrowing reads there (`NarrowedLooseValue`). So a config is refused where a node with the same slots is: rust's field type takes `{ $type, qualifier: 'x', name: 'Y' }` and refuses `name: 'super'`.

A key the narrowing always reads (`AlwaysReadKeys`) is required, where the kind's config may leave it out.

The mapped type is written in place and not as an alias. A narrowing written inline is a new type at each position, and the checker compares two instantiations of one alias by the variance of its parameters. That comparison instantiates the whole widening with marker types and goes past the depth limit. It showed on go's embedded pointer, whose narrowing is written inline.

### `packages/types/src/index.ts::AlwaysReadKeys`

The keys of a narrowing its config must give: those whose read is never `undefined`, less the ones a config may leave out of any kind (`RequiredKeys`), a list that may be empty and a presence flag. A narrowing can hold a slot its kind makes optional, so the kind's own config does not tell.

### `packages/types/src/index.ts::NarrowedLooseValue`

The loose form of one key of a narrowing: what the narrowing reads there (`Read`), widened as a slot's stored type is, with the words the kind refuses at that key. The widening starts at the depth a row's own config starts at, so a narrowing that holds itself, as a path holds a path, nests as deep as the kind does.

The kind's own read (`Wide`) decides whether a config there needs its tag: the coercer is the kind's, so it chooses among all the kinds the slot takes, even where the narrowing reads one.

A wrapper the slot is read through is taken as the kind takes it (`WrapperLooseValue`), because the narrowing says what the slot reads and nothing of what the wrapper may hold; under `verifyStructure: 'runtime'` its items are checked. A text that would build a kind the narrowing leaves out is refused as a literal (`NarrowedOutTexts`), the way a shadowed text is.

### `packages/types/src/index.ts::NarrowedOutKinds`

The kind ids of the nodes a kind reads at a slot and its narrowing does not. The kind's coercer reads the slot whole, so it places a value of such a kind there by its `$type`, whatever the narrowing says. The narrowing's own widening doesn't know the kind, and would take the value through the bare slot of another kind it does hold: rust's `BracketedType` holds any type bare, so a path that must continue a path took a generic type. `NarrowedOutTexts` is the same rule for texts.

### `packages/types/src/index.ts::WithoutNarrowedOut`

The input of a narrowing's slot without the kinds the narrowing leaves out: of each item where the slot reads a list, and of the value elsewhere.

### `packages/types/src/index.ts::NarrowedOutTexts`

The texts of the kind ids a kind reads at a slot and its narrowing does not, less any text a kept id has too. A loose builder makes the kind id from such a text, so the slot refuses it as a literal (`ShadowsTexts`): `'super'` as the name of a type path, `'_'` as the pattern of a rest parameter. A value typed `string` is not refused; `verifyStructure: 'runtime'` finds the kind it built.

### `packages/types/src/index.ts::LoneWrapperKeys`

The slots whose wrapper stands for the whole value. A wrapper is the container of a list (`body: block`), or it surrounds each item of one, as a `type` node surrounds each member of python's `A | B`; the stored type tells the two apart, since it is an array of the wrappers in the second case. There one wrapped item stands for a list of one, which a slot that needs two items refuses.

### `packages/types/src/index.ts::WrapperLooseValue`

What a hoisted slot takes for its wrapper beside its items: the wrapper node, and the wrapper's own loose forms other than a list, which is the items. A slot of a kind and a slot of its narrowing take the same.

### `packages/types/src/draft-surface.ts::DraftNode`

The type of a callback's construction, by its kind. Its one member is keyed by a symbol nothing exports, so it is no node, no node is it, and a construction of one kind does not pass for another. A part of a draft carries the same member (`DraftKind`), so it goes wherever a construction of its kind goes, and to nothing that takes a node.

### `packages/types/src/draft-surface.ts::DraftNodeOf`

A builder's result as a callback's builder returns it: a draft node of the kind in place of a node, and a constant unchanged.

### `packages/types/src/draft-surface.ts::WithDrafts`

A builder's argument with a draft node admitted wherever a node is: beside each node type, beside each kind id, which a slot that can hold nodes shows as an object, and inside a config, a list and a nested group. Every other type stays as it is, so a key or a kind the builder refuses is still refused.

A config says that it is no draft node (`NoDraft`). Without that, TypeScript compares a draft of a node with the config of every kind its slot takes, member by member, before it comes to the draft node of the right kind. For a slot of C# statements that took 4,200,000 type instantiations of the 5,000,000 after which the compiler gives up. Now it takes 490,000.

### `packages/types/src/draft-surface.ts::TextSeat`

A leaf's builder as a callback's `build` offers it. Reading a generic builder's parameters loses its type parameter, and with it the reserved words it refuses, so the arguments are checked against the builder itself: assigning it to a function of those arguments fills the parameter in with the literal text, and a refused one leaves `never`.

### `packages/types/src/draft-surface.ts::DraftSeat`

One builder as a callback's `build` offers it. A builder of a text keeps its own refusals (`TextSeat`). The builder of names has overloads, which no single signature stands for, so it gets its own (`NamesSeat`); it is told by what may follow its one name (`NoMoreNames`). Any other builder takes what it takes, with drafts in the place of nodes.

### `packages/types/src/draft-surface.ts::NamesSeat`

The builder of names as an edit offers it, with the three calls of the engine's own: several names, each a text or a draft node of a plain name; a spread of at least one, the first of them a text; or one text that is no reserved word. A text typed as several words is refused where one of them is reserved. The reserved words stay in the box they come in (`AfterOneName`), and the spread's list is made outside and passed in: each saves the compiler types, which every program that imports the vocabulary would pay for.

### `packages/types/src/draft-surface.ts::DraftBuilders`

A callback's builder namespace, derived from the engine's own rather than generated, so its paths, aliases and argument forms cannot differ from the engine's. Each builder is read as its arguments and its result (`ArgsOf`, `Seat`). A builder of a text alone keeps what it refuses of a literal text: the engine's own builder is tried on the literal arguments (`TextSeat`), so a reserved word is refused by the compiler as it is outside a callback.

### `packages/types/src/draft-surface.ts::Draft`

What a callback's draft is typed as, derived from the node's type: the part's kind, one accessor pair for each accessor of the kind out of the grammar's `DraftSlots`, the text of a leaf, and an array for a kind read as a list. It distributes over a union of node types, so `$type` narrows a union of parts as it does a union of nodes. Nothing is generated per kind but the pointer to the pairs (`__draftSlots__`).

### `packages/types/src/draft-surface.ts::DraftKind`

What a part is before its slots: a `$type`, and the member that lets it go where a construction of the kind goes.

### `packages/types/src/draft-surface.ts::DraftUnit`

A part for a value the accessor gives as a kind id, in a slot that can hold nodes too: an object with `$type` and `$trivia`, as the draft gives it. Its own member lets a slot that takes any kind id take such a part while it refuses a part for a node.

### `packages/types/src/draft-surface.ts::DraftSlotsOf`

The properties of a part of one kind: the grammar's pairs for the kind's own slots, its setters and the members of the groups it seats. A kind with none is a leaf when it has a text, and has no properties otherwise.

### `packages/types/src/draft-surface.ts::DraftItem`

One value a draft gives, by what the accessor gives: a part for a node, and for a kind id beside nodes, and anything else as it is. A slot that never holds a node keeps its kind ids.

### `packages/types/src/draft-surface.ts::DraftArray`

A list of a draft. Its methods that add items take what a builder takes for an item (`ArrayTaking`). `Given` carries what one item of the config's array may be, such as a text or what a wrapper holds.

### `packages/types/src/draft-surface.ts::ArrayTaking`

JavaScript's own array type with the methods that add items widened to another type, since an array of a draft gives parts and takes nodes and constructions as well. A slot's list and a side are both one.

### `packages/types/src/draft-surface.ts::ArrayTaking::push`

Takes what may be put in besides an item itself. An overriding method may take more than the one it overrides, so a list of a draft still passes for an `Array` of its items.

### `packages/types/src/draft-surface.ts::ArrayTaking::unshift`

Widened as `push` is.

### `packages/types/src/draft-surface.ts::ArrayTaking::splice`

Widened as `push` is, in the two signatures the library declares, so that a call without new items keeps its optional count.

### `packages/types/src/draft-surface.ts::ArrayTaking::fill`

Widened as `push` is. The value stands at every place filled, and each place gets its own node.

### `packages/types/src/draft-surface.ts::DraftRead`

What a draft's property gives: what the accessor gives, or the slot's input where the kind has a setter and no accessor, with every node as a part and every list as an array. A list slot that is not optional and that no other setter clears always reads as an array, even where the accessor may give `undefined`: the draft gives an empty one.

### `packages/types/src/draft-surface.ts::DraftWrite`

What a draft's property takes: what the default builder's config takes for the slot (`LooseConfig` in the grammar's namespace map, `$kinds`), with a construction or a part wherever a node goes, and `undefined` for a slot that may be empty. A list also takes an array of its items whose length the compiler can't see, such as the result of a `filter`; the config's own type refuses that where the list must hold an item, and the draft checks it when the node is made. A property no config names, such as an option of a list, takes what it gives.

### `packages/types/src/draft-surface.ts::DraftTrivia`

The comments beside a part, as data: comments are read and written in a draft as every other content of it is, so there is no call for them. A node's own `$trivia` keeps its readers and `with`, since a node is never changed by assignment.

### `packages/types/src/draft-surface.ts::DraftTrivia::leading`

Reads as an array of parts and takes an array of what makes a comment, so its two types differ. Reading it again gives the same array.

### `packages/types/src/draft-surface.ts::DraftTrivia::trailing`

As `leading`, for the entries after the part.

### `packages/types/src/draft-surface.ts::DraftTrivia::inner`

As `leading`, for a part that holds nothing else.

### `packages/types/src/draft-surface.ts::SideEntry`

What a side of a draft takes. The grammar's comment types are plain, without the mark builders put on their nodes, so they are named as they are, where a slot's list maps its config's types (`ItemInput`).

### `packages/types/src/draft-surface.ts::DraftCallback`

A draft callback. Its result is ignored, so an arrow may return whatever `push`, `splice` or an assignment gives. A promise is refused in the type (`Ignored`) as it is when the callback has run.

### `packages/types/src/index.ts::ExceptKinds`

Input without the nodes and tagged configs of the kinds `Kinds`. A slot takes a value two ways: as one of the kinds it holds, or through the bare slot of one of them, as `[T]` goes into the brackets of `<[T]>`. The resolver looks at a value's `$type` first, so a node of a kind the slot holds never goes through a bare slot, not even where the slot holds that kind only in a narrower form. Without this the types took rust's `Vec<T>::y` as the qualifier of a path, as the type inside `<…>`, and the build put it there as the path itself, which no parse gives.

An array is left whole. It goes to a list kind, and that kind's own slot says what its items may be.

### `packages/types/src/index.ts::NarrowedKindsOf`

The kinds a slot holds only in a narrower form than the kind's own. They are the ones `ExceptKinds` leaves out of a slot's bare arms: for any other kind the slot holds, a value taken through a bare arm is one the slot takes anyway. It is asked before the arms are made, so a grammar without folds does none of the work.

### `packages/types/src/index.ts::ExceptBagsAndArrays`

The bare forms of a slot that holds several kinds, without the configs that have no tag and without the arrays. A bare slot of one of the kinds may hold a single kind, whose config needs no tag there. Reached through the outer slot it has no kind to go to: the slot's function reads a config among several kinds by its tag alone, and throws. An array goes to the slot's default kind alone, so the arrays of the other kinds go too, and those of the default come back through `WidenBareArrays`. Text, numbers and nodes stay, because the resolver places those by what they are.

### `packages/types/src/index.ts::BareNodesAt`

The generated types carry the ids per slot (`__bareNodes__`), because the type system can't count which of a slot's kinds take a node. The loose value of a slot keeps only the nodes and tagged configs with these ids among what its kinds take bare, and among the items of its arrays.

### `packages/types/src/index.ts::PlacedIdsAt`

The generated types carry the ids per slot (`__placedIds__`), from the same derivation as the setter's (`placedIdsAt`), so a builder and a setter take the same words by their ids. The loose value of a slot has them beside what its kinds take, alone and as an item of its arrays.

### `packages/types/src/index.ts::HeldPlacedIds`

The placed ids of the slot that a value given bare for a kind goes to. `BareArms` takes them out at a slot of several kinds unless the slot's own placements name them: the coercer places a word by the slot's placement function, which doesn't look into a kind for a word it doesn't list, so typescript's `arrowFunction({ content: kinds.Undefined })` would find no kind to go to.

### `packages/types/src/index.ts::NumberBeside`

`LeafScalarMap` types the numeric leaves with it. A kind id is a number, so a slot that takes any number would also take the id of a kind it doesn't hold and write it as a number. `KindRefusals` reads `Ids` back from the slot's type and refuses exactly those constants. An enum of the caller's own isn't among them, so its members pass as the numbers they are. The brand is optional and no value has it, so a plain number fits.

### `packages/types/src/index.ts::BareArray`

Says that a slot of several kinds takes the arrays of one of them, and names the slot of that kind the items go to. The types can't find that kind by themselves: which kind an array builds is a fact of the slot, and an interface names only the kinds the slot holds. So the generator writes it, in `__looseHints__` and in the slot type of a list's arguments. It is a marker with one phantom field, and `WidenBareArrays` replaces it, so no value ever has it.

### `packages/types/src/index.ts::KindIdsOf`

The kind ids in `V` that are among the ids of `Nodes`. At a slot whose default builds a list, the builder takes a lone item, a word given by its kind id among them.

### `packages/types/src/index.ts::WidenBareArrays`

The arrays a slot takes for the kind `BareArray` names: what that kind's own slot takes, less everything that is no array. A node or a tagged bag alone stays where its kind is one of `Nodes`, since it is then the array's one item. A list may hold lists of its own kind (java's `{ { 1 }, { 2 } }`), so the kind is entered again where the other bare forms stop at a kind they have been through. `MaxBareHops` ends it.

### `packages/types/src/index.ts::ArrayOrItem`

The arrays in `V`, and the nodes and tagged bags in it whose kind is one of `Nodes`. `Nodes` is `unknown` where the slot has no list of the node kinds it takes, and then only the arrays stay.

### `packages/types/src/index.ts::BareNarrowed`

The bare slot of a kind that a slot holds only narrowed, among other kinds: what the narrowing's accessor reads there, widened as any slot is. A narrowing is written with accessors alone and has no stored field for `BareLoose` to look up, so the row's node names the accessor. Go's `results: 'int'` is typed through it: a result without parentheses is a parameter with no names.

### `packages/types/src/index.ts::HeldBareLoose`

What the slot that a holder reaches bare through a kind takes, one hop further on. `BareArm` asks it for the kinds it has not been through, and `WidenBareArrays` for any. When the kind's own builder takes nothing bare (`Bare` is `never`), a bag or an array there is the kind's own config, so only nodes, tagged bags, texts and scalars pass.

### `packages/types/src/index.ts::OmittableKeys`

The fields a loose config may leave out though the node always holds a value: a kind's options, and the one field a declared default form pins. The generator says so with an optional entry in `__looseHints__`. They are split off where the config's keys are made, so the kind's own config and the one a slot takes are the same type.

### `packages/types/src/index.ts::DefaultFormKeys`

The fields a declared default form pins together, from the interface's `__defaultForm__`, such as the two braces of a body that can stand between two kinds of them. A loose config is a union over them, one arm with all of them and one with none, so one brace alone is refused as the builder refuses it. A default form that pins one field needs no union and goes through `OmittableKeys`: typescript's `member_expression` is held by every expression, and the union there goes past the compiler's depth limit.

### `packages/types/src/portable.ts::PortableCarry`

What a read carries past the structure: unclaimed, a scalar or text, or a set of modifiers.

### `packages/types/src/portable.ts::PortableCarry::reason`

Why the read carries the node.

### `packages/types/src/portable.ts::PortableCarry::modifiers`

The modifiers a modifier carry names.

### `packages/types/src/portable.ts::PortableCarried`

The callback that receives each carried node and what it carries.

### `packages/types/src/portable.ts::PortableModules`

Kept apart from the language's other hooks, so a strict engine never loads the build functions or the projection.

### `packages/types/src/vocabulary/features/attributes/file-attributes/index.ts::FileAttributes`

The file-attributes feature: an attribute on a whole file or on the package it declares (Java's annotations in `package-info.java`). It adds the `attributes` member of `file`. Java holds it, and on paper C# (`[assembly: …]`) and rust (`#![…]`).

### `packages/types/src/vocabulary/features/attributes/function-attributes/declaration.ts::Declaration`

The function-attributes declaration of the vocabulary.

### `packages/types/src/vocabulary/features/attributes/function-attributes/declaration.ts::Declaration::Function`

The `declaration.function` members under function attributes: `declaration.function` gains the slot `attributes`.

### `packages/types/src/vocabulary/features/attributes/function-attributes/index.ts::FunctionAttributes`

The function-attributes feature: attributes on a function that is no member. C# and Python compose it.

### `packages/types/src/vocabulary/features/attributes/file-attributes/file.ts::File`

The file's member under file attributes: `attributes`, those on the file or on its package declaration.

### `packages/types/src/vocabulary/features/attributes/type-attributes/index.ts::TypeAttributes`

The type-attributes feature: an attribute on an interface or an enum. It adds the `attributes` members of `declaration.type.interface` and `declaration.type.enum`. A class's are class attributes. Java holds it, and on paper C#.

### `packages/types/src/vocabulary/features/attributes/type-attributes/declaration.ts::Declaration`

The members type attributes add: the `attributes` of an interface and of an enum.

### `packages/types/src/vocabulary/features/hexadecimal-floats/index.ts::HexadecimalFloats`

The hexadecimal-floats feature: a float written in base sixteen with a power of two after `p`, as in `0x1.8p3`, which is 12. It gates the path `literal.number.float.hex`. Java and Go hold it, and on paper C++ and Swift.

### `packages/types/src/vocabulary/features/hexadecimal-floats/literal.ts::Literal`

The `literal.number.float.hex` literal, a float in every respect but its notation: its `$value` is the number it means.

### `packages/types/src/vocabulary/features/complex-numbers/imaginary-integer-radixes/index.ts::ImaginaryIntegerRadixes`

The imaginary-integer-radixes feature: an imaginary integer literal written in binary, octal or hex, as in `0x1Fi`. It gates the paths `literal.number.integer.imaginary.binary`, `.hex` and `.octal`. Go holds it.

### `packages/types/src/vocabulary/features/complex-numbers/imaginary-integer-radixes/literal.ts::Literal`

The three notations of an imaginary integer besides the decimal one. Each is an imaginary integer in every respect but its notation: its `$value` is the number before the `i`.

### `packages/types/src/vocabulary/features/literal-suffixes/literal.ts::Literal`

The members literal suffixes add to numbers: `suffix`, the letters after a number that name its type (Java's `1L` and `1.5f`, rust's `1u8`), on `literal.number.float`, `literal.number.integer` and the integer's binary, hexadecimal and octal notations.

### `packages/types/src/vocabulary/features/literal-suffixes/octal-suffixes/index.ts::OctalSuffixes`

The octal-suffixes feature: the type suffix on an octal literal. Java and Rust compose it.

### `packages/types/src/vocabulary/features/literal-suffixes/octal-suffixes/literal.ts::Literal`

The octal-suffixes literal of the vocabulary.

### `packages/types/src/vocabulary/features/literal-suffixes/octal-suffixes/literal.ts::Literal::Number`

The `Number` namespace of octal suffixes: `literal.number.integer.octal` gains the slot `suffix`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/wildcard-types/index.ts::WildcardTypes`

The wildcard-types feature: a type argument that stands for any type, or for any type within a bound (Java's `?`, `? extends T` and `? super T`). It gates the path `type.wildcard`. Java holds it.

### `packages/types/src/vocabulary/features/parametric-polymorphism/wildcard-types/type.ts::Type`

The `type.wildcard` type: its `upperBound` after `extends` or its `lowerBound` after `super`, never both, and its `attributes`, as javac's `JCWildcard`.

### `packages/types/src/vocabulary/features/pattern-cases/clause.ts::Clause`

The pattern-cases clause of the vocabulary.

### `packages/types/src/vocabulary/features/pattern-cases/clause.ts::Clause::Case`

The `Case` namespace of pattern cases: `clause.case.match` is a kind of its own, with the slots `guard` and `pattern`. It is a python `case`, a rust match arm or an arm of a C# switch expression.

### `packages/types/src/vocabulary/features/pattern-cases/index.ts::PatternCases`

The pattern-cases feature: a branch taken when its value matches a pattern and its guard holds. C#, Python and Rust compose it.

### `packages/types/src/vocabulary/features/pattern-cases/pattern.ts::Pattern`

The pattern-cases pattern of the vocabulary.

### `packages/types/src/vocabulary/features/pattern-cases/pattern.ts::Pattern::Expression`

The `Expression` namespace of pattern cases: `pattern.expression.binary.logical.or` is a kind of its own, with the slot `patterns`.

### `packages/types/src/vocabulary/features/visibility/interface-visibility/index.ts::InterfaceVisibility`

The interface-visibility feature: whether an interface is seen outside its package. It gates `declaration.type.interface.public` and `.private`. Java writes the level as a modifier, and Go gives it by the first letter of the name.

### `packages/types/src/vocabulary/features/visibility/interface-visibility/declaration.ts::Declaration`

The interface's refinements `.public` and `.private`. The third access level, `.protected`, belongs to type visibility, since Go has none.

### `packages/types/src/vocabulary/features/visibility/type-visibility/index.ts::TypeVisibility`

The type-visibility feature: an access level on an interface, an enum, a record or a class nested in a type. It gates their `.private`, `.protected` and `.public` refinements, so a type's level reads as a member's does. Java holds it, and on paper C#.

### `packages/types/src/vocabulary/features/visibility/type-visibility/declaration.ts::Declaration`

The refinements of type visibility: a class and a record with each access level, and the protected interface and enum. The other two levels of an interface belong to interface visibility, those of an enum to enumerations.

### `packages/types/src/vocabulary/features/methods/classes/new-expressions/bare-new-expressions/index.ts::BareNewExpressions`

Bare new expressions: an instance made without an argument list. It adds `expression.call.construct.bare`.

### `packages/types/src/vocabulary/features/type-annotations/bottom-types/index.ts::BottomTypes`

Bottom types: the type that has no value. It adds `type.primitive.never`.

### `packages/types/src/vocabulary/features/nullish-coalescing/coalescing-assignment/index.ts::CoalescingAssignment`

Coalescing assignment: a variable is assigned where it is null. It adds `expression.assignment.compound.coalesce`.

### `packages/types/src/vocabulary/features/declarator-lists/constant-bindings/index.ts::ConstantBindings`

Constant bindings: a variable that is assigned once, where it is declared. It adds `declaration.variable.constant`.

### `packages/types/src/vocabulary/features/constructor-patterns/index.ts::ConstructorPatterns`

Constructor patterns: a value is taken apart as its constructor puts it together, by the name of its type. It adds `pattern.expression.call.construct`.

### `packages/types/src/vocabulary/features/conversion-expressions/index.ts::ConversionExpressions`

Conversion expressions: a type is called with the value to convert. It adds `expression.cast.conversion`.

### `packages/types/src/vocabulary/features/foreign-function-interface/foreign-functions/index.ts::ForeignFunctions`

Foreign functions: a function, a function type or a group of declarations states the interface it is called by. It adds `declaration.function.extern`, `type.expression.function.extern` and `declaration.module.foreign`.

### `packages/types/src/vocabulary/features/function-expressions/index.ts::FunctionExpressions`

Function expressions: a function written as an expression. It adds `expression.function` and `declaration.function_expression`.

### `packages/types/src/vocabulary/features/explicit-receivers/function-receivers/index.ts::FunctionReceivers`

Function receivers: a function outside a type declares what it is called on. It adds `declaration.function.receiver` and `declaration.function.signature.receiver`.

### `packages/types/src/vocabulary/features/type-annotations/function-return-types/index.ts::FunctionReturnTypes`

Function return types: a function states the type of its one result. It adds `declaration.function.returnType`, `declaration.function.signature.returnType` and `expression.function.returnType`.

### `packages/types/src/vocabulary/features/type-annotations/function-types/index.ts::FunctionTypes`

Function types: the type of a function, by its parameters and its result. It adds `type.expression.function`.

### `packages/types/src/vocabulary/features/type-annotations/inferred-types/index.ts::InferredTypes`

The inferred-types feature: a declaration writes that its type is the one its value has. C# composes it.

### `packages/types/src/vocabulary/features/type-annotations/inferred-types/type.ts::Type`

The inferred-types type of the vocabulary.

### `packages/types/src/vocabulary/features/type-annotations/inferred-types/type.ts::Type::Inferred`

The `type.inferred` kind under inferred types: `type.inferred` is read as its text. It is a type left to the compiler (C#'s `var x = 1`).

### `packages/types/src/vocabulary/features/parametric-polymorphism/generic-function-types/index.ts::GenericFunctionTypes`

Generic function types: the type of a function takes type parameters. It adds `type.expression.function.typeParameters` and `type.expression.function.constructor.typeParameters`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/generic-functions/index.ts::GenericFunctions`

Generic functions: a function outside a type takes type parameters. It adds `declaration.function.typeParameters` and `declaration.function.signature.typeParameters`.

### `packages/types/src/vocabulary/features/modules/import-bindings/index.ts::ImportBindings`

Import bindings: an import declares names, each a declaration of its own. It adds `declaration.import`.

### `packages/types/src/vocabulary/features/modules/import-paths/index.ts::ImportPaths`

Import paths: an import names what it brings by the path to it, `a.b.C` and `a.b.*`. It adds `clause.import.wildcard.path` and `statement.import.argument`.

### `packages/types/src/vocabulary/features/increment-decrement/index.ts::IncrementDecrement`

Increment and decrement: an operator adds one to a variable, or takes one away. It adds `expression.update`, `expression.update.increment` and `expression.update.decrement`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/instantiation-expressions/index.ts::InstantiationExpressions`

Instantiation expressions: a generic value is given its type arguments without a call. It adds `expression.instantiation`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/class-where-clauses/declaration.ts::Declaration`

The class-where-clauses declaration of the vocabulary.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/class-where-clauses/declaration.ts::Declaration::Type`

The `Type` namespace of class where clauses: `declaration.type.class` gains the slot `bounds`.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/class-where-clauses/index.ts::ClassWhereClauses`

The class-where-clauses feature: a class bounds its type parameters in where clauses. C# composes it.

### `packages/types/src/vocabulary/features/parametric-polymorphism/where-clauses/declaration.ts::Declaration`

The where-clauses declaration of the vocabulary.

### `packages/types/src/vocabulary/features/visibility/internal-visibility/index.ts::InternalVisibility`

Internal visibility: a level that shows a declaration to its whole package and to nobody outside it. It adds `access_level.public.internal`.

### `packages/types/src/vocabulary/features/string-interpolation/interpolated-strings/index.ts::InterpolatedStrings`

Interpolated strings: a string literal that holds expressions. It adds `literal.string.interpolated`.

### `packages/types/src/vocabulary/features/struct-conformance/declaration.ts::Declaration`

The struct-conformance declaration of the vocabulary.

### `packages/types/src/vocabulary/features/struct-conformance/declaration.ts::Declaration::Type`

The `Type` namespace of struct conformance: `declaration.type.struct` gains the slot `implements`.

### `packages/types/src/vocabulary/features/struct-conformance/index.ts::StructConformance`

The struct-conformance feature: a struct declares the interfaces it implements. C# composes it.

### `packages/types/src/vocabulary/features/structs/struct-field-initializers/element.ts::Element`

The struct-field-initializers element of the vocabulary.

### `packages/types/src/vocabulary/features/structs/struct-field-initializers/element.ts::Element::Struct`

The `Struct` namespace of struct field initializers: `element.struct` is a kind of its own; `element.struct.field` is a kind of its own, with the slots `name` and `value`.

### `packages/types/src/vocabulary/features/type-annotations/intersection-types/index.ts::IntersectionTypes`

Intersection types: a value has every one of several types. It adds `type.expression.binary.logical.and` and `type.intersection`.

### `packages/types/src/vocabulary/features/key-value-patterns/index.ts::KeyValuePatterns`

Key-value patterns: a pattern of an entry, its key and the pattern of its value. It adds `pattern.element.pair`.

### `packages/types/src/vocabulary/features/type-annotations/method-return-types/index.ts::MethodReturnTypes`

Method return types: a method states the type of its one result. It adds `declaration.member.method.returnType`, `declaration.member.method.signature.returnType` and `declaration.member.method.signature.abstract.returnType`.

### `packages/types/src/vocabulary/features/methods/classes/new-expressions/index.ts::NewExpressions`

New expressions: an operator that makes an instance of a class. It adds `expression.call.construct`.

### `packages/types/src/vocabulary/features/methods/classes/new-expressions/inferred-construction/expression.ts::Expression`

The inferred-construction expression of the vocabulary.

### `packages/types/src/vocabulary/features/methods/classes/new-expressions/inferred-construction/expression.ts::Expression::Call`

The `Call` namespace of inferred construction: `expression.call.construct.inferred` is a kind of its own, with no `callee`. It is C#'s `new(1)`.

### `packages/types/src/vocabulary/features/methods/classes/new-expressions/inferred-construction/index.ts::InferredConstruction`

The inferred-construction feature: a construction that leaves its type to the place it stands in. C# composes it.

### `packages/types/src/vocabulary/features/methods/classes/new-expressions/object-initializers/expression.ts::Expression`

The object-initializers expression of the vocabulary.

### `packages/types/src/vocabulary/features/methods/classes/new-expressions/object-initializers/expression.ts::Expression::Call`

The `Call` namespace of object initializers: `expression.call.construct` gains the slot `initializers`. They are what stands in the braces (C#'s `new C { X = 1 }`).

### `packages/types/src/vocabulary/features/methods/classes/new-expressions/object-initializers/index.ts::ObjectInitializers`

The object-initializers feature: a construction sets members of the object it made. C# composes it.

### `packages/types/src/vocabulary/features/methods/classes/primary-constructors/declaration.ts::Declaration`

The primary-constructors declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/classes/primary-constructors/declaration.ts::Declaration::Type`

The `Type` namespace of primary constructors: `declaration.type.class` gains the slot `parameters`; `declaration.type.struct` gains the slot `parameters`. They are the parameters of the constructor the type's own head declares (C#'s `class C(int x)`).

### `packages/types/src/vocabulary/features/methods/classes/primary-constructors/index.ts::PrimaryConstructors`

The primary-constructors feature: a class or a struct takes its constructor's parameters in its head. C# and Java compose it.

### `packages/types/src/vocabulary/features/nullish-coalescing/index.ts::NullishCoalescing`

Nullish coalescing: an operator gives its right side where the left one is null. It adds `expression.binary.coalesce`.

### `packages/types/src/vocabulary/features/object-literals/index.ts::ObjectLiterals`

Object literals: a value built from named members, without naming a type. It adds `expression.collection.object`.

### `packages/types/src/vocabulary/features/operator-overloading/declaration.ts::Declaration`

The operator-overloading declaration of the vocabulary.

### `packages/types/src/vocabulary/features/operator-overloading/declaration.ts::Declaration::Member`

The `Member` namespace of operator overloading: `declaration.member.operator` is a kind of its own, with the slots `attributes`, `parameters`, `returnType` and `statements`; `declaration.member.operator.unary.not` is a kind of its own; `declaration.member.operator.unary.bitwise_not` is a kind of its own; `declaration.member.operator.update.increment` is a kind of its own; `declaration.member.operator.update.decrement` is a kind of its own; `declaration.member.operator.boolean.true` is a kind of its own; `declaration.member.operator.boolean.false` is a kind of its own; `declaration.member.operator.arithmetic.add` is a kind of its own; `declaration.member.operator.arithmetic.subtract` is a kind of its own; `declaration.member.operator.arithmetic.multiply` is a kind of its own; `declaration.member.operator.arithmetic.divide` is a kind of its own; `declaration.member.operator.arithmetic.modulo` is a kind of its own; `declaration.member.operator.bitwise.xor` is a kind of its own; `declaration.member.operator.bitwise.or` is a kind of its own; `declaration.member.operator.bitwise.and` is a kind of its own; `declaration.member.operator.shift.left` is a kind of its own; `declaration.member.operator.shift.right` is a kind of its own; `declaration.member.operator.shift.right_unsigned` is a kind of its own; `declaration.member.operator.comparison.equal` is a kind of its own; `declaration.member.operator.comparison.not_equal` is a kind of its own; `declaration.member.operator.comparison.greater` is a kind of its own; `declaration.member.operator.comparison.less` is a kind of its own; `declaration.member.operator.comparison.greater_equal` is a kind of its own; `declaration.member.operator.comparison.less_equal` is a kind of its own; `declaration.member.operator.conversion` is a kind of its own; `declaration.member.operator.conversion.explicit` is a kind of its own; `declaration.member.operator.conversion.implicit` is a kind of its own.

### `packages/types/src/vocabulary/features/optional-chaining/optional-calls/expression.ts::Expression`

The optional-calls expression of the vocabulary.

### `packages/types/src/vocabulary/features/optional-chaining/optional-calls/expression.ts::Expression::Call`

The `expression.call` members under optional calls: `expression.call` gains the modifier `optionalChain`.

### `packages/types/src/vocabulary/features/optional-chaining/optional-calls/index.ts::OptionalCalls`

The optional-calls feature: a call that yields nothing when what it calls is null. JavaScript composes it.

### `packages/types/src/vocabulary/features/type-annotations/object-types/index.ts::ObjectTypes`

Object types: a type written out by its members, without a name. It adds `type.expression.collection.object`.

### `packages/types/src/vocabulary/features/type-annotations/parenthesized-types/index.ts::ParenthesizedTypes`

Parenthesized types: a type in parentheses. It adds `type.expression.parenthesized`.

### `packages/types/src/vocabulary/features/pattern-declarations/index.ts::PatternDeclarations`

Pattern declarations: a declaration takes its value apart by a pattern and binds several variables. It adds `declaration.variable.pattern`.

### `packages/types/src/vocabulary/features/pattern-variables/index.ts::PatternVariables`

Pattern variables: a name in a pattern binds the value it stands at. It adds `pattern.declaration.variable`.

### `packages/types/src/vocabulary/features/type-annotations/primitive-void-types/index.ts::PrimitiveVoidTypes`

Primitive void types: the type of a function that gives no value. It adds `type.primitive.void`.

### `packages/types/src/vocabulary/features/type-annotations/property-annotations/declaration.ts::Declaration`

The property-annotations declaration of the vocabulary.

### `packages/types/src/vocabulary/features/type-annotations/property-annotations/declaration.ts::Declaration::Member`

The `Member` namespace of property annotations: `declaration.member.property` gains the slot `type`.

### `packages/types/src/vocabulary/features/type-annotations/property-annotations/index.ts::PropertyAnnotations`

The property-annotations feature: the type a property holds. C# and TypeScript compose it.

### `packages/types/src/vocabulary/features/readonly-members/readonly-methods/index.ts::ReadonlyMethods`

Readonly methods: a method marked as one that changes nothing. It adds `declaration.member.method.readonly` and `declaration.member.method.signature.readonly`.

### `packages/types/src/vocabulary/features/reference-parameters/argument.ts::Argument`

The reference-parameters argument of the vocabulary.

### `packages/types/src/vocabulary/features/reference-parameters/argument.ts::Argument::Input`

The `argument.input` kind under reference parameters: `argument.input` is a kind of its own. It is C#'s `in x`: the parameter reads the variable.

### `packages/types/src/vocabulary/features/reference-parameters/argument.ts::Argument::InputOutput`

The `argument.input_output` kind under reference parameters: `argument.input_output` is a kind of its own. It is C#'s `ref x`: the parameter reads and writes the variable.

### `packages/types/src/vocabulary/features/reference-parameters/argument.ts::Argument::Output`

The `argument.output` kind under reference parameters: `argument.output` is a kind of its own. It is C#'s `out x`: the parameter writes the variable.

### `packages/types/src/vocabulary/features/reference-parameters/declaration.ts::Declaration`

The reference-parameters declaration of the vocabulary.

### `packages/types/src/vocabulary/features/reference-parameters/declaration.ts::Declaration::Parameter`

The `Parameter` namespace of reference parameters: `declaration.parameter.input` is a kind of its own; `declaration.parameter.input.variable` is a kind of its own; `declaration.parameter.output` is a kind of its own; `declaration.parameter.input_output` is a kind of its own. They are C#'s `in`, `ref readonly`, `ref` and `out` parameters.

### `packages/types/src/vocabulary/features/reference-parameters/index.ts::ReferenceParameters`

The reference-parameters feature: a parameter that names its argument's variable, to read it, to write it, or both, and the argument passed so. C# composes it.

### `packages/types/src/vocabulary/features/declarator-lists/reassignable-bindings/index.ts::ReassignableBindings`

Reassignable bindings: a keyword of its own marks a variable that may be assigned again. It adds `declaration.variable.reassignable`.

### `packages/types/src/vocabulary/features/explicit-receivers/receiver-parameters/index.ts::ReceiverParameters`

Receiver parameters: a kind of parameter of its own declares the receiver, as Java's `Outer this` and Rust's `&self` do. It adds `declaration.parameter.receiver`.

### `packages/types/src/vocabulary/features/methods/receiver-references/index.ts::ReceiverReferences`

Receiver references: a fixed word names the value a method was called on. It adds `identifier.receiver`.

### `packages/types/src/vocabulary/features/type-annotations/reference-types/index.ts::ReferenceTypes`

Reference types: the type of a reference to a value, or of a pointer to one. It adds `type.expression.reference`.

### `packages/types/src/vocabulary/features/sequence-expressions/index.ts::SequenceExpressions`

Sequence expressions: several expressions evaluated in turn, the last one giving the value. It adds `expression.sequence`.

### `packages/types/src/vocabulary/features/sizeof-expressions/expression.ts::Expression`

The sizeof-expressions expression of the vocabulary.

### `packages/types/src/vocabulary/features/sizeof-expressions/expression.ts::Expression::Unary`

The `Unary` namespace of sizeof expressions: `expression.unary.sizeof` is a kind of its own, with the slot `argument`. It is the size of a type in bytes (C#'s `sizeof(int)`).

### `packages/types/src/vocabulary/features/sizeof-expressions/index.ts::SizeofExpressions`

The sizeof-expressions feature: the size a type takes in memory. C# composes it.

### `packages/types/src/vocabulary/features/type-annotations/sized-array-types/index.ts::SizedArrayTypes`

Sized array types: the length of an array is part of its type. It adds `type.expression.collection.list.sized`.

### `packages/types/src/vocabulary/features/type-annotations/spread-types/index.ts::SpreadTypes`

Spread types: the types of a tuple or a type parameter stand one by one among others. It adds `type.element.spread`.

### `packages/types/src/vocabulary/features/methods/classes/static-initializers/index.ts::StaticInitializers`

Static initializers: a block a class runs once, when it is set up. It adds `declaration.member.static_block`.

### `packages/types/src/vocabulary/features/methods/classes/static-members/index.ts::StaticMembers`

Static members: a field that belongs to the class, not to its instances. It adds `declaration.member.field.static`.

### `packages/types/src/vocabulary/features/methods/static-methods/index.ts::StaticMethods`

Static methods: a method called on the type, not on a value of it. It adds `declaration.member.method.static` and `declaration.member.method.signature.static`.

### `packages/types/src/vocabulary/features/methods/classes/static-members/static-properties/index.ts::StaticProperties`

Static properties: a property, an accessor or a field's signature that belongs to the class. It adds `declaration.member.field.signature.static`, `declaration.member.property.static`, `declaration.member.accessor.getter.static` and `declaration.member.accessor.setter.static`.

### `packages/types/src/vocabulary/features/methods/classes/static-members/static-properties/static-accessors/declaration.ts::Declaration`

The static-accessors declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/classes/static-members/static-properties/static-accessors/declaration.ts::Declaration::Member`

The `Member` namespace of static accessors: `declaration.member.accessor.getter` gains the modifier `static`; `declaration.member.accessor.setter` gains the modifier `static`.

### `packages/types/src/vocabulary/features/methods/classes/static-members/static-properties/static-accessors/index.ts::StaticAccessors`

The static-accessors feature: a getter or a setter that belongs to the class. JavaScript composes it.

### `packages/types/src/vocabulary/features/structs/struct-field-initializers/index.ts::StructFieldInitializers`

Struct field initializers: a struct literal gives each field its value by name. It adds `element.struct` and `element.struct.field`.

### `packages/types/src/vocabulary/features/structs/struct-members/declaration.ts::Declaration`

The struct-members declaration of the vocabulary.

### `packages/types/src/vocabulary/features/structs/struct-members/declaration.ts::Declaration::Type`

The `Type` namespace of struct members: `declaration.type.struct` gains the slot `members`.

### `packages/types/src/vocabulary/features/structs/struct-members/index.ts::StructMembers`

The struct-members feature: a struct holds members of every kind a class does. C# composes it.

### `packages/types/src/vocabulary/features/methods/classes/superclass-references/index.ts::SuperclassReferences`

Superclass references: an expression that names the superclass's part of the current instance. It adds `identifier.super`.

### `packages/types/src/vocabulary/features/methods/classes/virtual-members/declaration.ts::Declaration`

The virtual-members declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/classes/virtual-members/declaration.ts::Declaration::Member`

The `Member` namespace of virtual members: `declaration.member.method` gains the modifier `virtual`; `declaration.member.property` gains the modifier `virtual`.

### `packages/types/src/vocabulary/features/methods/classes/virtual-members/index.ts::VirtualMembers`

The virtual-members feature: a member says that a derived class may override it. C# composes it.

### `packages/types/src/vocabulary/features/methods/explicit-interface-implementations/declaration.ts::Declaration`

The explicit-interface-implementations declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/explicit-interface-implementations/declaration.ts::Declaration::Member`

The `Member` namespace of explicit interface implementations: `declaration.member.event` gains the slot `interface`; `declaration.member.index` gains the slot `interface`; `declaration.member.method` gains the slot `interface`; `declaration.member.operator` gains the slot `interface`; `declaration.member.property` gains the slot `interface`. It names the interface whose member this one implements (C#'s `void I.M()`).

### `packages/types/src/vocabulary/features/methods/explicit-interface-implementations/index.ts::ExplicitInterfaceImplementations`

The explicit-interface-implementations feature: a member names the interface whose member it is. C# composes it.

### `packages/types/src/vocabulary/features/methods/expression-bodied-members/declaration.ts::Declaration`

The expression-bodied-members declaration of the vocabulary.

### `packages/types/src/vocabulary/features/methods/expression-bodied-members/declaration.ts::Declaration::Function`

The `declaration.function` members under expression bodied members: `declaration.function` gains the slot `body`.

### `packages/types/src/vocabulary/features/methods/expression-bodied-members/declaration.ts::Declaration::Member`

The `Member` namespace of expression bodied members: `declaration.member.accessor.adder` gains the slot `body`; `declaration.member.accessor.getter` gains the slot `body`; `declaration.member.accessor.remover` gains the slot `body`; `declaration.member.accessor.setter` gains the slot `body`; `declaration.member.constructor` gains the slot `body`; `declaration.member.destructor` gains the slot `body`; `declaration.member.index` gains the slot `body`; `declaration.member.method` gains the slot `body`; `declaration.member.operator` gains the slot `body`; `declaration.member.property` gains the slot `body`. It is the expression after `=>` (C#'s `int F() => 1;`), where `statements` holds a block's.

### `packages/types/src/vocabulary/features/methods/expression-bodied-members/index.ts::ExpressionBodiedMembers`

The expression-bodied-members feature: a member's body is one expression, whose value it gives. C# composes it.

### `packages/types/src/vocabulary/features/visibility/top-level-visibility/index.ts::TopLevelVisibility`

Top-level visibility: functions, variables, structs and type aliases of a module state who may use them. It adds `declaration.function.accessLevel`, `declaration.variable.accessLevel`, `declaration.variable.constant.accessLevel`, `declaration.variable.pattern.accessLevel`, `declaration.variable.reassignable.accessLevel`, `declaration.type.struct.accessLevel`, `declaration.type.type_alias.accessLevel` and `declaration.type.type_alias.associated.accessLevel`.

### `packages/types/src/vocabulary/features/type-annotations/tuple-types/index.ts::TupleTypes`

Tuple types: the type of a fixed number of values, each with its own type. It adds `type.expression.collection.tuple`.

### `packages/types/src/vocabulary/features/type-annotations/tuple-types/named-tuple-members/index.ts::NamedTupleMembers`

The named-tuple-members feature: a tuple type names its members. C# and TypeScript compose it.

### `packages/types/src/vocabulary/features/type-annotations/tuple-types/named-tuple-members/type.ts::Type`

The named-tuple-members type of the vocabulary.

### `packages/types/src/vocabulary/features/type-annotations/tuple-types/named-tuple-members/type.ts::Type::Element`

The `Element` namespace of named tuple members: `type.element.tuple` is a kind of its own; `type.element.tuple.member` is a kind of its own, with the slots `name` and `type`. It is one member of a tuple type with its name (C#'s `(int count, string name)`).

### `packages/types/src/vocabulary/features/type-annotations/type-assertions/index.ts::TypeAssertions`

Type assertions: an expression is taken to have a narrower type than its own. It adds `expression.cast.assertion`.

### `packages/types/src/vocabulary/features/type-annotations/type-operators/index.ts::TypeOperators`

Type operators: an operator before a type makes another type of it. It adds `type.expression.unary`.

### `packages/types/src/vocabulary/features/typescript-declarations/index.ts::TypeScriptDeclarations`

TypeScript's declarations: abstract fields and construct signatures, parameters that declare a field, and the `implements` clause. It adds `declaration.member.field.abstract`, `declaration.member.signature.construct.abstract`, `declaration.parameter.accessLevel`, `declaration.parameter.readonly` and `clause.implements`.

### `packages/types/src/vocabulary/features/type-tests/index.ts::TypeTests`

Type tests: an operator asks whether a value has a type. It adds `expression.binary.membership.instanceof`.

### `packages/types/src/vocabulary/features/unsigned-shift/index.ts::UnsignedShift`

Unsigned shift: a right shift that fills with zeros, and its assignment. It adds `expression.binary.shift.right_unsigned` and `expression.assignment.compound.shift_right_unsigned`.

### `packages/types/src/vocabulary/features/variadic-parameters/index.ts::VariadicParameters`

Variadic parameters: a function's last parameter takes any number of arguments. It adds `declaration.parameter.variadic`.

### `packages/types/src/vocabulary/features/verbatim-strings/index.ts::VerbatimStrings`

The verbatim-strings feature: a string whose text escapes nothing but its own quote. C# composes it.

### `packages/types/src/vocabulary/features/verbatim-strings/literal.ts::Literal`

The verbatim-strings literal of the vocabulary.

### `packages/types/src/vocabulary/features/verbatim-strings/literal.ts::Literal::String`

The `String` namespace of verbatim strings: `literal.string.bytes.verbatim` is a kind of its own, with no `elements`; `literal.string.interpolated.verbatim` is a kind of its own; `literal.string.verbatim` is a kind of its own, with no `elements`. They are C#'s `@"a\b"`, `$@"{x}"` and `@"a"u8`, where a backslash is text.
