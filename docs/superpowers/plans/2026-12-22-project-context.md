# Projects, Phase 1: Building Files That Refer to Each Other

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `engine.openProject()` builds a set of new files whose references are written from their declarations, with the imports they need, and saves them all or none.

**Architecture:** A native register holds files, scopes and declarations. It is filled by hand and from the parse of each finished file, never from a built tree. In JavaScript, a project wraps the engine's builders, gives each file under construction a `ProjectFile` that picks names and notes imports, and stages the files it finished.

**Tech Stack:** TypeScript (ESM, `.ts` imports), Rust (`sittir-core`, napi), Vitest, Cargo.

**Spec:** `docs/superpowers/specs/2026-12-22-project-context-design.md`, § Phases, phase 1. Phases 2 to 4 get their own plans.

**Status:** Written 2026-12-22, after the user approved the spec. Not started. Executor: named at handoff.

**Base:** `master` after the first of the two vocabulary pull requests, whose rows give imports one shape (the bindings spec, § 3.6). Read each file named here again at that base: slot and path names move with it.

## Global Constraints

- Names of the public calls and types below are placeholders. Send them to the user as API rows before Task 3's commit, with the examples in Task 3.
- No branch on a language outside the per-language `importPath` default (Task 5). A difference between languages is a fact on a vocabulary path.
- `engine.parse`, `engine.build`, `engine.render`, `engine.create` and `engine.write` run no new code. The paired rows show it (Task 10).
- A reference is an ordinary node. No field, stamp or mark on a node says it came from a project.
- The project never invents a name, and never removes or sorts an import a file already had.
- The register holds no node and no tree.
- Both storages, arena and object, behave the same.
- The hand-written API carries JSDoc in source. Everything else is explained in the glossary, not in comments.
- No generated file is edited by hand. Regenerate with `gen --all`.

## Review Focus

1. A file with a directive or an opening comment and no import (`'use strict'`, a licence header, a python docstring): the added import goes after it, and the comment stays the file's first thing.
2. A name used both as a type and as a value: one import, not type-only.
3. A callback that throws after asking for references: nothing is staged, and the next file sees none of its names.
4. A local variable with the same name as an imported one, in a function that uses neither: phase 1 refuses it, and the message says which two places clash and offers `local`.
5. The same file created twice in one project, or created where a file already exists on disk: refused, naming the path.

---

### Task 1: The facts a path states about names

**Files:**
- Modify: `packages/types/src/vocabulary/utils.ts` (the markers), the declaration paths under `packages/types/src/vocabulary/`
- Modify: `packages/codegen/src/bindings/vocabulary.ts` (read them), `packages/codegen/src/emitters/engine.ts` (stamp them for JavaScript), `packages/codegen/src/emitters/kind-id-rust.ts` (stamp them for Rust)
- Test: `packages/codegen/src/bindings/__tests__/vocabulary-names.test.ts`

**Interfaces:**
- Produces, in `packages/types/src/engine-api.ts`:

```ts
export type NameSpace = 'value' | 'type';

/** What a kind states about names, by kind id. A kind with no entry declares nothing and opens no scope. */
export interface NameFacts {
	/** The namespaces the kind's `name` is declared in. */
	readonly declares?: readonly NameSpace[];
	/** The kind holds the declarations beneath it: every declaration, and a block. */
	readonly scope?: true;
	/** The path an instance of the declaration is built by. */
	readonly instance?: string;
	/** The declaration is reached through an object. */
	readonly member?: true;
}
export type NameTable = Readonly<Record<number, NameFacts>>;
// LanguageHooks gains: readonly names?: NameTable;
```

- Produces, in each grammar's crate: `pub static NAME_ROLES: &[NameRole]`, by kind id, with `sittir_core::names::NameRole { declares_value: bool, declares_type: bool, scope: bool }`.

- [ ] **Step 1: Census.** List every path under `declaration` in the five languages with bindings: does it hold `name`, which namespaces does it declare, is it a member, what builds an instance. Record it in the glossary entry of `NameFacts`. A path whose answer differs between languages goes to the user as a row before Step 3, with the two languages' forms side by side.
- [ ] **Step 2: Write the failing tests** on a synthetic vocabulary:
  - a path marked as declaring a type gives `declares: ['type']`, and a refinement of it inherits that
  - typescript's class and enum give `['value', 'type']`
  - `instance` on typescript's class is `'expression.call.construct'`, on python's `'expression.call'`, on rust's struct `'expression.collection.struct'`
  - `statement.block` gives `{ scope: true }` and declares nothing
  - a marker naming a path the vocabulary lacks is a diagnostic naming both paths
- [ ] **Step 3: Run them.** `pnpm exec vitest run packages/codegen/src/bindings/__tests__/vocabulary-names.test.ts`. Expected: they fail, since the reader ignores the markers.
- [ ] **Step 4: Implement.** The markers follow the form the vocabulary's modifiers use at the base (a type the path's interface extends), and add no slot. A member is a path under a `declaration.member`, so it needs no marker.
- [ ] **Step 5: Regenerate and commit.** Only `api.ts`, the vocabulary's generated files and the crate table move. Any other moved file is a stop.

### Task 2: The register, in `sittir-core`

**Files:**
- Create: `rust/crates/sittir-core/src/names.rs`
- Modify: `rust/crates/sittir-core/src/napi_engine.rs`, `lib.rs`
- Test: in `names.rs`, and `rust/crates/sittir-parity-tests/tests/names.rs`

**Interfaces:**
- Consumes: `NAME_ROLES`, the `Nodes` trait (`nodes.rs`)
- Produces:

```rust
pub enum Space { Value, Type }
pub struct Declared { pub name: Box<str>, pub space: Space, pub kind: KindId, pub span: Span, pub scope: ScopeId, pub file: FileId, pub level: Level }
pub enum Level { Exported, Private, Unknown }

impl Register {
    pub fn read_file(&mut self, module: &str, nodes: &mut dyn Nodes<'_>, roles: &[NameRole]) -> FileId;
    pub fn register(&mut self, module: &str, name: &str, space: Space, on_disk: bool);
    pub fn find(&self, name: &str, module: Option<&str>, space: Option<Space>) -> Vec<Declared>;
    pub fn declared_in(&self, module: &str) -> Vec<Declared>;      // every depth, in tree order
    pub fn missing(&self, module: &str) -> Vec<Box<str>>;          // registered by hand, not declared by the file read since
    pub fn drop_file(&mut self, module: &str);
}
```

- [ ] **Step 1: Write the failing tests:**
  - a function in a function: two declarations, the inner one's scope is the outer
  - two declarations of one name in one scope (overloads) are both kept, in order
  - `read_file` twice for one module leaves only the second's names
  - names registered by hand, then `read_file` of that module: declared ones are confirmed, the others are `missing`
  - a name under an `ERROR` is not registered
  - `level` is `Unknown` where the declaration's path states no access level
  - both backers of `Nodes` give the same declarations over every corpus fixture (parity test)
- [ ] **Step 2: Run them.** `cargo test -p sittir-core names` and the parity test with `--features arena`. Expected: they don't compile.
- [ ] **Step 3: Implement** in one walk of the tree. A scope is entered at a kind whose role has `scope` and left after its last descendant.
- [ ] **Step 4: The napi surface.** One class, `NameRegister`, over the calls above. `read_file` takes a tree the engine parsed. It returns plain objects, never node handles.
- [ ] **Step 5: Run and commit.** Clippy in the four configurations, `cargo test` for `sittir-core` with and without `arena`, and parity.

### Task 3: A project, and names registered by hand

**Files:**
- Create: `packages/common/src/project.ts`
- Modify: `packages/types/src/engine-api.ts` (`Project`, `Engine.openProject`), `packages/common/src/create-engine.ts`
- Test: `packages/common/tests/project-register.test.ts`, `packages/types/tests/project.test-d.ts`

**Interfaces:**
- Produces:

```ts
export interface Declaration {
	readonly name: string;
	readonly namespaces: readonly NameSpace[];
	/** The project file's path from the project's directory, or a module's name as an import writes it. */
	readonly module: string;
	/** The vocabulary path it reads as; `undefined` for a name registered by hand. */
	readonly path: string | undefined;
}
export type RegisteredNames = readonly string[] | { readonly types?: readonly string[]; readonly values?: readonly string[] };
export interface ProjectOptions {
	readonly directory?: string;
	/** How `from` names `to` in an import, both from the project's directory. Defaults to the language's own form. */
	readonly importPath?: (from: string, to: string) => string;
}
export interface Project<API extends LanguageAPI, M extends BuilderMode> extends Disposable {
	readonly directory: string | undefined;
	readonly build: BuildSurface<API, M>;
	register(module: string, names: RegisteredNames): void;
	find(name: string, options?: { readonly in?: string; readonly namespace?: NameSpace }): readonly Declaration[];
	create(path: string, fn: (build: BuildSurface<API, M>, file: ProjectFile<API>) => RootInput<API>): void;   // Task 4
	staged(): readonly string[]; diff(): readonly FileChange[]; files(): ReadonlyMap<string, string>;          // Task 4
	save(): Promise<void>; discard(): void;                                                                   // Task 9
}
// Engine gains: openProject(options?: ProjectOptions): Project<API, M>
```

  The declared `Project` and its `engine()` are replaced.

- [ ] **Step 1: Write the failing tests:**
  - `register('node:fs', ['readFileSync'])`, then `find('readFileSync')` gives one declaration, `{ name: 'readFileSync', namespaces: ['value'], module: 'node:fs', path: undefined }`
  - `{ types: ['Stats'], values: ['Stats'] }` gives one declaration with both namespaces
  - `find` with a module that lacks the name gives `[]`
  - `openProject` on csharp, regex and scm throws `csharp has no bindings, so a project can't tell its declarations`
  - a disposed project's calls throw, and disposing the engine disposes its projects
  - two projects of one engine don't see each other's names
  - types: `project.build` is the engine's builder surface in both modes, and a portable engine has no `openProject`
- [ ] **Step 2: Run them** from the root: `pnpm exec vitest run packages/common/tests/project-register.test.ts`. Expected: `engine.openProject is not a function`.
- [ ] **Step 3: Implement** `createProject(engine, hooks, options): Project` in `project.ts`. `create-engine.ts` gains only the `openProject` member and the disposal of open projects. The register is opened at the project's first use of it.
- [ ] **Step 4: Send the API rows** (this block, Task 4's and Task 5's, and the spec's example) to the user, and wait for the answer before committing.
- [ ] **Step 5: Run, then commit.**

### Task 4: Building in a file

**Files:**
- Modify: `packages/common/src/project.ts`
- Create: `packages/common/src/project-file.ts`
- Test: `packages/tools/src/__tests__/project-create.test.ts` (it needs real grammars)

**Interfaces:**
- Consumes: `scopedBuild`'s wrapper form (`create-engine.ts`), `Register.read_file`
- Produces: `ProjectFile { readonly path: string }`, extended by Tasks 5 and 6; `declaredBy(node: object): string | undefined`, the file a declaring node was built in

- [ ] **Step 1: Write the failing tests,** in both storages and all three languages:
  - `create('a.ts', …)` stages `a.ts`; `files().get('a.ts')` is its text; nothing is on disk
  - after it, `find('wrapItem', { in: 'a.ts' })` gives the built function, with its path
  - a function built in the callback and not placed is not found afterwards
  - a callback that throws stages nothing, leaves `find` as it was, and its error comes out unchanged
  - a root whose text parses to another tree is refused, naming the first path that differs
  - `create` inside a `create` callback throws, naming both files
  - a path created twice, and a path that exists on disk, are refused, naming the path
  - `diff()` gives `before: undefined` for a new file
- [ ] **Step 2: Run them.** Expected: `create` is not implemented.
- [ ] **Step 3: Implement.** The project's builders wrap the engine's. For a kind whose `NameFacts` has `declares`, the wrapper records the node's file in a `WeakMap`; for any other kind it does nothing. When the callback returns: place the noted imports (Task 7), render, parse, compare the built tree with the parsed one, read the names from the parse, check them (Task 8), stage the text. A refusal at any point undoes the register's change for that file.
- [ ] **Step 4: Run, then commit.**

### Task 5: The name a file writes

**Files:**
- Create: `packages/common/src/project-names.ts`
- Modify: `packages/common/src/project-file.ts`
- Test: `packages/common/tests/project-names.test.ts`, `packages/tools/src/__tests__/project-reference.test.ts`

**Interfaces:**
- Produces:

```ts
export interface WrittenName {
	/** The segments the name is written with: `['FunctionItem']`, `['T', 'FunctionItem']`. */
	readonly segments: readonly string[];
	/** The import the file needs and doesn't have. */
	readonly import?: { readonly module: string; readonly export: string; readonly local: string };
}
// ProjectFile gains:
//   written(declaration: Declaration | object, options?: { local?: string }): WrittenName
//   reference(declaration: Declaration | object, options?: { as?: NameSpace; local?: string; on?: object }): API['node']
```

- [ ] **Step 1: Write the failing tests,** one per rule of the spec's § How a reference is written, in this order, the first that applies deciding:

| Case (typescript, `wrap.ts`) | `written` |
| --- | --- |
| declared in `wrap.ts` | `['wrapItem']`, no import |
| declared in `namespace N` in `wrap.ts` | `['N', 'inner']` |
| `wrap.ts` already asked for it | the same name, one import in all |
| `wrap.ts` holds `import type * as T from './types.js'` | `['T', 'FunctionItem']` |
| registered in `types.ts` | `['FunctionItem']`, `{ module: './types.js', export: 'FunctionItem', local: 'FunctionItem' }` |
| the same, with `{ local: 'RustFunction' }` | `['RustFunction']`, `local: 'RustFunction'` |

  Then python (`from .types import FunctionItem`) and rust (`use crate::types::FunctionItem;`), and the refusals:
  - the name is taken: `wrap.ts already declares FunctionItem; give the import another name with local`
  - the declaration's level is private: `helper is private to a.ts`
  - its level is unknown and its file is another one: `a.ts doesn't say whether helper is exported`. Typescript's exports read their level only after the second vocabulary pull request, so until then its finished files are referred to from each other through `register`
  - a member with no `on`: `area is a member of Shape; say on which object`
- [ ] **Step 2: Run them.** Expected: `file.written` is not a function.
- [ ] **Step 3: Implement** `writtenName(file, declaration, options)` in `project-names.ts`, pure over the register and the file's noted imports. The default `importPath` is the one per-language function: relative with `.js` for typescript, relative and dotted for python, from `crate` for rust. `reference` builds `identifier`, `identifier.qualified`, or `expression.member` when `on` is given, through the language's generated `portableBuild`, wrapped as `scopeBuilders` wraps it. In a type it builds the type level's form.
- [ ] **Step 4: Run, then commit.**

### Task 6: Calls and instances

**Files:**
- Modify: `packages/common/src/project-file.ts`
- Test: `packages/tools/src/__tests__/project-forms.test.ts`

**Interfaces:**
- Produces: `call(declaration, args: readonly object[]): API['node']`; `construct(declaration, args: readonly object[] | Readonly<Record<string, object>>): API['node']`

- [ ] **Step 1: Write the failing tests:**
  - `call(bar, [one])` renders `bar(1)` in all three languages
  - `construct(Foo, [one])` renders `new Foo(1)` in typescript and `Foo(1)` in python; `construct(Foo, { a: one })` renders `Foo { a: 1 }` in rust
  - with `function bar(a, b = 1, ...rest)`: no argument is refused (`bar takes at least 1 argument, not 0`), one, two and five are taken
  - an overloaded function takes what one of its signatures takes
  - rust: an unknown field and a missing one are refused, naming the field and the struct
  - a name registered by hand is not counted
  - a type alias given to `construct` is refused: `Alias is not something an instance is made of`
- [ ] **Step 2: Run them.** Expected: `file.call` is not a function.
- [ ] **Step 3: Implement.** `call` builds `expression.call { callee, arguments }`. `construct` builds the path in `NameFacts.instance`. The counts are read from the declaration's `parameters`, or `fields`, in its node or its file's parse.
- [ ] **Step 4: Run, then commit.**

### Task 7: The imports a file gains

**Files:**
- Create: `packages/common/src/project-imports.ts`
- Test: `packages/tools/src/__tests__/project-imports.test.ts`

**Interfaces:**
- Produces: `placeImports(root, needed: readonly WrittenName['import'][], used: UsedNames): root`

- [ ] **Step 1: Write the failing tests,** each comparing the whole file's text:
  - two names from one module: one import, in the order they were asked for
  - names from two modules: two imports, after the file's last import
  - no import in the file: first, after a header comment, `'use strict'`, a python docstring, and rust's `#![…]` attributes and `//!` comments
  - every use in a type: `import type { A } from …`; one use as a value: `import { A } from …`
  - a name asked for and never placed: no import
  - the file already imports `{ B }` from that module: `{ B, A }`, one statement
- [ ] **Step 2: Run them.** Expected: they fail with the reference's name undeclared.
- [ ] **Step 3: Implement** with the vocabulary's import paths (`statement.import`, `declaration.import.specifier`, `declaration.import.namespace`), through `portableBuild`. No text is assembled by hand. Whether a name is used, and in which namespace, is read from the built root's identifiers with that name.
- [ ] **Step 4: Run, then commit.**

### Task 8: The check when a file is finished

**Files:**
- Modify: `packages/common/src/project.ts`, `project-names.ts`
- Test: `packages/tools/src/__tests__/project-check.test.ts`

- [ ] **Step 1: Write the failing tests:**
  - a parameter named as an imported name is refused: `wrap.ts: FunctionItem is imported from ./types.js and declared again at 3:15`
  - the same name in the other namespace is allowed (a type `Item` and a value `Item`)
  - a reference to a function built in this file and never placed is refused: `wrap.ts refers to helper, which it doesn't declare`
  - a reference to a function renamed with `$with` before it was placed is refused the same way
  - a refused file leaves the project as it was: `staged()`, `find` and the next `create` show it
- [ ] **Step 2: Run them.** Expected: the files are staged.
- [ ] **Step 3: Implement** over `declared_in(module)`: for each name the file wrote for a reference, no other declaration of that name and namespace at any depth, and the declaration itself present when it is the file's own.
- [ ] **Step 4: Run, then commit.**

### Task 9: Saving all or none

**Files:**
- Modify: `packages/common/src/project.ts`, `rust/crates/sittir-core/src/file_io.rs` only if a restore needs it
- Test: `packages/tools/src/__tests__/project-save.test.ts`

- [ ] **Step 1: Write the failing tests** in a temporary directory:
  - two files that refer to each other, the second's names registered first: both are written, and `tsc --noEmit` passes over them
  - a hand-registered name its file doesn't declare: refused at `save`, naming the file and the name, nothing written
  - a name registered for a module outside the project is not checked
  - a staged file that now exists on disk with other text: refused, nothing written
  - the second write fails (its directory is read-only): the first file is removed again, and the error names the second
  - a file interceptor sees each write once, and one that skips its write leaves the others written
  - `discard()` drops the staged files and their names
- [ ] **Step 2: Run them.** Expected: `save` is not implemented.
- [ ] **Step 3: Implement.** Check every staged file first, then write each through the engine's writer. On a failure, put back what was there before, in reverse order. The text was checked when the file was finished, so `save` parses nothing again.
- [ ] **Step 4: Run, then commit.**

### Task 10: Proof, costs and a real user

- [ ] **Step 1: Resolve by the language's own server.** Over 200 sampled declarations of each corpus project (typescript, python, rust), register the declaration, build a file that refers to it, and ask the server for the definition: it is that declaration. Report agreed, disagreed and no answer per language, with a floor that only rises, in the corpus workflow.
- [ ] **Step 2: The paired rows.** Parse, build, render and query don't move. New rows time a file built in a project against the same file built in the engine and rendered. The added time is one parse, the names pass and the import placement; give each its share.
- [ ] **Step 3: One pinned emitter.** `emitters/pinned/code.ts` drops its hand-built import clauses for a project's, once the pin carries this work. Its generated output is byte for byte the same in all eight grammars. If the pin isn't moved in this pull request, this step is its own, right after the pin moves.
- [ ] **Step 4: The three-way verification** of the coding standards, `validate:native` at +0 −0, both ratchets, the glossary's entries, and the user-facing docs: a section on projects with the spec's example, run as a test.
- [ ] **Step 5: Codex's adversarial review, then the pull request,** with the API rows, the costs and the server's numbers.
