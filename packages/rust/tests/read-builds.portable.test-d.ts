import type * as V from '../../types/src/vocabulary/index.ts';
import type { portableBuild } from '../src/portable/build.ts';
import type { RustMap } from '../src/portable/map.ts';

declare const build: typeof portableBuild;
declare const functions: V.Read<RustMap, 'declaration.function'>[];
declare const plainCall: V.Read<RustMap, 'expression.call'>;
declare const memberCall: V.Read<RustMap, 'expression.call.member'>;
declare const qualifiedCall: V.Read<RustMap, 'expression.call.qualified'>;
export const callsBackInABlock = build.statement.block({ statements: [plainCall, memberCall, qualifiedCall] });
export const callBuiltFromItsRead = [build.expression.call(plainCall), build.expression.call.member(memberCall), build.expression.call.qualified(qualifiedCall)];
export const functionsBackInAFile = build.file({ statements: functions });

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
export const mutableBuilt = build.pattern.declaration.variable({ $modifiers: ['mutable'], name: 'e' });
