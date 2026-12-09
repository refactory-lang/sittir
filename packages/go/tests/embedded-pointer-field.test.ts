import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

const engineOf = (nodeStorage: 'arena' | 'object', verifyStructure: 'compileTimeOnly' | 'runtime') =>
	sharedEngine(() => createEngine(language, { nodeStorage, verifyStructure }));

const engines: [string, Awaited<ReturnType<typeof engineOf>>][] = [];
for (const nodeStorage of ['arena', 'object'] as const) {
	for (const verifyStructure of ['compileTimeOnly', 'runtime'] as const) {
		engines.push([`${nodeStorage}, ${verifyStructure}`, await engineOf(nodeStorage, verifyStructure)]);
	}
}

const tokens = (rendered: unknown): string => String(rendered).replace(/\s+/g, '');

describe.each(engines)('an embedded pointer field (%s)', (_, engine) => {
	it('reads `*T` as the pointer type it is', () => {
		const parsed = engine.parse('package p\n\ntype S struct {\n\t*T\n}\n');
		const [arm] = [...parsed.$query().$descendants.ofType(engine.kinds.FieldDeclarationArm)];
		expect(arm!.type().$type).toBe(engine.kinds.PointerType);
	});

	it('builds a pointer to a type name', () => {
		const ir = engine.build;
		expect(tokens(engine.render(ir.fieldDeclarationArm(ir.pointerType(ir.identifier('T')))))).toBe('*T');
	});

	it('refuses a pointer to anything but a type name', () => {
		const ir = engine.build;
		expect(() => ir.fieldDeclarationArm(ir.pointerType(ir.sliceType(ir.identifier('int'))))).toThrow(/PointerType whose type is/);
	});

	it('refuses setting a parsed embedded field to a pointer to anything but a type name', () => {
		const ir = engine.build;
		const parsed = engine.parse('package p\n\ntype S struct {\n\t*T\n}\n');
		const [arm] = [...parsed.$query().$descendants.ofType(engine.kinds.FieldDeclarationArm)];
		expect(() => arm!.$with.type(ir.pointerType(ir.sliceType(ir.identifier('int'))))).toThrow(/PointerType whose type is/);
		expect(tokens(engine.render(arm!.$with.type(ir.pointerType(ir.identifier('U')))))).toBe('*U');
	});
});
