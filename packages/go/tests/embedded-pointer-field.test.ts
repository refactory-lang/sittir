import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

type Loose = Record<string, (...args: unknown[]) => unknown>;

const engineOf = (nodeStorage: 'arena' | 'object', verifyStructure: 'compileTimeOnly' | 'runtime') =>
	sharedEngine(() => createEngine(language, { nodeStorage, verifyStructure }));

const engines: [string, Awaited<ReturnType<typeof engineOf>>, 'compileTimeOnly' | 'runtime'][] = [];
for (const nodeStorage of ['arena', 'object'] as const) {
	for (const verifyStructure of ['compileTimeOnly', 'runtime'] as const) {
		engines.push([`${nodeStorage}, ${verifyStructure}`, await engineOf(nodeStorage, verifyStructure), verifyStructure]);
	}
}

const tokens = (rendered: unknown): string => String(rendered).replace(/\s+/g, '');
const SOURCE = 'package p\n\ntype S struct {\n\t*T\n}\n';

describe.each(engines)('an embedded pointer field (%s)', (_, engine, verifyStructure) => {
	const slicePointer = (build: Loose): unknown => build.pointerType!(build.sliceType!(build.identifier!('int')));
	const parsedArm = () => {
		const [arm] = [...engine.parse(SOURCE).$query().$descendants.ofType(engine.kinds.FieldDeclarationEmbedded)];
		return arm!;
	};

	it('reads `*T` as the pointer type it is', () => {
		expect(parsedArm().type()).toMatchObject({ $type: engine.kinds.PointerType });
	});

	it('builds a pointer to a type name', () => {
		const ir = engine.build;
		expect(tokens(engine.render(ir.fieldDeclaration.embedded({ type: ir.pointerType(ir.identifier('T')) })))).toBe('*T');
		expect(tokens(engine.render(parsedArm().$with.type(ir.pointerType(ir.identifier('U')))))).toBe('*U');
	});

	if (verifyStructure === 'runtime') {
		it('refuses a pointer to anything but a type name, naming the kind and the slot', () => {
			const build = engine.build as unknown as Loose;
			const embedded = (engine.build.fieldDeclaration as unknown as Loose).embedded!;
			expect(() => embedded({ type: slicePointer(build) })).toThrow(/field_declaration_embedded\.type[\s\S]*pointer_type[\s\S]*slice_type/);
			expect(() => (parsedArm().$with as unknown as Loose).type!(slicePointer(build))).toThrow(/field_declaration_embedded\.type[\s\S]*pointer_type[\s\S]*slice_type/);
		});
	} else {
		it('does not check a pointer placed there', () => {
			const build = engine.build as unknown as Loose;
			const embedded = (engine.build.fieldDeclaration as unknown as Loose).embedded!;
			expect(tokens(engine.render(embedded({ type: slicePointer(build) }) as never))).toBe('*[]int');
		});
	}
});
