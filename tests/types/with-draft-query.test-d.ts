/**
 * A copy from `$with` and the nodes with structure read back from it are
 * searched like any node. A slot read back from a copy is the slot's bound
 * form, whatever was placed in it: a parsed leaf placed by `$with` comes back
 * as a bound leaf, which has no `$query`, and a parsed record as a bound
 * record, whose views hold bound nodes. Arena storage names a placed leaf by a
 * TextRef and returns a built leaf; the types never promised the read node.
 *
 * Compile-time only: `pnpm run type-check:cross-language`.
 */

import type { Block, FunctionItem, Identifier, Metavariable } from '@semmetree/rust';
import type { FunctionDefinition, Identifier as PythonIdentifier } from '@semmetree/python';
import type { FunctionDeclaration, Identifier as TypescriptIdentifier } from '@semmetree/typescript';

declare const functionItem: FunctionItem.Parsed;
declare const identifier: Identifier.Parsed;
declare const block: Block.Parsed;

const copy = functionItem.$with.name(identifier);
export const placedLeaf: Identifier.Bound | Metavariable.Bound = copy.name();
export const placedRecord: Block.Bound = functionItem.$with.body(block).body();

copy.$query();
// @ts-expect-error a leaf read back from a copy is bound, with no query facet
copy.name().$query();
export const heldByRecord: ReturnType<Block.Bound['$query']> = functionItem.$with.body(block).body().$query();

declare const pythonFunction: FunctionDefinition.Parsed;
declare const pythonIdentifier: PythonIdentifier.Parsed;
export const pythonPlaced: PythonIdentifier.Bound = pythonFunction.$with.name(pythonIdentifier).name();
// @ts-expect-error a leaf read back from a copy is bound, with no query facet
pythonFunction.$with.name(pythonIdentifier).name().$query();

declare const typescriptFunction: FunctionDeclaration.Parsed;
declare const typescriptIdentifier: TypescriptIdentifier.Parsed;
export const typescriptPlaced: TypescriptIdentifier.Bound = typescriptFunction.$with.name(typescriptIdentifier).name();
// @ts-expect-error a leaf read back from a copy is bound, with no query facet
typescriptFunction.$with.name(typescriptIdentifier).name().$query();
