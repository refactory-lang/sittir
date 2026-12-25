import type * as V from '../../types/src/vocabulary/index.ts';
import type { portableBuild } from '../src/portable/build.ts';
import type { RustMap } from '../src/portable/map.ts';

declare const readDeclarationTypeStruct: V.Read<RustMap, 'declaration.type.struct'>;
export const builtDeclarationTypeStruct: V.BuildInput<RustMap, 'declaration.type.struct'> = readDeclarationTypeStruct;
declare const readDeclarationTypeEnum: V.Read<RustMap, 'declaration.type.enum'>;
export const builtDeclarationTypeEnum: V.BuildInput<RustMap, 'declaration.type.enum'> = readDeclarationTypeEnum;
declare const readDeclarationFunction: V.Read<RustMap, 'declaration.function'>;
export const builtDeclarationFunction: V.BuildInput<RustMap, 'declaration.function'> = readDeclarationFunction;
declare const readFile: V.Read<RustMap, 'file'>;
export const fileBuiltFromItsRead: Parameters<typeof portableBuild.file>[0] = readFile;
declare const readPatternVariable: V.Read<RustMap, 'pattern.declaration.variable'>;
export const builtPatternVariable: V.BuildInput<RustMap, 'pattern.declaration.variable'> = readPatternVariable;
declare const build: typeof portableBuild;
export const mutableBuilt = build.pattern.declaration.variable({ $modifiers: ['mutable'], name: 'e' });
