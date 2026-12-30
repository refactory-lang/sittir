import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { scopeBuilders } from '@sittir/common/engine';
import rust from '../src/index.ts';
import { portableBuild } from '../src/portable/build.ts';
import { ir } from '../src/ir.ts';

const fn = { name: 'f', parameters: [], statements: [] };

describe('a portable table a checked strict engine scopes', () => {
	const checked = (nodeStorage: 'object' | 'arena') => createEngine(rust, { api: 'strict', nodeStorage, verifyStructure: 'runtime' });
	const refuses = (engine: object) => {
		const whole = scopeBuilders(engine, portableBuild) as any;
		const part = scopeBuilders(engine, portableBuild.declaration) as any;
		expect(() => whole.declaration.function(fn, fn)).toThrow(/declaration\.function: takes 1 argument, not 2$/);
		expect(() => part.function(fn, fn)).toThrow(/function: takes 1 argument, not 2$/);
	};

	// The order matters: no portable engine exists in this file until the second test.
	it('refuses an extra argument with no portable engine made', async () => {
		for (const nodeStorage of ['object', 'arena'] as const) {
			using engine = await checked(nodeStorage);
			refuses(engine);
		}
	});

	it('refuses it the same once a portable engine exists', async () => {
		for (const nodeStorage of ['object', 'arena'] as const) {
			using engine = await checked(nodeStorage);
			const whole = scopeBuilders(engine, portableBuild) as any;
			using _portable = await createEngine(rust, { api: 'portable', nodeStorage, verifyStructure: 'runtime' });
			expect(() => whole.declaration.function(fn, fn)).toThrow(/takes 1 argument, not 2$/);
			refuses(engine);
		}
	});
});

describe.each(['object', 'arena'] as const)('a member replaced in a scoped table, in %s storage', (nodeStorage) => {
	it.each(['compileTimeOnly', 'runtime'] as const)('is the one called, under %s', async (verifyStructure) => {
		using engine = await createEngine(rust, { nodeStorage, verifyStructure });
		const table = { pick: (): string => 'first' };
		const scoped = scopeBuilders(engine, table);
		expect(scoped.pick()).toBe('first');
		table.pick = () => 'second';
		expect(scoped.pick()).toBe('second');
		expect(Object.getOwnPropertyDescriptor(scoped, 'pick')!.value()).toBe('second');
	});
});

describe.each(['object', 'arena'] as const)('the name a scoped builder is refused under, in %s storage', (nodeStorage) => {
	const checked = () => createEngine(rust, { nodeStorage, verifyStructure: 'runtime' });
	const refusal = /^identifier: takes 1 argument, not 2$/;

	it('is the one it was read under, after its member is replaced', async () => {
		using engine = await checked();
		const table = { pick: ir.identifier as (...args: any[]) => unknown };
		const scoped = scopeBuilders(engine, table);
		const held = scoped.pick;
		table.pick = ir.lifetime as never;
		expect(() => held('a', 'b')).toThrow(refusal);
		expect(() => scoped.pick('a', 'b')).toThrow(/^lifetime: takes 1 argument, not 2$/);
	});

	it('is made without reading the table again', async () => {
		using engine = await checked();
		let reads = 0;
		const table = {
			get pick(): (...args: any[]) => unknown {
				if (reads++ > 0) throw new Error('read twice');
				return ir.identifier as never;
			}
		};
		const held = scopeBuilders(engine, table).pick;
		expect(() => held('a', 'b')).toThrow(refusal);
	});
});
