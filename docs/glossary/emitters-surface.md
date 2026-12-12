# `packages/codegen/src/emitters/surface` — Function Glossary

Per-declaration reference for `packages/codegen/src/emitters/surface/`: the facts the emitted API is named and wired by, derived after the compiler has finished.

---


### `packages/codegen/src/emitters/surface/diagnostics.ts::renderAsEntryRecords`

One blocking `render-as-entry-missing` record per external scanner token that has a factory and no text shape, named by the external rule and, when the token is read as another kind, by that kind too. The textless leaf kinds come from the built-from-text classification of the node map, so the check needs the surface derived; the externals and the kinds they are read as come from the evaluated grammar (`raw`), which still names the externals as the grammar's author wrote them. Records owned by a dead enrich mint are dropped (`withoutOrphanedGroups`).

### `packages/codegen/src/emitters/surface/diagnostics.ts::SurfacedCompilation`

A compilation after its surface is derived and checked: `compilation` carries the grammar diagnostics with the surface-side records in place (a compilation with none is returned as it came), and `blocked` is the records among them that stop generation.

### `packages/codegen/src/emitters/surface/diagnostics.ts::SurfacedDiagnostics`

The grammar diagnostics with the surface-side records in place, and the records among them that block: what a gate that has no compilation (a diagnosis alone) reads.

### `packages/codegen/src/emitters/surface/diagnostics.ts::DiagnosisToSurface`

What `surfaceDiagnosis` reads: the grammar diagnostics, the blocked subset, and the assembled model when there is one (`AssembledDiagnosis`). A gate's outcome and a `GrammarDiagnosticError` both have this shape.

### `packages/codegen/src/emitters/surface/diagnostics.ts::surfaceDiagnosis`

The same check over a diagnosis the front half assembled, whether or not the compile gate passed it, for `tool grammar-diagnostics` (which diagnoses an evaluated grammar without compiling a package) and for the generation gate when `compileGrammar` rejects a grammar: the surface-side records join the list beside the compiler's, and the ones that block join `blocked`, so one run reports every blocker. It completes the node map first (`completeNodeMap`), since the surface is derived over a hydrated map. A diagnosis with no assembled model (a blocker found before the front half ran) is returned as it is.

### `packages/codegen/src/emitters/surface/diagnostics.ts::surfaceCompilation`

Derives the compilation's surface once, if it is not derived yet, and runs the surface-side checks on every call: the records are computed once per node map and kept, and the blocking decision is made again from the current expectations and allowed codes, so a retry over the same compilation blocks as the first call did. The records go into `grammarDiagnostics` at `surfacedCompilerAt`, where the compile-time check used to put them, and they block as any grammar diagnostic does: `blockedRecords` over the grammar's expectations and the allowed codes. Both the generation gate and `generate` call it, so a compilation that reaches generation unsurfaced is checked the same way.

### `packages/codegen/src/emitters/surface/diagnostics.ts::interiorBacktrackingRecords`

The records for the regex of each structured token's interior (`interiorOf`), checked without its anchors. It is built from the slots' patterns and the literals between them, so a pattern that is safe alone can still back-track against its neighbour; the surface side owns it because the interior is an emitter fact, and the compiler's check never sees it.
