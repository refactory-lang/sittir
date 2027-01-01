# A published Rust API for semmetree's grammars

**Status:** approved by the user, 2026-12-10 ("Approve"), with the six calls below. Written by smtree-brainstorm. The user's picks the same day:
- "Rust tool authors": who the API is for;
- "Trees as data": what serde serializes;
- "The data is enough": what loading a tree back gives;
- "A: views + data": what a caller holds.

## Why

The user, 2026-12-09:
- "native api... something lightweight, and uses compile time mapping to project the node structs down to the arena records... so that the api user doesn't need to think about it";
- "serde serialization instead of js-side".

The API is for Rust developers who build linters, codemods and formatters on semmetree's grammars. They need:
- a crate per grammar, documented and versioned;
- reads that copy nothing;
- builds, edits and renders without touching semmetree's storage;
- trees that serialize as data.

## Today

- **The crates are the addon's internals.**
  - Each grammar crate is a `cdylib` and `rlib` whose default features are `napi-bindings`. Its description reads "napi-rs binding for the semmetree Rust engine, TypeScript grammar."
  - Records, `semmetree-core`'s "record codec and its entry points", sit behind its `arena` feature, which no default turns on.
  - `semmetree-core` has 32 `pub mod`s, written for the addon.
  - `semmetree-engine` holds the one tree-sitter runtime every addon shares (`links = "semmetree_engine"`), and `semmetree-node-macros` holds the derive.
  - None of them has a public surface designed for callers.
- **The native shape is settled.** The shared-arena spec rules that the node is "the single typed projection, on the native side". Each kind has a generated node struct (`GeneratorFunctionNode`).
  - Its derive (`::semmetree_core::Node`) reads the struct's attributes. They map each field onto a record word at compile time (`#[slot(field = field::NAME, word = 3, width = 1, …)]`).
  - From them the derive emits:
    - the kind's record view (`GeneratorFunctionNodeRecord<'_>`);
    - a `…Fields` trait that the struct and the view both implement;
    - a `new` constructor.
  - The `Fields` accessors serve renders: they answer slot views, list items, layout and separator kinds.
- **A slot holds a reference into a parse or an owned value.** `SlotValue<T>` is `Coord(NodeCoordinate)` or `Node(T)`. A rendered coordinate writes its source bytes between its sides, so a node whose untouched children are coordinates renders those children as they were read.
- **Parsing.**
  - `Engine::parse` keeps the tree-sitter tree (`ParsedTree`).
  - `Engine::parse_records` reads the whole tree into the engine's arena in one walk and keeps no tree.
- **serde** is already a dependency of `semmetree-core` and every grammar crate.
- **The JSON form was built once and then turned off.**
  - The maintainer ruled its shape on 2026-10-16 and 10-17 (`docs/archive/superpowers/plans/2026-10-17-leaf-render-and-node-json.md`), and JavaScript wrote and revived it.
  - On 2026-10-26 the public record builders plan set the boundary "No JSON". Since then every node's `toJSON` and `engine.reviver` refuse by name (`common/src/json-refusal.ts`).

## Goals

- **One published crate per grammar**, `semmetree-<grammar>`, with `semmetree-core`, `semmetree-engine` and `semmetree-node-macros` beneath it. Each crate:
  - builds with records and without napi by default;
  - documents every public item;
  - publishes from CI at the workspace's version.
- **Reads through views.**
  - A tool parses a source into a tree. The parse reads the whole source into records in one walk, as `Engine::parse_records` does, and the tree owns them.
  - Each kind has a view type: `Copy`, borrowing the tree for `'t`, and copying nothing.
  - A view has one method per slot. It returns:
    - for a child, the child's view;
    - for an optional slot, an `Option`;
    - for a list, an iterator;
    - for a choice or a supertype, an enum of views to `match` on;
    - for a leaf, its text.
  - A view method reads its record's word. The kind's slot attributes decide which word, at compile time.
  - Any view's `descendants()` walks its subtree in document order and yields each node as the grammar's any-node view enum.
- **Builds through data.**
  - Each kind has a data type: owned, the build input and the serde form.
  - A tool builds a data value and renders it.
- **Edits keep the source.**
  - A view converts to its data type with every child kept as a reference into the tree.
  - A tool replaces the slots it changes, and the render writes every untouched child's original bytes.
- **serde.**
  - A view and a data value serialize to one form: the JSON form the maintainer ruled in October (§ The serde form).
  - The data type deserializes from it, and a deserialized value renders through the grammar's layout. Its text matches the original's code; its spacing may differ.
- **JavaScript.**
  - A node's `toJSON` returns the same form, produced by the native serializer.
  - `JSON.parse(text, engine.reviver)` revives it through the native deserializer.
  - Both replace the refusals.

## Non-goals

- Queries and the portable layer stay JavaScript's for now. A later spec can bring them to Rust.
- The serde form doesn't carry source bytes or spacing, so it can't reproduce a file byte for byte.
- No change to storage, records or the render engine.
- Besides `toJSON` and `engine.reviver`, no JavaScript API changes.

## Anti-goals

- **No storage in the public API.** No record, arena address, cell or word appears in a public signature, type name or doc example.
- **No run-time field mapping.** A view method reads its word through constants the derive wrote, never through a table looked up at run time.
- **One derivation.** Views, data types and the serde form all come from the node struct and its attributes, with no second description of a kind.
- **One JSON form.** Rust and JavaScript write it with one serializer, so the two can't drift apart.
- **No napi or Node dependency** in a tool's default build.

## The end state

```mermaid
flowchart LR
  source["source text"] -->|"parse"| tree["tree (owns the records)"]
  tree -->|"root()"| root["root view"]
  root -->|"slot methods, descendants()"| views["child views, enums, text"]
  views -->|"to data"| data["data value: untouched children stay references"]
  data -->|"replace slots"| edited["edited data"]
  edited -->|"render"| text["text: untouched children's bytes as read"]
  views -->|"serialize"| form["JSON form: kinds, slots, text, comments"]
  data -->|"serialize"| form
  form -->|"deserialize"| loaded["data value"]
  loaded -->|"render"| layout["text through the grammar's layout"]
```

### Crates

- `semmetree-<grammar>` is the crate a tool depends on. Its public items are the parse entry, the tree, the view and data types per kind, and render.
- Its default features turn on `arena` and leave out `napi-bindings`. The addon build turns `napi-bindings` on.
- `semmetree-core`'s modules that the public types need are public. The rest become crate-private where no grammar crate reads them. Which is which is the plan's census.

### Views

- The derive emits the view from the slot attributes it already reads, with one public method per slot.
- A view borrows the tree, so a tool can't keep one past it.
- **A tree with parse errors has no typed root** (the user, 2026-12-10, "root() refuses", over a `Result` from every slot method). Where the parse holds an `ERROR` or missing node, `root()` refuses with the tree's error regions, so a slot method never meets a node its type doesn't allow and stays infallible. Such a tree still serializes, writing its `ERROR` nodes.
- The public view type is named for the kind (`GeneratorFunction<'t>`). The record view the renderer uses stays crate-private, or becomes this type if their methods agree.
- A choice or supertype is an enum over its members' views, as the generated `AnyNode` and supertype enums are over the node structs.

### Data

- **The data type is the kind's node struct** (`GeneratorFunctionNode`): its slots, as `SlotValue`, and its `new`.
- Render state (the `layout` and `height` fields, the wire attributes) leaves its public fields and its serde form.
- A slot holding `SlotValue::Coord` is a reference into the tree it was read from, and rendering it needs that tree. A coordinate never renders against another tree: either the data value's type carries the tree's borrow, or the render refuses it.

### The serde form

The form is the maintainer's JSON form of 2026-10-16 and 10-17, moved to the native side:
- **Kinds by name, never by id.** `$type` is the name of the node's kind as the node surface gives it, so a folded kind writes its fold's name (`qualified_identifier`), and loading builds it through the fold's one builder.
- **Slots by accessor name,** the spelling the node API, `$with`, the build config and queries share (`hashBangLine`). A leaf writes `$text`.
- **Only structure, leaf text and comments.** Layout, source gaps, coordinates and storage stay out, so a loaded value renders with the grammar's layout.
- **Comments are Babel-style.** `leadingComments`, `trailingComments` and `innerComments` are arrays of comment leaves, each left out when empty.
- **Units and kind-enum values** are `{ "$type": "<name>" }`. A keyword's presence is `true`, or left out when false.
- **Parse errors.** An `ERROR` or missing node writes `{ "$type": "ERROR", "$text": … }`, and loading refuses it by its path.
- **Loading** refuses an unknown kind or slot by its JSON path (`$.name: function_item has no slot 'nmae'`).

So rust's `fn f(a: u8) {}` writes `{ "$type": "function_item", "name": { "$type": "identifier", "$text": "f" }, "parameters": { "$type": "parameters", … }, "body": { "$type": "block", … } }`.

- Serializing a view walks the records, and serializing a data value walks its slots. A data value whose slots hold coordinates serializes them through the tree they reference.
- Deserializing gives a data value with every slot owned.
- The derive writes the serde names from the node model, so Rust and JavaScript agree.

### JavaScript

- A node's `toJSON` calls the native serializer, so `JSON.stringify(node)` works, for built and parsed nodes in both storages. An object-storage node reaches the serializer by the same crossing a render takes.
- `engine.reviver` calls the native deserializer and builds what it returns through the engine. It stays the only way back: there is no `fromJSON`.

## Verification

- **Round trip.** Over the corpus reference's projects (every grammar):
  - parse, serialize, deserialize, render and reparse;
  - the reparsed tree serializes to the form the first parse did.
- **The October cases.** The JSON plan's checks hold against the native form: the `fn f(a: u8) {}` shape above, a leading `// x` as `leadingComments: [{ "$type": "line_comment", "$text": "// x" }]`, and `ERROR` refused by path.
- **Edit.** Replacing one slot of a parsed node and rendering changes only that slot's bytes.
- **Default build.** A tool crate depending on `semmetree-typescript` with default features builds with no napi crate in `cargo tree`.
- **Documentation.** Every public item is documented (`#![deny(missing_docs)]` on the public modules).
- **JavaScript.** `JSON.stringify(node)` equals the Rust serializer's output for the same tree, in both storages, and `JSON.parse(text, engine.reviver)` rebuilds a node that serializes to the same text.

## Calls made here, for review

- The public view type is named for the kind (`GeneratorFunction<'t>`), with no "Record" in a public name.
- The data type is the existing node struct, not a second struct per kind.
- The serde form is the October JSON form, unchanged, now written natively.
- A grammar crate's default features are `arena` without `napi-bindings`.
- Queries stay out of v1.
- `toJSON` and `engine.reviver` work again, through the native side. That reverses the "No JSON" boundary, and both are API rows for the user.

## Left to the builder

- Which `semmetree-core` modules the public types need, and the visibility of the rest.
- The derive's expansion of view methods, and whether the renderer's record view and the public view become one type.
- Whether a tree owns its records or borrows a parser object's arena. Either way a view borrows the tree.
- Which of the two guards keeps a coordinate on its own tree (§ Data).
- The crate docs' structure and examples.
- The publish workflow and its credentials, which are the user's to provide.
