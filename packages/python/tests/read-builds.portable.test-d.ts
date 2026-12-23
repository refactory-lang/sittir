import type * as V from '../../types/src/vocabulary/index.ts';
import type { PythonMap } from '../src/portable/map.ts';

declare const readDeclarationTypeClass: V.Read<PythonMap, 'declaration.type.class'>;
export const builtDeclarationTypeClass: V.BuildInput<PythonMap, 'declaration.type.class'> = readDeclarationTypeClass;
declare const readFile: V.Read<PythonMap, 'file'>;
export const builtFile: V.BuildInput<PythonMap, 'file'> = readFile;
