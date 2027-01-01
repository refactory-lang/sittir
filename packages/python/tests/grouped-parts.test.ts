import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';

const LOCALS_ALONE = /^exec_statement: locals is given without globals$/;

describe.each(['object', 'arena'] as const)('the locals of an exec, in %s storage', (nodeStorage) => {
	let checked: any;
	let plain: any;

	beforeAll(async () => {
		[checked, plain] = await Promise.all([createEngine(python, { nodeStorage, verifyStructure: 'runtime' }), createEngine(python, { nodeStorage })]);
	});
	afterAll(() => {
		checked[Symbol.dispose]();
		plain[Symbol.dispose]();
	});

	const named = (engine: any, name: string) => engine.build.identifier(name);
	const both = (engine: any) => engine.build.execStatement({ code: named(engine, 'x'), globals: named(engine, 'a'), locals: named(engine, 'b') });

	it('refuses locals without globals from a config, a setter and a draft, under the runtime check', () => {
		expect(() => checked.build.execStatement({ code: named(checked, 'x'), locals: named(checked, 'b') })).toThrow(LOCALS_ALONE);
		const bare = checked.build.execStatement({ code: named(checked, 'x') });
		expect(() => bare.$with.locals(named(checked, 'b'))).toThrow(LOCALS_ALONE);
		expect(() => bare.$withEdits((draft: any) => void (draft.locals = named(checked, 'b')))).toThrow(LOCALS_ALONE);
		expect(String(checked.render(both(checked)))).toBe('exec x in a, b');
	});

	it('clears locals where a setter or a draft clears globals', () => {
		for (const engine of [checked, plain]) {
			for (const cleared of [both(engine).$with.globals(undefined), both(engine).$withEdits((draft: any) => void (draft.globals = undefined))]) {
				expect(String(engine.render(cleared))).toBe('exec x');
				expect(cleared.locals()).toBeUndefined();
			}
		}
	});

	it('reads no part of an exec when a setter is given a value', () => {
		const node = both(plain);
		const read = vi.spyOn(node, 'code');
		node.$with.globals(named(plain, 'c'));
		expect(read).not.toHaveBeenCalled();
		node.$with.globals(undefined);
		expect(read).toHaveBeenCalled();
	});

	it('refuses a float sign without an exponent under the runtime check', () => {
		expect(() => checked.build.floatPoint({ integer: 1, fraction: 2, exponentSign: '+' })).toThrow('float_point: "1.2e+" is not the text of a float_point');
	});
});
