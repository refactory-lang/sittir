import type * as V from '../../types/src/vocabulary/index.ts';
import type * as T from '../src/types.ts';
import type { RustMap } from '../src/portable/map.ts';

declare const statement: T.ExpressionStatement.Bound;

export const statementInFile: NonNullable<V.BuildInput<RustMap, 'file'>['statements']>[number] = statement;
// @ts-expect-error a return holds an expression, never the statement around one
export const statementReturned: V.BuildInput<RustMap, 'statement.return'>['expression'] = statement;
