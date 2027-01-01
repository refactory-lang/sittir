/**
 * Type-level pins: a predefined type's spelling stays admitted where the slot's own keyword route builds it, though an
 * enum of the slot spells it too.
 *
 * Compile-time only: `pnpm --filter @semmetree/csharp type-check`.
 */

import csharp from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const cs = await createEngine(csharp);

export function pointerTypeAdmitted(): unknown {
	return [
		cs.build.pointerType('bool'),
		cs.build.pointerType('byte'),
		cs.build.pointerType('char'),
		cs.build.pointerType('decimal'),
		cs.build.pointerType('double'),
		cs.build.pointerType('float'),
		cs.build.pointerType('int'),
		cs.build.pointerType('long'),
		cs.build.pointerType('nint'),
		cs.build.pointerType('nuint'),
		cs.build.pointerType('object'),
		cs.build.pointerType('sbyte'),
		cs.build.pointerType('short'),
		cs.build.pointerType('string'),
		cs.build.pointerType('uint'),
		cs.build.pointerType('ulong'),
		cs.build.pointerType('ushort'),
		cs.build.pointerType('void')
	];
}

export function arrayTypeAdmitted(): unknown {
	return [
		cs.build.arrayType({ element: 'bool', rank: [] }),
		cs.build.arrayType({ element: 'byte', rank: [] }),
		cs.build.arrayType({ element: 'char', rank: [] }),
		cs.build.arrayType({ element: 'decimal', rank: [] }),
		cs.build.arrayType({ element: 'double', rank: [] }),
		cs.build.arrayType({ element: 'float', rank: [] }),
		cs.build.arrayType({ element: 'int', rank: [] }),
		cs.build.arrayType({ element: 'long', rank: [] }),
		cs.build.arrayType({ element: 'nint', rank: [] }),
		cs.build.arrayType({ element: 'nuint', rank: [] }),
		cs.build.arrayType({ element: 'object', rank: [] }),
		cs.build.arrayType({ element: 'sbyte', rank: [] }),
		cs.build.arrayType({ element: 'short', rank: [] }),
		cs.build.arrayType({ element: 'string', rank: [] }),
		cs.build.arrayType({ element: 'uint', rank: [] }),
		cs.build.arrayType({ element: 'ulong', rank: [] }),
		cs.build.arrayType({ element: 'ushort', rank: [] }),
		cs.build.arrayType({ element: 'void', rank: [] })
	];
}

export function functionPointerParameterAdmitted(): unknown {
	return [
		cs.build.functionPointerParameter({ type: 'bool' }),
		cs.build.functionPointerParameter({ type: 'byte' }),
		cs.build.functionPointerParameter({ type: 'char' }),
		cs.build.functionPointerParameter({ type: 'decimal' }),
		cs.build.functionPointerParameter({ type: 'double' }),
		cs.build.functionPointerParameter({ type: 'float' }),
		cs.build.functionPointerParameter({ type: 'int' }),
		cs.build.functionPointerParameter({ type: 'long' }),
		cs.build.functionPointerParameter({ type: 'nint' }),
		cs.build.functionPointerParameter({ type: 'nuint' }),
		cs.build.functionPointerParameter({ type: 'object' }),
		cs.build.functionPointerParameter({ type: 'sbyte' }),
		cs.build.functionPointerParameter({ type: 'short' }),
		cs.build.functionPointerParameter({ type: 'string' }),
		cs.build.functionPointerParameter({ type: 'uint' }),
		cs.build.functionPointerParameter({ type: 'ulong' }),
		cs.build.functionPointerParameter({ type: 'ushort' }),
		cs.build.functionPointerParameter({ type: 'void' })
	];
}
