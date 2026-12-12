/**
 * A `$with` draft and the nodes read back from it have no query facet. A slot
 * read back from a draft is the slot's bound form, whatever was placed in it:
 * a parsed leaf placed by `$with` comes back as a bound leaf, and a parsed
 * record as a bound record, so neither declares `$query`. Arena storage names
 * a placed leaf by a TextRef and returns a built leaf; the types never
 * promised the read node.
 *
 * Compile-time only: `pnpm run type-check:cross-language`.
 */

import type { Block, FunctionItem, Identifier, Metavariable } from '@sittir/rust';
import type { FunctionDefinition, Identifier as PythonIdentifier } from '@sittir/python';
import type { FunctionDeclaration, Identifier as TypescriptIdentifier } from '@sittir/typescript';

declare const functionItem: FunctionItem.Parsed;
declare const identifier: Identifier.Parsed;
declare const block: Block.Parsed;

const draft = functionItem.$with.name(identifier);
export const placedLeaf: Identifier.Bound | Metavariable.Bound = draft.name();
export const placedRecord: Block.Bound = functionItem.$with.body(block).body();

// @ts-expect-error a `$with` draft has no query facet
draft.$query();
// @ts-expect-error a leaf read back from a draft is bound, with no query facet
draft.name().$query();
// @ts-expect-error a record read back from a draft is bound, with no query facet
functionItem.$with.body(block).body().$query();

declare const pythonFunction: FunctionDefinition.Parsed;
declare const pythonIdentifier: PythonIdentifier.Parsed;
export const pythonPlaced: PythonIdentifier.Bound = pythonFunction.$with.name(pythonIdentifier).name();
// @ts-expect-error a leaf read back from a draft is bound, with no query facet
pythonFunction.$with.name(pythonIdentifier).name().$query();

declare const typescriptFunction: FunctionDeclaration.Parsed;
declare const typescriptIdentifier: TypescriptIdentifier.Parsed;
export const typescriptPlaced: TypescriptIdentifier.Bound = typescriptFunction.$with.name(typescriptIdentifier).name();
// @ts-expect-error a leaf read back from a draft is bound, with no query facet
typescriptFunction.$with.name(typescriptIdentifier).name().$query();
