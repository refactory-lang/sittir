import type * as V from '../../types/src/vocabulary/index.ts';
import type { JavaMap } from '../src/portable/map.ts';

type Break = V.PathInput<JavaMap, 'statement.break'>;
type Yield = V.PathInput<JavaMap, 'statement.break.yield'>;

export const labeled: Break = { $path: 'statement.break', label: 'l' };
// @ts-expect-error a break gives no value
export const valued: Break = { $path: 'statement.break', expression: 1 };
export const value: Yield = { $path: 'statement.break.yield', expression: 1 };
// @ts-expect-error a yield always gives one
export const bare: Yield = { $path: 'statement.break.yield' };
// @ts-expect-error and has no label
export const both: Yield = { $path: 'statement.break.yield', label: 'l', expression: 1 };
