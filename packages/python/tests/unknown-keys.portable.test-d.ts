import type * as V from '../../types/src/vocabulary/index.ts';
import type { PythonMap } from '../src/portable/map.ts';

type Sum = V.BuildInput<PythonMap, 'expression.binary.arithmetic.add'>;

export const nested: Sum = { $path: 'expression.binary.arithmetic.add', left: { $path: 'expression.binary.arithmetic.add', left: { $path: 'expression.binary.arithmetic.add', left: 'a', right: 'b' }, right: 'c' }, right: 'd' };
// @ts-expect-error a sum has no slot of that name
export const ownKey: Sum = { $path: 'expression.binary.arithmetic.add', unknown: 1, left: 'a', right: 'b' };
// @ts-expect-error nor has a sum one level down
export const keyOneDown: Sum = { $path: 'expression.binary.arithmetic.add', left: { $path: 'expression.binary.arithmetic.add', unknown: 1, left: 'a', right: 'b' }, right: 'c' };
// @ts-expect-error nor two levels down
export const keyTwoDown: Sum = { $path: 'expression.binary.arithmetic.add', left: { $path: 'expression.binary.arithmetic.add', left: { $path: 'expression.binary.arithmetic.add', unknown: 1, left: 'a', right: 'b' }, right: 'c' }, right: 'd' };
// @ts-expect-error a sum one level down states both its operands
export const missingOneDown: Sum = { $path: 'expression.binary.arithmetic.add', left: { $path: 'expression.binary.arithmetic.add', left: 'a' }, right: 'c' };
