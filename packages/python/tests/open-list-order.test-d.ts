import type { Engine } from '@semmetree/types';
import type { PythonAPI } from '../src/index.ts';
import type * as T from '../src/types.ts';

declare const strict: Engine<PythonAPI, 'strict'>;
declare const read: T.DictPattern.Bound;
declare const pair: T.KeyValuePattern.Bound;
declare const rest: Exclude<ReturnType<T.DictPattern.Bound['elements']>[number], T.KeyValuePattern>;

export const none = strict.build.dictPattern([]);
export const again = strict.build.dictPattern(read.elements());
export const plain = strict.build.dictPattern([pair, pair]);
export const ended = strict.build.dictPattern([pair, rest]);
// @ts-expect-error a double-starred rest stands last in a mapping pattern
export const misplaced = strict.build.dictPattern([rest, pair]);
