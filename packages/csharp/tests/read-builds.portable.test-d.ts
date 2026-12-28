import type * as V from '../../types/src/vocabulary/index.ts';
import type { portableBuild } from '../src/portable/build.ts';
import type { CsharpMap } from '../src/portable/map.ts';

declare const readFile: V.Read<CsharpMap, 'file'>;
export const builtFile: V.BuildInput<CsharpMap, 'file'> = readFile;
export const fileBuiltFromItsRead: Parameters<typeof portableBuild.file>[0] = readFile;

declare const readArray: V.Read<CsharpMap, 'type.expression.collection.list'>;
export const arrayWithHolesBuiltFromItsRead: Parameters<typeof portableBuild.type.expression.collection.list>[0] = readArray;
declare const readOpenType: V.Read<CsharpMap, 'type.expression.instantiation'>;
export const openTypeBuiltFromItsRead: Parameters<typeof portableBuild.type.expression.instantiation>[0] = readOpenType;
