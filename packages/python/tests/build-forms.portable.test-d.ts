import type * as V from '../../types/src/vocabulary/index.ts';
import type { PythonMap } from '../src/portable/map.ts';

type Path = keyof V.Paths<PythonMap>;
type At<P extends Path> = V.Read<PythonMap, P>;
type In<P extends Path> = V.InputOf<V.Paths<PythonMap>[P], PythonMap>;

declare const name: At<'declaration.constant'>['name'];
declare const value: NonNullable<At<'declaration.constant'>['value']>;
declare const type: NonNullable<At<'declaration.constant'>['type']>;
declare const bound: NonNullable<At<'declaration.type_parameter'>['bounds']>[number];
declare const parameterName: At<'declaration.type_parameter.variadic'>['name'];

export const assigned: In<'declaration.constant'> = { $path: 'declaration.constant', name, value };
export const annotated: In<'declaration.constant'> = { $path: 'declaration.constant', name, type };
export const both: In<'declaration.constant'> = { $path: 'declaration.constant', name, type, value };
// @ts-expect-error a python constant states its value, its type or both
export const neither: In<'declaration.constant'> = { $path: 'declaration.constant', name };

export const variadic: In<'declaration.type_parameter.variadic'> = { $path: 'declaration.type_parameter.variadic', name: parameterName };
// @ts-expect-error a variadic type parameter takes no bounds
export const boundedVariadic: In<'declaration.type_parameter.variadic'> = { $path: 'declaration.type_parameter.variadic', name: parameterName, bounds: [bound] };
// @ts-expect-error a variadic type parameter is never const
export const constVariadic: In<'declaration.type_parameter.variadic'> = { $path: 'declaration.type_parameter.variadic', name: parameterName, $modifiers: ['const'] };
export const parameters: In<'declaration.type_parameter.parameters'> = { $path: 'declaration.type_parameter.parameters', name: parameterName };
// @ts-expect-error a parameter-list type parameter takes no bounds
export const boundedParameters: In<'declaration.type_parameter.parameters'> = { $path: 'declaration.type_parameter.parameters', name: parameterName, bounds: [bound] };
// @ts-expect-error a parameter-list type parameter is never const
export const constParameters: In<'declaration.type_parameter.parameters'> = { $path: 'declaration.type_parameter.parameters', name: parameterName, $modifiers: ['const'] };

export const textName: In<'declaration.constant'> = { $path: 'declaration.constant', name: 'x', value };

declare const caseStatements: NonNullable<At<'clause.case.match'>['statements']>;
export const wildcard: In<'clause.case.match'> = { $path: 'clause.case.match', pattern: '_', statements: caseStatements };
// a bare number in a pattern is a number pattern, never a kind id
export const numberPattern: In<'clause.case.match'> = { $path: 'clause.case.match', pattern: 1, statements: caseStatements };

declare const functionName: At<'declaration.function'>['name'];
declare const statement: At<'statement.empty'>;
export const functionStatements: In<'declaration.function'> = { $path: 'declaration.function', name: functionName, parameters: [], statements: [statement] };
// @ts-expect-error a function's statements are a list, never a bare statement
export const bareStatements: In<'declaration.function'> = { $path: 'declaration.function', name: functionName, parameters: [], statements: statement };
// @ts-expect-error a function holds its statements, never a body
export const functionBody: In<'declaration.function'> = { $path: 'declaration.function', name: functionName, parameters: [], body: [statement] };

export const catchStatements: In<'clause.catch'> = { $path: 'clause.catch', statements: [statement] };
// @ts-expect-error a catch's statements are a list, never a bare statement
export const bareCatchStatements: In<'clause.catch'> = { $path: 'clause.catch', statements: statement };
// @ts-expect-error a catch holds its statements, never a body
export const catchBody: In<'clause.catch'> = { $path: 'clause.catch', body: [statement] };

declare const globalName: At<'statement.global'>['names'][number];
export const oneGlobal: In<'statement.global'> = { $path: 'statement.global', names: [globalName] };
// @ts-expect-error a global statement names at least one name
export const noGlobals: In<'statement.global'> = { $path: 'statement.global', names: [] };

type Own<P extends Path> = V.PathInput<PythonMap, P>;
export const caught: Own<'clause.catch'> = { type: 'E', name: 'e', statements: ['f'] };
// @ts-expect-error an except names what it catches only beside its type
export const untypedCatch: Own<'clause.catch'> = { name: 'e', statements: ['f'] };
export const executedIn: Own<'statement.exec'> = { code: 'c', globals: 'g', locals: 'l' };
// @ts-expect-error exec takes locals only after globals
export const localsAlone: Own<'statement.exec'> = { code: 'c', locals: 'l' };
export const boundedParameter: Own<'declaration.type_parameter'> = { name: 'T', bounds: ['A'] };
// @ts-expect-error a type parameter has one bound
export const twiceBounded: Own<'declaration.type_parameter'> = { name: 'T', bounds: ['A', 'B'] };

export const plainText: Own<'literal.string'> = { elements: ['a'] };
export const bytesText: Own<'literal.string.bytes'> = { elements: ['a'] };
// @ts-expect-error an f-string takes no bare text, which could be its text or an expression
export const formattedText: Own<'literal.string.interpolated'> = { elements: ['a'] };
export const formattedStructure: Own<'literal.string.interpolated'> = { elements: [{ $path: 'literal.string.text', $value: 'a' }] };
// @ts-expect-error a bare name in a pattern reads as identifier.qualified, so no text stands for it
export const namePattern: Own<'clause.case.match'> = { pattern: 'a', statements: ['pass'] };
export const qualifiedPattern: Own<'clause.case.match'> = { pattern: { $path: 'identifier.qualified', name: 'a' }, statements: ['pass'] };
