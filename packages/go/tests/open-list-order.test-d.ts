import type { Engine } from '@semmetree/types';
import type { GoAPI } from '../src/index.ts';
import type * as T from '../src/types.ts';

declare const strict: Engine<GoAPI, 'strict'>;
declare const read: T.ParameterList.Bound;
declare const returned: T.ReturnStatement.Bound;
declare const parameter: T.ParameterDeclaration.Bound;
declare const variadic: T.VariadicParameterDeclaration.Bound;

export const none = strict.build.parameterList([]);
export const again = strict.build.parameterList(read.elements());
export const ended = strict.build.parameterList([parameter, variadic]);
// @ts-expect-error a variadic parameter stands last
export const misplaced = strict.build.parameterList([variadic, parameter]);
export const values = strict.build.returnStatement(returned.values());
export const bare = strict.build.returnStatement([]);
