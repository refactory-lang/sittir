import type * as V from '../../types/src/vocabulary/index.ts';
import type { portableBuild } from '../src/portable/build.ts';
import type { PythonMap } from '../src/portable/map.ts';

declare const readDeclarationTypeClass: V.Read<PythonMap, 'declaration.type.class'>;
export const builtDeclarationTypeClass: V.BuildInput<PythonMap, 'declaration.type.class'> = readDeclarationTypeClass;
declare const readFile: V.Read<PythonMap, 'file'>;
export const builtFile: V.BuildInput<PythonMap, 'file'> = readFile;
export const fileBuiltFromItsRead: Parameters<typeof portableBuild.file>[0] = readFile;
declare const readImaginary: V.Read<PythonMap, 'literal.number.integer.imaginary'>;
export const imaginaryValue: number | bigint = readImaginary.$value;
declare const build: typeof portableBuild;
export const imaginaryBuilt = build.literal.number.integer.imaginary({ $value: 1 });
export const captureBuilt = build.pattern.declaration.variable({ name: 'whole', pattern: { $path: 'literal.number.integer.imaginary', $value: 3 } });
