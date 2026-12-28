import type * as V from '../../types/src/vocabulary/index.ts';
import type { portableBuild } from '../src/portable/build.ts';
import type { GoMap } from '../src/portable/map.ts';

declare const readFile: V.Read<GoMap, 'file'>;
export const builtFile: V.BuildInput<GoMap, 'file'> = readFile;
export const fileBuiltFromItsRead: Parameters<typeof portableBuild.file>[0] = readFile;
