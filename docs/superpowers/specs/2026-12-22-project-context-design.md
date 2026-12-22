# A project: names and scopes across an engine's files

**Status:** approved by the user on 2026-12-22, with its calls as written. Written by sittir-brainstorm from the user's words the same day:
- "at minimum we need to build out the concept of a project (within an engine) where names and scopes can be "registered"";
- on names registered by hand and names read from files: "Both would be in scope - but we should design out the project context fully - if a file (or directory) is added to a project - in theory it's contents would be registered on parse, and if a builder was invoked within a project's context (in theory we can wire up project.build.* over the engine's builders) builder output would automatically be registered as needed";
- "normalizing things to the vocabulary (in the portable api but possibly in the lower level api if we're renaming everything there anyway) should allow us to implement these tools generically";
- "A", on when a reference's name is decided: when it is asked for, for a given file (§ Approaches).

It carries the portable resolver (`2026-12-10-portable-resolver-design.md`) and the portable transforms (`2026-12-10-portable-transforms-design.md`): the resolver fills a project's names, and a transform's writes go through a project. Every public name below is a placeholder. The plan offers them as API rows.

## Why

A name means something only in a scope, and it is written differently in each file that uses it. `FunctionItem` is `FunctionItem` where it is declared, `FunctionItem` with an import in another file, and `T.FunctionItem` in a file that imports the module as `T`. Nothing in sittir knows this today:
- a caller who has a declaration and wants to use it picks the form, the name and the import by hand;
- the pinned emitters keep their own small version, a record per generated name holding its value, its type and whether it needs the builders, and they derive each file's import list from it;
- rename, inline and extract need the names of a whole set of files, and a place to stage the files they change.

## Today

- **`Project` is a type with nothing behind it.** `packages/types/src/engine-api.ts` declares it with `directory`, `engine`, `staged`, `diff`, `files`, `save` and `discard`. No code creates one. It holds engines; this design puts the project in an engine.
- **`engine.read(path)` isn't built.** It rejects as not implemented. `engine.write` and `engine.create` are built, and each returns a `Pending` write.
- **Every engine builder is already called through a wrapper.** `createEngine` wraps the language's builder table once, runs each call inside the engine and settles its result. `create(path, fn)` hands `fn` that table.
- **What the vocabulary gives each language**, counted on 2026-12-22 on the vocabulary branch, over the five languages with bindings:

| A tool needs | Typescript, python, rust | Go, java |
| --- | --- | --- |
| A declaration's name: `name`, holding an identifier | yes, in nearly every declaration that has one; typescript's `let` and `const` hold `declarators`, each with its `name` | functions, methods and types do; fields and variables hold `names` or `declarators` |
| Call `{callee, arguments}`, member access `{object, property}`, dotted name `{qualifier, name}` | the same paths and slots | partly raw: go's call has no `arguments`, its member access is `{operand, field}` |
| Imports | a shape per language; the vocabulary's import rows bring them to one standard (the bindings spec, § 3.6) | a shape per language, in the same rows |
| Creating an instance | differs by language: `expression.call.construct` in typescript, a plain call in python, `expression.collection.struct` in rust | the struct form in go, `expression.call.construct` in java |

  C#, regex and scm have no bindings.
- **Placing a node can copy it.** Under the TextRef design (`2026-12-16-textref-rendered-text-design.md`), each placement has records of its own, and a node placed twice makes two. No field or mark on a node says where it came from.

## Goals

- **One place that knows a set of files' names.** A project holds the scopes and declarations of its files, whichever way they came in.
- **Names register themselves.** Adding a file registers its names when it is parsed. Building in a project registers what is built when something needs it. A name no file shows is registered by hand.
- **A reference is built from its declaration,** in the form asked for, under the name the file it stands in uses, with the import it needs.
- **One implementation, over vocabulary paths.** No branch on a language outside the module adapters. A low-level node goes in and comes out, since the portable builders call the strict ones.
- **Nothing when unused.** `engine.parse`, `engine.build` and `engine.render` do no project work and cost what they cost today.
- **All or none.** A project's changed files are checked together and saved together.

## Non-goals

- **Names across languages.** A project has one language. A repository with two has two projects, saved one after the other.
- **Types.** Nothing is inferred. A call's arguments are counted, not type-checked.
- **Members found through a type.** `x.method` needs the type of `x`, so the caller supplies the object (§ The forms).
- **Fixing a file's existing imports.** Imports the file already had are used and extended, never removed or sorted.
- **Import cycles.** Two files may import each other if the caller builds them so. The project doesn't look for cycles, and python can fail on one when it runs.
- **Watching the disk.** A file changed by someone else after it was added is noticed at save, and refused.

## Anti-goals

- **No invented names.** Where a name is taken, the project refuses and says what took it. It never appends a number.
- **No mark on a node.** A reference is an ordinary name node.
- **No guess.** A name the rules can't settle is a refusal with its reason.
- **No node kept alive by being registered.** The project holds names and places, never nodes.

## Approaches

**A. A reference's name is decided when it is asked for, for a file (the user's pick, 2026-12-22).** The file knows its own names and imports, so it returns a finished name node and notes the import it needs. When the file is finished, one check confirms that every use of the name still means that declaration.
- The caller says which file is being built before building in it.
- Nothing has to follow the node through copies.

**B. The name is decided when the project is saved.** Pieces could be built before their files are known. Each reference would have to remember its declaration after being placed, and a placement can copy it, so nodes would carry a mark, which the TextRef design rules out. It would also report a clash long after the call that caused it.

**C. A register the caller asks by hand:** "is this name free here?", "which import is this?". It is part of A, as the resolver's questions, but alone it leaves the form, the name and the import to every caller, as today.

## The end state

```mermaid
flowchart LR
  disk["files and directories"] -->|"add: parse"| reg["the project's names: files, scopes, declarations"]
  hand["register(module, names)"] --> reg
  subgraph file["one file being built or edited"]
    build["build.*: the engine's builders"] --> root["the file's root"]
    ref["reference(declaration)"] --> root
    ref -.->|"notes"| imports["the imports it needs"]
    imports --> root
  end
  reg --> ref
  root -->|"finished: names read, uses checked"| reg
  root --> staged["staged: diff"]
  staged -->|"save: every file checked, then all written or none"| out["files"]
```

### A project

`engine.openProject({ directory? })` opens a project in an engine. It has the engine's language, storage, builder mode and render options. An engine can have several projects, and each knows only its own files. Disposing a project drops its names and its unsaved changes. Disposing the engine disposes its projects.

The call isn't `engine.project`: that name is taken by `engine.project(node)`, which gives a node's portable structure (`2026-11-13-portable-generated-builders-design.md`).

A language with no bindings has no declarations or scopes to register, so `openProject` refuses it and says why.

### How names get in

| What happens | What is registered | When |
| --- | --- | --- |
| `await project.add('src')` | every scope and declaration in each file | as each file is parsed |
| `project.parse(source, 'a.ts')` | the same, for one source with no file behind it | at the call |
| a file is created or edited in the project | the same, read from the finished tree | when the file is finished |
| a declaration is built in a file, and a reference to it is asked for before the file is finished | that one declaration, provisionally | at the first reference |
| `project.register('node:fs', ['readFileSync'])` | the names given, as that module's exports | at the call |

- **`add` takes files and directories.** A directory gives every file with one of the language's extensions, except what git ignores. `add` returns the files it took and each file's parse errors. Names inside a region that didn't parse are not registered.
- **Building registers nothing by itself.** The project's builders are the engine's, behind a wrapper of the same kind. For a kind that declares a name, the wrapper notes which file the node was built in, in a weak map, and does nothing else. So a piece built and thrown away leaves nothing behind.
- **A provisional declaration is confirmed or refused.** When the file is finished, its names are read from its tree, and they replace the provisional ones. A reference whose declaration isn't there (never placed, or renamed before it was placed) is refused.
- **A hand-registered name is trusted until its file is there.** `register` takes a module outside the project, or a file of the project that isn't written yet, which is how two new files refer to each other. Once that file is finished, or at save, a name it doesn't declare is refused. A module outside the project is never checked.
- **A name has a namespace.** By hand, `['readFileSync']` registers values, and `{ types: ['Stats'], values: ['readFileSync'] }` says which is which. From a tree, it comes from the declaration's path (the resolver spec, § The facts).

**An edit makes a file's names out of date.** They are read again at the next question. A `Declaration` a caller still holds is looked up again by its file, scope and name, and refused if it is gone.

### Building in a file

`project.create(path, fn)` and `project.update(path, fn)` give `fn` what the engine's own verbs give, and the file:

```ts
await using project = engine.openProject({ directory: 'packages/rust/src' });
await project.add('types.ts');
project.register('node:fs', ['readFileSync']);

project.create('wrap.ts', (build, file) => {
  const item = project.find('FunctionItem', { in: 'types.ts' });
  const wrap = build.functionDeclaration({
    name: 'wrapItem',
    parameters: [build.requiredParameter({ name: 'item', type: file.reference(item, { as: 'type' }) })],
    statements: [/* … */]
  });
  return build.program([wrap, build.expressionStatement(file.call(wrap, [/* … */]))]);
});

await project.save();
```

```ts
import type { FunctionItem } from './types.js';

function wrapItem(item: FunctionItem) { /* … */ }
wrapItem(/* … */);
```

- `create` stages a new file, and refuses one that exists, as `engine.create` does.
- `update` hands `fn` the file's draft: `(draft, build, file)`, as `$update` does with its two.
- `project.build` is the same builders with no file. It builds pieces, and it can't build a reference, since a reference's name depends on the file. A declaration built with it belongs to the file that refers to it.
- `fn` is synchronous. Two files are built one after the other, never one inside the other, as the engine's own builds are.

### How a reference is written

The project knows the file but not the place, since the node isn't placed yet. So a name is written as the file's top scope sees it, and the check covers what lies between. The first rule that applies decides:

1. **Declared in this file, or in a scope around it** (a go or java package): its own name. A declaration inside a namespace or a module is reached through it, `N.inner`. One inside a function keeps its own name, and is good only in that function.
2. **Already imported by name:** the name that import declares, which may be a rename.
3. **Its module already imported whole:** through that name, `T.FunctionItem`.
4. **Otherwise the file imports it,** in the form the language has: by name in typescript, python, rust and java, and the whole package in go, where the reference is then `types.FunctionItem`.

`file.reference(item, { local: 'RustFunction' })` imports it under another name. The project refuses when:

| Reason | Example |
| --- | --- |
| the name is taken in the file | `wrap.ts` declares its own `FunctionItem`, and no `local` was given |
| it isn't visible outside its file, or its file doesn't say | a function that isn't exported; a rust item with no `pub` |
| its module has no path from here | a file outside the project's directory, with no path the adapter knows |
| it is a member and no object was given | a method, with no `on` |

### The forms

`file.reference(declaration, { as })` gives the name alone, `as: 'type'` in a type and `as: 'value'` elsewhere, the default. The declaration doesn't settle this: a class is `Foo` after `extends`, `Foo` in a type, and `new Foo()` where an instance is made. So the caller says which:

| Call | Typescript | Python | Rust |
| --- | --- | --- | --- |
| `file.reference(cls, { as: 'type' })` | `Foo` | `Foo` | `Foo` |
| `file.call(fn, args)` | `bar(1)` | `bar(1)` | `bar(1)` |
| `file.construct(cls, args)` | `new Foo(1)` | `Foo(1)` | `Foo { a: 1 }` |
| `file.reference(field, { on: object })` | `object.a` | `object.a` | `object.a` |

- **What creates an instance is stated once per language, on the declaration's path,** beside the resolver's facts: `expression.call.construct` for typescript's class, `expression.call` for python's, `expression.collection.struct` for rust's struct. `construct` reads the fact. A declaration whose language states none is refused.
- **`call` and `construct` count their arguments** where the declaration's parameters are known. Too few or too many is refused, with defaults and variadic parameters allowed for. A declaration with several signatures takes the arguments if one of them does. Where an instance is made from fields, as in rust and go, `construct` takes them by name, and refuses one the type doesn't have or a missing one the language requires. A hand-registered name isn't checked.
- Each form is built through the language's generated portable builders, so the result is an ordinary node of the engine. A default engine can already run them: the generated-build tests wrap them for one with `scopeBuilders`.

### Imports

- **An added import is part of the finished file.** It joins an import of the same module where that one takes names, and otherwise follows the file's last import. In a file with none it comes first, after the file's opening comment and any directive or docstring.
- **It is there only if its name is.** A reference that was asked for and never placed adds nothing.
- **Typescript's `import type`** is used when every use of the name in the file is in a type.
- **How one file names another** is the module adapter's answer, the reverse of the one the resolver asks: from `wrap.ts`, `types.ts` is `./types.js`. The extension, the package root and the crate path are the project's settings, read from the language's own configuration once the adapters read it.

### When a file is finished

A file is finished when its `create` or `update` callback returns. Then:
1. the noted imports are placed;
2. it is rendered and parsed again, and the parse must be the tree that was built; its scopes and declarations are read from that parse and replace what was registered for it, so names always come from a parse;
3. for each name the file wrote for a reference, **every use of that name in the file must resolve to that declaration**. A nested declaration that hides it where it is used is refused, naming both places;
4. the file is staged.

If the callback throws or a check refuses, nothing is staged and the project's names are as they were.

Before the resolver can answer step 3, the rule is stricter and needs only declarations: no other declaration in the file, at any depth, may have that name in the same namespace.

### What a caller asks

The resolver's questions are asked of the project, over all its files: a reference's declarations, or why it has none; a declaration's references; what a name would mean at a place; a subtree's free names. The project adds two:
- `project.find(name, { in?, namespace? })`: the declarations registered under a name;
- how a file would write a declaration, without building it: the name, and the import if one is needed. This is rules 1 to 4, and `reference` uses the same answer.

### Saving

- `staged()`, `diff()` and `files()` show the changed files. `discard()` drops them.
- **`save()` checks every file before it writes any.** Each was parsed again and compared when it was finished, as the transforms spec's check does. Now every hand-registered name of a project file must be declared. A file whose text on disk is not what `add` or `update` read is refused.
- **Then it writes them all.** If a write fails, the files already written get their old text back. A crash in the middle can leave some written: there is no journal.
- A project is the transaction the transforms spec describes. A transform run stages into it, and several can share one.

### Where it runs, and what it costs

- **The register is native,** in `sittir-core` beside the resolver: files, scopes joined to their parents, and declarations by name and namespace. Hand-registered names go into the same tables. JavaScript holds a project's staged changes and its handles.
- **It holds no tree.** A declaration keeps its file, its place and its path. Its node is read again from the file when a caller asks for it.
- **Costs land only in a project:** one pass over each added or finished file for its names; one table lookup per builder call, and a weak-map entry for each built declaration; the check over a file's names. Not measured: any of them, or the register's size for a large repository.

## Verification

- **Names in.** Each row of § How names get in has a fixture in each language it covers, with the refusals: a provisional declaration never placed, a hand-registered name its file doesn't declare, an edit that removes a held declaration.
- **References.** Rules 1 to 4, each refusal and each form have a fixture per language. Each result is rendered and parsed again, and the resolver, once it is there, resolves the reference to the declaration it came from.
- **The language's own server agrees.** Over sampled declarations of each corpus project, a reference built into another file resolves, by the server's `textDocument/definition`, to that declaration. It runs in the corpus workflow with a floor that only rises, beside the resolver's.
- **Two new files that refer to each other** build, save and type-check.
- **Saving.** A write that fails halfway leaves every file with its old text. A file changed on disk since it was added is refused.
- **No cost outside a project.** The paired parse, build, render and query rows don't move. New rows time `add` against `parse`, and building in a project against building in the engine.
- **A real user.** One pinned emitter drops its hand-kept import list, and its generated output is byte for byte the same.

## Phases

Phase 1's plan is `docs/superpowers/plans/2026-12-22-project-context.md`.

1. **The project, by hand.** `openProject`, `register`, `create` with its file, references and their forms, added imports, the stricter check, staging and `save`. Declarations are read from finished files, not yet from added ones. Typescript, python and rust, and go and java too if their bindings are finished by then (the user scheduled that work on 2026-12-22, right after the first of the vocabulary's two pull requests).
   - It needs the vocabulary's import rows, and the fact for what creates an instance.
   - It is enough for the emitters, which build new files and import from modules they can name.
2. **Names from files.** `parse`, `add` for files and directories, `update`, and the resolver's file tier, which replaces the stricter check. It needs `engine.read` and, for `update`, the TextRef design's `$update`.
3. **Across files.** The module adapters follow imports, so names reached through another file no longer need registering, and the adapters read each language's configuration.
4. **Transforms** stage into projects.

The register's tables are built once, in phase 1, in their final form.

## What changes in the other specs

- **The resolver:** its project tier is this project. It gains the reverse question, how a file writes a declaration, and its adapters gain the reverse answer, how one file names another.
- **The transforms:** its account of today is corrected, since `Project` was never built. Its transaction is a project. Extract builds the new function's call, and any import the moved code needs, through `file`.

## Calls

The user approved these on 2026-12-22.

1. **A project holds one language and sits in its engine.** The declared `Project.engine()` goes. `staged`, `diff`, `files`, `save` and `discard` stay.
2. **The file is a second argument of the callback.** `file.reference`, `file.call` and `file.construct` sit apart from `build`, whose names are the grammar's kinds.
3. **A taken name is refused,** unless the caller gives another. The project invents none.
4. **`project.build` has no `reference`,** since the name depends on the file.
5. **Adding a directory leaves out what git ignores.**
6. **Names registered by hand are checked once their file is there,** and never for a module outside the project.
7. **An added import appears only if it is used,** and the file's own imports are never removed.
8. **Arguments are counted, not type-checked.**
9. **`save` puts files back if a write fails, but a crash isn't covered.**
10. **C#, regex and scm wait for bindings,** and go and java for their conformance work.

## Left to the builder

- The names of the public calls, offered to the user as API rows.
- How the fact for what creates an instance is written on a path, with the resolver's other facts.
- How a file's opening comment is told from its first statement's own.
- The report's form for a refusal, shared with the transforms'.
- Typescript's extensions: the language reads `.ts` files today; `.tsx`, `.mts` and `.cts` are not checked.
