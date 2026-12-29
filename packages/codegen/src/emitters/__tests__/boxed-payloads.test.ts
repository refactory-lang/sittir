import { describe, expect, it } from 'vitest';
import { boxPayloads, boxedPayloadsOf, nodeSizesOf } from '../boxed-payloads.ts';
import { coreType, rustType } from '../rust-types.ts';
import type { RustDeclarationInput, RustTypeInput } from '../inputs/render-module.ts';
import { EmitHaltedError } from '../../types/diagnostics.ts';

const struct = (name: string, fields: readonly RustTypeInput[]): RustDeclarationInput => ({
	tag: 'struct',
	attributes: [],
	name,
	fields: fields.map((type, i) => ({ attributes: [], public: true, name: `f${i}`, type }))
});
const choice = (name: string, variants: readonly (string | RustTypeInput)[]): RustDeclarationInput => ({
	tag: 'enum',
	attributes: [],
	name,
	variants: variants.map((variant) => (typeof variant === 'string' ? { attributes: [], name: variant } : { attributes: [], name: variant.name, payload: variant }))
});
const strings = (n: number): RustTypeInput[] => Array.from({ length: n }, () => rustType('String'));
const [bool, layout] = [rustType('bool'), rustType('Option', rustType('Box', rustType('NodeLayout')))];

describe('the payload byte rule', () => {
	it('boxes a payload over the ceiling and holds one at it unboxed', () => {
		const declarations = [
			struct('Over', strings(11)),
			struct('At', [...strings(10), rustType('Option', rustType('KindId')), bool]),
			choice('Choice', [rustType('Over'), rustType('At')])
		];
		expect([...boxedPayloadsOf(declarations, new Set(['Over', 'At']))]).toEqual(['Over']);
	});

	it('sizes a payload with the choices it holds already settled', () => {
		const declarations = [
			struct('Big', strings(11)),
			choice('Inner', [rustType('Big'), 'Blank']),
			struct('Outer', [rustType('Inner'), ...strings(9)]),
			choice('Choice', [rustType('Outer'), rustType('Big')])
		];
		expect([...boxedPayloadsOf(declarations, new Set(['Big', 'Outer']))]).toEqual(['Big']);
	});

	it('lays a slot value out around its coordinate', () => {
		const slot = coreType('SlotValue', rustType('Held'));
		const held = [struct('Held', strings(10)), struct('Holder', [slot, layout]), choice('Choice', [rustType('Holder')])];
		expect([...boxedPayloadsOf(held, new Set(['Holder']))]).toEqual([]);
		const wider = [struct('Held', strings(10)), struct('Holder', [slot, ...strings(1), bool]), choice('Choice', [rustType('Holder')])];
		expect([...boxedPayloadsOf(wider, new Set(['Holder']))]).toEqual(['Holder']);
	});

	it('sizes a verbatim payload as its text, an ERROR beside it as a pointer', () => {
		const declarations = [choice('Choice', [rustType('VerbatimNode'), 'Blank']), struct('Holder', [rustType('VerbatimNode'), bool])];
		expect(nodeSizesOf(declarations)).toEqual(new Map([['Choice', 24], ['Holder', 32]]));
	});

	it('counts a field the struct keeps private', () => {
		const framed: RustDeclarationInput = {
			tag: 'struct',
			attributes: [],
			name: 'Framed',
			fields: [
				{ attributes: [], public: true, name: 'layout', type: layout },
				{ attributes: [], public: false, name: 'height', type: rustType('u16') }
			]
		};
		expect(nodeSizesOf([framed])).toEqual(new Map([['Framed', 16]]));
	});

	it('wraps only the boxed payloads of a declaration', () => {
		const wrapped = boxPayloads(choice('Choice', [rustType('Over'), rustType('At'), 'Blank']), new Set(['Over']));
		expect(wrapped).toEqual({
			...choice('Choice', []),
			variants: [
				{ attributes: [], name: 'Over', payload: rustType('Box', rustType('Over')) },
				{ attributes: [], name: 'At', payload: rustType('At') },
				{ attributes: [], name: 'Blank' }
			]
		});
	});

	it('reports a payload type no declaration gives, as a named diagnostic', () => {
		let halted: EmitHaltedError | undefined;
		try {
			boxedPayloadsOf([struct('Holder', [rustType('Mystery')])], new Set(['Holder']));
		} catch (error) {
			halted = error as EmitHaltedError;
		}
		expect(halted).toBeInstanceOf(EmitHaltedError);
		expect(halted!.blocking).toMatchObject([{ code: 'payload-type-undeclared', ownerKind: 'Mystery', canProceed: false }]);
	});
});
