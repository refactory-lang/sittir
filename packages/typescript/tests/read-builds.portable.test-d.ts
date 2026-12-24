import type * as V from '../../types/src/vocabulary/index.ts';
import type { portableBuild } from '../src/portable/build.ts';
import type { TypeScriptMap } from '../src/portable/map.ts';

declare const readDeclarationTypeClass: V.Read<TypeScriptMap, 'declaration.type.class'>;
export const builtDeclarationTypeClass: V.BuildInput<TypeScriptMap, 'declaration.type.class'> = readDeclarationTypeClass;
declare const build: typeof portableBuild;
export const listBuiltWithHole = build.expression.collection.list({ elements: [null, 'a'] });
export const patternBuiltWithHole = build.pattern.expression.collection.list({ elements: [null, 'a'] });
declare const readFile: V.Read<TypeScriptMap, 'file'>;
export const builtFile: V.BuildInput<TypeScriptMap, 'file'> = readFile;
export const fileBuiltFromItsRead: Parameters<typeof portableBuild.file>[0] = readFile;
