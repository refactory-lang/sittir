import type * as V from '../../types/src/vocabulary/index.ts';
import type { portableBuild } from '../src/portable/build.ts';
import type { JavaMap } from '../src/portable/map.ts';

declare const readConstructor: V.Read<JavaMap, 'declaration.member.constructor'>;
export const constructorBuiltFromItsRead: Parameters<typeof portableBuild.declaration.member.constructor>[0] = readConstructor;
declare const readFile: V.Read<JavaMap, 'file'>;
export const builtFile: V.BuildInput<JavaMap, 'file'> = readFile;
export const fileBuiltFromItsRead: Parameters<typeof portableBuild.file>[0] = readFile;
