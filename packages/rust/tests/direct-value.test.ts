import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(rust, { nodeStorage })) })));

describe.each(engines)("a builder given its one slot's value ($nodeStorage storage)", ({ engine }) => {
	const { build } = engine;

	it('takes the slot its config needs, beside optional ones', () => {
		expect(String(build.typeParameter('T'))).toBe(String(build.typeParameter({ name: 'T' })));
		expect(String(build.letDeclaration('x'))).toBe('let x;');
		expect(String(build.referenceType(build.identifier('T') as never))).toBe('&T');
	});

	it('takes the one slot the grammar requires where the config needs none', () => {
		const block = build.block();
		expect(String(build.loopExpression(block))).toBe(String(build.loopExpression({ body: block })));
		expect(String(build.loopExpression(block))).toMatch(/^loop \{/);
		expect(String(build.asyncBlock(block))).toMatch(/^async \{/);
		expect(String(build.functionTypePointer(['u8'] as never))).toBe('fn(u8)');
	});

	it('goes on taking its config, no argument, and a node of its own kind', () => {
		const loop = build.loopExpression({ body: build.block() });
		expect(build.loopExpression(loop)).toBe(loop);
		expect(String(build.loopExpression())).toBe(String(build.loopExpression({} as never)));
	});

	it('gives back a range pattern of its own kind, also through its default form', () => {
		const range = build.rangePatternUpperBounded('9');
		expect(String(range)).toBe('..9');
		expect(build.rangePatternUpperBounded(range)).toBe(range);
	});

	it('hands the value on where the keys of a group stand on the builder', () => {
		expect(() => build.parametersElementsReceiver('work' as never)).toThrow(/content: takes .*self_parameter, not "work"/);
	});

	it('goes on reading the text of a literal whole', () => {
		expect(String(build.floatLiteral('1.5f32'))).toBe('1.5f32');
	});
});

describe('a builder given a value its slot does not take', () => {
	it('refuses it as the config does, naming the slot', async () => {
		using engine = await createEngine(rust, { verifyStructure: 'runtime' });
		const { build } = engine;
		const refusal = (call: () => unknown): string => {
			try {
				call();
			} catch (error) {
				return String(error);
			}
			return 'nothing was refused';
		};
		const module = build.modItem.external({ name: 'm' });
		expect(refusal(() => build.typeParameter(module as never))).toBe(refusal(() => build.typeParameter({ name: module as never })));
		expect(refusal(() => build.typeParameter(module as never))).not.toBe('nothing was refused');
		expect(refusal(() => build.typeParameter({ nme: 'T' } as never))).toContain('nme');
	});
});
