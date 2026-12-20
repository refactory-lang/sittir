/**
 * Type-level pins: a predefined type's spelling stays admitted where the slot's own keyword route builds it, though an
 * enum of the slot spells it too.
 *
 * Compile-time only: `pnpm --filter @sittir/csharp type-check`.
 */

import csharp from '../src/index.ts';
import { createEngine } from '@sittir/common';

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
		cs.build.arrayType({ type: 'bool', rank: [] }),
		cs.build.arrayType({ type: 'byte', rank: [] }),
		cs.build.arrayType({ type: 'char', rank: [] }),
		cs.build.arrayType({ type: 'decimal', rank: [] }),
		cs.build.arrayType({ type: 'double', rank: [] }),
		cs.build.arrayType({ type: 'float', rank: [] }),
		cs.build.arrayType({ type: 'int', rank: [] }),
		cs.build.arrayType({ type: 'long', rank: [] }),
		cs.build.arrayType({ type: 'nint', rank: [] }),
		cs.build.arrayType({ type: 'nuint', rank: [] }),
		cs.build.arrayType({ type: 'object', rank: [] }),
		cs.build.arrayType({ type: 'sbyte', rank: [] }),
		cs.build.arrayType({ type: 'short', rank: [] }),
		cs.build.arrayType({ type: 'string', rank: [] }),
		cs.build.arrayType({ type: 'uint', rank: [] }),
		cs.build.arrayType({ type: 'ulong', rank: [] }),
		cs.build.arrayType({ type: 'ushort', rank: [] }),
		cs.build.arrayType({ type: 'void', rank: [] })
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
