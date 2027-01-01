// A leaf has one builder, and it takes text. Reached through a parent's
// sub-builder it is the same builder as at the top of `ir`, with no
// strict/coerce pair, and it refuses a built node of its own kind. A kind
// with no content has one entry form too: the constant, wherever it appears.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import typescript from '../src/index.ts';

const engine = await sharedEngine(() => createEngine(typescript));
const ir = engine.build;

describe('a leaf reached through a parent', () => {
	it('carries no strict or coerce form', () => {
		for (const entry of [ir.identifier, ir.number.decimal]) {
			expect(typeof entry).toBe('function');
			expect('strict' in entry).toBe(false);
			expect('coerce' in entry).toBe(false);
		}
	});

	it('builds from text', () => {
		expect(ir.number.decimal('3').$text()).toBe('3');
		expect(ir.number.decimal(255).$text()).toBe('255');
	});

	it('refuses a built node of its own kind', () => {
		const three = ir.number.decimal('3');
		const name = ir.identifier('x');
		expect(() => ir.number.decimal(three as never)).toThrow(/number_decimal/);
		expect(() => ir.identifier(name as never)).toThrow(/identifier/);
	});

	it('still fills a slot of a parent from a built leaf, read back as a leaf of its kind and text', () => {
		const name = ir.identifier('x');
		const read = ir.awaitExpression(name).expression();
		expect(read).toMatchObject({ $type: name.$type });
		expect(typeof read === 'object' && '$text' in read ? read.$text() : undefined).toBe(name.$text());
	});
});

describe('a kind with no content reached through a parent', () => {
	it('is the constant its top-level entry is', () => {
		expect(ir.statement.empty).toBe(ir.emptyStatement);
		expect(typeof ir.metaProperty.newTarget).toBe('number');
		expect(typeof ir.metaProperty.importMeta).toBe('number');
	});
});
