# `$set`: in-place edits that keep the source

**Status:** Superseded by the [TextRef design](2026-12-16-textref-rendered-text-design.md#owner-edits), which the user adopted on 2026-12-20. A live tree changes only through `$update(callback)`, which commits a draft's changes to its owner; `$with` returns an independent result; the in-place trivia setters go; and no structure is shared between trees, so a change never reaches another tree. The record below was proposed. The maintainer set the direction on 2026-11-26 and answered questions 1, 2, 3, 5 and 7 on 2026-12-10 (§ Decided). Questions 4 and 6 were answered the same day, on the arena owner's costed proposal, with a third question on aborts (§ Decided). A `$set` on a child that a `$with` copy shares reaches both trees (§ Decided, 9). Every question is answered. `$set` on slots is a prerequisite of the portable transforms (`2026-12-10-portable-transforms-design.md`, approved 2026-12-10).

## Intent

An edit to a node changes it in place, and only the edit's own text changes in the render. Every other byte of a parsed source comes out as it was written. The maintainer reached it from a comment write ("when a span of text in the source gets derefed, the spot that was changed points to the new node that supplies its text"). They noted that the source then works as the node's template ("almost as if the source functions as a replacement template..... for the node's actual template"), and widened it to every edit ("Let's consider handling all edits this way").

## The surface

- **`node.$set.<slot>(value)`** replaces a slot's value in place and returns nothing. It's named `$set` "so it doesn't conflate the 2": `$with` keeps building a new node, and the edit facet `$edit` of the node API spec (`2026-10-02-node-query-traversal-modification-api-design.md`) keeps its own meaning.
- **A node is a reference.** A `$set` changes the node wherever it's held, not only along the route the caller took (the maintainer: "it's a reference so it changes wherever it was referenced not just that path"). This holds for parsed and built nodes alike, as a `$trivia` write already does for a parsed node's sides.
- **A comment or blank-line write** (`$trivia`) is the same edit, made to a side rather than a slot.

## How it renders

- **A parsed node: the source is its template.** The parse keeps a list of replaced ranges, each naming the node, the slot or side it replaces, and the value or row that now supplies its text. A node with no replaced range inside it renders as its source bytes, as today. A node with one renders as a template: its source byte runs between its children are its fixed parts, its children are rendered by the same rule, and each replaced range is filled by its value through the writer. The seams at a replaced range are the writer's seams for that slot or side. The order of replaced ranges at one offset is the template's part order: an outer node's leading side before an inner node's, and an inner node's trailing side before an outer node's. The offsets are the original source's, so they never shift, as with tree-sitter's incremental parse run in reverse (the maintainer: "It's almost like tree-sitter's own incremental parse in reverse"). The source isn't copied or shifted, and the new text is held elsewhere ("we don't have to shift the source - it's effectively stored in another place").
- **A built node has no source.** A `$set` writes its record (§ Decided, 6), so a render reads the new value where it reads every value.

Arena storage holds the parse's list in its chunks, on the read's side record (one word per read). A built node needs no list. The first part built is the comment-write case, the arena plan's Task 6f: its list holds a written side's row against the node and side, and its entries are keyed so a slot can be named too.

## Not changed

- `$with` builds a new node, and a rebuilt parent's gaps come from options, as ruled on 2026-11-15.
- The edit facet `$edit`, with its transform verbs over list slots, stays as the node API spec has it.

## Decided, 2026-12-10

The maintainer answered question 1 with "Nothing (Recommended)", and questions 2, 3, 5 and 7, as written here, with "Accept all (Recommended)". Questions 4 and 6, and a question 8 on aborts, followed on the arena owner's costed proposal.

1. **`$set` returns nothing.** `n.$set.name(x);` reads as a statement, and no result can be mistaken for `$with`'s new node. Two sets are two statements.
2. **A `$set` admits what its slot's `$with` admits,** through the same builder checks.
3. **A `$set` on a list slot replaces the whole list,** which renders with gaps from the options, as `$with`'s does. An item edit goes through `$edit`'s verbs, which rebuild the list (the maintainer, 2026-12-10: "Keep the rebuild").
5. **Counts:** a `$set` releases the old value's count and holds the new one, as every record holds one. The arena's lists hold counts of what they name.
7. **A later reparse** parses the rendered text as a new tree, inside the transaction that stages the file (the portable transforms spec, § Writing back). What replaces the node API spec's `$commit()` through tree-sitter stays with that spec.

4. **Caches keyed by node learn of a `$set` through one change count** ("One change count (Recommended)"). Every `$set` and every release moves the count arena views already check (`releaseCount`). Each cache keyed by node compares it on a hit and refills after a change, in both storages: `hoistRead`'s reads, the portable classifier's rendered text, an edit's `places` and the portable read's maps. Assigning the slot alone would leave them stale, and a cache held on an ancestor can't be reached from the node that was set.
6. **A `$set` on a built node writes its record** ("Write the record (Recommended)"). The cell is rewritten in the record itself, and a list slot gets a new run, so there's no built list. A render and a read pay nothing with or without a `$set`, since a render prepares fresh and the slot cache checks the change count. Only text is interned, so equal records are never merged: a record is one node, which a `$with` copy may share with its original (9).
8. **An abort undoes its `$set`s** ("Undo them (Recommended)"). Each `$set` logs the value it replaced, paid only when a set is made. A transaction that aborts, or a scope that closes without keeping its work, restores them, so the tree is as it was before.

9. **A child a `$with` copy kept is one node in both trees** (the maintainer, 2026-12-10: "Yes, one node (Recommended)"). A `$with` copy keeps its untouched cells (`Arena.keep`), so the original and the copy share those child records, and a `$set` on one reaches both trees, as "a node is a reference" says. It costs nothing.
