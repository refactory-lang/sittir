import type * as V from '../../types/src/vocabulary/index.ts';
import type { TypeScriptMap } from '../src/portable/map.ts';

declare const readDeclarationTypeClass: V.Read<TypeScriptMap, 'declaration.type.class'>;
export const builtDeclarationTypeClass: V.BuildInput<TypeScriptMap, 'declaration.type.class'> = readDeclarationTypeClass;
declare const readFile: V.Read<TypeScriptMap, 'file'>;
export const builtFile: V.BuildInput<TypeScriptMap, 'file'> = readFile;
