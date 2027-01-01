import { expectTypeOf } from 'vitest';
import type { Engine } from '@semmetree/types';
import type { CsharpAPI, CollectionElements } from '../../packages/csharp/src/index.ts';
import type { JavaAPI, Resources } from '../../packages/java/src/index.ts';
import type { ListPatternCasePatterns, PythonAPI, Types, WithClauseBare, WithClauseWithItems, WithItem } from '../../packages/python/src/index.ts';

declare const bare: WithClauseBare.Parsed;
declare const withItems: WithClauseWithItems.Parsed;
declare const patterns: ListPatternCasePatterns.Parsed;
declare const types: Types.Parsed;
declare const resources: Resources.Parsed;
declare const elements: CollectionElements.Parsed;

expectTypeOf(bare[0]!).toEqualTypeOf(bare.items()[0]!);
expectTypeOf(withItems[0]!).toEqualTypeOf(withItems.items()[0]!);
expectTypeOf(patterns[0]!).toEqualTypeOf(patterns.items()[0]!);
expectTypeOf(types[0]!).toEqualTypeOf(types.items()[0]!);
expectTypeOf(resources[0]!).toEqualTypeOf(resources.items()[0]!);
expectTypeOf(elements[0]!).toEqualTypeOf(elements.items()[0]!);

bare.$with.items(bare[0]!);
bare.$with.items(bare[0]!, bare[1]!);
bare.$with.items(bare[0]!, ...bare);
withItems.$with.items(withItems[0]!, ...withItems);
patterns.$with.items(patterns[0]!, ...patterns);
types.$with.items(types[0]!, ...types);
resources.$with.items(resources[0]!, ...resources);
elements.$with.items(elements[0]!, ...elements);

// @ts-expect-error a list reads what its items hold, never the wrapper around them
export const wrapper: WithItem.Parsed = bare[0]!;

declare const wrapped: WithItem.Parsed;
bare.$with.items(wrapped);
bare.$with.items(wrapped, bare[0]!);

declare const python: Engine<PythonAPI>;
python.build.withClauseBare(bare[0]!);
python.build.withClauseBare(wrapped);

declare const strictPython: Engine<PythonAPI, 'strict'>;
strictPython.build.withClauseBare(wrapped);
// @ts-expect-error a strict list builder takes the wrapper, not what it holds
strictPython.build.withClauseBare(bare[0]!);

declare const csharp: Engine<CsharpAPI>;
csharp.build.collectionElements(elements[0]!);

declare const java: Engine<JavaAPI>;
java.build.resources(resources[0]!);
